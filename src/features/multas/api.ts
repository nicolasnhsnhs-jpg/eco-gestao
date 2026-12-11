import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Tables } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'

import { multaPaga } from '../../../supabase/functions/_shared/multasDetran'

export { multaPaga }

/*
 * Multas dos veículos (aba Multas, só o RS por enquanto; Administrador e ADM principal).
 * A função "multas" consulta o Detran-RS pela Infosimples e grava em public.multas;
 * a tela lê, anota a indicação do condutor e cadastra o Renavam de cada veículo.
 */

export type Multa = Tables<'multas'> & {
  veiculo: { placa: string; sigla: string | null; descricao: string } | null
}

export type VeiculoMultas = {
  id: string
  placa: string
  sigla: string | null
  descricao: string
  ativo: boolean
  renavam: string | null
  consultado_em: string | null
  erro: string | null
}

export type ResultadoConsulta = {
  veiculoId: string
  placa: string
  ok: boolean
  mensagem: string
  encontradas: number
  novas: number
}

const CHAVE = ['multas'] as const

/** Todas as multas, das mais recentes para as mais antigas. */
export function useMultas() {
  return useQuery({
    queryKey: [...CHAVE, 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('multas')
        .select('*, veiculo:veiculos(placa, sigla, descricao)')
        .order('data_infracao', { ascending: false, nullsFirst: false })
        .order('hora', { ascending: false })
      if (error) throw error
      return data as Multa[]
    },
  })
}

/** Veículos da empresa com o Renavam (quem não tem não entra na consulta). */
export function useVeiculosMultas() {
  return useQuery({
    queryKey: [...CHAVE, 'veiculos'],
    queryFn: async () => {
      const [veiculos, renavams] = await Promise.all([
        supabase
          .from('veiculos')
          .select('id, placa, sigla, descricao, ativo')
          .order('ativo', { ascending: false })
          .order('sigla', { nullsFirst: false })
          .order('placa'),
        supabase.from('multas_veiculos').select('veiculo_id, renavam, consultado_em, erro'),
      ])
      if (veiculos.error) throw veiculos.error
      if (renavams.error) throw renavams.error
      const porVeiculo = new Map(renavams.data.map((r) => [r.veiculo_id, r]))
      return veiculos.data.map((v): VeiculoMultas => {
        const r = porVeiculo.get(v.id)
        return {
          ...v,
          renavam: r?.renavam ?? null,
          consultado_em: r?.consultado_em ?? null,
          erro: r?.erro ?? null,
        }
      })
    },
  })
}

/** "123.456.789-01" → "12345678901"; vazio → null. Válido: 9 a 11 números. */
export function limparRenavam(texto: string): string | null {
  const s = texto.replace(/\D/g, '')
  return s ? s : null
}

export const renavamValido = (s: string | null) => s === null || /^\d{9,11}$/.test(s)

export function useSalvarRenavam() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ veiculoId, renavam }: { veiculoId: string; renavam: string | null }) => {
      if (!renavamValido(renavam)) throw new Error('O Renavam tem de 9 a 11 números.')
      const { error } = renavam
        ? await supabase
            .from('multas_veiculos')
            .upsert({ veiculo_id: veiculoId, renavam, erro: null }, { onConflict: 'veiculo_id' })
        : await supabase.from('multas_veiculos').delete().eq('veiculo_id', veiculoId)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'veiculos'] }),
  })
}

/** Anotações de quem cuida da multa (a indicação em si é no gov.br ou no papel). */
export function useAnotarMulta() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (m: {
      id: string
      /** Quem foi indicado no Detran (pode ser outra pessoa que assumiu a multa). */
      condutor: string
      /** Quem estava dirigindo: de quem a empresa desconta. */
      responsavel: string
      indicado_em: string | null
      /** Não pode ser indicada: o responsável paga a multa + a NIC (o dobro). */
      nao_indicavel_em: string | null
      observacao: string
    }) => {
      const { error } = await supabase
        .from('multas')
        .update({
          condutor: m.condutor.trim(),
          responsavel: m.responsavel.trim(),
          indicado_em: m.indicado_em || null,
          nao_indicavel_em: m.nao_indicavel_em || null,
          observacao: m.observacao.trim(),
          vista_em: new Date().toISOString(),
        })
        .eq('id', m.id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'lista'] }),
  })
}

