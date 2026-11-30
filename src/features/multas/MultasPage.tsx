import { useMemo, useState } from 'react'
import { CarFront, RefreshCw, Search } from 'lucide-react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, formatarDataHora } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import {
  limparRenavam,
  multaPaga,
  renavamValido,
  situacaoDoPrazo,
  useAnotarMulta,
  useConsultarMultas,
  useMarcarVistas,
  useMultas,
  useSalvarRenavam,
  useVeiculosMultas,
  type Multa,
  type ResultadoConsulta,
  type VeiculoMultas,
} from './api'

type Filtro = 'abertas' | 'indicar' | 'todas'

const NOME_FILTRO: Record<Filtro, string> = {
  abertas: 'Em aberto',
  indicar: 'Falta indicar condutor',
  todas: 'Todas (inclusive pagas)',
}

/**
 * Aba Multas: o que o Detran-RS tem contra os veículos da empresa, consultado pela
 * Infosimples todo dia útil de manhã (e pelo botão "Consultar agora").
 */
export function MultasPage() {
  const [aba, setAba] = useState<'multas' | 'veiculos'>('multas')
  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Multas</h1>
          <p className="text-sm text-texto-suave">
            Consultadas no Detran-RS todo dia útil de manhã, pela placa e pelo Renavam.
          </p>
        </div>
        <div className="flex gap-1 rounded-xl border border-borda bg-white p-1">
          {(['multas', 'veiculos'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAba(a)}
              className={cn(
                'min-h-10 rounded-lg px-4 text-sm font-semibold',
                aba === a ? 'bg-verde text-white' : 'text-verde-escuro hover:bg-lima-claro',
              )}
            >
              {a === 'multas' ? 'Multas' : 'Veículos e Renavam'}
            </button>
          ))}
        </div>
      </div>
      {aba === 'multas' ? <ListaMultas irParaVeiculos={() => setAba('veiculos')} /> : <Veiculos />}
    </>
  )
}

// -----------------------------------------------------------------------------
// Multas
// -----------------------------------------------------------------------------

function ListaMultas({ irParaVeiculos }: { irParaVeiculos: () => void }) {
  const multas = useMultas()
  const veiculos = useVeiculosMultas()
  const consultar = useConsultarMultas()
  const marcarVistas = useMarcarVistas()
  const [filtro, setFiltro] = useState<Filtro>('abertas')
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState<Multa | null>(null)

  const comRenavam = veiculos.data?.filter((v) => v.ativo && v.renavam).length ?? 0
  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return (multas.data ?? []).filter((m) => {
      if (filtro !== 'todas' && (m.saiu_em || multaPaga(m.situacao))) return false
      if (filtro === 'indicar' && ['sem-prazo', 'indicado'].includes(situacaoDoPrazo(m).tipo))
        return false
      if (!termo) return true
      return [m.veiculo?.placa, m.veiculo?.sigla, m.descricao, m.local, m.tecnicos_provaveis]
        .join(' ')
        .toLowerCase()
        .includes(termo)
    })
  }, [multas.data, filtro, busca])

  const novas = (multas.data ?? []).filter((m) => !m.vista_em)
  const abertas = (multas.data ?? []).filter((m) => !m.saiu_em && !multaPaga(m.situacao))
  const totalAberto = abertas.reduce((s, m) => s + (m.valor ?? 0), 0)
  const prazoCurto = abertas.filter((m) => {
    const p = situacaoDoPrazo(m)
    return p.tipo === 'urgente' || p.tipo === 'vencido'
  }).length

  return (
    <>
      {veiculos.isSuccess && comRenavam === 0 && (
        <div className="mb-4">
          <Aviso tipo="info">
            Nenhum veículo tem Renavam ainda, então nada é consultado.{' '}
            <button type="button" className="font-semibold underline" onClick={irParaVeiculos}>
              Cadastrar o Renavam dos veículos
            </button>
          </Aviso>
        </div>
      )}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Resumo
          titulo="Em aberto"
          valor={String(abertas.length)}
          detalhe={formatarReais(totalAberto)}
        />
        <Resumo
          titulo="Prazo de indicar acabando"
          valor={String(prazoCurto)}
          detalhe="7 dias ou menos, ou vencido"
          alerta={prazoCurto > 0}
        />
        <Resumo
          titulo="Veículos consultados"
          valor={String(comRenavam)}
          detalhe={ultimaConsulta(veiculos.data)}
        />
      </div>

      <Card className="mb-4 flex flex-wrap items-end gap-3 p-4">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-semibold">
          Pesquisar
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-texto-suave"
              aria-hidden
            />
            <Input
              type="search"
              className="pl-10"
              placeholder="Placa, infração, local ou técnico"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Mostrar
          <Select value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
            {(Object.keys(NOME_FILTRO) as Filtro[]).map((f) => (
              <option key={f} value={f}>
                {NOME_FILTRO[f]}
              </option>
            ))}
          </Select>
        </label>
        <Button
          disabled={consultar.isPending || comRenavam === 0}
          onClick={() => consultar.mutate(undefined)}
        >
          <RefreshCw className={cn('size-5', consultar.isPending && 'animate-spin')} aria-hidden />
          {consultar.isPending ? 'Consultando o Detran…' : 'Consultar agora'}
        </Button>
        {novas.length > 0 && (
          <Button
            variante="secundario"
            disabled={marcarVistas.isPending}
            onClick={() => marcarVistas.mutate(novas.map((m) => m.id))}
          >
            Marcar{' '}
            {novas.length === 1 ? 'a nova como vista' : `as ${novas.length} novas como vistas`}
          </Button>
        )}
      </Card>

      {consultar.isPending && (
        <div className="mb-4">
          <Aviso tipo="info">Consultando cada veículo no Detran-RS. Pode levar até 1 minuto.</Aviso>
        </div>
      )}
      {consultar.isError && (
        <div className="mb-4">
          <Aviso tipo="erro">{mensagemDeErro(consultar.error)}</Aviso>
        </div>
      )}
      {consultar.isSuccess && <ResultadoDaConsulta {...consultar.data} />}

      {multas.isError && <Aviso tipo="erro">{mensagemDeErro(multas.error)}</Aviso>}
      {multas.isPending && <Carregando />}
      {multas.isSuccess &&
        (lista.length === 0 ? (
          <Card className="py-10 text-center text-texto-suave">
            {multas.data.length === 0
              ? 'Nenhuma multa encontrada até agora.'
              : 'Nenhuma multa com esse filtro.'}
          </Card>
        ) : (
          <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-white">
            {lista.map((m) => (
              <LinhaMulta key={m.id} m={m} abrir={() => setAberta(m)} />
            ))}
          </ul>
        ))}

      {aberta && <AnotarMulta m={aberta} fechar={() => setAberta(null)} />}
    </>
  )
}

