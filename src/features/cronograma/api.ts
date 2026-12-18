import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { TablesUpdate } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import { diferencaDaRota, unidadesDaRota, type ModeloDaRota } from './regras'

/*
 * Cronograma: as datas do mês de cada rota (cronograma_rotas) e de cada unidade dela
 * (cronograma_itens). O envio dos e-mails é da função "cronograma".
 */

const CAMPOS_ITEM_RESUMO =
  'id, incluido, datas, so_visita, horario, enviado_em, datas_enviadas, horario_enviado, aviso_manual_em, pede_confirmacao, resposta, conferir, inativo_em'

/** Os cronogramas montados no mês (com as unidades, para o resumo de cada rota). */
export function useCronogramasDoMes(mes: string) {
  return useQuery({
    queryKey: ['cronograma', 'mes', mes],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cronograma_rotas')
        .select(
          `id, rota_id, mes, datas, horario,
           itens:cronograma_itens(${CAMPOS_ITEM_RESUMO}, cliente:clientes(email, email_cronograma, contatos:contatos_cliente(email)))`,
        )
        .eq('mes', mes)
      if (error) throw error
      return data
    },
  })
}

export function useCronograma(id: string | null) {
  return useQuery({
    queryKey: ['cronograma', 'um', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cronograma_rotas')
        .select(
          `id, rota_id, mes, datas, horario, observacoes,
           rota:os_rotas(id, nome),
           itens:cronograma_itens(${CAMPOS_ITEM_RESUMO}, cliente_id, endereco_id, servicos, ordem,
             observacoes, enviado_para, sem_email_em, aviso_manual_obs, resposta_obs, resposta_em,
             inativo_obs,
             cliente:clientes(id, nome, nome_fantasia, cpf_cnpj, email, email_cronograma,
               contatos:contatos_cliente(email, principal)),
             endereco:enderecos(id, apelido, logradouro, numero, bairro, cidade, uf))`,
        )
        .eq('id', id!)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      return { ...data, itens: [...data.itens].sort((a, b) => a.ordem - b.ordem) }
    },
  })
}

export type Cronograma = NonNullable<ReturnType<typeof useCronograma>['data']>
export type ItemCronograma = Cronograma['itens'][number]

/** O e-mail para onde o aviso vai: o principal do cadastro; sem ele, o de um contato. */
export function emailDoAviso(
  cliente: {
    email: string | null
    email_cronograma?: string | null
    contatos: { email: string | null; principal?: boolean }[]
  } | null,
): string | null {
  if (!cliente) return null
  if (cliente.email_cronograma?.trim()) return cliente.email_cronograma.trim()
  return emailDoCadastro(cliente)
}

/** O e-mail do cadastro (principal; sem ele, o do contato principal), sem o do cronograma. */
export function emailDoCadastro(
  cliente: {
    email: string | null
    contatos: { email: string | null; principal?: boolean }[]
  } | null,
): string | null {
  if (!cliente) return null
  if (cliente.email?.trim()) return cliente.email.trim()
  const contatos = [...cliente.contatos].sort(
    (a, b) => Number(b.principal ?? false) - Number(a.principal ?? false),
  )
  return contatos.find((c) => c.email?.trim())?.email?.trim() ?? null
}

/** As O.S salvas da rota, para virar as unidades do cronograma. */
async function unidadesAtuaisDaRota(rotaId: string) {
  const { data, error } = await supabase
    .from('os_rota_modelos')
    .select(
      'ordem, modelo:os_modelos(ativo, descricao, cliente:clientes(id), endereco:enderecos(id), tipo:tipos_servico(nome))',
    )
    .eq('rota_id', rotaId)
  if (error) throw error
  return unidadesDaRota(data as unknown as ModeloDaRota[])
}

/**
 * Monta a rota no mês: as unidades vêm das O.S salvas da rota. Do mês anterior
 * (se houver) vêm o turno/horário e o "só a Nª visita" de cada unidade.
 */