/** Motorista suposto escrito à mão (vazio = volta a valer o da agenda do dia). */
export function useSalvarMotorista() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      motorista,
      usuario,
      tecnico,
    }: {
      id: string
      motorista: string
      /** Usuário do app do motorista (para o aviso); null = nenhum. */
      usuario: string | null
      /** Técnico da agenda escolhido: guarda a ligação técnico → usuário para as próximas. */
      tecnico: TecnicoMultas | null
    }) => {
      const { error } = await supabase
        .from('multas')
        .update({ motorista: motorista.trim(), motorista_usuario: usuario })
        .eq('id', id)
      if (error) throw error
      if (tecnico && usuario && tecnico.usuario_id !== usuario) {
        const r = await supabase.rpc('multas_ligar_tecnico', {
          p_numero: tecnico.numero,
          p_usuario: usuario,
        })
        if (r.error) throw r.error
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
  })
}

export type TecnicoMultas = {
  numero: number
  nome: string
  ativo: boolean
  usuario_id: string | null
}

/** Técnicos da agenda (Nº e nome) com o usuário do app ligado a cada um. */
export function useTecnicosMultas() {
  return useQuery({
    queryKey: [...CHAVE, 'tecnicos'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<TecnicoMultas[]> => {
      const { data, error } = await supabase.rpc('multas_tecnicos')
      if (error) throw error
      return data
    },
  })
}

/** Técnico da agenda pelo nome (o da agenda é o nome curto, ex.: "Lantierre"). */
export function tecnicoPeloNome<T extends { nome: string }>(nome: string, tecnicos: T[]): T | null {
  const alvo = semAcento(nome)
  return alvo ? (tecnicos.find((t) => semAcento(t.nome) === alvo) ?? null) : null
}

/**
 * Usuário do app que recebe o aviso da multa: o já avisado, o escolhido junto com o
 * motorista, o ligado ao técnico da agenda ou, por último, o de nome parecido.
 */
export function usuarioDoMotorista<U extends { id: string; nome: string }>(
  m: Pick<Multa, 'avisado_para' | 'motorista_usuario' | 'motorista' | 'tecnicos_provaveis'>,
  tecnicos: Pick<TecnicoMultas, 'nome' | 'usuario_id'>[],
  usuarios: U[],
): U | null {
  const porId = (id: string | null) => (id ? (usuarios.find((u) => u.id === id) ?? null) : null)
  const nomes = motoristaSuposto(m)
    .nome.split(',')
    .map((n) => n.trim())
    .filter(Boolean)
  return (
    porId(m.avisado_para) ??
    porId(m.motorista_usuario) ??
    nomes.map((n) => porId(tecnicoPeloNome(n, tecnicos)?.usuario_id ?? null)).find(Boolean) ??
    sugerirUsuario(nomes.join(', '), usuarios)
  )
}

/**
 * Motorista(s) da multa, para o filtro por operador e o desconto: quem estava dirigindo
 * (mesmo que outra pessoa tenha assumido no Detran), senão o condutor indicado, senão o
 * escrito à mão, senão quem estava na agenda (pode ter mais de um na linha: "A, B").
 */
export function motoristasDaMulta(
  m: Pick<Multa, 'condutor' | 'motorista' | 'tecnicos_provaveis'> & { responsavel?: string },
): string[] {
  const nome = m.responsavel?.trim() || m.condutor?.trim() || motoristaSuposto(m).nome
  return [
    ...new Set(
      nome
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean),
    ),
  ]
}