function ultimaConsulta(veiculos: VeiculoMultas[] | undefined): string {
  const datas = (veiculos ?? []).map((v) => v.consultado_em).filter(Boolean) as string[]
  if (!datas.length) return 'Ainda não consultado'
  return `Última: ${formatarDataHora(datas.sort().at(-1))}`
}

function Resumo({
  titulo,
  valor,
  detalhe,
  alerta,
}: {
  titulo: string
  valor: string
  detalhe: string
  alerta?: boolean
}) {
  return (
    <Card className={cn('p-4', alerta && 'border-perigo/40 bg-red-50')}>
      <p className="text-sm text-texto-suave">{titulo}</p>
      <p className={cn('text-2xl font-bold', alerta && 'text-perigo')}>{valor}</p>
      <p className="text-sm text-texto-suave">{detalhe}</p>
    </Card>
  )
}

function ResultadoDaConsulta({
  resultados,
  pulados,
  aviso,
}: {
  resultados: ResultadoConsulta[]
  pulados: number
  aviso?: string
}) {
  const novas = resultados.reduce((s, r) => s + r.novas, 0)
  const falhas = resultados.filter((r) => !r.ok)
  return (
    <div className="mb-4">
      <Aviso tipo={falhas.length ? 'erro' : 'sucesso'}>
        {aviso ?? (
          <>
            {resultados.length} veículo{resultados.length === 1 ? '' : 's'} consultado
            {resultados.length === 1 ? '' : 's'}
            {novas
              ? `, ${novas} multa${novas === 1 ? ' nova' : 's novas'}`
              : ', nenhuma multa nova'}
            .
            {pulados > 0 &&
              ` ${pulados} já tinha${pulados === 1 ? '' : 'm'} sido consultado${pulados === 1 ? '' : 's'} há pouco.`}
            {falhas.map((f) => (
              <span key={f.veiculoId} className="block">
                {f.placa}: {f.mensagem}
              </span>
            ))}
          </>
        )}
      </Aviso>
    </div>
  )
}

