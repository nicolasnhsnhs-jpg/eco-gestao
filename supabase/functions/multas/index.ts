// Edge Function "multas": consulta as multas dos veículos no Detran-RS pela Infosimples
// (serviço detran/rs/infracoes, com placa + Renavam) e grava em public.multas.
//
//   consultar   botão "Consultar agora" (Administrador ou ADM principal); um veículo ou todos
//   automatica  pg_cron, dias úteis de manhã, com o cabeçalho x-multas-segredo (Vault)
//
// Regras:
//   - só entram os veículos ativos com Renavam (public.multas_veiculos);
//   - multa nova é inserida (o banco avisa o Administrador e o ADM principal);
//   - multa que já existia é atualizada (situação, valor, prazo);
//   - multa que não veio mais na consulta fica com saiu_em (paga/baixada), não é apagada;
//   - cada chamada fica em public.multas_consultas (código, preço), para conferir o gasto;
//   - falha passageira é repetida uma vez; nunca em laço (a Infosimples cobra por consulta).
//
// Segredos do projeto (Supabase → Edge Functions → Secrets):
//   INFOSIMPLES_TOKEN        token da conta na Infosimples (api.infosimples.com → Tokens)
//   INFOSIMPLES_PKCS12_CERT  e-CNPJ A1 (.pfx) já criptografado para a Infosimples
//   INFOSIMPLES_PKCS12_PASS  senha do .pfx já criptografada para a Infosimples
// O Detran-RS só mostra as infrações com login no GOV.BR; a Infosimples entra com o
// certificado. Os dois criptogramas saem da ferramenta "Gerando criptogramas sem código"
// em api.infosimples.com/consultas/docs/certificados (com a chave de criptografia da
// conta). Quando o certificado for renovado, gerar de novo.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

import {
  lerInfracoes,
  mensagemDoCodigo,
  multaPaga,
  numero,
  tipoDoCodigo,
  type RespostaInfosimples,
} from '../_shared/multasDetran.ts'
import { clienteAdmin, CORS, resposta } from '../_shared/servidor.ts'

const URL_INFOSIMPLES = 'https://api.infosimples.com/api/v2/consultas/detran/rs/infracoes'
/** Quanto a Infosimples pode demorar no Detran (segundos). */
const TIMEOUT_CONSULTA = 60
/** Quantos veículos são consultados ao mesmo tempo. */
const AO_MESMO_TEMPO = 4
/** A automática não repete um veículo consultado há menos de 12 horas. */
const INTERVALO_AUTOMATICA_MS = 12 * 60 * 60 * 1000
/** O botão não deixa consultar o mesmo veículo duas vezes em 10 minutos. */
const INTERVALO_BOTAO_MS = 10 * 60 * 1000

type Pedido =
  | { acao: 'consultar'; veiculoId?: string }
  | { acao: 'automatica' }
  | { acao: 'testar_certificado' }

type VeiculoParaConsulta = {
  veiculo_id: string
  renavam: string
  consultado_em: string | null
  veiculo: { placa: string; ativo: boolean }
}

type Resultado = {
  veiculoId: string
  placa: string
  ok: boolean
  mensagem: string
  encontradas: number
  novas: number
}

async function quemChama(req: Request, admin: SupabaseClient) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return resposta(401, { erro: 'Faça login novamente.' })
  const { data: quem, error } = await admin.auth.getUser(token)
  if (error || !quem.user) return resposta(401, { erro: 'Sessão expirada. Faça login novamente.' })
  const { data: perfil } = await admin
    .from('perfis')
    .select('papel, ativo, atestado, adm_principal')
    .eq('id', quem.user.id)
    .single()
  const pode =
    perfil?.ativo &&
    !perfil.atestado &&
    (perfil.papel === 'admin' || (perfil.papel === 'administrativo' && perfil.adm_principal))
  if (!pode) return resposta(403, { erro: 'Só o Administrador ou o ADM principal vê as multas.' })
  return { usuarioId: quem.user.id }
}

