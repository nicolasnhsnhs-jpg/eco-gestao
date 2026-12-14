import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Json, Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import { enfileirar } from './offline/fila'

import { ordenarPontos, type EscopoPragas } from './tipos/pragas'

/*
 * Dados do controle de pragas. Pontos do modelo: só o escritório. Pontos, produtos
 * e insetos da OS: quem vê a OS vê; o operador anota enquanto ela está aberta.
 */

export type PontoControle = Tables<'pontos_controle'>
export type PontoOs = Tables<'os_pontos'>
export type ProdutoOs = Tables<'os_produtos'>
export type InsetoOs = Tables<'os_insetos'>

// -----------------------------------------------------------------------------
// Escritório: pontos do modelo e escopo
// -----------------------------------------------------------------------------

export function usePontosModelo(modeloId: string | null) {
  return useQuery({
    queryKey: ['os', 'pontos-modelo', modeloId],
    enabled: !!modeloId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pontos_controle')
        .select('*')
        .eq('modelo_id', modeloId!)
        .order('numero')
      if (error) throw error
      return ordenarPontos(data)
    },
  })
}

/**
 * Última limpeza de cada ponto do local pelas O.S concluídas (reservatório,
 * bebedouro, ar, coleta de água, coifa): o escritório vê sem precisar digitar.
 */
export function useUltimasLimpezasModelo(modeloId: string | null) {
  return useQuery({
    queryKey: ['os', 'ultimas-limpezas', modeloId],
    enabled: !!modeloId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ultimas_limpezas_modelo', { modelo: modeloId! })
      if (error) throw error
      return new Map(data.map((l) => [l.ponto_id, l]))
    },
  })
}

function useAtualizarTudo() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['os'] })
}

/**
 * Onde o escritório monta o escopo: sempre no modelo do local (vale para todas as
 * visitas) e, quando a tela é de uma OS, também nela.
 */
export type AlvoEscopo = {
  modeloId: string
  escopo: Json
  /** A OS aberta na tela (sem ela, só o modelo muda). */
  osId?: string
  /** A OS ainda não começou: a cópia dela acompanha o modelo. */
  antesDeComecar: boolean
  /** A OS está em execução: só os pontos novos entram nela (o técnico recebe com sinal). */
  emExecucao?: boolean
}

/**
 * Grava pontos do modelo e atualiza a OS: antes de começar, a cópia acompanha tudo;
 * em execução, só ganha os pontos novos.
 */
export function useSalvarPontos(osId: string | undefined, podeAtualizarOs: boolean) {
  const atualizar = useAtualizarTudo()
  return useMutation({
    mutationFn: async (acao: {
      novos?: TablesInsert<'pontos_controle'>[]
      /** Um ponto ou vários de uma vez (ex.: renomear a área de 1-10). */
      alterar?: { id: string | string[]; dados: TablesUpdate<'pontos_controle'> }
    }) => {
      if (acao.novos?.length) {
        const { error } = await supabase.from('pontos_controle').insert(acao.novos)
        if (error) {
          throw /um_numero_por_tipo/.test(error.message)
            ? new Error('Algum desses números já existe neste local. Use outros números.')
            : error
        }
      }
      if (acao.alterar) {
        const ids = ([] as string[]).concat(acao.alterar.id)
        const { error } = await supabase
          .from('pontos_controle')
          .update(acao.alterar.dados)
          .in('id', ids)
        if (error) throw error
      }
      if (osId && podeAtualizarOs) {
        const { error } = await supabase.rpc('atualizar_pontos_os', { os: osId })
        if (error) throw error
      }
    },
    onSuccess: atualizar,
  })
}

/**
 * Escritório renomeia um ponto de coleta (água/poço). Com a OS na tela, muda nela também
 * (vale mesmo concluída: o certificado sai com o nome novo); sem OS, só na O.S salva.
 */
export function useRenomearPontoColeta(osId: string | undefined) {
  const atualizar = useAtualizarTudo()
  return useMutation({
    mutationFn: async ({ ponto, area }: { ponto: string; area: string }) => {
      if (osId) {
        const { error } = await supabase.rpc('coleta_renomear_ponto', { os: osId, ponto, area })
        if (error) throw error
        return
      }
      const { error } = await supabase.from('pontos_controle').update({ area }).eq('id', ponto)
      if (error) throw error
    },
    onSuccess: atualizar,
  })
}

