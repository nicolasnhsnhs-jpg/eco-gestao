import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext } from 'react'

import { usePerfil } from '@/features/auth/useAuth'
import { hojeISO } from '@/lib/datas'
import type { Tables, TablesInsert } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import { descritorDoRosto } from './rosto'
import type { Foto } from './Camera'
import type { EscalaDia } from './regras'

/*
 * Controle de ponto. A batida só entra pela função ponto_bater (o banco confere o lugar
 * e grava a hora do servidor). Batidas não mudam; correção é um ajuste à parte.
 */

export type Marcacao = Tables<'ponto_marcacoes'>
export type Ajuste = Tables<'ponto_ajustes'>
export type FuncionarioPonto = Tables<'ponto_funcionarios'>
export type LocalPonto = Tables<'ponto_locais'>
export type Liberacao = Tables<'ponto_liberacoes'>
export type PessoaPonto = { id: string; nome: string; papel: string; ativo: boolean }

const CHAVE = ['ponto'] as const

/**
 * Conexão usada pelas telas de cadastro (funcionários e rosto). Normalmente a do
 * sistema; no celular fixo, a do gestor que digitou a senha para liberar o cadastro.
 */
export const ConexaoPonto = createContext(supabase)
const useConexao = () => useContext(ConexaoPonto)

// ---------------------------------------------------------------------------
// Ponto valendo ou não (a gestão ativa quando começar a valer)
// ---------------------------------------------------------------------------
export function usePontoAtivo() {
  return useQuery({
    queryKey: [...CHAVE, 'ativo'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ponto_ativo')
      if (error) throw error
      return !!data
    },
  })
}

export function useDefinirPontoAtivo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ativo: boolean) => {
      const { error } = await supabase.rpc('ponto_definir_ativo', { p_ativo: ativo })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [...CHAVE, 'ativo'] }),
  })
}

// ---------------------------------------------------------------------------
// Localização
// ---------------------------------------------------------------------------
export type Posicao = { latitude: number; longitude: number; precisao: number }

export function pegarPosicao(): Promise<Posicao | null> {
  return new Promise((ok) => {
    if (!navigator.geolocation) return ok(null)
    navigator.geolocation.getCurrentPosition(
      (p) =>
        ok({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          precisao: Math.round(p.coords.accuracy),
        }),
      () => ok(null),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  })
}

// ---------------------------------------------------------------------------
// Eu
// ---------------------------------------------------------------------------
export type MeuPonto = {
  cadastro: FuncionarioPonto | null
  aparelho: boolean
  rosto: { cadastrado_em: string; foto_path: string | null } | null
  liberadoFora: boolean
}

/**
 * Esta conta é a de um celular fixo do ponto? Então o sistema mostra só a tela do
 * ponto, sem o menu (a conta é "operador" só por ser o perfil que menos vê).
 */
export function useSouCelularPonto() {
  const perfil = usePerfil()
  return useQuery({
    queryKey: [...CHAVE, 'sou-celular', perfil.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ponto_aparelhos')
        .select('perfil_id')
        .eq('perfil_id', perfil.id)
        .maybeSingle()
      if (error) throw error
      return !!data
    },
    staleTime: Infinity,
  })
}

export function useMeuPonto() {
  const perfil = usePerfil()
  return useQuery({
    queryKey: [...CHAVE, 'eu', perfil.id],
    queryFn: async (): Promise<MeuPonto> => {
      const [cad, ap, rosto, fora] = await Promise.all([
        supabase.from('ponto_funcionarios').select('*').eq('perfil_id', perfil.id).maybeSingle(),
        supabase
          .from('ponto_aparelhos')
          .select('perfil_id')
          .eq('perfil_id', perfil.id)
          .maybeSingle(),
        supabase.rpc('ponto_rostos_situacao'),
        supabase.rpc('ponto_em_viagem_hoje'),
      ])
      if (cad.error) throw cad.error
      if (ap.error) throw ap.error
      if (rosto.error) throw rosto.error
      const meu = rosto.data?.find((r) => r.perfil_id === perfil.id)
      return {
        cadastro: cad.data,
        aparelho: !!ap.data,
        rosto: meu ? { cadastrado_em: meu.cadastrado_em, foto_path: meu.foto_path } : null,
        liberadoFora: !!fora.data,
      }
    },
  })
}

export type DiaDoPonto = {
  /** Quantas batidas no dia do ponto. */
  quantas: number
  /** Última batida (null = nenhuma). */
  momento: string | null
  /** O dia do ponto agora: hoje, ou ontem (turno da noite / volta à noite em aberto). */
  data: string
}

async function buscarDiaDoPonto(perfilId: string | null): Promise<DiaDoPonto> {
  const { data, error } = await supabase.rpc('ponto_ultima_hoje', {
    p_perfil: perfilId ?? undefined,
  })
  if (error) throw error
  const u = data?.[0]
  return { quantas: u?.quantas ?? 0, momento: u?.momento ?? null, data: u?.data ?? hojeISO() }
}

/** Quantas batidas a pessoa já tem no dia do ponto, a última e qual é o dia (para o botão). */
export function useDiaDoPonto(perfilId: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'quantas', perfilId ?? 'eu'],
    enabled: perfilId !== '',
    queryFn: () => buscarDiaDoPonto(perfilId),
  })
}

