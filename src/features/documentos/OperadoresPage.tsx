import { Check, Search } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { cpfValido, formatarCpf } from '@/lib/documentos'
import { mensagemDeErro } from '@/lib/erros'
import { NOME_DO_PAPEL, type Papel } from '@/lib/papeis'

import { usePerfil } from '../auth/useAuth'

import {
  useDadosOperadores,
  useSalvarDadosOperador,
  useTecnicosAgenda,
  type DadosOperador,
  type TecnicoAgenda,
} from './operadoresApi'

const sem = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Documentos > Operadores: nome completo e CPF (e RG) de cada um, preenchidos uma vez.
 * A APR, a PET, a PT e a comunicação de serviço puxam daqui.
 */
export function OperadoresPage() {
  const operadores = useDadosOperadores()
  const agenda = useTecnicosAgenda()
  const [busca, setBusca] = useState('')

  const lista = (operadores.data ?? [])
    .filter((o) => {
      const b = sem(busca.trim())
      return !b || sem(`${o.nome} ${o.nome_completo}`).includes(b)
    })
    // Operadores primeiro; depois o escritório (que assina como supervisor).
    .sort(
      (a, b) =>
        Number(a.papel !== 'operador') - Number(b.papel !== 'operador') ||
        a.nome.localeCompare(b.nome),
    )
  const faltando = (operadores.data ?? []).filter(
    (o) => o.papel === 'operador' && (!o.nome_completo || !o.cpf),
  ).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Dados dos operadores</h2>
          <p className="text-sm text-texto-suave">
            Nome completo, CPF e o número na agenda de cada um. A APR, a PET, a PT e a comunicação
            de serviço já puxam daqui ao escolher o técnico; o número liga a pessoa à agenda do dia,
            às presenças e às multas.
          </p>
        </div>
        <label className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-suave"
            aria-hidden
          />
          <Input
            aria-label="Buscar operador"
            placeholder="Buscar pelo nome"
            className="pl-9"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </label>
      </div>
      {faltando > 0 && (
        <Aviso tipo="info">
          {faltando === 1
            ? '1 operador ainda está sem nome completo ou CPF.'
            : `${faltando} operadores ainda estão sem nome completo ou CPF.`}
        </Aviso>
      )}
      {operadores.isError && <Aviso tipo="erro">{mensagemDeErro(operadores.error)}</Aviso>}
      {operadores.isPending && <Carregando />}
      <div className="flex flex-col gap-2">
        {lista.map((o) => (
          <LinhaOperador
            // Recomeça a linha quando o número muda (inclusive quando outro pegou o número dele).
            key={`${o.id}|${o.numero}`}
            operador={o}
            agenda={agenda.data ?? []}
            nomes={new Map((operadores.data ?? []).map((x) => [x.id, x.nome]))}
          />
        ))}
        {operadores.data && lista.length === 0 && (
          <p className="text-sm text-texto-suave">Ninguém com esse nome.</p>
        )}
      </div>
    </div>
  )
}

function LinhaOperador({
  operador: o,
  agenda,
  nomes,
}: {
  operador: DadosOperador
  agenda: TecnicoAgenda[]
  nomes: Map<string, string>
}) {
  const salvar = useSalvarDadosOperador()
  // O vendedor consulta; quem altera é o escritório.
  const soConsulta = usePerfil().papel === 'vendedor'
  const [f, setF] = useState({
    nome_completo: o.nome_completo,
    cpf: o.cpf ? formatarCpf(o.cpf) : '',
    rg: o.rg,
    numero: o.numero === null ? '' : String(o.numero),
  })
  const numero = f.numero ? Number(f.numero) : null
  const numeroMudou = numero !== o.numero
  const [salvo, setSalvo] = useState(false)
  const mudou =
    f.nome_completo.trim() !== o.nome_completo ||
    f.cpf.replace(/\D/g, '') !== o.cpf ||
    f.rg.trim() !== o.rg ||
    numeroMudou
  const cpfNumeros = f.cpf.replace(/\D/g, '')
  const erroCpf = cpfNumeros && !cpfValido(cpfNumeros) ? 'CPF inválido' : null
  const completo = !!o.nome_completo && !!o.cpf

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{o.nome}</p>
        <span className="text-sm text-texto-suave">
          {NOME_DO_PAPEL[o.papel as Papel] ?? o.papel}
        </span>
        {o.numero !== null && <Etiqueta>Nº {o.numero} na agenda</Etiqueta>}
        {completo ? (
          <Etiqueta cor="verde">Completo</Etiqueta>
        ) : (
          <Etiqueta cor="alerta">Falta {!o.nome_completo ? 'nome completo' : 'CPF'}</Etiqueta>
        )}
      </div>
      {soConsulta ? (
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-texto-suave">Nome completo</dt>
          <dd>{o.nome_completo || '—'}</dd>
          <dt className="text-texto-suave">CPF</dt>
          <dd>{o.cpf ? formatarCpf(o.cpf) : '—'}</dd>
          <dt className="text-texto-suave">RG</dt>
          <dd>{o.rg || '—'}</dd>
        </dl>
      ) : (
        <form
          className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start"
          onSubmit={(e) => {
            e.preventDefault()
            if (erroCpf || !mudou) return
            setSalvo(false)
            salvar.mutate(
              { id: o.id, ...f, numero, numeroMudou },
              { onSuccess: () => setSalvo(true) },
            )
          }}
        >
          <Input
            aria-label={`Nome completo de ${o.nome}`}
            placeholder="Nome completo"
            value={f.nome_completo}
            maxLength={120}
            onChange={(e) => setF({ ...f, nome_completo: e.target.value })}
          />
          <div className="flex flex-col gap-1">
            <Input
              aria-label={`CPF de ${o.nome}`}
              placeholder="CPF"
              inputMode="numeric"
              value={f.cpf}
              aria-invalid={!!erroCpf}
              onChange={(e) => setF({ ...f, cpf: formatarCpf(e.target.value) })}
            />
            {erroCpf && (
              <p className="text-sm text-perigo" role="alert">
                {erroCpf}
              </p>
            )}
          </div>
          <Input
            aria-label={`RG de ${o.nome}`}
            placeholder="RG (opcional)"
            value={f.rg}
            maxLength={30}
            onChange={(e) => setF({ ...f, rg: e.target.value })}
          />
          <Select
            aria-label={`Número de ${o.nome} na agenda`}
            value={f.numero}
            onChange={(e) => setF({ ...f, numero: e.target.value })}
          >
            <option value="">Nº na agenda…</option>
            {agenda.map((t) => {
              const deOutro = t.usuario_id && t.usuario_id !== o.id ? nomes.get(t.usuario_id) : null
              return (
                <option key={t.numero} value={t.numero}>
                  {t.numero} · {t.nome}
                  {!t.ativo ? ' (inativo)' : ''}
                  {deOutro ? ` (hoje: ${deOutro})` : ''}
                </option>
              )
            })}
          </Select>
          <Button type="submit" disabled={!mudou || !!erroCpf || salvar.isPending}>
            {salvar.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </form>
      )}
      {salvo && !mudou && (
        <p className="flex items-center gap-1 text-sm text-verde">
          <Check className="size-4" aria-hidden /> Salvo
        </p>
      )}
      {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
    </Card>
  )
}
