// Edge Function "documentacao": manda ao cliente a documentação dos técnicos (e da
// empresa), pelo Resend, saindo do SAC da unidade ou do e-mail de quem envia (ADM,
// vendedor), com o remetente em cópia oculta.
//
// Mais de um documento: vão juntos num .zip (uma pasta por técnico + "Empresa").
//
// Só vai o que pode ir: documento de envio ao cliente (não pessoal), atual (não
// substituído) e dentro da validade. A tela já filtra; aqui confere de novo.
//
// Quem pode: admin, financeiro, ADM, recepção (SAC) e vendedor.
//
// Ações:
//   remetentes  { sac, eu }: os e-mails que podem aparecer no "Enviar por"
//   enviar      { ids, para, assunto, mensagem, remetente: 'sac' | 'eu', osId?, clienteId?, clienteNome? }
//
// Segredos do projeto (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY        a mesma chave das notas
//   EMAIL_DOCUMENTACAO    (opcional) e-mail do SAC; sem ele, EMAIL_CRONOGRAMA ou o da unidade
//   SITE_URL (opcional)   endereço do sistema, para o logo do e-mail

import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import { zipSync } from 'npm:fflate@0.8.2'

import { htmlDocumentacao, textoDocumentacao } from '../_shared/emailDocumentacao.ts'
import { enderecosEmail } from '../_shared/enviarNota.ts'
import { registrarEmailEnviado } from '../_shared/registrarEmail.ts'
import { clienteAdmin, CORS, nomeDaEmpresa, resposta } from '../_shared/servidor.ts'

/** SAC de cada unidade (projeto do Supabase), o mesmo do cronograma. SC ainda sem. */
const SAC_DO_PROJETO: Record<string, string> = {
  pauwepzrvlpdhjqeafkr: 'sac@ecoambientalrs.com.br',
}

/** O Resend aceita até 40 MB por e-mail (já em base64); fica uma folga. */
const LIMITE_BASE64 = 35 * 1024 * 1024
const PAPEIS = ['admin', 'financeiro', 'administrativo', 'recepcao', 'vendedor']