function EtiquetaPrazo({ m }: { m: Multa }) {
  const p = situacaoDoPrazo(m)
  if (p.tipo === 'indicado')
    return <Etiqueta cor="verde">Condutor indicado em {formatarData(m.indicado_em)}</Etiqueta>
  if (p.tipo === 'sem-prazo') return null
  const ate = `${p.estimado ? '~' : ''}${formatarData(p.ate)}`
  const obs = p.estimado ? ', estimado' : ''
  if (p.tipo === 'vencido')
    return (
      <Etiqueta cor="perigo">
        Prazo de indicar {p.estimado ? 'provavelmente ' : ''}venceu em {ate} (há {p.dias} dia
        {p.dias === 1 ? '' : 's'})
      </Etiqueta>
    )
  return (
    <Etiqueta cor={p.tipo === 'urgente' ? 'amarelo' : 'alerta'}>
      Indicar condutor até {ate} (
      {p.dias === 0 ? 'hoje' : `${p.dias} dia${p.dias === 1 ? '' : 's'}`}
      {obs})
    </Etiqueta>
  )
}

function LinhaMulta({ m, abrir }: { m: Multa; abrir: () => void }) {
  const veiculo = m.veiculo
    ? `${m.veiculo.sigla ? `${m.veiculo.sigla} · ` : ''}${m.veiculo.placa}`
    : 'Veículo'
  return (
    <li className={cn('flex gap-3 px-4 py-3', !m.vista_em && 'bg-lima-claro/40')}>
      <CarFront className="mt-0.5 size-6 shrink-0 text-verde" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="font-semibold">
            {veiculo}
            {!m.vista_em && (
              <span className="ml-2 align-middle">
                <Etiqueta cor="verde">Nova</Etiqueta>
              </span>
            )}
          </p>
          <p className="text-sm text-texto-suave">
            {formatarData(m.data_infracao)} {m.hora}
          </p>
        </div>
        <p className="mt-1 text-sm">{m.descricao || 'Infração sem descrição'}</p>
        <p className="text-sm text-texto-suave">{m.local}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
          {m.valor !== null && (
            <strong className="text-verde-escuro">{formatarReais(m.valor)}</strong>
          )}
          {m.pontuacao !== null && <Etiqueta>{m.pontuacao} pontos</Etiqueta>}
          {m.situacao && (
            <Etiqueta cor={multaPaga(m.situacao) ? 'verde' : 'cinza'}>{m.situacao}</Etiqueta>
          )}
          {m.saiu_em && (
            <Etiqueta cor="verde">Saiu do Detran em {formatarDataHora(m.saiu_em)}</Etiqueta>
          )}
          {!m.saiu_em && !multaPaga(m.situacao) && <EtiquetaPrazo m={m} />}
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-texto-suave">
          <span>
            {m.condutor
              ? `Condutor: ${m.condutor}`
              : m.tecnicos_provaveis
                ? `Na agenda do dia: ${m.tecnicos_provaveis}`
                : 'Ninguém na agenda com este veículo nesse dia'}
          </span>
          <Button variante="fantasma" className="min-h-9 px-3" onClick={abrir}>
            Anotar indicação
          </Button>
        </div>
      </div>
    </li>
  )
}

