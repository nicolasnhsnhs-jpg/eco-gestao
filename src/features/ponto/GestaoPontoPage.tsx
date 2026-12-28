import {
  Check,
  FileDown,
  Image as IconeFoto,
  Plus,
  Power,
  TriangleAlert,
  Undo2,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, formatarDataHora, hojeISO, mesDe, somarDias } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import {
  useAjustarBatida,
  useAjustes,
  useAjustesPendentes,
  useBatidas,
  useConferencias,
  useConferir,
  useDecidirAjuste,
  useDecidirExtraAlmoco,
  useDefinirPontoAtivo,
  useEscalasPonto,
  useExtrasAlmoco,
  useFeriados,
  useFuncionariosPonto,
  usePedirAjuste,
  usePessoasAtivas,
  usePontoAtivo,
  useUrlFoto,
  type Marcacao,
} from './api'
import { CadastroPontoAba } from './CadastroPontoAba'
import { gerarEspelho } from './espelho'
import {
  diasDoMes,
  ehMadrugada,
  hhmm,
  horaDaBatida,
  horarioDoDia,
  textoHorario,
  JANELA_MIN,
  minutosDe,
  minutosLocais,
  montarDias,
  nomeDaBatida,
  conferePosicao,
  desvio,
  posicoesDoDia,
  diaDaSemana,
  totalizar,
  type BatidaDia,
  type CadastroPonto,
  type DiaPonto,
} from './regras'

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

type Aba = 'hoje' | 'mes' | 'pedidos' | 'almoco' | 'cadastro'

const ABAS: { aba: Aba; rotulo: string }[] = [
  { aba: 'hoje', rotulo: 'Hoje' },
  { aba: 'mes', rotulo: 'Mês' },
  { aba: 'pedidos', rotulo: 'Pedidos' },
  { aba: 'almoco', rotulo: 'Extras do almoço' },
  { aba: 'cadastro', rotulo: 'Cadastro' },
]

const LIBERADO: Record<string, string> = {
  local: 'No local',
  ip: 'Internet da empresa',
  viagem: 'Em viagem (agenda)',
  liberacao: 'Liberação',
  intervalo: 'Almoço (qualquer lugar)',
}

/** Gestão do ponto: só o Administrador. */
export function GestaoPontoPage() {
  const [aba, setAba] = useState<Aba>('hoje')
  const pendentes = useAjustesPendentes(true)

  return (
    <>
      <PageHeader
        titulo="Controle de ponto"
        descricao="Batidas, conferência, ajustes e espelho do mês."
        acoes={
          <Link to="/ponto">
            <Button variante="secundario">Bater ponto</Button>
          </Link>
        }
      />
      <AtivarPonto />
      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-borda bg-white p-1">
        {ABAS.map((a) => (
          <button
            key={a.aba}
            type="button"
            onClick={() => setAba(a.aba)}
            className={cn(
              'flex min-h-10 flex-1 items-center justify-center gap-1 rounded-lg px-3 text-sm font-semibold whitespace-nowrap',
              aba === a.aba ? 'bg-verde text-white' : 'text-texto-suave hover:bg-lima-claro',
            )}
          >
            {a.rotulo}
            {a.aba === 'pedidos' && !!pendentes.data?.length && (
              <span className="rounded-full bg-yellow-300 px-1.5 text-xs text-yellow-950">
                {pendentes.data.length}
              </span>
            )}
          </button>
        ))}
      </nav>
      {aba === 'hoje' && <MesAba unicoDia />}
      {aba === 'mes' && <MesAba />}
      {aba === 'pedidos' && <PedidosAba />}
      {aba === 'almoco' && <ExtrasAlmocoAba />}
      {aba === 'cadastro' && <CadastroPontoAba />}
    </>
  )
}

