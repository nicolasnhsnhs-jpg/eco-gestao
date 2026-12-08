import { useCallback, useEffect, useRef, useState } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'

/*
 * Cadastro em andamento: o que a pessoa digitou num formulário fica guardado no
 * navegador (localStorage) enquanto ela digita. Se sair da tela para ver outra coisa
 * (agenda, outro setor) e voltar, o formulário volta como estava, com o aviso
 * "Cadastro em andamento" e o botão para descartar. Some ao salvar, ao descartar
 * ou depois de 7 dias. Fica só neste navegador (não vai para o banco).
 */

const PREFIXO = 'cadastro-em-andamento:'
/** Depois disso o rascunho esquecido é jogado fora. */
export const VALIDADE_RASCUNHO = 7 * 24 * 60 * 60 * 1000

export type Rascunho = {
  /** Quando foi guardado (ms). */
  em: number
  /** Os valores de cada formulário, pelo nome. */
  formularios: Record<string, unknown>
  /** Estado da tela fora dos formulários (ex.: "cadastrar o endereço junto"). */
  extras?: unknown
}

type Armazem = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function armazem(): Armazem | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null // navegador sem localStorage (aba anônima bloqueada)
  }
}

export function lerRascunho(
  chave: string,
  agora = Date.now(),
  a: Armazem | null = armazem(),
): Rascunho | null {
  if (!a) return null
  try {
    const texto = a.getItem(PREFIXO + chave)
    if (!texto) return null
    const r = JSON.parse(texto) as Rascunho
    if (!r || typeof r.em !== 'number' || typeof r.formularios !== 'object') throw new Error()
    if (agora - r.em > VALIDADE_RASCUNHO) {
      a.removeItem(PREFIXO + chave)
      return null
    }
    return r
  } catch {
    a.removeItem(PREFIXO + chave)
    return null
  }
}

export function gravarRascunho(chave: string, r: Rascunho, a: Armazem | null = armazem()) {
  try {
    a?.setItem(PREFIXO + chave, JSON.stringify(r))
  } catch {
    // Sem espaço no navegador: segue sem guardar.
  }
}

export function apagarRascunho(chave: string, a: Armazem | null = armazem()) {
  try {
    a?.removeItem(PREFIXO + chave)
  } catch {
    // nada
  }
}

/** Igual ao começo (nada digitado): não há o que guardar. */
export function igualAoInicio(atual: unknown, inicio: unknown): boolean {
  return JSON.stringify(atual ?? null) === JSON.stringify(inicio ?? null)
}

type Formularios = Record<string, UseFormReturn<any>> // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Liga o "cadastro em andamento" num ou mais formulários da mesma tela.
 * `chave` separa os rascunhos (ex.: `cliente-novo:<usuário>`); vazia = desligado.
 * Depois de salvar com sucesso, chamar `encerrar()` para o rascunho sumir.
 */