/** Grava o escopo na OS (se houver) e no modelo (vale para as próximas visitas). */
export function useSalvarEscopo(osId: string | undefined, modeloId: string | null) {
  const atualizar = useAtualizarTudo()
  return useMutation({
    mutationFn: async (escopo: EscopoPragas | Json) => {
      const valor = escopo as Json
      if (osId) {
        const { error } = await supabase
          .from('ordens_servico')
          .update({ escopo: valor })
          .eq('id', osId)
        if (error) throw error
      }
      if (modeloId) {
        const r = await supabase.from('os_modelos').update({ escopo: valor }).eq('id', modeloId)
        if (r.error) throw r.error
      }
    },
    onSuccess: atualizar,
  })
}

// -----------------------------------------------------------------------------
// OS de implantação: o técnico cadastra os pontos da O.S salva em campo
// -----------------------------------------------------------------------------

export type PontoImplantacao = {
  tipo: 'porta_isca' | 'armadilha_luminosa' | 'feromonio' | 'armadilha_moscas'
  numero: number
  area: string
  forma_iscagem?: string | null
  tipo_isca?: string | null
  modelo_armadilha?: string | null
}

/** Precisa de sinal: grava direto na O.S salva e na OS (não entra na fila offline). */
export function useImplantacao(osId: string) {
  const atualizar = useAtualizarTudo()
  const adicionar = useMutation({
    mutationFn: async (pontos: PontoImplantacao[]) => {
      const { error } = await supabase.rpc('implantacao_adicionar_pontos', {
        os: osId,
        pontos: pontos as unknown as Json,
      })
      if (error) {
        throw /numero_por_area|duplicate key/.test(error.message)
          ? new Error('Algum desses números já existe nesta área. Use outros números.')
          : error
      }
    },
    onSuccess: atualizar,
  })
  const remover = useMutation({
    mutationFn: async (pontoId: string) => {
      const { error } = await supabase.rpc('implantacao_remover_ponto', {
        os: osId,
        ponto: pontoId,
      })
      if (error) throw error
    },
    onSuccess: atualizar,
  })
  return { adicionar, remover }
}

// -----------------------------------------------------------------------------
// Análise de água: o técnico nomeia os pontos de coleta em campo
// -----------------------------------------------------------------------------

/** Precisa de sinal: grava direto na O.S salva e na OS (não entra na fila offline). */
export function usePontosColeta(osId: string) {
  const atualizar = useAtualizarTudo()
  const repetido = (error: { message: string }) =>
    /duplicate key|numero_por_area/.test(error.message)
      ? new Error('Já tem um ponto com esse nome nesta coleta.')
      : error
  const adicionar = useMutation({
    mutationFn: async (area: string) => {
      const { error } = await supabase.rpc('coleta_adicionar_ponto', { os: osId, area })
      if (error) throw repetido(error)
    },
    onSuccess: atualizar,
  })
  const renomear = useMutation({
    mutationFn: async ({ ponto, area }: { ponto: string; area: string }) => {
      const { error } = await supabase.rpc('coleta_renomear_ponto', { os: osId, ponto, area })
      if (error) throw repetido(error)
    },
    onSuccess: atualizar,
  })
  const remover = useMutation({
    mutationFn: async (ponto: string) => {
      const { error } = await supabase.rpc('coleta_remover_ponto', { os: osId, ponto })
      if (error) throw error
    },
    onSuccess: atualizar,
  })
  return { adicionar, renomear, remover }
}

// -----------------------------------------------------------------------------
// OS: pontos, produtos e insetos
// -----------------------------------------------------------------------------

export const consultaPontosOs = (osId: string) =>
  queryOptions({
    queryKey: ['os', osId, 'pontos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('os_pontos').select('*').eq('os_id', osId)
      if (error) throw error
      return ordenarPontos(data)
    },
  })

export function usePontosOs(osId: string) {
  return useQuery(consultaPontosOs(osId))
}

type CamposPonto = Pick<
  TablesUpdate<'os_pontos'>,
  | 'situacao'
  | 'refil'
  | 'situacao_armadilha'
  | 'lampadas_trocadas'
  | 'higiene'
  | 'capturas'
  | 'observacao'
  | 'sujidade'
  | 'foto_antes'
  | 'limpo'
  | 'filtro_trocado'
  | 'coletado'
  | 'hora_coleta'
  | 'limpeza_serpentina'
  | 'limpeza_gabinete'
  | 'limpeza_dreno'
  | 'foto_etiqueta'
  | 'fotos_limpeza'
  | 'nivel'
  | 'nao_realizado'
  | 'medicao_poco'
  | 'quantidade_telas'
>

/**
 * Grava a mesma alteração em vários pontos de uma vez (ex.: "estes 5 são MC").
 * Funciona sem internet: a tela muda na hora e o envio vai pela fila.
 */
