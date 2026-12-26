// Edge Function "comunicacoes": manda a comunicação de serviço (PDF) ao cliente por
// e-mail, pelo Resend, saindo do e-mail de QUEM ESTÁ LOGADO (o cadastrado no usuário),
// com ele mesmo e o ADM em cópia oculta, como a proposta sai do e-mail do vendedor.
//
// O PDF é montado na tela e chega aqui em base64, junto com o assunto e o texto do
// e-mail, que quem envia pode mudar. O quadro (serviço, datas, local) vem do comunicado
// gravado.
//
// Quem pode: quem enxerga o comunicado (a regra do banco: o escritório que gere OS).
// A conferência é feita com o login de quem chama.
//
// O e-mail de quem envia precisa ser do domínio verificado no Resend (o mesmo do adm@);
// um e-mail pessoal (gmail etc.) é recusado pelo Resend e a tela explica.
//
// Segredos do projeto (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY            a mesma chave das notas
//   EMAIL_DOCUMENTOS_DE       o ADM (recebe a cópia oculta), o mesmo do certificado
//   EMAIL_DOCUMENTOS_COPIA    (opcional) no lugar do ADM na cópia oculta; "nenhuma" desliga
//   SITE_URL (opcional)       endereço do sistema, para o logo do e-mail

import { createClient } from 'npm:@supabase/supabase-js@2'
import { decodeBase64 } from 'jsr:@std/encoding@1/base64'

import {
  assuntoComunicacao,
  htmlComunicacao,
  textoComunicacao,
  type DadosEmailComunicacao,
} from '../_shared/emailComunicacao.ts'
import { emailDosDocumentos, enderecosEmail } from '../_shared/enviarNota.ts'
import { registrarEmailEnviado } from '../_shared/registrarEmail.ts'
import { clienteAdmin, CORS, nomeDaEmpresa, resposta } from '../_shared/servidor.ts'

/** O Resend aceita até 40 MB por e-mail (já em base64); fica uma folga. */
const LIMITE_BASE64 = 35 * 1024 * 1024

type Pedido = {
  acao: 'enviar'
  comunicacaoId: string
  /** "a@x.com; b@y.com" (vazio usa o cadastro do cliente). */
  para?: string
  /** Assunto escrito na tela (vazio = o padrão). */
  assunto?: string
  /** Texto do e-mail, escrito na tela. */
  mensagem: string
  /** Nome depois do "Olá,". */
  saudacao?: string
  /** PDF da comunicação, em base64. */
  pdf: string
}

type Comunicacao = {
  id: string
  titulo: string
  cliente_id: string
  cliente_nome: string
  data: string
  conteudo: {
    subtitulo?: string
    horario?: string
    outrasDatas?: { data?: string; horario?: string }[]
    local?: string
  } | null
  cliente: { nome: string; nome_fantasia: string | null } | null
}

/** Mesmo formato de src/lib/emails.ts (EMAIL_ACEITO): o que o Resend aceita. */
const EMAIL_ACEITO =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/

