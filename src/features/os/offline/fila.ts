import { del, get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'

import type { TablesInsert, TablesUpdate } from '@/lib/database.types'
import { mensagemDeErro } from '@/lib/erros'
import { estaOnline } from '@/lib/offline'
import { supabase } from '@/lib/supabase'

import {
  enviarRascunhoGuardado,
  esquecerArquivoNoRascunho,
  EVENTO_ARQUIVO_DESCARTADO,
  EVENTO_ARQUIVO_ENVIADO,
} from '../operador/rascunho'

/*
 * Fila de envio do operador. Tudo o que ele faz na OS (anotar pontos, produtos,
 * insetos, fotos, assinaturas, iniciar e concluir) entra aqui primeiro, fica
 * guardado no celular (IndexedDB) e é enviado EM ORDEM quando houver sinal.
 *
 * - Erro de rede: a operação fica na fila e é tentada de novo depois.
 * - Recusa do banco (permissão, regra): a operação fica marcada "com problema" e
 *   as seguintes da mesma OS esperam, para nada ser concluído pela metade.
 * - Envio repetido (a resposta se perdeu no meio): é seguro, nada duplica.
 */

type CamposPonto = TablesUpdate<'os_pontos'>

export type Operacao =
  | { tipo: 'pontos'; osId: string; ids: string[]; campos: CamposPonto }
  | { tipo: 'produto+'; osId: string; linha: TablesInsert<'os_produtos'> & { id: string } }
  | { tipo: 'produto-'; osId: string; id: string }
  | { tipo: 'inseto+'; osId: string; linha: TablesInsert<'os_insetos'> & { id: string } }
  | { tipo: 'inseto-'; osId: string; id: string }
  | { tipo: 'iniciar'; osId: string }
  | { tipo: 'arquivo'; osId: string; registro: TablesInsert<'arquivos'> & { id: string } }
  /** comPendencias: Administrador/ADM principal concluindo mesmo faltando algo. */
  | { tipo: 'concluir'; osId: string; comPendencias?: boolean }

export type ItemFila = Operacao & { chave: string; criadoEm: string; erro?: string }

const CHAVE_FILA = 'eco-os-fila'
const chaveArquivo = (id: string) => `eco-os-arquivo-${id}`
const ESPERA_NOVA_TENTATIVA_MS = 30_000

let itens: ItemFila[] = []
let carregada = false
let enviando = false
// Chegou algo novo enquanto a fila enviava: ela roda de novo ao terminar.
let chegouDuranteEnvio = false
let temporizador: ReturnType<typeof setTimeout> | undefined
// O login do celular venceu: a fila espera o operador entrar de novo.
let semLogin = false
const ouvintes = new Set<() => void>()

function avisar() {
  for (const ouvinte of ouvintes) ouvinte()
}

async function carregar() {
  if (carregada) return
  // Recusas de permissão de antes desta versão eram login vencido: voltam a ser enviadas.
  // Assinaturas recusadas também: se forem sobra de OS já fechada, saem sozinhas.
  itens = ((await get<ItemFila[]>(CHAVE_FILA)) ?? []).map((i) =>
    i.erro &&
    (ehErroDeLogin(i.erro) || (i.tipo === 'arquivo' && i.registro.categoria === 'assinatura'))
      ? { ...i, erro: undefined }
      : i,
  )
  carregada = true
  avisar()
}

async function salvar() {
  itens = [...itens]
  await set(CHAVE_FILA, itens)
  avisar()
}

/**
 * O arquivo fica no celular como bytes (ArrayBuffer), não como Blob: o Safari do
 * iPhone às vezes devolve vazio um Blob guardado no IndexedDB, e o envio é recusado.
 */
type ArquivoGuardado = { dados: ArrayBuffer; tipo: string }

/** Coloca uma operação na fila (e o arquivo da foto/assinatura, se houver). */
export async function enfileirar(operacao: Operacao, arquivo?: Blob) {
  await carregar()
  if (arquivo && operacao.tipo === 'arquivo') {
    const guardado: ArquivoGuardado = { dados: await arquivo.arrayBuffer(), tipo: arquivo.type }
    if (guardado.dados.byteLength === 0) {
      throw new Error('A foto ou assinatura saiu vazia. Tente de novo.')
    }
    await set(chaveArquivo(operacao.registro.id), guardado)
  }
  // Concluir de novo (depois de corrigir o que foi recusado): a conclusão antiga sai.
  if (operacao.tipo === 'concluir') {
    itens = itens.filter((i) => !(i.tipo === 'concluir' && i.osId === operacao.osId))
  }
  itens.push({ ...operacao, chave: crypto.randomUUID(), criadoEm: new Date().toISOString() })
  await salvar()
  void processarFila()
}

/** Foto ou assinatura ainda no celular (para mostrar a miniatura sem internet). */
export async function arquivoGuardado(id: string): Promise<Blob | undefined> {
  const valor = await get<Blob | ArquivoGuardado>(chaveArquivo(id))
  if (!valor) return undefined
  // Guardados antes desta versão ainda são Blob.
  if (valor instanceof Blob) return valor
  return new Blob([valor.dados], { type: valor.tipo })
}

export function ehErroDeRede(erro: unknown) {
  if (!estaOnline()) return true
  const texto = erro instanceof Error ? `${erro.name} ${erro.message}` : JSON.stringify(erro ?? '')
  return /failed to fetch|networkerror|load failed|network request failed|fetch failed|timeout/i.test(
    texto,
  )
}

class RecusaDoBanco extends Error {}

/** O banco recusou por falta de permissão: quase sempre o envio saiu sem login. */
class FaltaLogin extends Error {}

/**
 * "permission denied for table …" ou token vencido: o pedido chegou sem usuário
 * (login vencido no celular). As recusas das regras do banco têm outra mensagem.
 */
export function ehErroDeLogin(erro: unknown) {
  if (!erro) return false
  const texto =
    typeof erro === 'string' ? erro : erro instanceof Error ? erro.message : JSON.stringify(erro)
  return /permission denied for (table|relation|schema|sequence|function)|JWT expired|invalid JWT/i.test(
    texto,
  )
}

async function executar(item: ItemFila) {
  const falhou = (erro: { message: string } | null) => {
    if (!erro) return
    if (ehErroDeRede(erro)) throw erro
    if (ehErroDeLogin(erro)) throw new FaltaLogin(erro.message)
    throw new RecusaDoBanco(mensagemDeErro(erro))
  }

  switch (item.tipo) {
    case 'pontos': {
      const { data, error } = await supabase
        .from('os_pontos')
        .update(item.campos)
        .in('id', item.ids)
        .select('id')
      falhou(error)
      if (item.ids.length > 0 && (data ?? []).length === 0) {
        throw new RecusaDoBanco(
          'A OS não está mais aberta para você (o escritório pode ter mudado).',
        )
      }
      return
    }
    case 'produto+':
      return falhou(
        (await supabase.from('os_produtos').upsert(item.linha, { ignoreDuplicates: true })).error,
      )
    case 'produto-':
      return falhou((await supabase.from('os_produtos').delete().eq('id', item.id)).error)
    case 'inseto+':
      return falhou(
        (await supabase.from('os_insetos').upsert(item.linha, { ignoreDuplicates: true })).error,
      )
    case 'inseto-':
      return falhou((await supabase.from('os_insetos').delete().eq('id', item.id)).error)
    case 'iniciar':
      return falhou((await supabase.rpc('iniciar_os', { os: item.osId })).error)
    case 'arquivo': {
      const blob = await arquivoGuardado(item.registro.id)
      if (blob && blob.size === 0) {
        throw new RecusaDoBanco(
          'A foto ou assinatura ficou vazia no celular. Descarte este item e faça de novo.',
        )
      }
      if (blob) {
        const envio = await supabase.storage
          .from('arquivos')
          .upload(item.registro.caminho_storage, blob, {
            contentType: item.registro.tipo_mime ?? undefined,
          })
        // Já enviado numa tentativa anterior: segue.
        if (envio.error && !/exist|duplicate/i.test(envio.error.message)) falhou(envio.error)
      }
      falhou(
        (await supabase.from('arquivos').upsert(item.registro, { ignoreDuplicates: true })).error,
      )
      await del(chaveArquivo(item.registro.id))
      // A tela pode mandar agora a assinatura que esperava este arquivo subir.
      window.dispatchEvent(new CustomEvent(EVENTO_ARQUIVO_ENVIADO, { detail: item.registro.id }))
      return
    }
    case 'concluir': {
      // Antes de concluir, manda o que o operador digitou e ainda está só no celular.
      try {
        await enviarRascunhoGuardado(item.osId)
      } catch (erro) {
        if (ehErroDeRede(erro)) throw erro
        if (ehErroDeLogin(erro)) throw new FaltaLogin(String(erro))
        if ((erro as { code?: string }).code === '23503') {
          throw new RecusaDoBanco(
            'Uma assinatura não chegou ao sistema. Toque em Descartar, abra a OS, assine de novo e conclua.',
          )
        }
        throw new RecusaDoBanco(mensagemDeErro(erro))
      }
      return falhou(
        (
          await supabase.rpc(item.comPendencias ? 'concluir_os_com_pendencias' : 'concluir_os', {
            os: item.osId,
          })
        ).error,
      )
    }
  }
}

/**
 * Ordem de envio: a de chegada, mas a conclusão de cada OS vai por último. Se a
 * conclusão falhou e o operador anotou mais coisas depois, elas entram antes
 * dela; senão a OS fecharia primeiro e as anotações seriam recusadas.
 */
export function ordemDeEnvio<T extends { tipo: string; osId: string }>(lista: T[]): T[] {
  const conclusoes = lista.filter((i) => i.tipo === 'concluir')
  return [...lista.filter((i) => i.tipo !== 'concluir'), ...conclusoes]
}

/** Envia o que está na fila, em ordem. Seguro chamar várias vezes. */
export async function processarFila() {
  await carregar()
  if (!estaOnline()) return
  if (enviando) {
    chegouDuranteEnvio = true
    return
  }
  enviando = true
  chegouDuranteEnvio = false
  avisar()
  clearTimeout(temporizador)
  try {
    // Sem login não adianta enviar: tudo seria recusado. Espera entrar de novo.
    if (itens.some((i) => !i.erro) && !(await temLogin())) {
      semLogin = true
      return
    }
    semLogin = false
    const travadas = new Set(itens.filter((i) => i.erro).map((i) => i.osId))
    for (const item of ordemDeEnvio(itens)) {
      if (item.erro || travadas.has(item.osId)) continue
      try {
        try {
          await executar(item)
        } catch (erro) {
          if (!(erro instanceof FaltaLogin)) throw erro
          // Login vencido de vez: segura a fila e a tarja pede para entrar de novo.
          if (!(await temLogin(true))) {
            semLogin = true
            return
          }
          // Token renovado agora: tenta mais uma vez. Recusado de novo = recusa de verdade.
          try {
            await executar(item)
          } catch (erro2) {
            throw erro2 instanceof FaltaLogin ? new RecusaDoBanco(erro2.message) : erro2
          }
        }
        itens = itens.filter((i) => i.chave !== item.chave)
        await salvar()
      } catch (erro) {
        if (erro instanceof RecusaDoBanco) {
          if (await assinaturaAtrasada(item)) {
            // A OS já fechou com essa assinatura: o que ficou no celular sobra.
            itens = itens.filter((i) => i.chave !== item.chave)
            if (item.tipo === 'arquivo') await del(chaveArquivo(item.registro.id))
            await salvar()
            continue
          }
          itens = itens.map((i) => (i.chave === item.chave ? { ...i, erro: erro.message } : i))
          travadas.add(item.osId)
          await salvar()
          continue
        }
        // Rede: para aqui e tenta de novo daqui a pouco, na mesma ordem.
        temporizador = setTimeout(() => void processarFila(), ESPERA_NOVA_TENTATIVA_MS)
        return
      }
    }
  } finally {
    enviando = false
    avisar()
  }
  if (chegouDuranteEnvio) void processarFila()
}

/**
 * Assinatura recusada porque chegou depois de a OS fechar (concluída, conferida,
 * cancelada), e a OS já tem a assinatura do mesmo tipo (cliente/operador)? Então
 * é uma sobra (ex.: OS concluída por outro celular da equipe) e pode sair da fila
 * sem incomodar o operador. Se não der para conferir, continua como recusa.
 */
export async function assinaturaAtrasada(item: ItemFila): Promise<boolean> {
  if (item.tipo !== 'arquivo' || item.registro.categoria !== 'assinatura') return false
  try {
    const [os, ja] = await Promise.all([
      supabase.from('ordens_servico').select('status').eq('id', item.osId).maybeSingle(),
      supabase
        .from('arquivos')
        .select('id')
        .eq('os_id', item.osId)
        .eq('categoria', 'assinatura')
        .eq('nome_original', item.registro.nome_original)
        .limit(1),
    ])
    if (os.error || ja.error || !os.data) return false
    const aberta = os.data.status === 'agendada' || os.data.status === 'em_execucao'
    return !aberta && (ja.data ?? []).length > 0
  } catch {
    return false
  }
}

/**
 * O celular tem um login que o banco aceita? Com `renovar`, pede um token novo
 * (o antigo pode ter vencido). Erro de rede conta como "tem": o problema é o sinal.
 */
async function temLogin(renovar = false): Promise<boolean> {
  const auth = supabase.auth
  if (!auth) return true
  try {
    const { data, error } = renovar ? await auth.refreshSession() : await auth.getSession()
    if (error) return ehErroDeRede(error)
    return !!data.session
  } catch (erro) {
    return ehErroDeRede(erro)
  }
}

/** O operador decide tentar de novo um item com problema (ex.: depois de falar com o escritório). */
export async function tentarDeNovo(chave: string) {
  itens = itens.map((i) => (i.chave === chave ? { ...i, erro: undefined } : i))
  await salvar()
  void processarFila()
}

/** Remove da fila um item com problema (o operador desiste daquela alteração). */
export async function descartar(chave: string) {
  const item = itens.find((i) => i.chave === chave)
  itens = itens.filter((i) => i.chave !== chave)
  await salvar()
  if (item?.tipo === 'arquivo') esquecerArquivo(item.osId, item.registro.id)
}

/**
 * A foto/assinatura não vai mais subir: se era uma assinatura, ela sai da OS no
 * celular (o quadro volta a aparecer para assinar de novo). Sem isso a OS ficava
 * apontando para um arquivo que não existe e nada mais era aceito.
 */
function esquecerArquivo(osId: string, id: string) {
  esquecerArquivoNoRascunho(osId, id)
  window.dispatchEvent(new CustomEvent(EVENTO_ARQUIVO_DESCARTADO, { detail: { osId, id } }))
}

/** Muda a legenda de uma foto que ainda está no celular (sobe já com ela). */
export async function mudarDescricaoNaFila(id: string, descricao: string | null) {
  await carregar()
  itens = itens.map((i) =>
    i.tipo === 'arquivo' && i.registro.id === id
      ? { ...i, registro: { ...i.registro, descricao } }
      : i,
  )
  await salvar()
}

/** Tira da fila uma foto que ainda não subiu (o operador apagou a foto errada). */
export async function desistirDoArquivo(id: string) {
  await carregar()
  const item = itens.find((i) => i.tipo === 'arquivo' && i.registro.id === id)
  itens = itens.filter((i) => !(i.tipo === 'arquivo' && i.registro.id === id))
  await salvar()
  await del(chaveArquivo(id))
  if (item) esquecerArquivo(item.osId, id)
}

// Envia sozinho: ao abrir o app, ao voltar o sinal e enquanto houver pendências.
// E ao entrar de novo no app (login vencido), manda o que estava esperando.
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void processarFila())
  supabase.auth?.onAuthStateChange((evento, sessao) => {
    if (sessao && (evento === 'SIGNED_IN' || evento === 'TOKEN_REFRESHED') && semLogin) {
      semLogin = false
      avisar()
      // Fora do aviso do Supabase (não pode chamar o auth de dentro dele).
      setTimeout(() => void processarFila(), 0)
    }
  })
  void processarFila()
}

export type EstadoFila = { itens: ItemFila[]; enviando: boolean; semLogin: boolean }
let instantaneo: EstadoFila = { itens, enviando, semLogin }

function lerEstado(): EstadoFila {
  if (
    instantaneo.itens !== itens ||
    instantaneo.enviando !== enviando ||
    instantaneo.semLogin !== semLogin
  ) {
    instantaneo = { itens, enviando, semLogin }
  }
  return instantaneo
}

export function useFila(): EstadoFila {
  return useSyncExternalStore(
    (ouvinte) => {
      ouvintes.add(ouvinte)
      void carregar()
      return () => ouvintes.delete(ouvinte)
    },
    lerEstado,
    lerEstado,
  )
}

/** A OS tem algo esperando envio? (ex.: concluída no celular, aguardando sinal) */
export const pendenteDaOs = (estado: EstadoFila, osId: string) =>
  estado.itens.filter((i) => i.osId === osId)
