import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { areasAtendidas } from '@/features/os/EscopoAreas'
import { litrosParaM3, nomeMaterialReservatorio } from '@/features/os/EscopoReservatorio'
import { FunctionsHttpError } from '@supabase/supabase-js'

import type { Tables, TablesInsert, TablesUpdate } from '@/lib/database.types'
import { juntarEmails, separarEmails } from '@/lib/emails'
import { supabase } from '@/lib/supabase'

import {
  dosesMarcadas,
  type ChecklistProgramas,
  type EscopoProgramas,
} from '@/features/os/tipos/programas'

import {
  coifasDoCertificado,
  type BebedouroCertificado,
  type ProdutoCertificado,
  type ReservatorioCertificado,
} from './modelos'
import { juntarProdutos, type ProdutoCitado } from './produtosDaOs'

/*
 * Certificados de serviço e catálogo de produtos.
 * Quem vê e emite: Administrador e ADM (o banco garante).
 * O número (CERT-AAAA-0001) e a cópia dos dados do cliente são feitos pelo banco.
 */

export type Certificado = Tables<'certificados'>
export type ProdutoCatalogo = Tables<'produtos_certificado'>

const RELACOES = `
  cliente:clientes(id, nome, nome_fantasia),
  endereco:enderecos(id, apelido, logradouro, numero, cidade, uf),
  tipo:tipos_servico(id, nome, formulario_os, periodicidade_meses_padrao),
  os:ordens_servico(id, numero)
`

export function useCertificados() {
  return useQuery({
    queryKey: ['certificados', 'lista'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('certificados')
        .select(`*, ${RELACOES}`)
        // O último emitido ou alterado fica em cima (não importa a data do serviço).
        .order('atualizado_em', { ascending: false })
        .limit(500)
      if (error) throw error
      return data
    },
  })
}

export type CertificadoResumo = NonNullable<ReturnType<typeof useCertificados>['data']>[number]

/**
 * Último certificado (não cancelado) do cliente com o mesmo serviço e o mesmo modelo,
 * para copiar na emissão. Só busca quando os três estão escolhidos.
 */
export function useUltimoCertificado(clienteId: string, tipoId: string, modelo: string) {
  return useQuery({
    queryKey: ['certificados', 'ultimo', clienteId, tipoId, modelo],
    enabled: !!clienteId && !!tipoId && !!modelo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('certificados')
        .select('*')
        .eq('cliente_id', clienteId)
        .eq('tipo_servico_id', tipoId)
        .eq('modelo', modelo)
        .is('cancelado_em', null)
        .order('data_execucao', { ascending: false })
        .order('numero', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Um certificado com cliente, endereço, serviço e OS (o que o PDF usa). */
export async function buscarCertificado(id: string) {
  const { data, error } = await supabase
    .from('certificados')
    .select(`*, ${RELACOES}`)
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  return data
}

export function useCertificado(id: string | undefined) {
  return useQuery({
    queryKey: ['certificados', 'um', id],
    enabled: !!id,
    queryFn: () => buscarCertificado(id!),
  })
}

export type DadosCertificado = Omit<TablesInsert<'certificados'>, 'numero'>

export function useSalvarCertificado() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, dados }: { id?: string; dados: DadosCertificado }) => {
      if (id) {
        // O cliente não muda depois de emitido (o banco também garante).
        const { cliente_id: _cliente, ...resto } = dados
        const { error } = await supabase
          .from('certificados')
          .update(resto satisfies TablesUpdate<'certificados'>)
          .eq('id', id)
        if (error) throw error
        return id
      }
      // O número é preenchido pelo banco; o valor aqui é só para o tipo.
      const { data, error } = await supabase
        .from('certificados')
        .insert({ ...dados, numero: '' })
        .select('id')
        .single()
      if (error) throw error
      return data.id
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['certificados'] })
      void queryClient.invalidateQueries({ queryKey: ['servicos'] })
    },
  })
}

export function useCancelarCertificado(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (motivo: string) => {
      const { error } = await supabase
        .from('certificados')
        .update({ cancelado_em: new Date().toISOString(), motivo_cancelamento: motivo })
        .eq('id', id)
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['certificados'] }),
  })
}

// -----------------------------------------------------------------------------
// Catálogo de produtos
// -----------------------------------------------------------------------------

