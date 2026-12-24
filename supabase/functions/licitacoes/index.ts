// Edge Function "licitacoes": lê no PNCP as contratações com proposta aberta da UF da
// unidade e guarda em public.licitacoes as que são do ramo (palavras de
// public.licitacoes_palavras no objeto).
//
//   automatica  pg_cron a cada 5 minutos das 6h às 12h (cabeçalho x-licitacoes-segredo,
//               do Vault): começa a volta do dia às 6h e a continua até acabar (~7h)
//   buscar      botão "Buscar agora" (só o Administrador): começa uma volta nova, se
//               não houver uma andando, e lê um trecho
//
// A API do PNCP é lenta e barra quem pede rápido (HTTP 429): cada chamada lê uma página
// por vez, por no máximo ~80 s, e guarda onde parou em public.licitacoes_busca. Uma volta
// inteira (RS: ~56 páginas) leva umas 10 chamadas. No fim da volta, as licitações novas
// viram um aviso para cada Administrador.
//
// UF: a do projeto (RS no banco do RS, SC nos outros) ou o segredo LICITACOES_UF.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

import { licitacoesDoRamo, urlPagina, type PaginaPncp } from '../_shared/licitacoesPncp.ts'
import { clienteAdmin, CORS, resposta } from '../_shared/servidor.ts'

/** Não começa outra página depois disso (a página pode levar até TIMEOUT_PAGINA_MS). */
const TEMPO_DE_TRABALHO_MS = 80_000
const TIMEOUT_PAGINA_MS = 60_000
/** Respiro entre uma página e outra, para o PNCP não barrar. */
const PAUSA_ENTRE_PAGINAS_MS = 2_000
/** Uma volta nova pelo botão só se a última começou há mais de 10 minutos. */
const INTERVALO_BOTAO_MS = 10 * 60 * 1000

type Pedido = { acao: 'automatica' } | { acao: 'buscar' }

type Busca = {
  proxima_pagina: number | null
  total_paginas: number | null
  lidas: number
  ciclo_iniciado_em: string | null
  ciclo_concluido_em: string | null
  rodando_desde: string | null
}

function ufDoProjeto(): string {
  const fixa = Deno.env.get('LICITACOES_UF')?.trim().toUpperCase()
  if (fixa && /^[A-Z]{2}$/.test(fixa)) return fixa
  const projeto = /https:\/\/([a-z0-9]+)\./.exec(Deno.env.get('SUPABASE_URL') ?? '')?.[1] ?? ''
  return projeto === 'pauwepzrvlpdhjqeafkr' ? 'RS' : 'SC'
}

/** Hoje às 6h de Brasília (a volta automática do dia começa a partir daí). */
function seisDaManhaDeHoje(agora = new Date()): Date {
  const b = new Date(agora.getTime() - 3 * 60 * 60 * 1000)
  return new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate(), 9))
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Segue trabalhando depois de responder (o pg_cron e a tela não esperam). */
function emSegundoPlano(trabalho: Promise<unknown>) {
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime
  if (runtime?.waitUntil) runtime.waitUntil(trabalho)
}

async function lerPagina(uf: string, pagina: number): Promise<PaginaPncp> {
  const r = await fetch(urlPagina(uf, pagina), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_PAGINA_MS),
  })
  if (r.status === 204) return { data: [], totalPaginas: 0, totalRegistros: 0 }
  if (r.status === 429)
    throw new Error('O PNCP pediu para esperar (muitas consultas). Continua sozinho daqui a pouco.')
  if (!r.ok) throw new Error(`O PNCP respondeu HTTP ${r.status}.`)
  const texto = await r.text()
  return texto.trim() ? (JSON.parse(texto) as PaginaPncp) : { data: [] }
}

async function quemChama(req: Request, admin: SupabaseClient) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return resposta(401, { erro: 'Faça login novamente.' })
  const { data: quem, error } = await admin.auth.getUser(token)
  if (error || !quem.user) return resposta(401, { erro: 'Sessão expirada. Faça login novamente.' })
  const { data: perfil } = await admin
    .from('perfis')
    .select('papel, ativo, atestado')
    .eq('id', quem.user.id)
    .single()
  if (!perfil?.ativo || perfil.atestado || perfil.papel !== 'admin')
    return resposta(403, { erro: 'Só o Administrador vê as licitações.' })
  return { usuarioId: quem.user.id }
}

async function lerBusca(admin: SupabaseClient): Promise<Busca> {
  const { data, error } = await admin.from('licitacoes_busca').select('*').eq('id', 1).single()
  if (error) throw error
  return data as Busca
}

async function gravarBusca(admin: SupabaseClient, campos: Record<string, unknown>) {
  const { error } = await admin
    .from('licitacoes_busca')
    .update({ ...campos, atualizado_em: new Date().toISOString() })
    .eq('id', 1)
  if (error) throw error
}

/**
 * Pega a trava (rodando_desde) se ninguém estiver lendo. Devolve false se outra chamada
 * está no meio (há menos de 4 minutos).
 */
async function travar(admin: SupabaseClient): Promise<boolean> {
  const agora = new Date()
  const limite = new Date(agora.getTime() - 4 * 60 * 1000).toISOString()
  const { data, error } = await admin
    .from('licitacoes_busca')
    .update({ rodando_desde: agora.toISOString() })
    .eq('id', 1)
    .or(`rodando_desde.is.null,rodando_desde.lt.${limite}`)
    .select('id')
  if (error) throw error
  return (data ?? []).length > 0
}