/** Nomes que aparecem como motorista nas multas, em ordem alfabética. */
export function nomesDeMotoristas(multas: Parameters<typeof motoristasDaMulta>[0][]): string[] {
  return [...new Set(multas.flatMap(motoristasDaMulta))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

/** Total das multas de um motorista (a pagar: as não indicáveis contam a multa + a NIC, 3 vezes). */
export function totalDoMotorista(
  multas: (Pick<Multa, 'valor' | 'pontuacao' | 'situacao' | 'saiu_em'> & {
    nao_indicavel_em?: string | null
  })[],
): { quantidade: number; valor: number; abertas: number; valorAberto: number; pontos: number } {
  const abertas = multas.filter((m) => !m.saiu_em && !multaPaga(m.situacao))
  const soma = (l: typeof multas) =>
    Math.round(l.reduce((s, m) => s + (valorAPagar(m) ?? 0), 0) * 100) / 100
  return {
    quantidade: multas.length,
    valor: soma(multas),
    abertas: abertas.length,
    valorAberto: soma(abertas),
    pontos: multas.reduce((s, m) => s + (m.pontuacao ?? 0), 0),
  }
}

export type UsuarioParaAvisar = { id: string; nome: string; papel: string }

/** Usuários ativos do sistema, para escolher quem recebe o aviso da multa. */
export function useUsuariosParaAvisar() {
  return useQuery({
    queryKey: [...CHAVE, 'usuarios'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<UsuarioParaAvisar[]> => {
      const { data, error } = await supabase
        .from('perfis')
        .select('id, nome, papel')
        .eq('ativo', true)
        .order('nome')
      if (error) throw error
      return data
    },
  })
}

/**
 * Quanto o técnico paga: o valor da multa ou, se não pode ser indicada, 3 vezes: a multa
 * original continua e vem a multa por não identificar o condutor (NIC), que é o dobro da
 * original (CTB art. 257 § 8º, Lei 14.229/2021). Ex.: 880 + 1.760 = 2.640.
 * null = ainda sem valor.
 */
export function valorAPagar(m: { valor: number | null; nao_indicavel_em?: string | null }) {
  if (m.valor === null || m.valor === undefined) return null
  return m.nao_indicavel_em ? Math.round(m.valor * 3 * 100) / 100 : m.valor
}

/** Já resolvida: indicada no Detran ou marcada como "não é possível indicar". */
export const multaResolvida = (
  m: Pick<Multa, 'indicado_em'> & { nao_indicavel_em?: string | null },
) => !!m.indicado_em || !!m.nao_indicavel_em

/**
 * Técnico responsável pela multa (quem paga): quem dirigia, senão o condutor indicado,
 * senão o motorista suposto (escrito à mão ou da agenda).
 */
export function responsavelDaMulta(
  m: Pick<Multa, 'condutor' | 'motorista' | 'tecnicos_provaveis'> & { responsavel?: string },
): string {
  return m.responsavel?.trim() || m.condutor?.trim() || motoristaSuposto(m).nome
}

/**
 * Outra pessoa assumiu a multa no Detran (o técnico passou a CNH de alguém): devolve quem
 * assumiu; null = o próprio motorista foi indicado (ou ainda não foi indicado ninguém).
 */
export function assumidaPor(m: Pick<Multa, 'condutor' | 'responsavel'>): string | null {
  const condutor = m.condutor?.trim()
  const responsavel = m.responsavel?.trim()
  if (!condutor || !responsavel) return null
  return semAcento(condutor) === semAcento(responsavel) ? null : condutor
}

export type DadosPessoais = { nome_completo: string; cpf: string }

/** Nome completo e CPF de cada usuário (Documentos > Operadores), para indicar no gov.br. */
export function useDadosMotoristas() {
  return useQuery({
    queryKey: [...CHAVE, 'cpfs'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Map<string, DadosPessoais>> => {
      const { data, error } = await supabase
        .from('funcionarios_documentos')
        .select('perfil_id, nome_completo, cpf')
      if (error) throw error
      return new Map(
        data.map((d) => [d.perfil_id, { nome_completo: d.nome_completo ?? '', cpf: d.cpf ?? '' }]),
      )
    },
  })
}

/** Usuário do app de um nome (o da agenda é curto): pelo técnico da agenda, senão parecido. */
export function usuarioPeloNome<U extends { id: string; nome: string }>(
  nome: string,
  tecnicos: Pick<TecnicoMultas, 'nome' | 'usuario_id'>[],
  usuarios: U[],
): U | null {
  const n = nome.trim()
  if (!n) return null
  const t = tecnicoPeloNome(n, tecnicos)
  const ligado = t?.usuario_id ? usuarios.find((u) => u.id === t.usuario_id) : undefined
  return ligado ?? sugerirUsuario(n, usuarios)
}

/** Manda o aviso "Você tomou uma multa: confirme com o administrador" para o usuário. */
export function useAvisarMotorista() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ multa, usuario }: { multa: string; usuario: string }) => {
      const { error } = await supabase.rpc('multas_avisar_motorista', {
        p_multa: multa,
        p_usuario: usuario,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'lista'] }),
  })
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/**
 * Usuário do sistema que parece ser o motorista suposto (o escrito à mão ou o da agenda,
 * que é só um nome): nome igual ou mesmo primeiro nome, se só um usuário tiver esse primeiro
 * nome. Sem certeza, não sugere ninguém.
 */