async function chamarInfosimples(placa: string, renavam: string): Promise<RespostaInfosimples> {
  const token = Deno.env.get('INFOSIMPLES_TOKEN')
  if (!token) throw new Error('Falta o segredo INFOSIMPLES_TOKEN no Supabase.')
  const corpo = new URLSearchParams({
    token,
    placa,
    renavam,
    timeout: String(TIMEOUT_CONSULTA),
    ignore_site_receipt: '1',
  })
  const cert = Deno.env.get('INFOSIMPLES_PKCS12_CERT')?.trim()
  const senha = Deno.env.get('INFOSIMPLES_PKCS12_PASS')?.trim()
  // Sem o certificado o Detran recusa (606) e a Infosimples cobra do mesmo jeito.
  if (!cert || !senha)
    throw new Error('Faltam os segredos INFOSIMPLES_PKCS12_CERT e INFOSIMPLES_PKCS12_PASS.')
  corpo.set('pkcs12_cert', cert)
  corpo.set('pkcs12_pass', senha)
  const r = await fetch(URL_INFOSIMPLES, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: corpo,
    signal: AbortSignal.timeout((TIMEOUT_CONSULTA + 15) * 1000),
  })
  if (!r.ok) return { code: 600, code_message: `HTTP ${r.status}` }
  return (await r.json()) as RespostaInfosimples
}

async function consultarVeiculo(
  admin: SupabaseClient,
  v: VeiculoParaConsulta,
  automatica: boolean,
  usuarioId: string | null,
): Promise<Resultado> {
  const placa = v.veiculo.placa
  let r: RespostaInfosimples
  try {
    r = await chamarInfosimples(placa, v.renavam)
    if (tipoDoCodigo(r.code) === 'repetir') r = await chamarInfosimples(placa, v.renavam)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    const code = msg.includes('INFOSIMPLES_TOKEN') ? 601 : msg.includes('PKCS12') ? 606 : 600
    r = { code, code_message: msg }
  }

  const tipo = tipoDoCodigo(r.code)
  const mensagem = mensagemDoCodigo(r.code, [r.code_message, ...(r.errors ?? [])].join(' '))
  const agora = new Date().toISOString()
  let encontradas = 0
  let novas = 0

  if (tipo === 'ok') {
    const lidas = r.code === 200 ? lerInfracoes(r) : []
    encontradas = lidas.length

    const { data: antes, error: erroAntes } = await admin
      .from('multas')
      .select('id, chave, saiu_em')
      .eq('veiculo_id', v.veiculo_id)
    if (erroAntes) throw erroAntes
    const existentes = new Map((antes ?? []).map((m) => [m.chave as string, m]))

    for (const m of lidas) {
      const ja = existentes.get(m.chave)
      if (ja) {
        const { error } = await admin
          .from('multas')
          .update({ ...m, atualizada_em: agora, saiu_em: null })
          .eq('id', ja.id)
        if (error) throw error
        existentes.delete(m.chave)
      } else {
        // Multa já paga (histórico da primeira consulta) entra como vista.
        const paga = multaPaga(m.situacao)
        const { error } = await admin
          .from('multas')
          .insert({ ...m, veiculo_id: v.veiculo_id, vista_em: paga ? agora : null })
        if (error) throw error
        if (!paga) novas++
      }
    }
    // As que não vieram mais: pagas ou baixadas.
    const sairam = [...existentes.values()].filter((m) => !m.saiu_em).map((m) => m.id)
    if (sairam.length) {
      const { error } = await admin.from('multas').update({ saiu_em: agora }).in('id', sairam)
      if (error) throw error
    }
  }

  await admin
    .from('multas_veiculos')
    .update({ consultado_em: agora, erro: tipo === 'ok' ? null : mensagem })
    .eq('veiculo_id', v.veiculo_id)

  await admin.from('multas_consultas').insert({
    veiculo_id: v.veiculo_id,
    placa,
    automatica,
    feita_por: usuarioId,
    codigo: r.code,
    // O campo "errors" explica o erro (só no log; a tela mostra a mensagem curta).
    mensagem:
      tipo === 'ok'
        ? mensagem
        : `${mensagem} (${[r.code_message ?? r.code, ...(r.errors ?? [])].join(' | ')})`,
    encontradas,
    novas,
    preco: numero(r.header?.price),
  })

  return { veiculoId: v.veiculo_id, placa, ok: tipo === 'ok', mensagem, encontradas, novas }
}

async function consultarTodos(
  admin: SupabaseClient,
  veiculos: VeiculoParaConsulta[],
  automatica: boolean,
  usuarioId: string | null,
): Promise<Resultado[]> {
  const resultados: Resultado[] = []
  const fila = [...veiculos]
  async function trabalhador() {
    for (let v = fila.shift(); v; v = fila.shift()) {
      try {
        resultados.push(await consultarVeiculo(admin, v, automatica, usuarioId))
      } catch (e) {
        console.error('multas', v.veiculo.placa, e)
        resultados.push({
          veiculoId: v.veiculo_id,
          placa: v.veiculo.placa,
          ok: false,
          mensagem: 'Erro ao gravar a consulta. Tente de novo.',
          encontradas: 0,
          novas: 0,
        })
      }
    }
  }
  await Promise.all(Array.from({ length: AO_MESMO_TEMPO }, trabalhador))
  return resultados
}