/** Última batida do dia do ponto (só a hora e quantas), para avisar "você já bateu". */
export async function ultimaBatidaHoje(
  perfilId: string | null,
): Promise<{ momento: string; quantas: number; data: string } | null> {
  const u = await buscarDiaDoPonto(perfilId)
  return u.momento ? { momento: u.momento, quantas: u.quantas, data: u.data } : null
}

// ---------------------------------------------------------------------------
// Batidas, ajustes e feriados de um período (gestão)
// ---------------------------------------------------------------------------
export function useBatidas(perfilId: string | null, inicio: string, fim: string) {
  return useQuery({
    queryKey: [...CHAVE, 'batidas', perfilId ?? 'todos', inicio, fim],
    queryFn: async () => {
      let q = supabase
        .from('ponto_marcacoes')
        .select('*')
        .gte('data', inicio)
        .lte('data', fim)
        .order('momento')
      if (perfilId) q = q.eq('perfil_id', perfilId)
      const { data, error } = await q
      if (error) throw error
      return data
    },
  })
}

export function useAjustes(perfilId: string | null, inicio: string, fim: string) {
  return useQuery({
    queryKey: [...CHAVE, 'ajustes', perfilId ?? 'todos', inicio, fim],
    queryFn: async () => {
      let q = supabase
        .from('ponto_ajustes')
        .select('*')
        .gte('data', inicio)
        .lte('data', fim)
        .order('solicitado_em')
      if (perfilId) q = q.eq('perfil_id', perfilId)
      const { data, error } = await q
      if (error) throw error
      return data
    },
  })
}

export function useAjustesPendentes(ativo: boolean) {
  return useQuery({
    queryKey: [...CHAVE, 'ajustes', 'pendentes'],
    enabled: ativo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ponto_ajustes')
        .select('*')
        .eq('status', 'pendente')
        .order('solicitado_em')
      if (error) throw error
      return data
    },
  })
}

/**
 * Feriados do período: os nacionais (calculados pelo banco) mais os cadastrados à mão
 * (estaduais, municipais). Carnaval e Corpus Christi ficam de fora: são ponto
 * facultativo, não feriado para o trabalhador.
 */
export function useFeriados(inicio: string, fim: string) {
  return useQuery({
    queryKey: ['feriados', 'ponto', inicio, fim],
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const anos = [...new Set([Number(inicio.slice(0, 4)), Number(fim.slice(0, 4))])]
      const [cadastrados, ...nacionais] = await Promise.all([
        supabase.from('feriados').select('data, descricao').gte('data', inicio).lte('data', fim),
        ...anos.map((ano) => supabase.rpc('feriados_nacionais', { ano })),
      ])
      if (cadastrados.error) throw cadastrados.error
      const mapa = new Map<string, string>()
      for (const n of nacionais) {
        if (n.error) throw n.error
        for (const f of n.data ?? []) {
          if (f.data >= inicio && f.data <= fim && !f.descricao.includes('bancos fechados')) {
            mapa.set(f.data, f.descricao)
          }
        }
      }
      for (const f of cadastrados.data) mapa.set(f.data, f.descricao)
      return mapa
    },
  })
}

/** Link temporário para ver uma selfie (bucket privado). */
export function useUrlFoto(caminho: string | null | undefined) {
  return useQuery({
    queryKey: [...CHAVE, 'foto', caminho],
    enabled: !!caminho,
    staleTime: 50 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('ponto').createSignedUrl(caminho!, 3600)
      if (error) throw error
      return data.signedUrl
    },
  })
}