export function useProdutosCatalogo() {
  return useQuery({
    queryKey: ['certificados', 'produtos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('produtos_certificado')
        .select('*')
        .order('ativo', { ascending: false })
        .order('principio_ativo')
      if (error) throw error
      return data
    },
  })
}

export function useSalvarProdutoCatalogo() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      id,
      dados,
    }: {
      id?: string
      dados: TablesInsert<'produtos_certificado'>
    }) => {
      const { error } = id
        ? await supabase.from('produtos_certificado').update(dados).eq('id', id)
        : await supabase.from('produtos_certificado').insert(dados)
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['certificados', 'produtos'] }),
  })
}

// -----------------------------------------------------------------------------
// Assinaturas escaneadas (bucket privado "assinaturas"; só o Admin troca)
// -----------------------------------------------------------------------------

export const ARQUIVO_ASSINATURA = {
  responsavel: 'responsavel.png',
  succao: 'responsavel-succao.png',
} as const
export type QualAssinatura = keyof typeof ARQUIVO_ASSINATURA

/** Bytes da assinatura, ou null se ainda não foi enviada. */
export async function baixarAssinatura(qual: QualAssinatura): Promise<Uint8Array | null> {
  const { data, error } = await supabase.storage
    .from('assinaturas')
    .download(ARQUIVO_ASSINATURA[qual])
  if (error || !data) return null
  return new Uint8Array(await data.arrayBuffer())
}

export function useAssinatura(qual: QualAssinatura) {
  return useQuery({
    queryKey: ['certificados', 'assinatura', qual],
    queryFn: async () => {
      const bytes = await baixarAssinatura(qual)
      return bytes
        ? URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/png' }))
        : null
    },
  })
}

export function useEnviarAssinatura() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ qual, png }: { qual: QualAssinatura; png: Blob }) => {
      const { error } = await supabase.storage
        .from('assinaturas')
        .upload(ARQUIVO_ASSINATURA[qual], png, {
          upsert: true,
          contentType: 'image/png',
          // Troca vale logo (sem guardar a antiga no cache do navegador).
          cacheControl: '0',
        })
      if (error) throw error
    },
    onSuccess: (_, { qual }) =>
      void queryClient.invalidateQueries({ queryKey: ['certificados', 'assinatura', qual] }),
  })
}

// -----------------------------------------------------------------------------
// De onde vem o certificado (para já começar preenchido)
// -----------------------------------------------------------------------------

/** Periodicidade combinada com o cliente para aquele serviço e unidade (vencimento). */
async function periodicidadeDoCliente(
  clienteId: string,
  enderecoId: string | null,
  tipoId: string,
): Promise<number | null> {
  let consulta = supabase
    .from('vencimentos_servico')
    .select('periodicidade_meses')
    .eq('cliente_id', clienteId)
    .eq('tipo_servico_id', tipoId)
    .limit(1)
  consulta = enderecoId ? consulta.eq('endereco_id', enderecoId) : consulta.is('endereco_id', null)
  const { data, error } = await consulta
  if (error) throw error
  return data[0]?.periodicidade_meses ?? null
}

export type Origem = {
  osId: string | null
  osNumero: string | null
  servicoId: string | null
  clienteId: string
  clienteNome: string
  enderecoId: string | null
  tipoId: string
  dataExecucao: string
  /** A OS veio de uma "O.S de contrato" (então o certificado é de contrato). */
  deContrato: boolean
  periodicidade: number | null
  areas: string
  /** Descrição da OS (no modelo de sucção vai para o bloco "Descrição do serviço"). */
  descricao: string
  /** Pragas-alvo marcadas na OS ("baratas, formigas e aranhas"); vazio = o padrão do modelo. */
  pragasAlvo: string
  /** Produtos do catálogo que o técnico marcou na OS (com o lote atual). */
  produtos: ProdutoCertificado[]
  /** Reservatórios limpos na OS, um por linha. */
  reservatorios: ReservatorioCertificado[]
  /** Bebedouros limpos na OS, um por linha (a data vazia = a da execução). */
  bebedouros: BebedouroCertificado[]
  /** Coifas limpas na OS, uma por linha (vão em "Áreas atendidas"). */
  coifas: string[]
}

/**
 * Reservatórios, bebedouros e coifas da OS para o certificado: entram os marcados como limpos;
 * se a OS ainda não teve nenhum marcado, entram todos (menos os "não limpo").
 * A coifa não tem "limpo": entram todas, menos as marcadas como não realizadas.
 */