export function sugerirUsuario<U extends { id: string; nome: string }>(
  nome: string,
  usuarios: U[],
): U | null {
  for (const parte of nome.split(',').map(semAcento).filter(Boolean)) {
    const igual = usuarios.find((u) => semAcento(u.nome) === parte)
    if (igual) return igual
    const primeiro = parte.split(/\s+/)[0]
    const mesmos = usuarios.filter((u) => semAcento(u.nome).split(/\s+/)[0] === primeiro)
    if (mesmos.length === 1) return mesmos[0]
  }
  return null
}

/** Tira o destaque de "nova" das multas que ainda não foram vistas. */
export function useMarcarVistas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return
      const { error } = await supabase
        .from('multas')
        .update({ vista_em: new Date().toISOString() })
        .in('id', ids)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'lista'] }),
  })
}

/** Marca as multas que entraram no PDF emitido (para saber quais ainda não foram mandadas). */
export function useMarcarPdfEmitido() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return
      const { error } = await supabase
        .from('multas')
        .update({ pdf_emitido_em: new Date().toISOString() })
        .in('id', ids)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...CHAVE, 'lista'] }),
  })
}

/** Preço de cada consulta na Infosimples (detran/rs/infracoes). */
export const PRECO_CONSULTA = 0.3

/**
 * Antes do "Consultar agora": quanto vai custar e se esses veículos já foram consultados
 * hoje (a consulta automática roda de manhã), para pedir confirmação.
 */
export function custoDaConsulta(
  veiculos: Pick<VeiculoMultas, 'consultado_em' | 'erro'>[],
  hoje = new Date(),
): { quantidade: number; custo: number; ultimaHoje: string | null } {
  const dia = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const deHoje = veiculos
    // Consulta com erro não foi cobrada: não conta como "já consultado hoje".
    .map((v) => (v.erro ? null : v.consultado_em))
    .filter((c): c is string => !!c && dia(new Date(c)) === dia(hoje))
    .sort()
  return {
    quantidade: veiculos.length,
    custo: Math.round(veiculos.length * PRECO_CONSULTA * 100) / 100,
    ultimaHoje: deHoje.at(-1) ?? null,
  }
}

/** "Consultar agora": um veículo ou todos os que têm Renavam. */
export function useConsultarMultas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (veiculoId?: string) => {
      const { data, error } = await supabase.functions.invoke('multas', {
        body: { acao: 'consultar', veiculoId },
      })
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const detalhe = (await error.context.json().catch(() => null)) as {
            erro?: string
          } | null
          throw new Error(detalhe?.erro ?? 'A consulta de multas falhou.')
        }
        throw new Error('Não foi possível falar com o servidor da consulta de multas.')
      }
      return data as { resultados: ResultadoConsulta[]; pulados: number; aviso?: string }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: CHAVE }),
  })
}