// ---------------------------------------------------------------------------
// Ativar / desativar a operação do ponto
// ---------------------------------------------------------------------------
function AtivarPonto() {
  const ativo = usePontoAtivo()
  const definir = useDefinirPontoAtivo()
  const [confirmar, setConfirmar] = useState(false)

  if (ativo.isPending) return null
  if (ativo.isError) return <Aviso tipo="erro">{mensagemDeErro(ativo.error)}</Aviso>
  const valendo = ativo.data

  return (
    <Card
      className={cn(
        'mb-6 flex flex-wrap items-center gap-3',
        valendo ? 'border-verde bg-lima-claro' : 'border-yellow-500 bg-yellow-50',
      )}
    >
      <Power
        className={cn('size-6 shrink-0', valendo ? 'text-verde-escuro' : 'text-yellow-700')}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {valendo ? 'Ponto ativado: está valendo' : 'Ponto desativado: ainda não está valendo'}
        </p>
        <p className="text-sm text-texto-suave">
          {valendo
            ? 'Os funcionários veem o menu Ponto, recebem o aviso de bater e as batidas contam.'
            : 'Ninguém consegue bater e o menu Ponto não aparece para os funcionários. Dá para deixar o cadastro, os horários e o local prontos.'}
        </p>
        {definir.isError && <Aviso tipo="erro">{mensagemDeErro(definir.error)}</Aviso>}
      </div>
      <Button
        variante={valendo ? 'secundario' : 'primario'}
        disabled={definir.isPending}
        onClick={() => setConfirmar(true)}
      >
        {valendo ? 'Desativar o ponto' : 'Ativar operação do ponto'}
      </Button>
      <Modal
        aberto={confirmar}
        titulo={valendo ? 'Desativar o ponto?' : 'Ativar a operação do ponto?'}
        aoFechar={() => setConfirmar(false)}
      >
        <p className="mb-4">
          {valendo
            ? 'Os funcionários deixam de conseguir bater o ponto e o menu Ponto some para eles. As batidas já feitas continuam guardadas.'
            : 'A partir de agora o ponto passa a valer: os funcionários veem o menu Ponto, recebem o aviso "Hora de bater o ponto" e cada batida fica gravada para sempre (não pode ser apagada).'}
        </p>
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={() => setConfirmar(false)}>
            Cancelar
          </Button>
          <Button
            disabled={definir.isPending}
            onClick={() => definir.mutate(!valendo, { onSuccess: () => setConfirmar(false) })}
          >
            {valendo ? 'Desativar' : 'Ativar'}
          </Button>
        </div>
      </Modal>
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Mês (e Hoje = o mês só com o dia de hoje)
// ---------------------------------------------------------------------------
function MesAba({ unicoDia = false }: { unicoDia?: boolean }) {
  const hoje = hojeISO()
  const [mes, setMes] = useState(mesDe(hoje))
  const [aberto, setAberto] = useState<string | null>(null)
  const inicio = unicoDia ? hoje : `${mes}-01`
  const dias = unicoDia ? [hoje] : diasDoMes(mes, hoje)
  const fim = dias[dias.length - 1] ?? inicio

  const funcionarios = useFuncionariosPonto()
  const pessoas = usePessoasAtivas()
  const batidas = useBatidas(null, inicio, fim)
  const ajustes = useAjustes(null, inicio, fim)
  const feriados = useFeriados(inicio, fim)
  const conferencias = useConferencias(inicio, fim)
  const extras = useExtrasAlmoco(null, inicio, fim)
  const escalas = useEscalasPonto(null, inicio, fim)

  const consultas = [
    funcionarios,
    pessoas,
    batidas,
    ajustes,
    feriados,
    conferencias,
    extras,
    escalas,
  ]
  const carregando = consultas.some((q) => q.isPending)
  const erro = consultas.find((q) => q.isError)?.error

  const linhas = useMemo(() => {
    if (carregando || erro) return []
    const nomes = new Map(pessoas.data!.map((p) => [p.id, p.nome]))
    return funcionarios
      .data!.filter((f) => f.ativo)
      .map((f) => {
        const conf = new Map(
          conferencias
            .data!.filter((c) => c.perfil_id === f.perfil_id)
            .map((c) => [c.data, c.conferido_em] as const),
        )
        const ds = montarDias(
          dias,
          batidas.data!.filter((b) => b.perfil_id === f.perfil_id),
          ajustes.data!.filter((a) => a.perfil_id === f.perfil_id),
          f,
          feriados.data!,
          conf,
          extras.data!.filter((e) => e.perfil_id === f.perfil_id),
          escalas.data!.get(f.perfil_id),
        )
        return { f, nome: nomes.get(f.perfil_id) ?? '—', dias: ds, total: totalizar(ds) }
      })
      .sort((a, b) => a.nome.localeCompare(b.nome))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    carregando,
    erro,
    funcionarios.data,
    pessoas.data,
    batidas.data,
    ajustes.data,
    feriados.data,
    conferencias.data,
    extras.data,
    escalas.data,
    inicio,
    fim,
  ])

  const selecionado = linhas.find((l) => l.f.perfil_id === aberto)

  return (
    <div className="flex flex-col gap-4">
      {!unicoDia && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="month"
            aria-label="Mês"
            value={mes}
            max={mesDe(hoje)}
            onChange={(e) => e.target.value && setMes(e.target.value)}
            className="min-h-10 w-auto"
          />
        </div>
      )}
      {erro && <Aviso tipo="erro">{mensagemDeErro(erro)}</Aviso>}
      {carregando && <Carregando />}
      {!carregando && !erro && linhas.length === 0 && (
        <Card className="py-10 text-center text-texto-suave">
          Ninguém cadastrado no ponto ainda. Vá em Cadastro.
        </Card>
      )}

      {unicoDia ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {linhas.map((l) => {
            const d = l.dias[0]
            return (
              <Card
                key={l.f.perfil_id}
                className={cn(
                  'flex flex-col gap-2',
                  d?.precisaConferir && 'ring-2 ring-yellow-400',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{l.nome}</p>
                  {d?.precisaConferir && <Etiqueta cor="amarelo">Conferir</Etiqueta>}
                  {d?.conferido && <Etiqueta cor="verde">Conferido</Etiqueta>}
                </div>
                <BatidasDoDia dia={d} cadastro={l.f} marcacoes={batidas.data ?? []} />
                <Button
                  variante="secundario"
                  className="min-h-9 self-start text-sm"
                  onClick={() => setAberto(l.f.perfil_id)}
                >
                  Abrir o dia
                </Button>
              </Card>
            )
          })}
        </div>
      ) : (
        linhas.length > 0 && (
          <Card className="overflow-x-auto p-0">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-fundo-suave text-left text-xs text-texto-suave">
                <tr>
                  <th className="p-2">Funcionário</th>
                  <th className="p-2">Trabalhado</th>
                  <th className="p-2">Previsto</th>
                  <th className="p-2">Extra 50%</th>
                  <th className="p-2">Extra 100%</th>
                  <th
                    className="p-2"
                    title="Anotada por quem não almoçou; já está dentro das extras"
                  >
                    Extra almoço
                  </th>
                  <th
                    className="p-2"
                    title="Almoço batido mais longo que o previsto; já está dentro das faltas"
                  >
                    Atraso almoço
                  </th>
                  <th className="p-2">Faltas</th>
                  <th className="p-2">Saldo</th>
                  <th className="p-2">Conferir</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => {
                  const conferir = l.dias.filter((d) => d.precisaConferir).length
                  return (
                    <tr
                      key={l.f.perfil_id}
                      className="cursor-pointer border-t border-borda hover:bg-lima-claro/40"
                      onClick={() => setAberto(l.f.perfil_id)}
                    >
                      <td className="p-2 font-semibold">{l.nome}</td>
                      <td className="p-2 tabular-nums">{hhmm(l.total.trabalhado)}</td>
                      <td className="p-2 tabular-nums">{hhmm(l.total.previsto)}</td>
                      <td
                        className={cn(
                          'p-2 tabular-nums',
                          l.total.diasAcimaDoLimite && 'font-bold text-perigo',
                        )}
                      >
                        {hhmm(l.total.extra50)}
                      </td>
                      <td className="p-2 tabular-nums">{hhmm(l.total.extra100)}</td>
                      <td className="p-2 tabular-nums">
                        {l.total.extraAlmoco ? hhmm(l.total.extraAlmoco) : ''}
                      </td>
                      <td
                        className={cn(
                          'p-2 tabular-nums',
                          l.total.atrasoAlmoco > 0 && 'font-semibold text-perigo',
                        )}
                      >
                        {l.total.atrasoAlmoco ? hhmm(l.total.atrasoAlmoco) : ''}
                        {l.total.diasSemBatidaAlmoco > 0 && (
                          <span
                            className="ml-1 text-xs font-normal text-alerta"
                            title="Dias sem bater o almoço"
                          >
                            ({l.total.diasSemBatidaAlmoco} sem bater)
                          </span>
                        )}
                      </td>
                      <td className="p-2 tabular-nums">{hhmm(l.total.falta)}</td>
                      <td
                        className={cn(
                          'p-2 tabular-nums',
                          l.total.saldo < 0 ? 'text-perigo' : 'text-verde-escuro',
                        )}
                      >
                        {hhmm(l.total.saldo)}
                      </td>
                      <td className="p-2">
                        {conferir > 0 && <Etiqueta cor="amarelo">{conferir} dia(s)</Etiqueta>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
        )
      )}

      <Modal
        aberto={!!selecionado}
        aoFechar={() => setAberto(null)}
        titulo={selecionado?.nome ?? ''}
      >
        {selecionado && (
          <DetalheFuncionario
            nome={selecionado.nome}
            mes={unicoDia ? mesDe(hoje) : mes}
            cadastro={selecionado.f}
            dias={selecionado.dias}
            marcacoes={batidas.data!.filter((b) => b.perfil_id === selecionado.f.perfil_id)}
            comEspelho={!unicoDia}
          />
        )}
      </Modal>
    </div>
  )
}

function BatidasDoDia({
  dia,
  cadastro,
  marcacoes,
  aoVerFoto,
}: {
  dia: DiaPonto | undefined
  cadastro: CadastroPonto
  marcacoes: Marcacao[]
  aoVerFoto?: (m: Marcacao) => void
}) {
  if (!dia || dia.batidas.length === 0) {
    return <p className="text-sm text-texto-suave">{dia?.feriado ? 'Feriado' : 'Sem batidas'}</p>
  }
  const porId = new Map(marcacoes.map((m) => [m.id, m]))
  const posicoes = posicoesDoDia(
    dia.batidas.filter((b) => !b.desconsiderada).map((b) => b.minutos),
    horarioDoDia(cadastro, dia.escala, dia.data),
  )
  let pos = 0
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {dia.batidas.map((b) => {
        const posicao = b.desconsiderada ? -1 : posicoes[pos++]
        const d =
          posicao >= 0 && (dia.previsto > 0 || dia.escala) && conferePosicao(posicao)
            ? desvio(horarioDoDia(cadastro, dia.escala, dia.data), posicao, b.minutos)
            : null
        const fora = d !== null && Math.abs(d) > JANELA_MIN
        const m = porId.get(b.id)
        const rostoRuim = m?.face_confere === false
        return (
          <button
            key={b.id}
            type="button"
            disabled={!m || !aoVerFoto}
            onClick={() => m && aoVerFoto?.(m)}
            title={posicao >= 0 ? nomeDaBatida(posicao) : 'Desconsiderada'}
            className={cn(
              'rounded-lg border px-2 py-1 text-sm tabular-nums',
              b.desconsiderada && 'border-borda text-texto-suave line-through',
              !b.desconsiderada &&
                (fora || rostoRuim) &&
                'border-yellow-500 bg-yellow-100 font-semibold',
              !b.desconsiderada && !fora && !rostoRuim && 'border-borda bg-white',
              !b.original && 'border-dashed',
            )}
          >
            {horaDaBatida(b.minutos)}
            {!b.original && '*'}
            {rostoRuim && ' ⚠'}
          </button>
        )
      })}
      {dia.escala && (
        <span className="text-xs text-texto-suave">
          escala: entra {hhmm(dia.escala.inicio)}, sai {horaDaBatida(dia.escala.fim)}
        </span>
      )}
      {dia.almocoPresumido > 0 && (
        <span className="text-xs text-texto-suave">
          {dia.faltaUmaAlmoco
            ? `falta uma batida do almoço: descontado o intervalo de ${hhmm(dia.almocoPresumido)}`
            : `sem batida do almoço: descontado ${cadastro.saida_intervalo.slice(0, 5)}–${cadastro.volta_intervalo.slice(0, 5)}`}
        </span>
      )}
    </div>
  )
}

function DetalheFuncionario({
  nome,
  mes,
  cadastro,
  dias,
  marcacoes,
  comEspelho,
}: {
  /** O espelho é do mês inteiro: não aparece na aba Hoje. */
  comEspelho: boolean
  nome: string
  mes: string
  cadastro: CadastroPonto & {
    perfil_id: string
    cpf: string | null
    empregador_nome: string
    empregador_cnpj: string | null
  }
  dias: DiaPonto[]
  marcacoes: Marcacao[]
}) {
  const [foto, setFoto] = useState<Marcacao | null>(null)
  const [ajustar, setAjustar] = useState<DiaPonto | null>(null)
  const [gerando, setGerando] = useState(false)
  const conferir = useConferir()
  const total = totalizar(dias)
  const horario = textoHorario(cadastro, ' / ')

  async function baixarEspelho() {
    setGerando(true)
    try {
      const blob = await gerarEspelho({
        mes,
        nome,
        cpf: cadastro.cpf,
        empregadorNome: cadastro.empregador_nome,
        empregadorCnpj: cadastro.empregador_cnpj,
        horario,
        dias,
      })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Espelho de ponto ${mes} - ${nome}.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10000)
    } finally {
      setGerando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-texto-suave">
        Horário {horario} · Trabalhado {hhmm(total.trabalhado)} · Extra{' '}
        {hhmm(total.extra50 + total.extra100)}
      </p>
      {comEspelho && (
        <Button
          variante="secundario"
          onClick={baixarEspelho}
          disabled={gerando}
          className="self-start"
        >
          <FileDown className="size-4" aria-hidden />{' '}
          {gerando ? 'Gerando…' : 'Espelho do mês (PDF)'}
        </Button>
      )}
      {conferir.isError && <Aviso tipo="erro">{mensagemDeErro(conferir.error)}</Aviso>}
      <div className="flex flex-col divide-y divide-borda">
        {[...dias].reverse().map((d) =>
          // Folga (sábado, domingo) ou feriado sem batida: uma linha só, cinza. Também dá para
          // ajustar: quem trabalhou na folga e não bateu tem os horários lançados pela gestão.
          d.previsto === 0 && d.batidas.length === 0 ? (
            <div key={d.data} className="flex items-center gap-2 py-1.5 text-sm text-texto-suave">
              <span className="font-semibold">{formatarData(d.data).slice(0, 5)}</span>
              <span>{SEMANA[diaDaSemana(d.data)]}</span>
              <span>· {d.feriado ? 'Feriado' : 'Folga'}</span>
              <Button
                variante="fantasma"
                className="ml-auto min-h-9 text-sm"
                aria-label={`Ajustar ${formatarData(d.data)}`}
                onClick={() => setAjustar(d)}
              >
                Ajustar
              </Button>
            </div>
          ) : (
            <div
              key={d.data}
              className={cn('flex flex-col gap-1.5 py-2', d.precisaConferir && 'bg-yellow-50 px-2')}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{formatarData(d.data).slice(0, 5)}</span>
                <span className="text-sm text-texto-suave">{SEMANA[diaDaSemana(d.data)]}</span>
                {d.feriado && <Etiqueta>Feriado</Etiqueta>}
                {d.incompleto && <Etiqueta cor="alerta">Falta batida</Etiqueta>}
                {d.intervaloCurto && <Etiqueta cor="alerta">Almoço curto</Etiqueta>}
                {d.acimaDoLimite && <Etiqueta cor="perigo">Acima do limite de extra</Etiqueta>}
                {d.rostoDuvidoso && <Etiqueta cor="alerta">Rosto não conferiu</Etiqueta>}
                {d.foraDoHorario > 0 && <Etiqueta cor="amarelo">Fora do horário</Etiqueta>}
                {d.extraAlmoco > 0 && (
                  <Etiqueta cor="verde">Extra do almoço +{hhmm(d.extraAlmoco)}</Etiqueta>
                )}
                {d.conflitoAlmoco && <Etiqueta cor="perigo">Conflito no almoço</Etiqueta>}
                {d.semBatidaAlmoco && (
                  <Etiqueta cor={d.faltaUmaAlmoco ? 'alerta' : 'cinza'}>
                    {d.faltaUmaAlmoco ? 'Falta uma batida do almoço' : 'Sem batida do almoço'}
                  </Etiqueta>
                )}
                {d.atrasoAlmoco > 0 && (
                  <Etiqueta cor="alerta">
                    Atraso na volta do almoço +{hhmm(d.atrasoAlmoco)}
                  </Etiqueta>
                )}
                {d.antecipada > 0 && d.batidas.length > 1 && (
                  <Etiqueta cor={d.antecipadaAprovada ? 'verde' : undefined}>
                    {d.antecipadaAprovada
                      ? `Antes do horário +${hhmm(d.antecipada)}: extra aprovada`
                      : `Antes do horário ${hhmm(d.antecipada)}: não conta`}
                  </Etiqueta>
                )}
                {d.conferido && <Etiqueta cor="verde">Conferido</Etiqueta>}
                <span className="ml-auto text-xs text-texto-suave tabular-nums">
                  {hhmm(d.trabalhado)}
                  {d.extra50 + d.extra100 > 0 && ` · +${hhmm(d.extra50 + d.extra100)}`}
                  {d.falta > 0 && ` · −${hhmm(d.falta)}`}
                </span>
              </div>
              <BatidasDoDia dia={d} cadastro={cadastro} marcacoes={marcacoes} aoVerFoto={setFoto} />
              {d.anotacaoAlmoco && (
                <p className="flex items-start gap-1.5 text-sm text-texto-suave">
                  <UtensilsCrossed className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Não almoçou: {d.anotacaoAlmoco.motivo}
                </p>
              )}
              {d.conflitoAlmoco && <p className="text-sm text-perigo">{d.conflitoAlmoco}</p>}
              <div className="flex flex-wrap gap-2">
                {d.precisaConferir && (
                  <Button
                    className="min-h-9 text-sm"
                    disabled={conferir.isPending}
                    onClick={() =>
                      conferir.mutate({
                        perfilId: cadastro.perfil_id,
                        data: d.data,
                        conferido: true,
                      })
                    }
                  >
                    <Check className="size-4" aria-hidden /> Conferido
                  </Button>
                )}
                {d.conferido && (
                  <Button
                    variante="fantasma"
                    className="min-h-9 text-sm"
                    onClick={() =>
                      conferir.mutate({
                        perfilId: cadastro.perfil_id,
                        data: d.data,
                        conferido: false,
                      })
                    }
                  >
                    Desfazer conferência
                  </Button>
                )}
                <Button
                  variante="secundario"
                  className="min-h-9 text-sm"
                  onClick={() => setAjustar(d)}
                >
                  Ajustar
                </Button>
              </div>
            </div>
          ),
        )}
      </div>

      <FotoBatida marcacao={foto} aoFechar={() => setFoto(null)} />
      {ajustar && (
        <AjustarDia
          perfilId={cadastro.perfil_id}
          cadastro={cadastro}
          dia={ajustar}
          aoFechar={() => setAjustar(null)}
        />
      )}
    </div>
  )
}

function FotoBatida({ marcacao, aoFechar }: { marcacao: Marcacao | null; aoFechar: () => void }) {
  const url = useUrlFoto(marcacao?.selfie_path)
  return (
    <Modal aberto={!!marcacao} aoFechar={aoFechar} titulo="Batida">
      {marcacao && (
        <div className="flex flex-col gap-3 text-sm">
          {url.data ? (
            <img src={url.data} alt="Selfie da batida" className="mx-auto max-h-80 rounded-xl" />
          ) : (
            <IconeFoto className="mx-auto size-10 text-texto-suave" aria-hidden />
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-texto-suave">Quando</dt>
            <dd>
              {formatarDataHora(marcacao.momento)} ({hhmm(minutosLocais(marcacao.momento))})
            </dd>
            <dt className="text-texto-suave">NSR</dt>
            <dd>{marcacao.nsr}</dd>
            <dt className="text-texto-suave">Aceita por</dt>
            <dd>
              {LIBERADO[marcacao.liberado_por] ?? marcacao.liberado_por}
              {marcacao.distancia_m != null && ` · ${marcacao.distancia_m} m da empresa`}
            </dd>
            <dt className="text-texto-suave">Rosto</dt>
            <dd>
              {marcacao.face_confere == null
                ? 'Sem comparação'
                : marcacao.face_confere
                  ? `Confere (${marcacao.face_distancia?.toFixed(2)})`
                  : `Não confere (${marcacao.face_distancia?.toFixed(2)})`}
            </dd>
            <dt className="text-texto-suave">Aparelho</dt>
            <dd>
              {marcacao.origem === 'aparelho_empresa' ? 'Celular da empresa' : 'Celular próprio'}
            </dd>
          </dl>
          {marcacao.latitude != null && (
            <a
              className="font-semibold text-verde-escuro underline"
              href={`https://www.google.com/maps?q=${marcacao.latitude},${marcacao.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              Ver no mapa
            </a>
          )}
        </div>
      )}
    </Modal>
  )
}

type Escolha =
  { tipo: 'batida'; batida: BatidaDia; nome: string } | { tipo: 'incluir' } | { tipo: 'antecipada' }

/**
 * Ajuste do dia em dois passos: primeiro aparecem os horários batidos e a gestão clica
 * no que quer mudar (trocar o horário ou tirar); "Incluir" fica só para a batida que
 * faltou, e avisa se já existe uma batida perto (evita lançar duas entradas).
 */
function AjustarDia({
  perfilId,
  cadastro,
  dia,
  aoFechar,
}: {
  perfilId: string
  cadastro: CadastroPonto
  dia: DiaPonto
  aoFechar: () => void
}) {
  const pedir = usePedirAjuste()
  const ajustarBatida = useAjustarBatida()
  const [escolha, setEscolha] = useState<Escolha | null>(null)
  const [hora, setHora] = useState('')
  const [tirar, setTirar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const podeAprovarAntecipada = dia.antecipada > 0 && !dia.antecipadaAprovada
  const validas = dia.batidas.filter((b) => !b.desconsiderada)
  const posicoes = posicoesDoDia(
    validas.map((b) => b.minutos),
    horarioDoDia(cadastro, dia.escala, dia.data),
  )
  const salvando = pedir.isPending || ajustarBatida.isPending
  const erro = pedir.error ?? ajustarBatida.error

  function escolher(e: Escolha) {
    setEscolha(e)
    setTirar(false)
    setHora(e.tipo === 'batida' ? hhmm(e.batida.minutos % 1440) : '')
    pedir.reset()
    ajustarBatida.reset()
  }

  // Incluir: batida já existente a menos de 1 hora do horário digitado.
  const perto =
    escolha?.tipo === 'incluir' && /^\d{2}:\d{2}$/.test(hora)
      ? validas.find((b) => Math.abs((b.minutos % 1440) - minutosDe(hora)) < 60)
      : undefined

  function salvar() {
    if (!escolha) return
    if (escolha.tipo === 'batida') {
      ajustarBatida.mutate(
        {
          perfilId,
          data: dia.data,
          batida: { id: escolha.batida.id, original: escolha.batida.original },
          novaHora: tirar ? null : hora,
          motivo,
        },
        { onSuccess: aoFechar },
      )
      return
    }
    pedir.mutate(
      escolha.tipo === 'antecipada'
        ? { perfil_id: perfilId, data: dia.data, tipo: 'antecipada', motivo, status: 'aprovado' }
        : {
            perfil_id: perfilId,
            data: dia.data,
            tipo: 'incluir',
            hora,
            motivo,
            status: 'aprovado',
          },
      { onSuccess: aoFechar },
    )
  }

  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Ajustar ${formatarData(dia.data)}`}>
      {!escolha ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm">
            <strong>Clique no horário que quer ajustar.</strong>
          </p>
          {dia.batidas.length === 0 ? (
            <p className="text-sm text-texto-suave">Nenhuma batida neste dia.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {dia.batidas.map((b) => {
                if (b.desconsiderada)
                  return (
                    <p key={b.id} className="px-3 text-sm text-texto-suave line-through">
                      {horaDaBatida(b.minutos)} (desconsiderada)
                    </p>
                  )
                const nome = nomeDaBatida(posicoes[validas.indexOf(b)] ?? 0)
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => escolher({ tipo: 'batida', batida: b, nome })}
                    className={cn(
                      'flex min-h-12 items-center justify-between rounded-xl border bg-white px-4 text-left hover:border-verde hover:bg-fundo-suave',
                      b.original ? 'border-borda' : 'border-dashed border-borda',
                    )}
                  >
                    <span className="text-lg font-bold tabular-nums">
                      {horaDaBatida(b.minutos)}
                      {!b.original && '*'}
                    </span>
                    <span className="text-sm text-texto-suave">
                      {nome}
                      {!b.original && ' · incluída por ajuste'}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
          <div className="flex flex-col gap-2 border-t border-borda pt-3">
            <Button variante="secundario" onClick={() => escolher({ tipo: 'incluir' })}>
              <Plus className="size-4" aria-hidden /> Incluir uma batida que faltou
            </Button>
            {podeAprovarAntecipada && (
              <Button variante="fantasma" onClick={() => escolher({ tipo: 'antecipada' })}>
                Contar como extra os {hhmm(dia.antecipada)} antes do horário
              </Button>
            )}
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            salvar()
          }}
        >
          <button
            type="button"
            className="self-start text-sm font-semibold text-verde-escuro underline"
            onClick={() => setEscolha(null)}
          >
            ← Voltar aos horários
          </button>

          {escolha.tipo === 'batida' && (
            <>
              <p>
                {escolha.nome} das{' '}
                <strong className="tabular-nums">{horaDaBatida(escolha.batida.minutos)}</strong>
                {!escolha.batida.original && ' (incluída por ajuste)'}
              </p>
              <fieldset className="flex flex-col gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    className="accent-verde"
                    checked={!tirar}
                    onChange={() => setTirar(false)}
                  />
                  Trocar o horário
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    className="accent-verde"
                    checked={tirar}
                    onChange={() => setTirar(true)}
                  />
                  Tirar esta batida (bateu ou foi lançada duas vezes)
                </label>
              </fieldset>
              {!tirar && (
                <Campo rotulo="Horário certo" obrigatorio>
                  <Input
                    type="time"
                    value={hora}
                    onChange={(e) => setHora(e.target.value)}
                    required
                  />
                </Campo>
              )}
            </>
          )}

          {escolha.tipo === 'incluir' && (
            <>
              <Campo rotulo="Hora da batida que faltou" obrigatorio>
                <Input
                  type="time"
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                  required
                />
              </Campo>
              {perto && (
                <Aviso tipo="erro">
                  Já tem batida às {horaDaBatida(perto.minutos)}. Se é ela que está errada, volte e
                  clique nela para trocar o horário — incluir outra deixa duas batidas.
                </Aviso>
              )}
            </>
          )}

          {escolha.tipo !== 'antecipada' && !tirar && ehMadrugada(hora, dia.escala) && (
            <p className="text-sm font-semibold">
              Conta como a madrugada de {formatarData(somarDias(dia.data, 1))}: saída do dia{' '}
              {formatarData(dia.data)}.
            </p>
          )}

          {escolha.tipo === 'antecipada' && (
            <p className="text-sm">
              Contar como extra os <strong>{hhmm(dia.antecipada)}</strong> antes do horário
              (trabalhou de verdade).
            </p>
          )}

          <Campo rotulo="Motivo" obrigatorio>
            <Textarea
              rows={2}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              required
              minLength={3}
            />
          </Campo>
          <p className="text-xs text-texto-suave">
            A batida original continua guardada. O ajuste fica registrado com o motivo e quem fez, e
            o horário ajustado sai marcado no espelho.
          </p>
          {erro && <Aviso tipo="erro">{mensagemDeErro(erro)}</Aviso>}
          <Button type="submit" disabled={salvando}>
            <Check className="size-4" aria-hidden />{' '}
            {salvando
              ? 'Salvando…'
              : escolha.tipo === 'batida'
                ? tirar
                  ? 'Tirar a batida'
                  : 'Trocar o horário'
                : perto
                  ? 'Incluir mesmo assim'
                  : 'Salvar ajuste'}
          </Button>
        </form>
      )}
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Pedidos ("Esqueci de bater")
// ---------------------------------------------------------------------------
function PedidosAba() {
  const pendentes = useAjustesPendentes(true)
  const pessoas = usePessoasAtivas()
  const decidir = useDecidirAjuste()
  const nomes = new Map((pessoas.data ?? []).map((p) => [p.id, p.nome]))

  if (pendentes.isPending) return <Carregando />
  if (pendentes.isError) return <Aviso tipo="erro">{mensagemDeErro(pendentes.error)}</Aviso>
  if (!pendentes.data.length) {
    return <Card className="py-10 text-center text-texto-suave">Nenhum pedido esperando.</Card>
  }
  return (
    <div className="flex flex-col gap-3">
      {decidir.isError && <Aviso tipo="erro">{mensagemDeErro(decidir.error)}</Aviso>}
      {pendentes.data.map((a) => (
        <Card key={a.id} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <TriangleAlert className="size-4 text-alerta" aria-hidden />
            <p className="font-semibold">{nomes.get(a.perfil_id) ?? '—'}</p>
            <span className="text-sm text-texto-suave">
              {formatarData(a.data)} ·{' '}
              {a.tipo === 'incluir'
                ? `incluir ${a.hora?.slice(0, 5)}`
                : a.tipo === 'antecipada'
                  ? 'extra antes do horário'
                  : 'desconsiderar batida'}
            </span>
          </div>
          <p className="text-sm">{a.motivo}</p>
          <div className="flex gap-2">
            <Button
              className="min-h-9 text-sm"
              disabled={decidir.isPending}
              onClick={() => decidir.mutate({ id: a.id, status: 'aprovado' })}
            >
              <Check className="size-4" aria-hidden /> Aprovar
            </Button>
            <Button
              variante="secundario"
              className="min-h-9 text-sm"
              disabled={decidir.isPending}
              onClick={() => decidir.mutate({ id: a.id, status: 'recusado' })}
            >
              <X className="size-4" aria-hidden /> Recusar
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Extras do almoço (anotadas por quem não almoçou)
// ---------------------------------------------------------------------------
function ExtrasAlmocoAba() {
  const hoje = hojeISO()
  const [mes, setMes] = useState(mesDe(hoje))
  const dias = diasDoMes(mes)
  const inicio = dias[0]
  const fim = dias[dias.length - 1]
  const extras = useExtrasAlmoco(null, inicio, fim)
  const pessoas = usePessoasAtivas()
  const funcionarios = useFuncionariosPonto()
  const batidas = useBatidas(null, inicio, fim)
  const ajustes = useAjustes(null, inicio, fim)
  const feriados = useFeriados(inicio, fim)
  const escalas = useEscalasPonto(null, inicio, fim)
  const decidir = useDecidirExtraAlmoco()
  const [recusar, setRecusar] = useState<string | null>(null)
  const [resposta, setResposta] = useState('')
  const nomes = new Map((pessoas.data ?? []).map((p) => [p.id, p.nome]))

  // Confere cada anotação com as batidas do dia: quanto conta e se há conflito
  // (ex.: bateu o almoço e anotou também).
  const prontos = !!(
    funcionarios.data &&
    batidas.data &&
    ajustes.data &&
    feriados.data &&
    escalas.data &&
    extras.data
  )
  const doDia = useMemo(() => {
    const m = new Map<string, { conta: number; conflito: string | null }>()
    if (!prontos) return m
    for (const f of funcionarios.data!) {
      const minhas = extras.data!.filter((e) => e.perfil_id === f.perfil_id)
      if (minhas.length === 0) continue
      const ds = montarDias(
        [...new Set(minhas.map((e) => e.data))],
        batidas.data!.filter((b) => b.perfil_id === f.perfil_id),
        ajustes.data!.filter((a) => a.perfil_id === f.perfil_id),
        f,
        feriados.data!,
        new Map(),
        minhas,
        escalas.data!.get(f.perfil_id),
      )
      for (const d of ds) {
        m.set(`${f.perfil_id}|${d.data}`, { conta: d.extraAlmoco, conflito: d.conflitoAlmoco })
      }
    }
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    prontos,
    funcionarios.data,
    batidas.data,
    ajustes.data,
    feriados.data,
    escalas.data,
    extras.data,
  ])

  const valendo = (extras.data ?? []).filter((e) => e.status === 'lancada')
  const porPessoa = new Map<string, number>()
  for (const e of valendo) {
    const conta = doDia.get(`${e.perfil_id}|${e.data}`)?.conta ?? e.minutos
    porPessoa.set(e.perfil_id, (porPessoa.get(e.perfil_id) ?? 0) + conta)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="month"
          aria-label="Mês"
          value={mes}
          max={mesDe(hoje)}
          onChange={(e) => e.target.value && setMes(e.target.value)}
          className="min-h-10 w-auto"
        />
        <p className="text-sm text-texto-suave">
          Quem não almoçou anota o tempo e o motivo no próprio ponto. Já entra nas extras do mês;
          recuse se não valer. Se a pessoa bateu o almoço no dia, vale só o das batidas (conflito).
        </p>
      </div>
      {extras.isPending && <Carregando />}
      {extras.isError && <Aviso tipo="erro">{mensagemDeErro(extras.error)}</Aviso>}
      {decidir.isError && <Aviso tipo="erro">{mensagemDeErro(decidir.error)}</Aviso>}
      {extras.data?.length === 0 && (
        <Card className="py-10 text-center text-texto-suave">
          Nenhuma extra do almoço anotada neste mês.
        </Card>
      )}

      {porPessoa.size > 0 && (
        <Card className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <b className="w-full">Total do mês (o que conta)</b>
          {[...porPessoa.entries()]
            .sort((a, b) => (nomes.get(a[0]) ?? '').localeCompare(nomes.get(b[0]) ?? ''))
            .map(([id, min]) => (
              <span key={id}>
                {nomes.get(id) ?? '—'}: <b className="tabular-nums">{hhmm(min)}</b>
              </span>
            ))}
        </Card>
      )}

      {extras.data?.map((e) => {
        const conf = e.status === 'lancada' ? doDia.get(`${e.perfil_id}|${e.data}`) : undefined
        return (
          <Card
            key={e.id}
            className={cn(
              'flex flex-col gap-2',
              e.status === 'recusada' && 'opacity-70',
              conf?.conflito && 'ring-1 ring-perigo',
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <UtensilsCrossed className="size-4 text-verde-escuro" aria-hidden />
              <p className="font-semibold">{nomes.get(e.perfil_id) ?? '—'}</p>
              <span className="text-sm text-texto-suave">
                {formatarData(e.data)} · {SEMANA[diaDaSemana(e.data)]}
              </span>
              <span className="font-semibold tabular-nums">+{hhmm(e.minutos)}</span>
              {e.status === 'recusada' && <Etiqueta cor="perigo">Recusada</Etiqueta>}
              {conf?.conflito && <Etiqueta cor="perigo">Conflito</Etiqueta>}
            </div>
            <p className="text-sm">{e.motivo}</p>
            {conf?.conflito && <p className="text-sm font-semibold text-perigo">{conf.conflito}</p>}
            {e.status === 'recusada' && e.resposta && (
              <p className="text-sm text-perigo">Motivo da recusa: {e.resposta}</p>
            )}
            <p className="text-xs text-texto-suave">Anotada em {formatarDataHora(e.criado_em)}</p>
            <div className="flex gap-2">
              {e.status === 'lancada' ? (
                <Button
                  variante="secundario"
                  className="min-h-9 text-sm"
                  disabled={decidir.isPending}
                  onClick={() => {
                    setResposta('')
                    setRecusar(e.id)
                  }}
                >
                  <X className="size-4" aria-hidden /> Recusar
                </Button>
              ) : (
                <Button
                  variante="fantasma"
                  className="min-h-9 text-sm"
                  disabled={decidir.isPending}
                  onClick={() => decidir.mutate({ id: e.id, status: 'lancada' })}
                >
                  <Undo2 className="size-4" aria-hidden /> Voltar a valer
                </Button>
              )}
            </div>
          </Card>
        )
      })}

      <Modal
        aberto={!!recusar}
        aoFechar={() => setRecusar(null)}
        titulo="Recusar a extra do almoço?"
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(ev) => {
            ev.preventDefault()
            if (!recusar) return
            decidir.mutate(
              { id: recusar, status: 'recusada', resposta: resposta.trim() },
              { onSuccess: () => setRecusar(null) },
            )
          }}
        >
          <p className="text-sm">
            A anotação fica guardada, mas deixa de contar nas extras. A pessoa vê que foi recusada.
          </p>
          <Campo rotulo="Motivo da recusa">
            <Textarea rows={2} value={resposta} onChange={(e) => setResposta(e.target.value)} />
          </Campo>
          <div className="flex justify-end gap-2">
            <Button variante="secundario" type="button" onClick={() => setRecusar(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={decidir.isPending}>
              Recusar
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