export function useAnotarPontos(osId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: async ({ ids, campos }: { ids: string[]; campos: CamposPonto }) => {
      if (ids.length === 0) return
      const alvo = new Set(ids)
      queryClient.setQueryData<PontoOs[]>(['os', osId, 'pontos'], (atual) =>
        atual?.map((p) => (alvo.has(p.id) ? { ...p, ...campos } : p)),
      )
      await enfileirar({ tipo: 'pontos', osId, ids, campos })
    },
  })
}

export const consultaProdutos = (osId: string) =>
  queryOptions({
    queryKey: ['os', osId, 'os_produtos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('os_produtos')
        .select('*')
        .eq('os_id', osId)
        .order('criado_em')
      if (error) throw error
      return data
    },
  })

export function useProdutos(osId: string) {
  return useQuery(consultaProdutos(osId))
}

/** Produtos em uso do catálogo (o mesmo dos certificados), para o técnico escolher. */
export const consultaCatalogoProdutos = () =>
  queryOptions({
    // Começa com 'os' para ficar guardado no celular (uso sem sinal).
    queryKey: ['os', 'catalogo-produtos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('produtos_certificado')
        .select('id, nome_comercial, principio_ativo, uso')
        .eq('ativo', true)
        .order('nome_comercial', { nullsFirst: false })
        .order('principio_ativo')
      if (error) throw error
      return data
    },
  })

export function useCatalogoProdutos() {
  return useQuery(consultaCatalogoProdutos())
}

/** mL em texto: "150 mL"; de 1.000 mL para cima, em litros ("1,5 L"). */
export const textoMl = (ml: number) =>
  ml >= 1000 ? `${(ml / 1000).toLocaleString('pt-BR')} L` : `${ml.toLocaleString('pt-BR')} mL`

/** "FENDONA (Alfa-Cipermetrina)" ou só o princípio ativo. */
export const nomeDoProduto = (p: { nome_comercial: string | null; principio_ativo: string }) =>
  p.nome_comercial ? `${p.nome_comercial} (${p.principio_ativo})` : p.principio_ativo

export function useGravarProduto(osId: string) {
  const queryClient = useQueryClient()
  const chave = ['os', osId, 'os_produtos']
  return useMutation({
    networkMode: 'always',
    mutationFn: async (acao: { adicionar: TablesInsert<'os_produtos'> } | { remover: string }) => {
      if ('adicionar' in acao) {
        // O id nasce no celular: dá para remover um item que ainda não foi enviado.
        const linha = { ...acao.adicionar, id: acao.adicionar.id ?? crypto.randomUUID() }
        queryClient.setQueryData<ProdutoOs[]>(chave, (atual) => [
          ...(atual ?? []),
          {
            criado_em: new Date().toISOString(),
            criado_por: null,
            atualizado_em: new Date().toISOString(),
            atualizado_por: null,
            ...linha,
          } as ProdutoOs,
        ])
        await enfileirar({ tipo: 'produto+', osId, linha })
      } else {
        queryClient.setQueryData<ProdutoOs[]>(chave, (atual) =>
          atual?.filter((i) => i.id !== acao.remover),
        )
        await enfileirar({ tipo: 'produto-', osId, id: acao.remover })
      }
    },
  })
}

export const consultaInsetos = (osId: string) =>
  queryOptions({
    queryKey: ['os', osId, 'os_insetos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('os_insetos')
        .select('*')
        .eq('os_id', osId)
        .order('criado_em')
      if (error) throw error
      return data
    },
  })

export function useInsetos(osId: string) {
  return useQuery(consultaInsetos(osId))
}

export function useGravarInseto(osId: string) {
  const queryClient = useQueryClient()
  const chave = ['os', osId, 'os_insetos']
  return useMutation({
    networkMode: 'always',
    mutationFn: async (acao: { adicionar: TablesInsert<'os_insetos'> } | { remover: string }) => {
      if ('adicionar' in acao) {
        // O id nasce no celular: dá para remover um item que ainda não foi enviado.
        const linha = { ...acao.adicionar, id: acao.adicionar.id ?? crypto.randomUUID() }
        queryClient.setQueryData<InsetoOs[]>(chave, (atual) => [
          ...(atual ?? []),
          {
            criado_em: new Date().toISOString(),
            criado_por: null,
            atualizado_em: new Date().toISOString(),
            atualizado_por: null,
            ...linha,
          } as InsetoOs,
        ])
        await enfileirar({ tipo: 'inseto+', osId, linha })
      } else {
        queryClient.setQueryData<InsetoOs[]>(chave, (atual) =>
          atual?.filter((i) => i.id !== acao.remover),
        )
        await enfileirar({ tipo: 'inseto-', osId, id: acao.remover })
      }
    },
  })
}