async function veiculosParaConsultar(admin: SupabaseClient, veiculoId?: string) {
  let consulta = admin
    .from('multas_veiculos')
    .select('veiculo_id, renavam, consultado_em, veiculo:veiculos!inner(placa, ativo)')
    .eq('veiculo.ativo', true)
  if (veiculoId) consulta = consulta.eq('veiculo_id', veiculoId)
  const { data, error } = await consulta
  if (error) throw error
  return (data ?? []) as unknown as VeiculoParaConsulta[]
}

const recente = (quando: string | null, ms: number) =>
  !!quando && Date.now() - new Date(quando).getTime() < ms

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return resposta(405, { erro: 'Método não permitido.' })

  let pedido: Pedido
  try {
    pedido = await req.json()
  } catch {
    return resposta(400, { erro: 'Pedido inválido.' })
  }

  try {
    const admin = clienteAdmin()

    if (pedido.acao === 'automatica') {
      const { data: confere } = await admin.rpc('multas_segredo_confere', {
        p_segredo: req.headers.get('x-multas-segredo') ?? '',
      })
      if (confere !== true) return resposta(401, { erro: 'Não autorizado.' })
      const veiculos = (await veiculosParaConsultar(admin)).filter(
        (v) => !recente(v.consultado_em, INTERVALO_AUTOMATICA_MS),
      )
      // Responde logo (o pg_cron não espera) e segue consultando em segundo plano.
      const trabalho = consultarTodos(admin, veiculos, true, null)
      // deno-lint-ignore no-explicit-any
      const runtime = (globalThis as any).EdgeRuntime
      if (runtime?.waitUntil) runtime.waitUntil(trabalho)
      else await trabalho
      return resposta(202, { veiculos: veiculos.length })
    }

    if (pedido.acao === 'testar_certificado') {
      // Diagnóstico grátis (infosimples/certificado): só com o segredo do Vault.
      const { data: confere } = await admin.rpc('multas_segredo_confere', {
        p_segredo: req.headers.get('x-multas-segredo') ?? '',
      })
      if (confere !== true) return resposta(401, { erro: 'Não autorizado.' })
      const formato = (nome: string) => {
        const v = Deno.env.get(nome) ?? ''
        return {
          tamanho: v.length,
          tamanhoSemEspacos: v.trim().length,
          temEspacoOuQuebra: /\s/.test(v.trim()),
          temMaisOuBarra: /[+/]/.test(v),
          temIgual: v.includes('='),
          temAspas: /["']/.test(v),
        }
      }
      const corpo = new URLSearchParams({
        token: Deno.env.get('INFOSIMPLES_TOKEN') ?? '',
        pkcs12_cert: Deno.env.get('INFOSIMPLES_PKCS12_CERT')?.trim() ?? '',
        pkcs12_pass: Deno.env.get('INFOSIMPLES_PKCS12_PASS')?.trim() ?? '',
        timeout: '60',
      })
      const r = await fetch(
        'https://api.infosimples.com/api/v2/consultas/infosimples/certificado',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: corpo,
        },
      )
      const j = (await r.json()) as RespostaInfosimples & { data?: { nome?: string }[] }
      return resposta(200, {
        code: j.code,
        code_message: j.code_message,
        errors: j.errors,
        nome: j.data?.[0]?.nome ?? null,
        preco: j.header?.price ?? null,
        cert: formato('INFOSIMPLES_PKCS12_CERT'),
        senha: formato('INFOSIMPLES_PKCS12_PASS'),
      })
    }

    if (pedido.acao === 'consultar') {
      const quem = await quemChama(req, admin)
      if (quem instanceof Response) return quem
      const todos = await veiculosParaConsultar(admin, pedido.veiculoId)
      if (pedido.veiculoId && !todos.length)
        return resposta(400, { erro: 'Esse veículo não tem Renavam ou está inativo.' })
      const veiculos = todos.filter((v) => !recente(v.consultado_em, INTERVALO_BOTAO_MS))
      const pulados = todos.length - veiculos.length
      if (!veiculos.length)
        return resposta(200, {
          resultados: [],
          pulados,
          aviso: 'Já consultado há menos de 10 minutos. Espere um pouco para consultar de novo.',
        })
      const resultados = await consultarTodos(admin, veiculos, false, quem.usuarioId)
      return resposta(200, { resultados, pulados })
    }

    return resposta(400, { erro: 'Ação desconhecida.' })
  } catch (e) {
    console.error('multas', e)
    return resposta(500, { erro: e instanceof Error ? e.message : 'Erro na consulta de multas.' })
  }
})