// ---------------------------------------------------------------------------
// Bater o ponto
// ---------------------------------------------------------------------------
async function enviarFoto(
  perfilId: string,
  foto: Foto,
  prefixo: string,
  conexao: typeof supabase = supabase,
): Promise<string> {
  const caminho = `${perfilId}/${prefixo}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.jpg`
  const { error } = await conexao.storage
    .from('ponto')
    .upload(caminho, foto.blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return caminho
}

export function useBater() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      foto: Foto
      /** Quem bate (celular da empresa); vazio = eu. */
      perfilId: string
      paraOutro: boolean
      /** Descritor já calculado (celular da empresa identifica antes). */
      descritor?: number[] | null
    }) => {
      const [posicao, descritor] = await Promise.all([
        pegarPosicao(),
        v.descritor !== undefined ? Promise.resolve(v.descritor) : descritorDoRosto(v.foto.canvas),
      ])
      const selfie = await enviarFoto(v.perfilId, v.foto, 'batida')
      const { data, error } = await supabase.rpc('ponto_bater', {
        p_latitude: posicao?.latitude ?? (null as unknown as number),
        p_longitude: posicao?.longitude ?? (null as unknown as number),
        p_precisao: posicao?.precisao ?? (null as unknown as number),
        p_selfie: selfie,
        p_descritor: descritor ?? undefined,
        p_perfil: v.paraOutro ? v.perfilId : undefined,
      })
      if (error) throw error
      return data as Marcacao
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

/** Celular da empresa: quem é a pessoa da foto. */
export async function identificar(descritor: number[]) {
  const { data, error } = await supabase.rpc('ponto_identificar', { p_descritor: descritor })
  if (error) throw error
  return data
}

export function usePessoasDoPonto(ativo: boolean) {
  return useQuery({
    queryKey: [...CHAVE, 'pessoas'],
    enabled: ativo,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ponto_pessoas')
      if (error) throw error
      return data
    },
  })
}

