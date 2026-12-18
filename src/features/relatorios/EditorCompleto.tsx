import { Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Campo'

import {
  PRAGAS_PLANILHA,
  type BarraAnual,
  type LinhaDispositivos,
  type MesHistorico,
  type OcorrenciaVisita,
  type RegistroCliente,
  type RelatorioCompleto,
} from './completo'

/*
 * Tabelas do modelo completo, na tela de conferência: o sistema preenche pelas O.S
 * e o ADM corrige ou digita (O.S de papel, registro do cliente, histórico antigo).
 */

const numero = (t: string) => {
  const n = Number(t.replace(/\D/g, ''))
  return Number.isFinite(n) ? n : 0
}

function Tabela({ cabecalho, children }: { cabecalho: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="text-left text-texto-suave">
            {cabecalho.map((c) => (
              <th key={c} className="px-1 py-1 font-semibold">
                {c}
              </th>
            ))}
            <th className="w-10" />
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function Apagar({ rotulo, aoApagar }: { rotulo: string; aoApagar: () => void }) {
  return (
    <td className="px-1">
      <button
        type="button"
        aria-label={rotulo}
        className="grid size-9 place-items-center rounded-md text-perigo hover:bg-red-50"
        onClick={aoApagar}
      >
        <Trash2 className="size-4" aria-hidden />
      </button>
    </td>
  )
}

const celula = 'px-1 py-0.5'

/** Externos ou internos: uma linha por visita. */
export function TabelaDispositivos({
  titulo,
  linhas,
  comCaptura,
  aoMudar,
}: {
  titulo: string
  linhas: LinhaDispositivos[]
  comCaptura: boolean
  aoMudar: (linhas: LinhaDispositivos[]) => void
}) {
  const campos: [keyof LinhaDispositivos, string][] = [
    ['instalados', 'Instalados'],
    ['consumidos', 'Consumidos'],
    ...(comCaptura ? ([['capturados', 'Capturados']] as [keyof LinhaDispositivos, string][]) : []),
    ['degradados', 'Degradados'],
    ['substituidos', 'Substituídas'],
  ]
  const mudar = (i: number, campo: keyof LinhaDispositivos, valor: string) =>
    aoMudar(
      linhas.map((l, k) =>
        k === i ? { ...l, [campo]: campo === 'data' ? valor : numero(valor) } : l,
      ),
    )
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">{titulo}</h4>
      <Tabela cabecalho={['Data', ...campos.map((c) => c[1])]}>
        {linhas.map((l, i) => (
          <tr key={i}>
            <td className={celula}>
              <Input
                type="date"
                aria-label={`${titulo}: data`}
                value={l.data}
                onChange={(e) => mudar(i, 'data', e.target.value)}
              />
            </td>
            {campos.map(([campo, rotulo]) => (
              <td key={campo} className={celula}>
                <Input
                  inputMode="numeric"
                  aria-label={`${titulo} ${l.data}: ${rotulo}`}
                  value={String(l[campo])}
                  onChange={(e) => mudar(i, campo, e.target.value)}
                />
              </td>
            ))}
            <Apagar
              rotulo={`Tirar a visita de ${l.data} de ${titulo}`}
              aoApagar={() => aoMudar(linhas.filter((_, k) => k !== i))}
            />
          </tr>
        ))}
      </Tabela>
      <div>
        <Button
          variante="fantasma"
          onClick={() =>
            aoMudar([
              ...linhas,
              {
                data: '',
                instalados: linhas.at(-1)?.instalados ?? 0,
                consumidos: 0,
                capturados: 0,
                degradados: 0,
                substituidos: 0,
              },
            ])
          }
        >
          <Plus className="size-4" aria-hidden /> Visita
        </Button>
      </div>
    </div>
  )
}

/** Gráfico anual: os meses anteriores (histórico) editáveis; o mês atual vem das tabelas. */
export function TabelaAnual({
  completo,
  aoMudar,
}: {
  completo: RelatorioCompleto
  aoMudar: (anual: BarraAnual[]) => void
}) {
  const doMes = (d: string) => d.slice(0, 7) === completo.mes
  const mudar = (i: number, campo: keyof BarraAnual, valor: string) =>
    aoMudar(
      completo.anual.map((b, k) =>
        k === i ? { ...b, [campo]: campo === 'data' ? valor : numero(valor) } : b,
      ),
    )
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Frequência anual (consumos e capturas por visita)</h4>
      <p className="text-sm text-texto-suave">
        As visitas deste mês vêm das tabelas acima. As anteriores vêm do relatório do mês passado
        (pode corrigir ou acrescentar).
      </p>
      <Tabela cabecalho={['Data', 'Consumidos', 'Capturados']}>
        {completo.anual.map((b, i) =>
          doMes(b.data) ? (
            <tr key={i} className="text-texto-suave">
              <td className={`${celula} py-2`}>{b.data.split('-').reverse().join('/')}</td>
              <td className={celula}>{b.consumidos}</td>
              <td className={celula}>{b.capturados}</td>
              <td />
            </tr>
          ) : (
            <tr key={i}>
              <td className={celula}>
                <Input
                  type="date"
                  aria-label="Anual: data"
                  value={b.data}
                  onChange={(e) => mudar(i, 'data', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  inputMode="numeric"
                  aria-label={`Anual ${b.data}: consumidos`}
                  value={String(b.consumidos)}
                  onChange={(e) => mudar(i, 'consumidos', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  inputMode="numeric"
                  aria-label={`Anual ${b.data}: capturados`}
                  value={String(b.capturados)}
                  onChange={(e) => mudar(i, 'capturados', e.target.value)}
                />
              </td>
              <Apagar
                rotulo={`Tirar ${b.data} do gráfico anual`}
                aoApagar={() => aoMudar(completo.anual.filter((_, k) => k !== i))}
              />
            </tr>
          ),
        )}
      </Tabela>
      <div>
        <Button
          variante="fantasma"
          onClick={() => aoMudar([{ data: '', consumidos: 0, capturados: 0 }, ...completo.anual])}
        >
          <Plus className="size-4" aria-hidden /> Visita antiga
        </Button>
      </div>
    </div>
  )
}

/** Registro do cliente (MIP-Setores): setor, praga e quantidade. */
export function TabelaCliente({
  linhas,
  aoMudar,
}: {
  linhas: RegistroCliente[]
  aoMudar: (linhas: RegistroCliente[]) => void
}) {
  const mudar = (i: number, campo: keyof RegistroCliente, valor: string) =>
    aoMudar(
      linhas.map((l, k) =>
        k === i ? { ...l, [campo]: campo === 'n' ? numero(valor) : valor } : l,
      ),
    )
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Registro informado pelo cliente (MIP-Setores)</h4>
      <p className="text-sm text-texto-suave">
        O que o cliente registrou no mês. Sem linhas, o gráfico não sai no PDF.
      </p>
      {linhas.length > 0 && (
        <Tabela cabecalho={['Setor', 'Praga', 'Quantidade']}>
          {linhas.map((l, i) => (
            <tr key={i}>
              <td className={celula}>
                <Input
                  aria-label="Cliente: setor"
                  value={l.setor}
                  onChange={(e) => mudar(i, 'setor', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  aria-label="Cliente: praga"
                  value={l.praga}
                  onChange={(e) => mudar(i, 'praga', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  inputMode="numeric"
                  aria-label="Cliente: quantidade"
                  value={String(l.n)}
                  onChange={(e) => mudar(i, 'n', e.target.value)}
                />
              </td>
              <Apagar
                rotulo="Tirar a linha do registro do cliente"
                aoApagar={() => aoMudar(linhas.filter((_, k) => k !== i))}
              />
            </tr>
          ))}
        </Tabela>
      )}
      <div>
        <Button
          variante="fantasma"
          onClick={() => aoMudar([...linhas, { setor: '', praga: '', n: 0 }])}
        >
          <Plus className="size-4" aria-hidden /> Registro do cliente
        </Button>
      </div>
    </div>
  )
}

/** Histórico mensal: meses anteriores editáveis; o mês atual é a soma das planilhas. */
export function TabelaHistorico({
  completo,
  aoMudar,
}: {
  completo: RelatorioCompleto
  aoMudar: (linhas: MesHistorico[]) => void
}) {
  const linhas = completo.historicoMensal
  const mudar = (i: number, campo: keyof MesHistorico, valor: string) =>
    aoMudar(
      linhas.map((l, k) =>
        k === i ? { ...l, [campo]: campo === 'n' ? numero(valor) : valor } : l,
      ),
    )
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Histórico mensal de pragas</h4>
      <p className="text-sm text-texto-suave">
        Este mês: soma das planilhas de ocorrências das visitas
        {completo.pragasMes.length
          ? ` (${completo.pragasMes.map((p) => `${p.praga} ${p.n}`).join(', ')})`
          : ' (nenhuma praga)'}
        . Os meses anteriores vêm do relatório do mês passado.
      </p>
      <datalist id="pragas-planilha">
        {PRAGAS_PLANILHA.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      <Tabela cabecalho={['Mês', 'Praga', 'Total']}>
        {linhas.map((l, i) =>
          l.mes === completo.mes ? (
            <tr key={i} className="text-texto-suave">
              <td className={`${celula} py-2`}>{l.mes.split('-').reverse().join('/')}</td>
              <td className={celula}>{l.praga}</td>
              <td className={celula}>{l.n}</td>
              <td />
            </tr>
          ) : (
            <tr key={i}>
              <td className={celula}>
                <Input
                  type="month"
                  aria-label="Histórico: mês"
                  value={l.mes}
                  onChange={(e) => mudar(i, 'mes', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  list="pragas-planilha"
                  aria-label="Histórico: praga"
                  value={l.praga}
                  onChange={(e) => mudar(i, 'praga', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  inputMode="numeric"
                  aria-label="Histórico: total"
                  value={String(l.n)}
                  onChange={(e) => mudar(i, 'n', e.target.value)}
                />
              </td>
              <Apagar
                rotulo={`Tirar ${l.praga} de ${l.mes} do histórico`}
                aoApagar={() => aoMudar(linhas.filter((_, k) => k !== i))}
              />
            </tr>
          ),
        )}
      </Tabela>
      <div>
        <Button
          variante="fantasma"
          onClick={() => aoMudar([{ mes: '', praga: '', n: 0 }, ...linhas])}
        >
          <Plus className="size-4" aria-hidden /> Mês antigo
        </Button>
      </div>
    </div>
  )
}

/** Planilha de ocorrências de uma visita. */
export function PlanilhaVisita({
  id,
  linhas,
  aoMudar,
}: {
  id: string
  linhas: OcorrenciaVisita[]
  aoMudar: (linhas: OcorrenciaVisita[]) => void
}) {
  const mudar = (i: number, campo: keyof OcorrenciaVisita, valor: string) =>
    aoMudar(
      linhas.map((l, k) =>
        k === i
          ? {
              ...l,
              [campo]:
                campo === 'vivos' || campo === 'mortos'
                  ? valor.replace(/\D/g, '')
                    ? numero(valor)
                    : null
                  : valor,
            }
          : l,
      ),
    )
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] text-sm">
        <thead>
          <tr className="text-left text-texto-suave">
            <th className="px-1 py-1">Praga</th>
            <th className="w-20 px-1">Vivos</th>
            <th className="w-20 px-1">Mortos</th>
            <th className="px-1">Áreas e comentários</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={l.praga}>
              <td className="px-1 font-semibold">{l.praga}</td>
              <td className={celula}>
                <Input
                  id={i === 0 ? id : undefined}
                  inputMode="numeric"
                  aria-label={`${l.praga}: vivos`}
                  placeholder="-"
                  value={l.vivos?.toString() ?? ''}
                  onChange={(e) => mudar(i, 'vivos', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  inputMode="numeric"
                  aria-label={`${l.praga}: mortos`}
                  placeholder="-"
                  value={l.mortos?.toString() ?? ''}
                  onChange={(e) => mudar(i, 'mortos', e.target.value)}
                />
              </td>
              <td className={celula}>
                <Input
                  aria-label={`${l.praga}: áreas e comentários`}
                  value={l.comentario}
                  onChange={(e) => mudar(i, 'comentario', e.target.value)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
