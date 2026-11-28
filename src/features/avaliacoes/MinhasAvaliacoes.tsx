import { ChevronRight, ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router'

import { formatarData } from '@/lib/datas'

import { usePerfil } from '../auth/useAuth'
import { useMinhasAvaliacoes } from './avaliacaoApi'
import { MODELOS, modelosDa, nomeAvaliacao } from './avaliacaoModelos'

/** No início do técnico: as O.S de avaliação abertas no nome dele (qualquer dia). */
export function MinhasAvaliacoes() {
  const perfil = usePerfil()
  const lista = useMinhasAvaliacoes(perfil.id)
  if (!lista.data?.length) return null
  return (
    <section className="mb-4 flex flex-col gap-2" aria-label="Avaliações">
      <h2 className="font-titulo text-lg font-bold text-verde-escuro">Avaliações para fazer</h2>
      <ul className="flex flex-col gap-2">
        {lista.data.map((a) => (
          <li key={a.id}>
            <Link
              to={`/avaliacao/${a.id}`}
              className="flex items-center gap-3 rounded-2xl border-2 border-verde/40 bg-white p-4 hover:bg-lima-claro"
            >
              <ClipboardCheck className="size-7 shrink-0 text-verde" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-verde-escuro">
                  {a.cliente_nome}
                  {a.local && ` · ${a.local}`}
                </span>
                <span className="block text-sm text-texto-suave">
                  {nomeAvaliacao(a)} · {formatarData(a.data)}
                  {a.hora && ` às ${a.hora.slice(0, 5)}`}
                </span>
                <span className="block text-sm font-semibold text-verde">
                  {modelosDa(a)
                    .map((m) => MODELOS[m].nome)
                    .join(', ')}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
