import { Fingerprint } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { hojeISO } from '@/lib/datas'

import { useFeriados, useMeuPonto, usePontoAtivo, useQuantasHoje } from './api'
import { avisoDeBatida, minutosLocais } from './regras'

/**
 * Faixa no alto do app: "Hora de bater o ponto". Aparece 5 minutos antes da entrada
 * e da saída do dia e fica até a pessoa bater. O almoço não é cobrado (só a volta,
 * para quem bateu a saída para o almoço).
 */
export function TarjaPonto() {
  const { pathname } = useLocation()
  const eu = useMeuPonto()
  const ativo = usePontoAtivo().data === true
  const cadastrado = ativo && !!eu.data?.cadastro?.ativo && !eu.data.aparelho
  const quantas = useQuantasHoje(cadastrado ? null : '')
  const hoje = hojeISO()
  const feriados = useFeriados(hoje, hoje)
  const [agora, setAgora] = useState(() => minutosLocais(new Date()))

  useEffect(() => {
    const t = setInterval(() => setAgora(minutosLocais(new Date())), 30_000)
    return () => clearInterval(t)
  }, [])

  // Volta ao app (estava em segundo plano): confere de novo.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      setAgora(minutosLocais(new Date()))
      void quantas.refetch()
    }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [quantas])

  if (!cadastrado || quantas.data == null || pathname.startsWith('/ponto')) return null
  const aviso = avisoDeBatida(
    eu.data!.cadastro!,
    hoje,
    agora,
    quantas.data,
    feriados.data?.has(hoje),
  )
  if (!aviso) return null

  return (
    <Link
      to="/ponto"
      className="mb-4 flex items-center gap-3 rounded-xl bg-yellow-300 px-4 py-3 font-semibold text-yellow-950 ring-1 ring-yellow-500"
    >
      <Fingerprint className="size-6 shrink-0" aria-hidden />
      <span className="flex-1">
        Hora de bater o ponto: {aviso.nome} ({aviso.hora})
        {aviso.atrasado && <span className="block text-sm font-normal">Já passou do horário.</span>}
      </span>
      <span className="rounded-lg bg-yellow-950 px-3 py-1.5 text-sm text-yellow-50">Bater</span>
    </Link>
  )
}