export async function pontosDaOs(osId: string): Promise<{
  reservatorios: ReservatorioCertificado[]
  bebedouros: BebedouroCertificado[]
  coifas: string[]
}> {
  const { data, error } = await supabase
    .from('os_pontos')
    .select(
      'tipo, numero, area, quantidade, capacidade_litros, material, limpo, filtro_trocado, codigo_filtro, nao_realizado',
    )
    .eq('os_id', osId)
    .in('tipo', ['reservatorio', 'bebedouro', 'bebedouro_garrafao', 'coifa'])
    .order('tipo')
    .order('numero')
  if (error) throw error
  const escolher = (lista: typeof data) =>
    lista.some((p) => p.limpo)
      ? lista.filter((p) => p.limpo)
      : lista.filter((p) => p.limpo !== false)
  const reservatorios = escolher(data.filter((p) => p.tipo === 'reservatorio')).map((r) => {
    const q = r.quantidade ?? 1
    const m3 = litrosParaM3(r.capacidade_litros)
    // Material ao lado do local: "Subsolo (fibra)". "Outro material" não vai.
    const material =
      r.material === 'outro' ? '' : nomeMaterialReservatorio(r.material).replace(/ \(.*\)$/, '')
    return {
      quantidade: `${String(q).padStart(2, '0')} ${q === 1 ? 'Reservatório' : 'Reservatórios'}`,
      local: material ? `${r.area} (${material})` : r.area,
      metragem: m3 ? `${m3}m³${q > 1 ? '/cada' : ''}` : '',
      produto: '',
    }
  })
  const bebedouros = escolher(
    data.filter((p) => p.tipo === 'bebedouro' || p.tipo === 'bebedouro_garrafao'),
  ).map((b) => ({
    numero: String(b.numero).padStart(2, '0'),
    local: b.tipo === 'bebedouro_garrafao' ? `${b.area} (garrafão)` : b.area,
    data: '',
    filtro: b.filtro_trocado == null ? '' : b.filtro_trocado ? 'sim' : 'nao',
    codigo: b.codigo_filtro ?? '',
  }))
  const coifas = coifasDoCertificado(data.filter((p) => p.tipo === 'coifa'))
  return { reservatorios, bebedouros, coifas }
}