function segredo(nome: string): string | undefined {
  return (
    Deno.env
      .get(nome)
      ?.trim()
      .replace(/^(['"])(.*)\1$/, '$2')
      .trim() || undefined
  )
}

function emailDoSac(): string | null {
  const projeto = /https:\/\/([a-z0-9]+)\./.exec(Deno.env.get('SUPABASE_URL') ?? '')?.[1] ?? ''
  return (
    enderecosEmail(
      segredo('EMAIL_DOCUMENTACAO') ?? segredo('EMAIL_CRONOGRAMA') ?? SAC_DO_PROJETO[projeto],
    )[0] ?? null
  )
}

const hoje = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const nomeNoRemetente = (s: string) => s.replace(/["<>\\\r\n]+/g, ' ').trim()
/** Nome de arquivo/pasta seguro em Windows, Mac e celular. */
const seguro = (s: string) =>
  s
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)

type Pedido = {
  acao: 'remetentes' | 'enviar'
  ids?: string[]
  para?: string
  assunto?: string
  mensagem?: string
  remetente?: 'sac' | 'eu'
  osId?: string | null
  clienteId?: string | null
  clienteNome?: string
}

type Doc = {
  id: string
  tecnico_numero: number | null
  pasta: string
  tipo: string
  validade: string | null
  envia_cliente: boolean
  substituido_em: string | null
  caminho: string
  nome_arquivo: string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido.' })

  const admin = clienteAdmin()
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return resposta(401, { erro: 'Faça login novamente.' })
  const { data: quem, error: erroToken } = await admin.auth.getUser(token)
  if (erroToken || !quem.user)
    return resposta(401, { erro: 'Sessão expirada. Faça login novamente.' })

  const { data: perfil } = await admin
    .from('perfis')
    .select('id, nome, email, papel, ativo, atestado')
    .eq('id', quem.user.id)
    .maybeSingle()
  if (!perfil?.ativo || perfil.atestado || !PAPEIS.includes(perfil.papel))
    return resposta(403, { erro: 'Sem permissão para enviar documentação.' })

  let pedido: Pedido
  try {
    pedido = await req.json()
  } catch {
    return resposta(400, { erro: 'Pedido inválido.' })
  }

  const sac = emailDoSac()
  const meu = enderecosEmail(perfil.email)[0] ?? null
  if (pedido?.acao === 'remetentes') return resposta(200, { sac, eu: meu })

  if (
    pedido?.acao !== 'enviar' ||
    !Array.isArray(pedido.ids) ||
    pedido.ids.length === 0 ||
    pedido.ids.length > 200 ||
    typeof pedido.mensagem !== 'string' ||
    (pedido.remetente !== 'sac' && pedido.remetente !== 'eu')
  )
    return resposta(400, { erro: 'Pedido inválido.' })

  const para = enderecosEmail(pedido.para)
  if (para.length === 0) return resposta(400, { erro: 'Informe o e-mail do cliente.' })

  const de = pedido.remetente === 'sac' ? sac : meu
  if (!de)
    return resposta(400, {
      erro:
        pedido.remetente === 'sac'
          ? 'O e-mail do SAC ainda não foi configurado nesta unidade.'
          : 'Seu usuário está sem e-mail cadastrado.',
    })
  const chave = segredo('RESEND_API_KEY')
  if (!chave)
    return resposta(500, { erro: 'O envio de e-mail não está configurado (RESEND_API_KEY).' })

  // ---- Documentos: só o que pode ir ----
  const { data: docs, error: erroDocs } = await admin
    .from('documentacao')
    .select(
      'id, tecnico_numero, pasta, tipo, validade, envia_cliente, substituido_em, caminho, nome_arquivo',
    )
    .in('id', pedido.ids)
  if (erroDocs) return resposta(500, { erro: 'Não foi possível ler os documentos.' })
  const lista = (docs ?? []) as Doc[]
  if (lista.length !== new Set(pedido.ids).size)
    return resposta(400, { erro: 'Algum documento não existe mais. Atualize a tela.' })
  const dia = hoje()
  const barrados = lista.filter(
    (d) => !d.envia_cliente || d.substituido_em || (d.validade && d.validade < dia),
  )
  if (barrados.length)
    return resposta(400, {
      erro: `Não vai: ${barrados.map((d) => d.tipo).join(', ')} (vencido, substituído ou pessoal). Atualize a tela.`,
    })

  // ---- Nomes dos técnicos (o completo do cadastro de Operadores, se houver) ----
  const numeros = [
    ...new Set(lista.map((d) => d.tecnico_numero).filter((n): n is number => n !== null)),
  ]
  const nomes = new Map<number, string>()
  if (numeros.length) {
    const { data: tecnicos } = await admin
      .from('agenda_tecnicos')
      .select('numero, nome, usuario_id')
      .in('numero', numeros)
    const usuarios = (tecnicos ?? []).map((t) => t.usuario_id).filter(Boolean)
    const { data: completos } = usuarios.length
      ? await admin
          .from('funcionarios_documentos')
          .select('perfil_id, nome_completo')
          .in('perfil_id', usuarios)
      : { data: [] }
    const completo = new Map((completos ?? []).map((c) => [c.perfil_id, c.nome_completo?.trim()]))
    for (const t of tecnicos ?? [])
      nomes.set(t.numero, (t.usuario_id && completo.get(t.usuario_id)) || t.nome)
  }
  const dono = (d: Doc) =>
    d.tecnico_numero === null
      ? 'Empresa'
      : (nomes.get(d.tecnico_numero) ?? `Técnico ${d.tecnico_numero}`)

  // ---- Arquivos ----
  const ordenados = [...lista].sort(
    (a, b) =>
      Number(a.tecnico_numero === null) - Number(b.tecnico_numero === null) ||
      dono(a).localeCompare(dono(b)) ||
      a.tipo.localeCompare(b.tipo),
  )
  const arquivos: { pasta: string; nome: string; bytes: Uint8Array }[] = []
  const usados = new Set<string>()
  for (const d of ordenados) {
    const { data: blob, error } = await admin.storage.from('documentacao').download(d.caminho)
    if (error || !blob)
      return resposta(500, { erro: `Não foi possível ler o arquivo de ${d.tipo}.` })
    const ext = (d.nome_arquivo.match(/\.[a-z0-9]+$/i)?.[0] ?? '.pdf').toLowerCase()
    const pasta = seguro(dono(d))
    let nome = seguro(
      `${d.tipo}${d.validade ? ` - val ${dataBr(d.validade).replace(/\//g, '.')}` : ''}`,
    )
    let n = 2
    while (usados.has(`${pasta}/${nome}${ext}`)) nome = `${nome} (${n++})`
    usados.add(`${pasta}/${nome}${ext}`)
    arquivos.push({ pasta, nome: `${nome}${ext}`, bytes: new Uint8Array(await blob.arrayBuffer()) })
  }

  const empresa = nomeDaEmpresa()
  const cliente = (pedido.clienteNome ?? '').trim()
  let anexos: { filename: string; content: string }[]
  let zip: string | null = null
  if (arquivos.length === 1) {
    const a = arquivos[0]
    anexos = [{ filename: `${a.pasta} - ${a.nome}`, content: encodeBase64(a.bytes) }]
  } else {
    const estrutura: Record<string, Record<string, Uint8Array>> = {}
    for (const a of arquivos) (estrutura[a.pasta] ??= {})[a.nome] = a.bytes
    // PDF e foto já vêm comprimidos: guardar sem recomprimir é mais rápido e quase igual.
    const bytes = zipSync(estrutura, { level: 0 })
    zip =
      seguro(
        `Documentação ${empresa}${cliente ? ` - ${cliente}` : ''} - ${dataBr(dia).replace(/\//g, '.')}`,
      ) + '.zip'
    anexos = [{ filename: zip, content: encodeBase64(bytes) }]
  }
  if (anexos.reduce((s, a) => s + a.content.length, 0) > LIMITE_BASE64)
    return resposta(400, {
      erro: 'Os documentos passam do limite do e-mail. Mande em dois envios.',
    })

  // ---- E-mail ----
  const grupos: { nome: string; documentos: string[] }[] = []
  for (const d of ordenados) {
    const g = grupos.find((x) => x.nome === dono(d))
    if (g) g.documentos.push(d.tipo)
    else grupos.push({ nome: dono(d), documentos: [d.tipo] })
  }
  const assinatura = pedido.remetente === 'sac' ? `SAC - ${empresa}` : `${perfil.nome} - ${empresa}`
  const dados = {
    site: (segredo('SITE_URL') || req.headers.get('origin') || '').replace(/\/+$/, ''),
    empresa,
    cliente,
    mensagem: pedido.mensagem.trim().slice(0, 4000),
    grupos,
    zip,
    assinatura,
  }
  const assunto = (pedido.assunto?.trim() || `Documentação dos técnicos · ${empresa}`).slice(0, 200)
  const remetente = `"${nomeNoRemetente(assinatura)}" <${de}>`
  const copia = [de].filter((e) => !para.includes(e))

  const envio = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: remetente,
      to: para,
      bcc: copia.length ? copia : undefined,
      reply_to: de,
      subject: assunto,
      html: htmlDocumentacao(dados),
      text: textoDocumentacao(dados),
      attachments: anexos,
    }),
  })
  if (!envio.ok) {
    const detalhe = await envio.text().catch(() => '')
    console.error('Resend', envio.status, detalhe)
    let explicacao = ''
    try {
      explicacao = String(JSON.parse(detalhe).message ?? '')
    } catch {
      explicacao = detalhe.slice(0, 200)
    }
    if (/domain/i.test(explicacao) && /verif/i.test(explicacao))
      return resposta(400, {
        erro: `O e-mail ${de} não é de um domínio liberado para envio. Use o e-mail da empresa no seu usuário ou envie pelo SAC.`,
      })
    return resposta(502, {
      erro: `O envio do e-mail falhou (${envio.status}${explicacao ? `: ${explicacao}` : ''}). Tente de novo.`,
    })
  }

  await registrarEmailEnviado(admin, {
    setor: perfil.papel === 'vendedor' ? 'comercial' : 'administrativo',
    tipo: 'documentacao',
    clienteId: pedido.clienteId ?? null,
    clienteNome: cliente,
    para,
    copiaOculta: copia,
    remetente,
    assunto,
    descricao: grupos
      .map((g) => `${g.nome}: ${g.documentos.join(', ')}`)
      .join(' · ')
      .slice(0, 1000),
    anexos: anexos.map((a) => a.filename),
    osIds: pedido.osId ? [pedido.osId] : [],
    enviadoPor: perfil.id,
    respostaResend: await envio.json().catch(() => null),
  })

  return resposta(200, { para, remetente: de, anexos: lista.length })
})