// -----------------------------------------------------------------------------
// Regras da tela
// -----------------------------------------------------------------------------

/** Dias até uma data "AAAA-MM-DD", contando de hoje (negativo = já passou). */
export function diasAte(iso: string, hoje = new Date()): number {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  const alvo = Date.UTC(a, m - 1, d)
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((alvo - base) / 86_400_000)
}

/**
 * O Detran-RS não informa o prazo de indicar o condutor (ele vem da notificação).
 * Estimativa: 30 dias contados da DATA DA INFRAÇÃO (não de quando a multa apareceu na
 * consulta). Só para multa que aparece no sistema até 60 dias depois da infração; as do
 * histórico (mais antigas) ficam sem prazo.
 * Não vale para multa sem pontos (ex.: a própria "não identificação do condutor").
 */
export const DIAS_INDICAR_ESTIMADO = 30
export const DIAS_INFRACAO_RECENTE = 60

type CamposPrazo = Pick<
  Multa,
  'indicado_em' | 'limite_condutor' | 'encontrada_em' | 'data_infracao' | 'pontuacao' | 'situacao'
> & { nao_indicavel_em?: string | null }

/** Prazo de indicar o condutor: o do Detran, se vier; senão o estimado. */
export function prazoDeIndicar(m: CamposPrazo): { ate: string; estimado: boolean } | null {
  if (m.limite_condutor) return { ate: m.limite_condutor, estimado: false }
  if (multaPaga(m.situacao) || !m.pontuacao || !m.data_infracao || !m.encontrada_em) return null
  const encontrada = m.encontrada_em.slice(0, 10)
  if (diasAte(encontrada, dataLocal(m.data_infracao)) > DIAS_INFRACAO_RECENTE) return null
  const ate = dataLocal(m.data_infracao)
  ate.setDate(ate.getDate() + DIAS_INDICAR_ESTIMADO)
  return { ate: isoLocal(ate), estimado: true }
}

const dataLocal = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(a, m - 1, d)
}
const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export type SituacaoPrazo =
  | { tipo: 'indicado' }
  | { tipo: 'nao-indicavel' }
  | { tipo: 'sem-prazo' }
  | { tipo: 'vencido' | 'urgente' | 'no-prazo'; dias: number; ate: string; estimado: boolean }

/** Situação do prazo de indicar o condutor. "Urgente" = 7 dias ou menos. */
export function situacaoDoPrazo(m: CamposPrazo, hoje = new Date()): SituacaoPrazo {
  if (m.indicado_em) return { tipo: 'indicado' }
  if (m.nao_indicavel_em) return { tipo: 'nao-indicavel' }
  const prazo = prazoDeIndicar(m)
  if (!prazo) return { tipo: 'sem-prazo' }
  const dias = diasAte(prazo.ate, hoje)
  if (dias < 0) return { tipo: 'vencido', dias: -dias, ...prazo }
  return { tipo: dias <= 7 ? 'urgente' : 'no-prazo', dias, ...prazo }
}

/** Da infração mais recente para a mais antiga (data e hora; sem data vai para o fim). */
export function maisRecentesPrimeiro<T extends Pick<Multa, 'data_infracao' | 'hora'>>(
  lista: T[],
): T[] {
  const chave = (m: T) => `${m.data_infracao ?? '0000-00-00'} ${(m.hora ?? '').padStart(5, '0')}`
  return [...lista].sort((a, b) => chave(b).localeCompare(chave(a)))
}

/**
 * Multa por não identificar o condutor (NIC, código 500-2, imposta à empresa): vem de outra
 * multa que não foi indicada. Não tem motorista da agenda (o dia dela não é o da infração),
 * não vai para os técnicos e o administrador confere à mão de qual multa é a cobrança.
 */
export function multaNic(m: { codigo_infracao?: string | null; descricao?: string | null }) {
  const codigo = (m.codigo_infracao ?? '').replace(/\D/g, '')
  return (
    codigo.startsWith('5002') ||
    semAcento(m.descricao ?? '').includes('nao identificacao do condutor')
  )
}