/** "a, b e c" */
export function juntarComE(itens: string[]) {
  return itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`
}

/**
 * Todos os produtos que o técnico citou na OS, um por produto, com a quantidade
 * somada: os de "Produtos utilizados", os do controle localizado de insetos e as
 * doses marcadas nos programas. Os do catálogo vêm com o lote atual.
 */
async function produtosDaOs(
  osId: string,
  escopo: unknown,
  checklist: unknown,
): Promise<ProdutoCertificado[]> {
  const [anotados, insetos, catalogo] = await Promise.all([
    supabase
      .from('os_produtos')
      .select('produto_id, nome_comercial, principio_ativo, unidades, gramas, ml')
      .eq('os_id', osId)
      .order('criado_em'),
    supabase
      .from('os_insetos')
      .select('principio_ativo, quantidade')
      .eq('os_id', osId)
      .order('criado_em'),
    supabase
      .from('produtos_certificado')
      .select('id, nome_comercial, principio_ativo, registro, lote, fabricacao, validade')
      // Pelo nome, vale o produto ativo (com o lote atual) antes de um antigo.
      .order('ativo', { ascending: false }),
  ])
  for (const r of [anotados, insetos, catalogo]) if (r.error) throw r.error
  const programas = ((escopo ?? {}) as EscopoProgramas).programas ?? []
  const marcacoes = ((checklist ?? {}) as ChecklistProgramas).programas ?? {}
  const citados: ProdutoCitado[] = [
    ...(anotados.data ?? []).map((p) => ({
      produtoId: p.produto_id,
      nome_comercial: p.nome_comercial,
      principio_ativo: p.principio_ativo,
      g: p.gramas,
      ml: p.ml,
      un: p.unidades,
    })),
    ...(insetos.data ?? []).map((i) => ({
      principio_ativo: i.principio_ativo,
      quantidade: i.quantidade,
    })),
    ...programas.flatMap((g) =>
      dosesMarcadas(g, marcacoes[g.id]).map(({ produto, dose }) => ({
        nome_comercial: produto.nome_comercial,
        principio_ativo: produto.principio_ativo,
        quantidade: dose.qnt,
      })),
    ),
  ]
  return juntarProdutos(citados, catalogo.data ?? [])
}

export function useOrigemOs(osId: string | null) {
  return useQuery({
    queryKey: ['certificados', 'origem-os', osId],
    enabled: !!osId,
    queryFn: async (): Promise<Origem | null> => {
      const { data, error } = await supabase
        .from('ordens_servico')
        .select(
          'id, numero, cliente_id, endereco_id, tipo_servico_id, data_agendada, servico_id, modelo_id, descricao, escopo, cliente:clientes(nome, nome_fantasia), execucao:os_execucao(data, checklist)',
        )
        .eq('id', osId!)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      const execucao = Array.isArray(data.execucao) ? data.execucao[0] : data.execucao
      const escopo = (data.escopo ?? {}) as { pragas_alvo?: unknown; areas_insetos?: unknown }
      const checklist = (execucao?.checklist ?? {}) as { pragas_alvo?: unknown }
      // O que o técnico marcou na execução vale mais que o escopo combinado.
      const pragas = [checklist.pragas_alvo, escopo.pragas_alvo].find(
        (x): x is string[] => Array.isArray(x) && x.length > 0,
      )
      const descricao = (data.descricao ?? '').trim()
      const areasInsetos = [
        typeof escopo.areas_insetos === 'string' ? escopo.areas_insetos.trim() : '',
        areasAtendidas(data.escopo),
      ]
        .filter(Boolean)
        .join(String.fromCharCode(10))
      return {
        osId: data.id,
        osNumero: data.numero,
        servicoId: data.servico_id,
        clienteId: data.cliente_id,
        clienteNome: data.cliente?.nome ?? '',
        enderecoId: data.endereco_id,
        tipoId: data.tipo_servico_id,
        dataExecucao: execucao?.data ?? data.data_agendada,
        deContrato: !!data.modelo_id,
        periodicidade: await periodicidadeDoCliente(
          data.cliente_id,
          data.endereco_id,
          data.tipo_servico_id,
        ),
        areas: [descricao, areasInsetos].filter(Boolean).join('\n'),
        descricao,
        pragasAlvo: pragas ? juntarComE(pragas.map((x) => x.toLowerCase())) : '',
        produtos: await produtosDaOs(data.id, data.escopo, execucao?.checklist),
        ...(await pontosDaOs(data.id)),
      }
    },
  })
}

export function useOrigemServico(servicoId: string | null) {
  return useQuery({
    queryKey: ['certificados', 'origem-servico', servicoId],
    enabled: !!servicoId,
    queryFn: async (): Promise<Origem | null> => {
      const { data, error } = await supabase
        .from('servicos')
        .select(
          'id, cliente_id, endereco_id, tipo_servico_id, data_execucao, periodicidade_meses, cliente:clientes(nome, nome_fantasia), os:ordens_servico(modelo_id)',
        )
        .eq('id', servicoId!)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      return {
        osId: null,
        osNumero: null,
        servicoId: data.id,
        clienteId: data.cliente_id,
        clienteNome: data.cliente?.nome ?? '',
        enderecoId: data.endereco_id,
        tipoId: data.tipo_servico_id,
        dataExecucao: data.data_execucao,
        // Serviço que veio de uma "O.S de contrato" → certificado de contrato.
        deContrato: (data.os ?? []).some((o) => !!o.modelo_id),
        periodicidade:
          data.periodicidade_meses ??
          (await periodicidadeDoCliente(data.cliente_id, data.endereco_id, data.tipo_servico_id)),
        areas: '',
        descricao: '',
        pragasAlvo: '',
        produtos: [],
        reservatorios: [],
        bebedouros: [],
        coifas: [],
      }
    },
  })
}

/** Periodicidade do cliente, para quando o certificado é emitido avulso. */
export function usePeriodicidadeDoCliente(
  clienteId: string,
  enderecoId: string | null,
  tipoId: string,
) {
  return useQuery({
    queryKey: ['certificados', 'periodicidade', clienteId, enderecoId, tipoId],
    enabled: !!clienteId && !!tipoId,
    queryFn: () => periodicidadeDoCliente(clienteId, enderecoId, tipoId),
  })
}

// -----------------------------------------------------------------------------
// Assinatura digital (certificado A1 da NFS-e, na Edge Function "assinatura";
// o arquivo do certificado nunca vem para o navegador)
// -----------------------------------------------------------------------------

export type SituacaoAssinaturaDigital =
  | { configurado: true; titular: string; validoAte: string; vencido: boolean }
  | { configurado: false; erro: string }

async function chamarAssinatura<T>(corpo: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('assinatura', { body: corpo })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const detalhe = (await error.context.json().catch(() => null)) as { erro?: string } | null
      throw new Error(detalhe?.erro ?? 'A assinatura digital falhou.')
    }
    throw new Error('Não foi possível falar com o servidor da assinatura digital.')
  }
  return data as T
}

/** O certificado digital está cadastrado? De quem é e até quando vale. */
export function useSituacaoAssinaturaDigital() {
  return useQuery({
    queryKey: ['certificados', 'assinatura-digital'],
    queryFn: () => chamarAssinatura<SituacaoAssinaturaDigital>({ acao: 'situacao' }),
    staleTime: 10 * 60 * 1000,
  })
}

export function paraBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/**
 * Manda o PDF do certificado para a pasta do cliente no Google Drive (GERAL / ano /
 * cliente). Só nas unidades com o Drive ligado; uma falha aqui não impede o PDF de abrir.
 */
export async function copiarCertificadoNoDrive(certificadoId: string, pdf: Blob) {
  const bytes = new Uint8Array(await pdf.arrayBuffer())
  const { data, error } = await supabase.functions.invoke('drive', {
    body: { acao: 'certificado', certificadoId, pdf: paraBase64(bytes) },
  })
  if (error) {
    const detalhe =
      error instanceof FunctionsHttpError
        ? ((await error.context.json().catch(() => null)) as { erro?: string } | null)
        : null
    throw new Error(detalhe?.erro ?? 'Não foi possível copiar o certificado no Drive.')
  }
  return data as { enviado: boolean; motivo?: string }
}

/** Manda o PDF montado na tela e recebe de volta o mesmo PDF assinado digitalmente. */
export async function assinarPdfCertificado(certificadoId: string, pdf: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await pdf.arrayBuffer())
  const { pdf: assinado } = await chamarAssinatura<{ pdf: string }>({
    acao: 'assinar',
    certificadoId,
    pdf: paraBase64(bytes),
  })
  const volta = Uint8Array.from(atob(assinado), (c) => c.charCodeAt(0))
  return new Blob([volta as BlobPart], { type: 'application/pdf' })
}

/** O mesmo para o recibo do financeiro (Financeiro > Recibos). */
export async function assinarPdfRecibo(reciboId: string, pdf: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await pdf.arrayBuffer())
  const { pdf: assinado } = await chamarAssinatura<{ pdf: string }>({
    acao: 'assinar_recibo',
    reciboId,
    pdf: paraBase64(bytes),
  })
  const volta = Uint8Array.from(atob(assinado), (c) => c.charCodeAt(0))
  return new Blob([volta as BlobPart], { type: 'application/pdf' })
}

/** E-mails do cliente para certificado e OS (nunca os do financeiro, quando separados). */
export function useEmailsDocumentos(clienteId: string | undefined) {
  return useQuery({
    queryKey: ['clientes', clienteId, 'emails-documentos'],
    enabled: !!clienteId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('clientes')
        .select(
          'email, emails_extras, emails_financeiro, contatos:contatos_cliente(email, principal)',
        )
        .eq('id', clienteId!)
        .single()
      if (error) throw error
      const doCliente = [data.email, ...data.emails_extras].filter(Boolean) as string[]
      const contato = data.contatos
        .filter((k) => k.email)
        .sort((a, b) => Number(b.principal) - Number(a.principal))[0]?.email
      return {
        emails: doCliente.length ? doCliente : contato ? [contato] : [],
        financeiroSeparado: data.emails_financeiro.length > 0,
      }
    },
  })
}

/**
 * Proposta da OS, para o envio ao cliente: o e-mail do contato que foi posto na proposta
 * e, quando ela é avulsa, o e-mail do vendedor (vai em cópia oculta).
 */
export function usePropostaDaOs(osId: string | null | undefined) {
  return useQuery({
    queryKey: ['os', osId, 'proposta-envio'],
    enabled: !!osId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ordens_servico')
        .select(
          'proposta:propostas(tipo, contato_email, vendedor:perfis!propostas_vendedor_id_fkey(nome, email))',
        )
        .eq('id', osId!)
        .maybeSingle()
      if (error) throw error
      const p = data?.proposta
      return {
        emailContato: p?.contato_email?.trim() || null,
        vendedor: p?.tipo === 'avulsa' && p.vendedor?.email ? p.vendedor : null,
      }
    },
  })
}

/**
 * Para quem foi o último certificado ou OS enviado deste endereço do cliente: na próxima
 * vez o "Para" já vem com o mesmo (o ADM costuma corrigir à mão o do cadastro). Cada
 * endereço tem o seu; null = ainda não houve envio dele.
 */
export function useUltimoEnvioDocumentos(clienteId: string | undefined, enderecoId: string | null) {
  return useQuery({
    queryKey: ['clientes', clienteId, 'ultimo-envio-documentos', enderecoId],
    enabled: !!clienteId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ultimo_envio_documentos', {
        p_cliente_id: clienteId!,
        p_endereco_id: enderecoId ?? undefined,
      })
      if (error) throw error
      return (data as string | null) || null
    },
  })
}

/** Para: o e-mail da proposta primeiro e depois os do cadastro, sem repetir. */
export function destinatariosPadrao(
  emailProposta: string | null | undefined,
  doCadastro: string[],
) {
  return juntarEmails(separarEmails([emailProposta, ...doCadastro].filter(Boolean).join('; ')))
}

/**
 * OS do cliente que podem ir junto no e-mail (as mais recentes primeiro). `enviada` diz se
 * ela já foi ao cliente: está num e-mail do ADM (E-mails enviados) ou na lista "com OS" de
 * um certificado enviado (envios de antes da aba guardam só no certificado).
 */
export function useOsDoCliente(clienteId: string | undefined) {
  return useQuery({
    queryKey: ['os', 'do-cliente', clienteId],
    enabled: !!clienteId,
    queryFn: async () => {
      const [ordens, emails, certificados] = await Promise.all([
        supabase
          .from('ordens_servico')
          .select('id, numero, status, data_agendada, tipo:tipos_servico(nome)')
          .eq('cliente_id', clienteId!)
          .eq('treinamento', false)
          .in('status', ['concluida', 'conferida'])
          .order('data_agendada', { ascending: false })
          .limit(60),
        supabase
          .from('emails_enviados')
          .select('os_ids')
          .eq('cliente_id', clienteId!)
          .eq('setor', 'administrativo')
          .in('tipo', ['os', 'certificado']),
        supabase
          .from('certificados')
          .select('enviado_com_os')
          .eq('cliente_id', clienteId!)
          .not('enviado_em', 'is', null),
      ])
      if (ordens.error) throw ordens.error
      if (emails.error) throw emails.error
      if (certificados.error) throw certificados.error
      const ids = new Set<string>()
      const numeros = new Set<string>()
      for (const e of emails.data) for (const id of e.os_ids ?? []) ids.add(id)
      for (const c of certificados.data)
        for (const n of (c.enviado_com_os ?? '').split(',')) if (n.trim()) numeros.add(n.trim())
      return ordens.data.map((o) => ({ ...o, enviada: ids.has(o.id) || numeros.has(o.numero) }))
    },
  })
}

export type ResultadoEnvioDocumentos = { para: string[]; os: string[] }

/** Manda os PDFs (já montados) para a função "documentos", que envia pelo e-mail do ADM. */
export async function enviarDocumentosAoCliente(corpo: {
  /** Sem certificado vai só a OS (serviços que não emitem certificado). */
  certificadoId?: string
  para?: string
  certificado?: string
  os: { id: string; pdf: string }[]
  /** Cópia oculta a mais (o vendedor do serviço avulso); o ADM já vai sempre. */
  copiaOculta?: string
}): Promise<ResultadoEnvioDocumentos> {
  const { data, error } = await supabase.functions.invoke('documentos', {
    body: { acao: 'enviar', ...corpo },
  })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const detalhe = (await error.context.json().catch(() => null)) as { erro?: string } | null
      throw new Error(detalhe?.erro ?? 'O envio do e-mail falhou.')
    }
    throw new Error('Não foi possível falar com o servidor de e-mail.')
  }
  return data as ResultadoEnvioDocumentos
}