export function useCadastrarRosto() {
  const qc = useQueryClient()
  const conexao = useConexao()
  return useMutation({
    mutationFn: async (v: { perfilId: string; foto: Foto }) => {
      // Reconhece e envia a foto ao mesmo tempo (mais rápido no celular).
      const [descritor, caminho] = await Promise.all([
        descritorDoRosto(v.foto.canvas),
        enviarFoto(v.perfilId, v.foto, 'cadastro', conexao),
      ])
      if (!descritor) {
        throw new Error('Não achei um rosto na foto. Tire de novo, de frente e com boa luz.')
      }
      const { error } = await conexao.rpc('ponto_cadastrar_rosto', {
        p_perfil: v.perfilId,
        p_descritor: descritor,
        p_foto: caminho,
      })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

// ---------------------------------------------------------------------------
// Cadastro no celular fixo (sem login da gestão: o banco só deixa cadastrar quem
// ainda não tem rosto, com um dos horários padrão)
// ---------------------------------------------------------------------------
export function usePendentesNoAparelho() {
  return useQuery({
    queryKey: [...CHAVE, 'aparelho-pendentes'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ponto_aparelho_pendentes')
      if (error) throw error
      return data
    },
  })
}

export function useCadastrarNoAparelho() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { perfilId: string; foto: Foto }) => {
      const [descritor, caminho] = await Promise.all([
        descritorDoRosto(v.foto.canvas),
        enviarFoto(v.perfilId, v.foto, 'cadastro'),
      ])
      if (!descritor) {
        throw new Error('Não achei um rosto na foto. Tire de novo, de frente e com boa luz.')
      }
      const { error } = await supabase.rpc('ponto_aparelho_cadastrar', {
        p_perfil: v.perfilId,
        p_modelo: 'padrao',
        p_descritor: descritor,
        p_foto: caminho,
      })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useApagarRosto() {
  const qc = useQueryClient()
  const conexao = useConexao()
  return useMutation({
    mutationFn: async (perfilId: string) => {
      const { error } = await conexao.rpc('ponto_apagar_rosto', { p_perfil: perfilId })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

// ---------------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------------
export function usePedirAjuste() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: TablesInsert<'ponto_ajustes'>) => {
      const { error } = await supabase.from('ponto_ajustes').insert(v)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

/**
 * Ajuste de uma batida que já aparece no dia (a gestão clica no horário):
 *   - batida original: desconsidera e, se for trocar, inclui o horário novo (um insert só);
 *   - batida incluída por ajuste: o ajuste antigo é desfeito (fica "recusado", com o
 *     registro) e, se for trocar, entra um novo com o horário certo.
 * `novaHora` null = só tirar a batida (ex.: bateu ou lançou duas vezes).
 */
export function useAjustarBatida() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      perfilId: string
      data: string
      batida: { id: string; original: boolean }
      novaHora: string | null
      motivo: string
    }) => {
      const incluir: TablesInsert<'ponto_ajustes'> | null = v.novaHora
        ? {
            perfil_id: v.perfilId,
            data: v.data,
            tipo: 'incluir',
            hora: v.novaHora,
            motivo: v.motivo,
            status: 'aprovado',
          }
        : null
      if (v.batida.original) {
        const linhas: TablesInsert<'ponto_ajustes'>[] = [
          {
            perfil_id: v.perfilId,
            data: v.data,
            tipo: 'desconsiderar',
            marcacao_id: v.batida.id,
            motivo: v.motivo,
            status: 'aprovado',
          },
        ]
        if (incluir) linhas.push(incluir)
        const { error } = await supabase.from('ponto_ajustes').insert(linhas)
        if (error) throw error
        return
      }
      // Incluída por ajuste: primeiro entra a nova (se houver), depois sai a antiga.
      if (incluir) {
        const { error } = await supabase.from('ponto_ajustes').insert(incluir)
        if (error) throw error
      }
      const { error } = await supabase
        .from('ponto_ajustes')
        .update({
          status: 'recusado',
          resposta: (v.novaHora ? `Trocada por ${v.novaHora}: ` : 'Tirada: ') + v.motivo,
        })
        .eq('id', v.batida.id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useDecidirAjuste() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; status: 'aprovado' | 'recusado'; resposta?: string }) => {
      const { error } = await supabase
        .from('ponto_ajustes')
        .update({ status: v.status, resposta: v.resposta ?? '' })
        .eq('id', v.id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

// ---------------------------------------------------------------------------
// Gestão (só o Administrador)
// ---------------------------------------------------------------------------
export function usePessoasAtivas() {
  const conexao = useConexao()
  return useQuery({
    queryKey: [...CHAVE, 'perfis'],
    queryFn: async () => {
      const { data, error } = await conexao
        .from('perfis')
        .select('id, nome, papel, ativo')
        .order('nome')
      if (error) throw error
      return data as PessoaPonto[]
    },
  })
}

export function useFuncionariosPonto() {
  const conexao = useConexao()
  return useQuery({
    queryKey: [...CHAVE, 'funcionarios'],
    queryFn: async () => {
      const [f, r] = await Promise.all([
        conexao.from('ponto_funcionarios').select('*'),
        conexao.rpc('ponto_rostos_situacao'),
      ])
      if (f.error) throw f.error
      if (r.error) throw r.error
      const rostos = new Map(r.data.map((x) => [x.perfil_id, x]))
      return f.data.map((x) => ({ ...x, rosto: rostos.get(x.perfil_id) ?? null }))
    },
  })
}

export function useSalvarFuncionario() {
  const qc = useQueryClient()
  const conexao = useConexao()
  return useMutation({
    mutationFn: async (v: TablesInsert<'ponto_funcionarios'>) => {
      const { error } = await conexao.from('ponto_funcionarios').upsert(v)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useLocais() {
  return useQuery({
    queryKey: [...CHAVE, 'locais'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ponto_locais').select('*').order('nome')
      if (error) throw error
      return data
    },
  })
}

export function useSalvarLocal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: TablesInsert<'ponto_locais'>) => {
      const { error } = await supabase.from('ponto_locais').upsert(v)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useApagarLocal() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ponto_locais').delete().eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useAparelhos() {
  const conexao = useConexao()
  return useQuery({
    queryKey: [...CHAVE, 'aparelhos'],
    queryFn: async () => {
      const { data, error } = await conexao.from('ponto_aparelhos').select('*')
      if (error) throw error
      return data
    },
  })
}

/** Cria o login do celular fixo (função "usuarios") e já marca como celular da empresa. */
export function useCriarCelularPonto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { nome: string; login: string; senha: string }) => {
      const { data, error } = await supabase.functions.invoke('usuarios', {
        body: { acao: 'criarCelularPonto', ...v },
      })
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const d = (await error.context.json().catch(() => null)) as { erro?: string } | null
          throw new Error(d?.erro ?? 'Não foi possível criar o usuário do celular.')
        }
        throw error
      }
      return data as { login: string }
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: CHAVE })
      void qc.invalidateQueries({ queryKey: ['usuarios'] })
    },
  })
}

export function useMudarAparelho() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { perfilId: string; ligar: boolean }) => {
      const { error } = v.ligar
        ? await supabase.from('ponto_aparelhos').insert({ perfil_id: v.perfilId })
        : await supabase.from('ponto_aparelhos').delete().eq('perfil_id', v.perfilId)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useLiberacoes() {
  return useQuery({
    queryKey: [...CHAVE, 'liberacoes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ponto_liberacoes')
        .select('*')
        .order('inicio', { ascending: false })
        .limit(100)
      if (error) throw error
      return data
    },
  })
}

export function useSalvarLiberacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: TablesInsert<'ponto_liberacoes'>) => {
      const { error } = await supabase.from('ponto_liberacoes').insert(v)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useApagarLiberacao() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('ponto_liberacoes').delete().eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

// ---------------------------------------------------------------------------
// Conferência do dia (gestão)
// ---------------------------------------------------------------------------
export function useConferencias(inicio: string, fim: string) {
  return useQuery({
    queryKey: [...CHAVE, 'conferencias', inicio, fim],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ponto_conferencias')
        .select('*')
        .gte('data', inicio)
        .lte('data', fim)
      if (error) throw error
      return data
    },
  })
}

export function useConferir() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: {
      perfilId: string
      data: string
      conferido: boolean
      observacao?: string
    }) => {
      const { error } = v.conferido
        ? await supabase.from('ponto_conferencias').upsert({
            perfil_id: v.perfilId,
            data: v.data,
            observacao: v.observacao ?? '',
          })
        : await supabase
            .from('ponto_conferencias')
            .delete()
            .eq('perfil_id', v.perfilId)
            .eq('data', v.data)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

// ---------------------------------------------------------------------------
// Extra do almoço (quem não almoçou para seguir viagem anota a extra e o motivo)
// ---------------------------------------------------------------------------
export type ExtraAlmoco = Tables<'ponto_extras_almoco'>

/** Anotações de um período: de uma pessoa ou de todos (gestão). */
export function useExtrasAlmoco(perfilId: string | null, inicio: string, fim: string) {
  return useQuery({
    queryKey: [...CHAVE, 'extras-almoco', perfilId ?? 'todos', inicio, fim],
    queryFn: async () => {
      let q = supabase
        .from('ponto_extras_almoco')
        .select('*')
        .gte('data', inicio)
        .lte('data', fim)
        .order('data', { ascending: false })
        .order('criado_em', { ascending: false })
      if (perfilId) q = q.eq('perfil_id', perfilId)
      const { data, error } = await q
      if (error) throw error
      return data
    },
  })
}

export function useAnotarExtraAlmoco() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { perfil_id: string; data: string; minutos: number; motivo: string }) => {
      const { error } = await supabase.from('ponto_extras_almoco').insert(v)
      if (error) {
        if (error.code === '23505') {
          throw new Error('Já existe uma extra do almoço anotada neste dia.')
        }
        throw error
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

export function useDecidirExtraAlmoco() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; status: 'lancada' | 'recusada'; resposta?: string }) => {
      const { error } = await supabase
        .from('ponto_extras_almoco')
        .update({ status: v.status, resposta: v.resposta ?? '' })
        .eq('id', v.id)
      if (error) {
        if (error.code === '23505') {
          throw new Error('Já há outra extra do almoço valendo neste dia para esta pessoa.')
        }
        throw error
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  })
}

// ---------------------------------------------------------------------------
// Escala da agenda do dia (o horário de cada técnico vem dela quando existe)
// ---------------------------------------------------------------------------
/** perfil → (data → escala). Sem perfil = de todos (gestão). */
export type EscalasPonto = Map<string, Map<string, EscalaDia>>

export function useEscalasPonto(
  perfilId: string | null,
  inicio: string,
  fim: string,
  ativo = true,
) {
  return useQuery({
    queryKey: [...CHAVE, 'escalas', perfilId ?? 'todos', inicio, fim],
    enabled: ativo,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<EscalasPonto> => {
      const { data, error } = await supabase.rpc('ponto_escalas', {
        p_inicio: inicio,
        p_fim: fim,
        p_perfil: perfilId ?? undefined,
      })
      if (error) throw error
      const mapa: EscalasPonto = new Map()
      for (const e of data ?? []) {
        if (e.inicio_min == null || e.fim_min == null) continue
        if (!mapa.has(e.perfil_id)) mapa.set(e.perfil_id, new Map())
        mapa.get(e.perfil_id)!.set(e.data, { inicio: e.inicio_min, fim: e.fim_min })
      }
      return mapa
    },
  })
}