function AnotarMulta({ m, fechar }: { m: Multa; fechar: () => void }) {
  const anotar = useAnotarMulta()
  const [condutor, setCondutor] = useState(m.condutor || '')
  const [indicadoEm, setIndicadoEm] = useState(m.indicado_em ?? '')
  const [observacao, setObservacao] = useState(m.observacao)

  return (
    <Modal aberto aoFechar={fechar} titulo="Indicação do condutor">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          anotar.mutate(
            { id: m.id, condutor, indicado_em: indicadoEm || null, observacao },
            { onSuccess: fechar },
          )
        }}
      >
        <p className="text-sm text-texto-suave">
          {m.veiculo?.placa} · {formatarData(m.data_infracao)} {m.hora} · {m.descricao}
        </p>
        {m.tecnicos_provaveis && (
          <Aviso tipo="info">
            Na agenda desse dia, com este veículo: <strong>{m.tecnicos_provaveis}</strong>.
          </Aviso>
        )}
        <p className="text-sm">
          A indicação é feita pelo proprietário no app Carteira Digital de Trânsito (gov.br), com o
          aceite do técnico no app dele, ou no formulário em papel que vem com a notificação. Aqui
          fica só o registro.
        </p>
        <Campo rotulo="Condutor indicado" htmlFor="condutor">
          <Input
            id="condutor"
            value={condutor}
            maxLength={120}
            onChange={(e) => setCondutor(e.target.value)}
            placeholder={m.tecnicos_provaveis || 'Nome do técnico'}
          />
        </Campo>
        <Campo rotulo="Indicado em" htmlFor="indicado-em" dica="Deixe vazio enquanto não indicar.">
          <Input
            id="indicado-em"
            type="date"
            value={indicadoEm}
            onChange={(e) => setIndicadoEm(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Observação" htmlFor="observacao">
          <Textarea
            id="observacao"
            rows={3}
            maxLength={1000}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
          />
        </Campo>
        {anotar.isError && <Aviso tipo="erro">{mensagemDeErro(anotar.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={fechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={anotar.isPending}>
            {anotar.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

// -----------------------------------------------------------------------------
// Veículos e Renavam
// -----------------------------------------------------------------------------

function Veiculos() {
  const veiculos = useVeiculosMultas()
  const [mostrarInativos, setMostrarInativos] = useState(false)

  if (veiculos.isError) return <Aviso tipo="erro">{mensagemDeErro(veiculos.error)}</Aviso>
  if (veiculos.isPending) return <Carregando />

  const lista = veiculos.data.filter((v) => mostrarInativos || v.ativo)
  return (
    <>
      <p className="mb-3 text-sm text-texto-suave">
        Os veículos são os mesmos da agenda e da OS. Só os que têm Renavam entram na consulta (cada
        consulta custa centavos na Infosimples). O Renavam está no documento do veículo (CRLV).
      </p>
      {lista.length === 0 ? (
        <Card className="py-10 text-center text-texto-suave">
          Nenhum veículo cadastrado. Cadastre os veículos na agenda (Agenda do dia → Veículos).
        </Card>
      ) : (
        <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-white">
          {lista.map((v) => (
            <LinhaVeiculo key={`${v.id}:${v.renavam ?? ''}`} v={v} />
          ))}
        </ul>
      )}
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={mostrarInativos}
          onChange={(e) => setMostrarInativos(e.target.checked)}
        />
        Mostrar veículos inativos
      </label>
    </>
  )
}

function LinhaVeiculo({ v }: { v: VeiculoMultas }) {
  const salvar = useSalvarRenavam()
  const consultar = useConsultarMultas()
  const [texto, setTexto] = useState(v.renavam ?? '')

  const limpo = limparRenavam(texto)
  const mudou = limpo !== (v.renavam ?? null)
  const valido = renavamValido(limpo)

  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <p className="font-semibold">
            {v.sigla ? `${v.sigla} · ` : ''}
            {v.placa}
            {!v.ativo && (
              <span className="ml-2 align-middle">
                <Etiqueta>Inativo</Etiqueta>
              </span>
            )}
          </p>
          <p className="text-sm text-texto-suave">{v.descricao}</p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Renavam
          <Input
            inputMode="numeric"
            className="w-44"
            value={texto}
            aria-invalid={!valido}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Só números"
          />
        </label>
        <Button
          variante={mudou ? 'primario' : 'secundario'}
          disabled={!mudou || !valido || salvar.isPending}
          onClick={() => salvar.mutate({ veiculoId: v.id, renavam: limpo })}
        >
          {salvar.isPending
            ? 'Salvando…'
            : limpo === null && v.renavam
              ? 'Tirar da consulta'
              : 'Salvar'}
        </Button>
        {v.renavam && v.ativo && (
          <Button
            variante="secundario"
            disabled={consultar.isPending || mudou}
            onClick={() => consultar.mutate(v.id)}
          >
            <RefreshCw
              className={cn('size-5', consultar.isPending && 'animate-spin')}
              aria-hidden
            />
            {consultar.isPending ? 'Consultando…' : 'Consultar'}
          </Button>
        )}
      </div>
      {!valido && <p className="mt-1 text-sm text-perigo">O Renavam tem de 9 a 11 números.</p>}
      {salvar.isError && <p className="mt-1 text-sm text-perigo">{mensagemDeErro(salvar.error)}</p>}
      {consultar.isError && (
        <p className="mt-1 text-sm text-perigo">{mensagemDeErro(consultar.error)}</p>
      )}
      {consultar.isSuccess && (
        <p className="mt-1 text-sm text-verde-escuro">
          {consultar.data.aviso ??
            consultar.data.resultados
              .map((r) =>
                r.ok ? `${r.mensagem} ${r.encontradas} multa(s), ${r.novas} nova(s).` : r.mensagem,
              )
              .join(' ')}
        </p>
      )}
      {v.renavam && (
        <p className={cn('mt-1 text-sm', v.erro ? 'text-perigo' : 'text-texto-suave')}>
          {v.erro
            ? `Última consulta com erro: ${v.erro}`
            : v.consultado_em
              ? `Consultado em ${formatarDataHora(v.consultado_em)}`
              : 'Ainda não consultado.'}
        </p>
      )}
    </li>
  )
}