/** Quem provavelmente dirigia: o escrito à mão ou, se vazio, o da agenda do dia (NIC: ninguém). */
export function motoristaSuposto(
  m: Pick<Multa, 'motorista' | 'tecnicos_provaveis'> & {
    codigo_infracao?: string | null
    descricao?: string | null
  },
): {
  nome: string
  origem: 'informado' | 'agenda' | 'nenhum'
} {
  if (m.motorista?.trim()) return { nome: m.motorista.trim(), origem: 'informado' }
  if (multaNic(m)) return { nome: '', origem: 'nenhum' }
  if (m.tecnicos_provaveis?.trim()) return { nome: m.tecnicos_provaveis.trim(), origem: 'agenda' }
  return { nome: '', origem: 'nenhum' }
}

const dataBr = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')
const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Veículo como aparece para quem lê: "ON9 · JDK4E03 · FIAT/STRADA". */
export function nomeDoVeiculo(m: Pick<Multa, 'veiculo' | 'dados'>): string {
  const modelo = (m.dados as { marca_modelo?: string } | null)?.marca_modelo?.trim()
  return [m.veiculo?.sigla, m.veiculo?.placa, modelo].filter(Boolean).join(' · ') || 'Veículo'
}

/** Texto de uma multa para colar no WhatsApp (negrito com *). */
export function textoDaMulta(m: Multa, hoje = new Date()): string {
  const motorista = motoristaSuposto(m)
  const prazo = situacaoDoPrazo(m, hoje)
  const resolvida = multaResolvida(m)
  const outro = assumidaPor(m)
  const pagar = valorAPagar(m)
  const linhas = [
    `*Multa: ${nomeDoVeiculo(m)}*`,
    `Data: ${dataBr(m.data_infracao)}${m.hora ? ` às ${m.hora}` : ''}`,
    `Infração: ${m.descricao || 'sem descrição'}${m.codigo_infracao ? ` (código ${m.codigo_infracao})` : ''}`,
    m.local && `Local: ${m.local}`,
    [m.valor ? `Valor: ${reais(m.valor)}` : '', m.pontuacao ? `${m.pontuacao} pontos` : '']
      .filter(Boolean)
      .join(' · '),
    m.situacao && `Situação no Detran: ${m.situacao}`,
    m.serie && `Auto de infração: ${m.serie}`,
    prazo.tipo === 'vencido' || prazo.tipo === 'urgente' || prazo.tipo === 'no-prazo'
      ? `Indicar condutor até ${prazo.estimado ? '~' : ''}${dataBr(prazo.ate)}${prazo.estimado ? ' (estimado)' : ''}`
      : '',
    prazo.tipo === 'indicado' ? `Indicada em ${dataBr(m.indicado_em)}` : '',
    prazo.tipo === 'nao-indicavel' ? 'Não é possível indicar: paga a multa + a NIC (o dobro)' : '',
    resolvida
      ? `Técnico responsável pela multa: ${responsavelDaMulta(m)}`
      : multaNic(m) && motorista.origem === 'nenhum'
        ? 'Multa por não indicar o condutor (empresa): sem motorista'
        : motorista.origem === 'nenhum'
          ? 'Motorista: não identificado'
          : `Motorista${motorista.origem === 'agenda' ? ' (agenda do dia)' : ''}: ${motorista.nome}`,
    outro ? `Quem assumiu: ${outro}` : '',
    m.nao_indicavel_em && m.valor && pagar
      ? `*Valor a pagar: ${reais(m.valor)} + ${reais(m.valor * 2)} (NIC, o dobro) = ${reais(pagar)}*`
      : '',
  ]
  return linhas.filter(Boolean).join('\n')
}

export function textoDasMultas(multas: Multa[], hoje = new Date()): string {
  return maisRecentesPrimeiro(multas)
    .map((m) => textoDaMulta(m, hoje))
    .join('\n\n')
}