async function palavrasDoRamo(admin: SupabaseClient): Promise<string[]> {
  const { data, error } = await admin.from('licitacoes_palavras').select('palavra')
  if (error) throw error
  return (data ?? []).map((p) => p.palavra as string)
}

/** Grava as do ramo; as que já existiam só têm os dados do PNCP atualizados. */
async function gravarLicitacoes(
  admin: SupabaseClient,
  linhas: ReturnType<typeof licitacoesDoRamo>,
) {
  if (!linhas.length) return
  const agora = new Date().toISOString()
  const { error } = await admin.from('licitacoes').upsert(
    linhas.map((l) => ({ ...l, atualizada_em: agora })),
    { onConflict: 'numero_controle_pncp' },
  )
  if (error) throw error
}

/** Fecha a volta: avisa os Administradores das novas desde que ela começou. */
async function concluirVolta(admin: SupabaseClient, busca: Busca) {
  const inicio = busca.ciclo_iniciado_em ?? new Date().toISOString()
  const { count } = await admin
    .from('licitacoes')
    .select('id', { count: 'exact', head: true })
    .gte('encontrada_em', inicio)
  await gravarBusca(admin, {
    proxima_pagina: null,
    ciclo_concluido_em: new Date().toISOString(),
    ultimo_erro: null,
  })
  if (count) await admin.rpc('licitacoes_avisar', { p_novas: count, p_chave: inicio })
  return count ?? 0
}

/**
 * Lê páginas a partir de onde parou até acabar o tempo. Começa uma volta nova quando
 * não há nenhuma andando e `comecar` é verdadeiro.
 */
async function trabalhar(admin: SupabaseClient, comecar: boolean) {
  if (!(await travar(admin))) return { situacao: 'ocupada' as const }
  const inicio = Date.now()
  try {
    let busca = await lerBusca(admin)
    if (busca.proxima_pagina == null) {
      if (!comecar) return { situacao: 'parada' as const }
      const agora = new Date().toISOString()
      await gravarBusca(admin, {
        proxima_pagina: 1,
        total_paginas: null,
        lidas: 0,
        ciclo_iniciado_em: agora,
        ultimo_erro: null,
      })
      busca = {
        ...busca,
        proxima_pagina: 1,
        total_paginas: null,
        lidas: 0,
        ciclo_iniciado_em: agora,
      }
    }

    const uf = ufDoProjeto()
    const palavras = await palavrasDoRamo(admin)
    let pagina = busca.proxima_pagina!
    let total = busca.total_paginas
    let lidas = busca.lidas
    let achadas = 0

    while (Date.now() - inicio < TEMPO_DE_TRABALHO_MS) {
      if (total != null && pagina > total) {
        const novas = await concluirVolta(admin, { ...busca, proxima_pagina: null })
        return { situacao: 'concluida' as const, novas, achadas }
      }
      let resultado: PaginaPncp
      try {
        resultado = await lerPagina(uf, pagina)
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        await gravarBusca(admin, { ultimo_erro: msg, erro_em: new Date().toISOString() })
        return { situacao: 'erro' as const, erro: msg, pagina, total }
      }
      const linhas = licitacoesDoRamo(resultado, palavras)
      await gravarLicitacoes(admin, linhas)
      achadas += linhas.length
      total = resultado.totalPaginas ?? total ?? 0
      lidas += resultado.data?.length ?? 0
      pagina++
      await gravarBusca(admin, {
        proxima_pagina: pagina,
        total_paginas: total,
        lidas,
        ultimo_erro: null,
      })
      if (pagina <= total) await esperar(PAUSA_ENTRE_PAGINAS_MS)
    }
    return { situacao: 'andando' as const, pagina, total, achadas }
  } finally {
    await gravarBusca(admin, { rodando_desde: null }).catch(() => {})
  }
}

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
      const { data: confere } = await admin.rpc('licitacoes_segredo_confere', {
        p_segredo: req.headers.get('x-licitacoes-segredo') ?? '',
      })
      if (confere !== true) return resposta(401, { erro: 'Não autorizado.' })
      const busca = await lerBusca(admin)
      const comecar =
        !busca.ciclo_iniciado_em ||
        new Date(busca.ciclo_iniciado_em).getTime() < seisDaManhaDeHoje().getTime()
      // Responde logo (o pg_cron não espera) e segue lendo em segundo plano.
      emSegundoPlano(trabalhar(admin, comecar).catch((e) => console.error('licitacoes', e)))
      return resposta(202, { ok: true })
    }

    if (pedido.acao === 'buscar') {
      const quem = await quemChama(req, admin)
      if (quem instanceof Response) return quem
      const busca = await lerBusca(admin)
      const comecar =
        busca.proxima_pagina == null &&
        (!busca.ciclo_iniciado_em ||
          Date.now() - new Date(busca.ciclo_iniciado_em).getTime() > INTERVALO_BOTAO_MS)
      if (busca.proxima_pagina == null && !comecar)
        return resposta(200, {
          situacao: 'recente',
          aviso: 'A última busca começou há menos de 10 minutos.',
        })
      // Também em segundo plano: a tela acompanha por public.licitacoes_busca.
      emSegundoPlano(trabalhar(admin, true).catch((e) => console.error('licitacoes', e)))
      return resposta(202, { situacao: 'iniciada' })
    }

    return resposta(400, { erro: 'Ação desconhecida.' })
  } catch (e) {
    console.error('licitacoes', e)
    return resposta(500, { erro: e instanceof Error ? e.message : 'Erro na busca de licitações.' })
  }
})