export function useMontarCronograma() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      rotaId: string
      mes: string
      datas: string[]
      mesAnterior: string
    }) => {
      const unidades = await unidadesAtuaisDaRota(v.rotaId)
      const { data: anterior } = await supabase
        .from('cronograma_rotas')
        .select('horario, itens:cronograma_itens(cliente_id, endereco_id, so_visita, horario)')
        .eq('rota_id', v.rotaId)
        .eq('mes', v.mesAnterior)
        .maybeSingle()

      const { data: crono, error } = await supabase
        .from('cronograma_rotas')
        .insert({
          rota_id: v.rotaId,
          mes: v.mes,
          datas: v.datas,
          horario: anterior?.horario ?? null,
        })
        .select('id')
        .single()
      if (error) {
        throw /uma_vez_por_mes/.test(error.message)
          ? new Error('Esta rota já foi montada neste mês. Atualize a página.')
          : error
      }
      if (unidades.length) {
        const doAnterior = new Map(
          (anterior?.itens ?? []).map((i) => [`${i.cliente_id}|${i.endereco_id ?? ''}`, i]),
        )
        const { error: e2 } = await supabase.from('cronograma_itens').insert(
          unidades.map((u) => {
            const a = doAnterior.get(`${u.cliente_id}|${u.endereco_id ?? ''}`)
            return {
              cronograma_id: crono.id,
              ...u,
              so_visita: a?.so_visita ?? null,
              horario: a?.horario ?? null,
            }
          }),
        )
        if (e2) {
          await supabase.from('cronograma_rotas').delete().eq('id', crono.id)
          throw e2
        }
      }
      return crono.id
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

/**
 * As rotas são fixas: todo mês têm os mesmos clientes. Ao abrir um mês, cada rota que
 * estava montada no mês anterior e ainda não está neste é montada sozinha, com as
 * mesmas unidades (e as que entraram nas O.S salvas da rota depois), o turno/horário e
 * o "só a Nª visita" — só os dias ficam em branco para o ADM preencher antes de enviar.
 * O "Fora de rota" não é copiado (é de cada mês). Devolve quantas rotas montou.
 */
export async function copiarRotasDoMesAnterior(mes: string, mesAnterior: string) {
  const [{ data: anteriores, error: e1 }, { data: atuais, error: e2 }] = await Promise.all([
    supabase
      .from('cronograma_rotas')
      .select(
        'rota_id, horario, observacoes, itens:cronograma_itens(cliente_id, endereco_id, servicos, ordem, so_visita, horario, observacoes, pede_confirmacao, conferir, inativo_em, inativo_por, inativo_obs)',
      )
      .eq('mes', mesAnterior)
      .not('rota_id', 'is', null),
    supabase.from('cronograma_rotas').select('rota_id').eq('mes', mes),
  ])
  if (e1) throw e1
  if (e2) throw e2
  const ja = new Set((atuais ?? []).map((c) => c.rota_id))
  let montadas = 0
  for (const a of anteriores ?? []) {
    if (!a.rota_id || ja.has(a.rota_id)) continue
    const { data: crono, error } = await supabase
      .from('cronograma_rotas')
      .insert({
        rota_id: a.rota_id,
        mes,
        datas: [],
        horario: a.horario,
        observacoes: a.observacoes,
      })
      .select('id')
      .single()
    // Outra pessoa montou ao mesmo tempo: fica a dela.
    if (error) {
      if (/uma_vez_por_mes|duplicate/.test(error.message)) continue
      throw error
    }
    const itens = [...a.itens].sort((x, y) => x.ordem - y.ordem)
    const chave = (u: { cliente_id: string; endereco_id: string | null }) =>
      `${u.cliente_id}|${u.endereco_id ?? ''}`
    const vistos = new Set(itens.map(chave))
    const novos = (await unidadesAtuaisDaRota(a.rota_id)).filter((u) => !vistos.has(chave(u)))
    const linhas = [
      ...itens.map((i, n) => ({
        cronograma_id: crono.id,
        cliente_id: i.cliente_id,
        endereco_id: i.endereco_id,
        servicos: i.servicos,
        ordem: n,
        datas: null,
        so_visita: i.so_visita,
        horario: i.horario,
        observacoes: i.observacoes,
        pede_confirmacao: i.pede_confirmacao,
        conferir: i.conferir,
        // Inativo temporariamente continua inativo até alguém reativar.
        inativo_em: i.inativo_em,
        inativo_por: i.inativo_por,
        inativo_obs: i.inativo_obs,
      })),
      // Todas as linhas com os mesmos campos: num insert de várias linhas, o campo que
      // falta numa delas vai como vazio (não o padrão) e o "pede_confirmacao" vazio era
      // recusado, desfazendo a rota inteira (Toniolo São Sebastião, jan/2027).
      ...novos.map((u, n) => ({
        cronograma_id: crono.id,
        ...u,
        ordem: itens.length + n,
        datas: null,
        so_visita: null,
        horario: null,
        observacoes: null,
        pede_confirmacao: false,
        conferir: null,
        inativo_em: null,
        inativo_por: null,
        inativo_obs: null,
      })),
    ]
    if (linhas.length) {
      const { error: e3 } = await supabase.from('cronograma_itens').insert(linhas)
      if (e3) {
        await supabase.from('cronograma_rotas').delete().eq('id', crono.id)
        throw e3
      }
    }
    montadas++
  }
  return montadas
}

/** Linhas de uma rota no mês, para conferir com as O.S salvas da rota. */
type LinhaDoMes = {
  id: string
  cliente_id: string
  endereco_id: string | null
  ordem: number
  enviado_em: string | null
  aviso_manual_em: string | null
}

/** Deixa a rota do mês igual às O.S salvas da rota: tira o que saiu, põe o que entrou. */
async function acertarComARota(cronogramaId: string, rotaId: string, itens: LinhaDoMes[]) {
  const unidades = await unidadesAtuaisDaRota(rotaId)
  const { novas, sair } = diferencaDaRota(itens, unidades)
  if (sair.length) {
    const { error } = await supabase.from('cronograma_itens').delete().in('id', sair)
    if (error) throw error
  }
  if (novas.length) {
    const ultimaOrdem = itens.reduce((m, i) => Math.max(m, i.ordem), -1)
    const { error } = await supabase.from('cronograma_itens').insert(
      novas.map((u, n) => ({
        cronograma_id: cronogramaId,
        ...u,
        ordem: ultimaOrdem + 1 + n,
        pede_confirmacao: false,
      })),
    )
    if (error) throw error
  }
  return { entraram: novas.length, sairam: sair.length }
}

/**
 * As rotas do ADM (O.S salvas de cada rota) são as certas: ao abrir um mês (do atual em
 * diante), cada rota montada nele fica igual a elas. Quem saiu da rota sai do mês (se
 * ainda não foi avisado); quem entrou, entra. Dez/2026 tinha vindo da planilha da
 * logística, com clientes a mais, e janeiro copiou dezembro.
 */
export async function acertarRotasDoMes(mes: string) {
  const { data, error } = await supabase
    .from('cronograma_rotas')
    .select(
      'id, rota_id, itens:cronograma_itens(id, cliente_id, endereco_id, ordem, enviado_em, aviso_manual_em)',
    )
    .eq('mes', mes)
    .not('rota_id', 'is', null)
  if (error) throw error
  let entraram = 0
  let sairam = 0
  for (const c of data ?? []) {
    if (!c.rota_id) continue
    const r = await acertarComARota(c.id, c.rota_id, c.itens)
    entraram += r.entraram
    sairam += r.sairam
  }
  return { entraram, sairam }
}

/** Acerta a rota do mês com as O.S salvas da rota (botão "Atualizar com a rota"). */
export function useTrazerNovosDaRota() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (c: Cronograma) => {
      if (!c.rota_id) return { entraram: 0, sairam: 0 }
      return acertarComARota(
        c.id,
        c.rota_id,
        c.itens.map((i) => ({
          id: i.id,
          cliente_id: i.cliente_id,
          endereco_id: i.endereco_id,
          ordem: i.ordem,
          enviado_em: i.enviado_em,
          aviso_manual_em: i.aviso_manual_em,
        })),
      )
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

export function useSalvarCronograma() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...dados }: { id: string } & TablesUpdate<'cronograma_rotas'>) => {
      const { error } = await supabase.from('cronograma_rotas').update(dados).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

/** Apaga o mês da rota (só enquanto nenhum aviso foi enviado; a tela confere). */
export function useApagarCronograma() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cronograma_rotas').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

/**
 * Põe um cliente no "Fora de rota" do mês (serviço de contrato avulso: coifa,
 * reservatório…), criando o "Fora de rota" do mês se ainda não existir.
 */
export function useAdicionarForaDeRota() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      cronogramaId: string | null
      mes: string
      clienteId: string
      enderecoId: string | null
      servico: string
      datas: string[]
      horario: string | null
      observacoes: string | null
      pedeConfirmacao: boolean
    }) => {
      let id = v.cronogramaId
      if (!id) {
        const { data, error } = await supabase
          .from('cronograma_rotas')
          .insert({ rota_id: null, mes: v.mes })
          .select('id')
          .single()
        if (error) {
          if (!/uma_vez_por_mes/.test(error.message)) throw error
          const { data: ja, error: e2 } = await supabase
            .from('cronograma_rotas')
            .select('id')
            .is('rota_id', null)
            .eq('mes', v.mes)
            .single()
          if (e2) throw e2
          id = ja.id
        } else id = data.id
      }
      const { count } = await supabase
        .from('cronograma_itens')
        .select('id', { count: 'exact', head: true })
        .eq('cronograma_id', id)
      const { error } = await supabase.from('cronograma_itens').insert({
        cronograma_id: id,
        cliente_id: v.clienteId,
        endereco_id: v.enderecoId,
        servicos: [v.servico],
        ordem: count ?? 0,
        datas: v.datas,
        horario: v.horario,
        observacoes: v.observacoes,
        pede_confirmacao: v.pedeConfirmacao,
      })
      if (error) {
        throw /unidade_uma_vez/.test(error.message)
          ? new Error('Este cliente (neste endereço) já está no mês. Edite a linha dele.')
          : error
      }
      return id
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

export function useTirarItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cronograma_itens').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

export type CamposItem = Pick<
  TablesUpdate<'cronograma_itens'>,
  | 'datas'
  | 'so_visita'
  | 'incluido'
  | 'horario'
  | 'observacoes'
  | 'servicos'
  | 'pede_confirmacao'
  | 'resposta'
  | 'resposta_obs'
  | 'resposta_em'
  | 'aviso_manual_em'
  | 'aviso_manual_por'
  | 'aviso_manual_obs'
  | 'conferir'
  | 'inativo_em'
  | 'inativo_por'
  | 'inativo_obs'
>

export function useSalvarItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...dados }: { id: string } & CamposItem) => {
      const { error } = await supabase.from('cronograma_itens').update(dados).eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

/**
 * Inativa (ou reativa) temporariamente as unidades de um cliente na rota do mês (ex.:
 * não está pagando e o atendimento foi bloqueado). Inativo não recebe o aviso dos dias
 * e continua inativo nos meses seguintes até reativar.
 */
export function useInativarTemporariamente() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      itemIds: string[]
      inativo: boolean
      por: string | null
      obs: string | null
    }) => {
      const { error } = await supabase
        .from('cronograma_itens')
        .update(
          v.inativo
            ? { inativo_em: new Date().toISOString(), inativo_por: v.por, inativo_obs: v.obs }
            : { inativo_em: null, inativo_por: null, inativo_obs: null },
        )
        .in('id', v.itemIds)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

export type ResultadoEnvio = {
  de: string
  enviados: { cliente: string; para: string[] }[]
  semEmail: string[]
  falhas: { cliente: string; erro: string }[]
}

/**
 * Os e-mails do aviso do cronograma deste cliente (ficam no cadastro dele e valem para
 * os próximos meses e as outras rotas). `null` volta a usar o e-mail principal.
 */
export function useSalvarEmailCronograma() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ clienteId, emails }: { clienteId: string; emails: string | null }) => {
      const { error } = await supabase
        .from('clientes')
        .update({ email_cronograma: emails })
        .eq('id', clienteId)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma'] }),
  })
}

