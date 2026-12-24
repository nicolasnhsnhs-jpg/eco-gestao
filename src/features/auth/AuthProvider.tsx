import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState, type ReactNode } from 'react'

import { definirGuardarNoCelular, estaOnline, limparGuardado, sessaoGuardada } from '@/lib/offline'
import { supabase } from '@/lib/supabase'
import { definirOcultarValores } from '@/lib/dinheiro'
import { admNormal } from '@/lib/papeis'

import { AuthContext, type Auth } from './contexto'

/** Quanto o app espera a internet confirmar o login antes de abrir com o login guardado. */
const PRAZO_ABRIR_MS = 4000

/** Guarda quem está logado e o perfil dele, e avisa o resto do sistema quando muda. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [sessao, setSessao] = useState<Session | null>(null)
  const [sessaoCarregada, setSessaoCarregada] = useState(false)

  useEffect(() => {
    function carregar() {
      let respondeu = false
      // Login vencido precisa da internet para renovar. Com sinal fraco ou Wi-Fi sem
      // internet a resposta demora (ou não vem): passado o prazo, abre com a sessão
      // guardada no celular, e o Supabase continua tentando renovar por trás.
      const prazo = window.setTimeout(() => {
        if (respondeu) return
        const guardada = sessaoGuardada()
        if (!guardada) return
        setSessao((atual) => atual ?? guardada)
        setSessaoCarregada(true)
      }, PRAZO_ABRIR_MS)
      supabase.auth.getSession().then(({ data, error }) => {
        window.clearTimeout(prazo)
        respondeu = true
        // Sem internet (ou sem resposta) o Supabase não renova o token e devolve "sem
        // sessão": usa a sessão guardada no celular. O banco confere tudo de novo
        // quando o sinal volta.
        const semRede = !estaOnline() || isAuthRetryableFetchError(error)
        setSessao(data.session ?? (semRede ? sessaoGuardada() : null))
        setSessaoCarregada(true)
      })
    }
    carregar()
    const { data } = supabase.auth.onAuthStateChange((evento, novaSessao) => {
      // Sessão vazia só vale ao sair. A inicial (INITIAL_SESSION) vem vazia também quando
      // a renovação falhou por falta de rede, e quem decide esse caso é o carregar().
      if (!novaSessao && evento !== 'SIGNED_OUT') return
      setSessao(novaSessao)
      setSessaoCarregada(true)
    })
    window.addEventListener('online', carregar)
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('online', carregar)
    }
  }, [])

  const usuarioId = sessao?.user.id
  const perfil = useQuery({
    queryKey: ['perfil', usuarioId],
    enabled: !!usuarioId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('perfis')
        .select('*')
        .eq('id', usuarioId!)
        .maybeSingle()
      if (error) throw error
      return data
    },
    // Atestado ou desativação feitos com o sistema aberto chegam em poucos minutos.
    refetchInterval: 3 * 60_000,
  })

  const sair = useCallback(async () => {
    await supabase.auth.signOut()
    // Limpa da memória e do celular tudo o que foi carregado por este usuário.
    definirGuardarNoCelular(false)
    queryClient.clear()
    await limparGuardado()
  }, [queryClient])

  // Só o celular do operador guarda dados para trabalhar sem internet.
  definirGuardarNoCelular(perfil.data?.papel === 'operador')
  definirOcultarValores(!!perfil.data && admNormal(perfil.data))

  const valor: Auth = {
    sessao,
    perfil: perfil.data ?? null,
    carregando: !sessaoCarregada || (!!usuarioId && perfil.isPending),
    sair,
  }

  return <AuthContext value={valor}>{children}</AuthContext>
}