function segredo(nome: string): string | undefined {
  return (
    Deno.env
      .get(nome)
      ?.trim()
      .replace(/^(['"])(.*)\1$/, '$2')
      .trim() || undefined
  )
}

function pareceePdf(base64: string) {
  try {
    return new TextDecoder().decode(decodeBase64(base64.slice(0, 12))).startsWith('%PDF-')
  } catch {
    return false
  }
}

const seguroNoNome = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim()
/** Nome no "De:" sem caracteres que quebram o cabeçalho. */
const nomeNoRemetente = (s: string) => s.replace(/["<>\\\r\n]+/g, ' ').trim()
const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const juntarComE = (itens: string[]) =>
  itens.length < 2 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`

/**
 * As datas do comunicado em linhas, como na tela (comunicacaoModelos.ts, datasDaComunicacao
 * e linhasDeDatas): uma linha só quando o horário é o mesmo; senão, uma por data.
 */
function linhasDeDatas(c: Comunicacao): string[] {
  const horario = c.conteudo?.horario?.trim() ?? ''
  const todas = [
    { data: c.data, horario },
    ...(c.conteudo?.outrasDatas ?? [])
      .filter((d) => typeof d?.data === 'string' && d.data)
      .map((d) => ({ data: d.data!, horario: d.horario?.trim() || horario })),
  ]
  const datas = todas
    .filter((d, i) => todas.findIndex((x) => x.data === d.data && x.horario === d.horario) === i)
    .sort((a, b) => a.data.localeCompare(b.data))
  const linha = (dias: string, h: string) => [dias, h].filter(Boolean).join(' ')
  if (datas.every((d) => d.horario === datas[0].horario))
    return [linha(juntarComE(datas.map((d) => dataBr(d.data))), datas[0].horario)]
  return datas.map((d) => linha(dataBr(d.data), d.horario))
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido.' })

  const admin = clienteAdmin()
  const autorizacao = req.headers.get('Authorization') ?? ''
  const token = autorizacao.replace(/^Bearer\s+/i, '')
  if (!token) return resposta(401, { erro: 'Faça login novamente.' })
  const { data: quem, error: erroToken } = await admin.auth.getUser(token)
  if (erroToken || !quem.user)
    return resposta(401, { erro: 'Sessão expirada. Faça login novamente.' })

  let pedido: Pedido
  try {
    pedido = await req.json()
  } catch {
    return resposta(400, { erro: 'Pedido inválido (o PDF pode ser grande demais).' })
  }
  if (
    pedido?.acao !== 'enviar' ||
    typeof pedido.comunicacaoId !== 'string' ||
    typeof pedido.pdf !== 'string' ||
    typeof pedido.mensagem !== 'string'
  )
    return resposta(400, { erro: 'Pedido inválido.' })
  const mensagem = pedido.mensagem.trim()
  if (mensagem.length < 5) return resposta(400, { erro: 'Escreva o texto do e-mail.' })
  if (mensagem.length > 4000) return resposta(400, { erro: 'O texto do e-mail está longo demais.' })
  const assuntoDigitado = typeof pedido.assunto === 'string' ? pedido.assunto.trim() : ''
  if (assuntoDigitado.length > 200) return resposta(400, { erro: 'O assunto está longo demais.' })
  if (pedido.pdf.length > LIMITE_BASE64)
    return resposta(400, { erro: 'O PDF passa do tamanho que o e-mail aceita.' })
  if (!pareceePdf(pedido.pdf)) return resposta(400, { erro: 'Arquivo inválido: só PDF.' })

  const invalidos = (pedido.para ?? '')
    .split(/[;,\s]+/)
    .map((e) => e.trim())
    .filter((e) => e && !EMAIL_ACEITO.test(e))
  if (invalidos.length)
    return resposta(400, {
      erro: `E-mail com erro de digitação: ${invalidos.join(', ')}. Corrija e envie de novo.`,
    })

  // Quem chama enxerga este comunicado? (a regra do banco, com o login dele)
  const chavePublica = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
  const comoQuemChama = createClient(Deno.env.get('SUPABASE_URL')!, chavePublica, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: autorizacao } },
  })
  const { data: visivel } = await comoQuemChama
    .from('comunicacoes_servico')
    .select('id')
    .eq('id', pedido.comunicacaoId)
    .maybeSingle()
  if (!visivel) return resposta(403, { erro: 'Comunicação não encontrada ou sem permissão.' })

  const { data: lida } = await admin
    .from('comunicacoes_servico')
    .select(
      'id, titulo, cliente_id, cliente_nome, data, conteudo, cliente:clientes(nome, nome_fantasia)',
    )
    .eq('id', pedido.comunicacaoId)
    .maybeSingle()
  const com = lida as unknown as Comunicacao | null
  if (!com) return resposta(404, { erro: 'Comunicação não encontrada.' })

  const { data: perfil } = await admin
    .from('perfis')
    .select('nome, email, telefone')
    .eq('id', quem.user.id)
    .maybeSingle()
  const emailRemetente = enderecosEmail(perfil?.email)[0]
  if (!perfil || !emailRemetente)
    return resposta(400, { erro: 'O seu usuário está sem e-mail cadastrado.' })

  let para = enderecosEmail(pedido.para)
  if (para.length === 0) para = await emailDosDocumentos(admin, com.cliente_id)
  if (para.length === 0) return resposta(400, { erro: 'Cliente sem e-mail: digite o e-mail.' })

  const chave = segredo('RESEND_API_KEY')
  if (!chave) return resposta(500, { erro: 'O envio de e-mail ainda não foi configurado.' })

  const empresa = nomeDaEmpresa()
  const nomeCliente = com.cliente?.nome_fantasia || com.cliente?.nome || com.cliente_nome
  const dados: DadosEmailComunicacao = {
    site: (segredo('SITE_URL') || req.headers.get('origin') || '').replace(/\/+$/, ''),
    empresa,
    cliente:
      (typeof pedido.saudacao === 'string' ? pedido.saudacao.trim().slice(0, 120) : '') ||
      com.cliente_nome,
    // "Aviso - Desinsetização" → "Desinsetização"
    servico: (com.conteudo?.subtitulo?.trim() || com.titulo).replace(/^aviso\s*[-–:]\s*/i, ''),
    datas: linhasDeDatas(com),
    local: com.conteudo?.local?.trim() || null,
    mensagem,
    assunto: assuntoDigitado,
    remetente: { nome: perfil.nome, telefone: perfil.telefone, email: emailRemetente },
  }

  // Cópia oculta para quem enviou e para o ADM (o mesmo do certificado). Quem já está no
  // "Para" não recebe duas vezes.
  const copiaSegredo = segredo('EMAIL_DOCUMENTOS_COPIA')
  const de = segredo('EMAIL_DOCUMENTOS_DE')
  const adm =
    copiaSegredo?.toLowerCase() === 'nenhuma'
      ? []
      : enderecosEmail(copiaSegredo ?? de?.match(/<([^>]+)>/)?.[1] ?? de)
  const copia = [...new Set([emailRemetente, ...adm].map((e) => e.toLowerCase()))].filter(
    (e) => !para.some((p) => p.toLowerCase() === e),
  )

  const datas = dados.datas.join(' · ')
  const anexo = {
    filename: `${seguroNoNome(`Comunicação de serviço - ${nomeCliente}`).slice(0, 110)}.pdf`,
    content: pedido.pdf,
  }
  const assunto = assuntoComunicacao(dados)
  const remetente = `"${nomeNoRemetente(`${perfil.nome} - ${empresa}`)}" <${emailRemetente}>`
  const envio = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: remetente,
      to: para,
      bcc: copia.length ? copia : undefined,
      reply_to: emailRemetente,
      subject: assunto,
      html: htmlComunicacao(dados),
      text: textoComunicacao(dados),
      attachments: [anexo],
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
        erro:
          `O seu e-mail (${emailRemetente}) não é de um domínio liberado para envio. ` +
          'Cadastre no seu usuário o e-mail da empresa ou peça para liberar o domínio no Resend.',
      })
    return resposta(502, {
      erro: `O envio do e-mail falhou (${envio.status}${explicacao ? `: ${explicacao}` : ''}). Tente de novo.`,
    })
  }

  await registrarEmailEnviado(admin, {
    setor: 'administrativo',
    tipo: 'comunicacao',
    clienteId: com.cliente_id,
    clienteNome: nomeCliente,
    para,
    copiaOculta: copia,
    remetente,
    assunto,
    descricao: `Comunicação de serviço · ${dados.servico} · ${datas}`.slice(0, 300),
    anexos: [anexo.filename],
    enviadoPor: quem.user.id,
    respostaResend: await envio.json().catch(() => null),
  })
  return resposta(200, { ok: true, para, de: emailRemetente, copia })
})