export function useRascunhoFormulario<E = undefined>({
  chave,
  formularios,
  extras,
  aoRestaurarExtras,
  aoRestaurar,
}: {
  chave: string
  formularios: Formularios
  extras?: E
  aoRestaurarExtras?: (extras: E) => void
  /** Depois de devolver o rascunho (ex.: para a tela não preencher de novo por cima). */
  aoRestaurar?: () => void
}) {
  const [restaurado, setRestaurado] = useState<number | null>(null)
  const refs = useRef({ formularios, extras, aoRestaurarExtras, aoRestaurar })
  refs.current = { formularios, extras, aoRestaurarExtras, aoRestaurar }
  // O começo de cada formulário e dos extras, para saber se há algo digitado.
  const inicio = useRef<{
    chave: string
    formularios: Record<string, unknown>
    extras: unknown
  } | null>(null)
  const encerrado = useRef(false)
  const pendente = useRef<ReturnType<typeof setTimeout> | null>(null)

  const guardarAgora = useCallback(() => {
    if (pendente.current) clearTimeout(pendente.current)
    pendente.current = null
    if (!chave || encerrado.current || !inicio.current) return
    const valores: Record<string, unknown> = {}
    for (const [nome, f] of Object.entries(refs.current.formularios)) valores[nome] = f.getValues()
    const extrasAgora = refs.current.extras
    if (
      igualAoInicio(valores, inicio.current.formularios) &&
      igualAoInicio(extrasAgora, inicio.current.extras)
    ) {
      apagarRascunho(chave)
      return
    }
    gravarRascunho(chave, { em: Date.now(), formularios: valores, extras: extrasAgora })
  }, [chave])

  const guardarLogo = useCallback(() => {
    if (pendente.current) clearTimeout(pendente.current)
    pendente.current = setTimeout(guardarAgora, 400)
  }, [guardarAgora])

  // Ao abrir: anota o começo e, se houver rascunho, devolve o que estava digitado.
  useEffect(() => {
    if (!chave) return
    encerrado.current = false
    // Só na primeira vez desta chave (no modo de teste do React o efeito roda duas vezes,
    // e na segunda o formulário já está com o rascunho).
    if (inicio.current?.chave !== chave) {
      const comeco: Record<string, unknown> = {}
      for (const [nome, f] of Object.entries(refs.current.formularios)) comeco[nome] = f.getValues()
      inicio.current = { chave, formularios: comeco, extras: refs.current.extras }
    }
    const r = lerRascunho(chave)
    if (r) {
      for (const [nome, f] of Object.entries(refs.current.formularios)) {
        const valores = r.formularios[nome]
        // keepDefaultValues: o formulário continua sabendo o que é mudança.
        if (valores && typeof valores === 'object')
          f.reset(valores as FieldValues, { keepDefaultValues: true })
      }
      if (r.extras !== undefined) refs.current.aoRestaurarExtras?.(r.extras as E)
      refs.current.aoRestaurar?.()
      setRestaurado(r.em)
    } else setRestaurado(null)
    // Guarda a cada mudança de qualquer formulário (um pouco depois de parar de digitar).
    const assinaturas = Object.values(refs.current.formularios).map((f) => f.watch(guardarLogo))
    return () => {
      assinaturas.forEach((s) => s.unsubscribe())
      // Saindo da tela antes do prazo: guarda já.
      if (pendente.current) guardarAgora()
    }
  }, [chave, guardarAgora, guardarLogo])

  // Os extras mudaram (ex.: marcou "sem endereço").
  const extrasTexto = JSON.stringify(extras ?? null)
  useEffect(() => {
    if (chave && inicio.current) guardarLogo()
  }, [chave, extrasTexto, guardarLogo])

  // Fechando ou recarregando a aba com algo pendente.
  useEffect(() => {
    const aoSair = () => {
      if (pendente.current) guardarAgora()
    }
    window.addEventListener('pagehide', aoSair)
    return () => window.removeEventListener('pagehide', aoSair)
  }, [guardarAgora])

  /** Salvou de verdade: o rascunho some e não volta a ser guardado nesta tela. */
  const encerrar = useCallback(() => {
    encerrado.current = true
    if (pendente.current) clearTimeout(pendente.current)
    pendente.current = null
    if (chave) apagarRascunho(chave)
    setRestaurado(null)
  }, [chave])

  /** "Descartar": apaga o rascunho e volta o formulário ao começo. */
  const descartar = useCallback(() => {
    if (pendente.current) clearTimeout(pendente.current)
    pendente.current = null
    if (chave) apagarRascunho(chave)
    const comeco = inicio.current
    if (comeco) {
      for (const [nome, f] of Object.entries(refs.current.formularios))
        f.reset(comeco.formularios[nome] as FieldValues)
      if (comeco.extras !== undefined) refs.current.aoRestaurarExtras?.(comeco.extras as E)
    }
    setRestaurado(null)
  }, [chave])

  return { restaurado, encerrar, descartar }
}
