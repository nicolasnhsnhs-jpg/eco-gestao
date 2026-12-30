import { NavLink } from 'react-router'

import { cn } from '@/lib/utils'

const OPCOES = [
  { rotulo: 'Faturamento (notas)', caminho: '/financeiro/planilha' },
  { rotulo: 'Controle de contratos', caminho: '/financeiro/planilha/contratos' },
]

/** Troca entre as duas planilhas do financeiro (aba Planilha). */
export function AlternarPlanilha() {
  return (
    <nav
      aria-label="Planilhas"
      className="mb-4 flex w-fit max-w-full overflow-x-auto rounded-xl border border-borda bg-white p-1"
    >
      {OPCOES.map((o) => (
        <NavLink
          key={o.caminho}
          to={o.caminho}
          end
          className={({ isActive }) =>
            cn(
              'flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold whitespace-nowrap',
              isActive ? 'bg-verde text-white' : 'text-texto-suave hover:bg-lima-claro',
            )
          }
        >
          {o.rotulo}
        </NavLink>
      ))}
    </nav>
  )
}