export function useEnviarCronograma() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: { cronogramaId: string; itemIds: string[] }) => {
      const { data, error } = await supabase.functions.invoke('cronograma', {
        body: { acao: 'enviar', ...v },
      })
      if (error) {
        const corpo =
          error instanceof FunctionsHttpError
            ? ((await error.context.json().catch(() => null)) as { erro?: string } | null)
            : null
        throw new Error(corpo?.erro ?? 'Não foi possível falar com o servidor de e-mail.')
      }
      return data as ResultadoEnvio
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['cronograma'] })
      queryClient.invalidateQueries({ queryKey: ['emails-enviados'] })
    },
  })
}

// -----------------------------------------------------------------------------
// Lembretes internos (só para o escritório; nunca vão no e-mail ao cliente)
// -----------------------------------------------------------------------------

/** Todos os lembretes (são poucos): gerais, por rota e por cliente. */
export function useLembretes() {
  return useQuery({
    queryKey: ['cronograma', 'lembretes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cronograma_lembretes')
        .select('id, rota_id, cliente_id, texto, ordem, criado_em')
        .order('ordem')
        .order('criado_em')
      if (error) throw error
      return data
    },
  })
}

export type Lembrete = NonNullable<ReturnType<typeof useLembretes>['data']>[number]

export function useSalvarLembrete() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      id?: string
      rota_id?: string | null
      cliente_id?: string | null
      texto: string
    }) => {
      const texto = v.texto.trim().slice(0, 2000)
      const { error } = v.id
        ? await supabase.from('cronograma_lembretes').update({ texto }).eq('id', v.id)
        : await supabase.from('cronograma_lembretes').insert({
            rota_id: v.rota_id ?? null,
            cliente_id: v.cliente_id ?? null,
            texto,
          })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma', 'lembretes'] }),
  })
}

export function useApagarLembrete() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cronograma_lembretes').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cronograma', 'lembretes'] }),
  })
}
