import {
  CircleCheck,
  Fingerprint,
  MapPin,
  ScanFace,
  UserPlus,
  UserRound,
  UtensilsCrossed,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { usePerfil } from '@/features/auth/useAuth'
import { formatarData, hojeISO, somarDias } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { gerePonto } from '@/lib/papeis'
import { cn } from '@/lib/utils'

import {
  identificar,
  useBater,
  useAnotarExtraAlmoco,
  useCadastrarRosto,
  useEscalasPonto,
  useExtrasAlmoco,
  useMeuPonto,
  usePedirAjuste,
  usePessoasDoPonto,
  usePontoAtivo,
  useDiaDoPonto,
  ultimaBatidaHoje,
  type Marcacao,
} from './api'
import { CadastroNoAparelho } from './CadastroNoAparelho'
import { Camera, type CameraRef, type Foto } from './Camera'
import {
  diaDaSemana,
  diaDoPontoAgora,
  ehMadrugada,
  hhmm,
  minutosDe,
  minutosDoDia,
  minutosLocais,
  proximaBatida,
  saidaDoCadastro,
} from './regras'
import { carregarRosto, descritorDoRosto, LIMITE_ROSTO } from './rosto'

const hora = (momento: string) =>
  new Date(momento).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })

/** Bater o ponto: no celular de cada um, ou no celular fixo da empresa (modo aparelho). */
export function PontoPage() {
  const perfil = usePerfil()
  const eu = useMeuPonto()
  const ativo = usePontoAtivo()

  // Já começa a baixar o reconhecimento do rosto enquanto a pessoa se ajeita.
  useEffect(() => {
    void carregarRosto().catch(() => {})
  }, [])

  if (eu.isPending || ativo.isPending) return <Carregando />
  if (eu.isError) return <Aviso tipo="erro">{mensagemDeErro(eu.error)}</Aviso>
  if (ativo.isError) return <Aviso tipo="erro">{mensagemDeErro(ativo.error)}</Aviso>

  const gestao = gerePonto(perfil) && (
    <Link to="/ponto/gestao" className="text-sm font-semibold text-verde-escuro underline">
      Gestão do ponto
    </Link>
  )

  // Celular fixo: mesmo desativado, abre o modo aparelho para cadastrar os rostos.
  if (eu.data.aparelho) return <ModoAparelho desativado={!ativo.data} />

  // Ainda não está valendo: o funcionário não bate; a gestão entra para cadastrar e ativar.
  if (!ativo.data) {
    if (!gerePonto(perfil)) {
      return (
        <>
          <PageHeader titulo="Ponto" />
          <Card className="py-10 text-center text-texto-suave">
            O controle de ponto ainda não começou a valer.
          </Card>
        </>
      )
    }
    return (
      <>
        <PageHeader titulo="Ponto" acoes={gestao} />
        <Aviso tipo="info">
          O ponto está desativado: ninguém consegue bater ainda. Quando começar a valer, ative em
          Gestão do ponto.
        </Aviso>
      </>
    )
  }

  if (!eu.data.cadastro?.ativo) {
    return (
      <>
        <PageHeader titulo="Ponto" acoes={gestao} />
        <Card className="py-10 text-center text-texto-suave">
          Você não está cadastrado no ponto. Fale com o administrador.
        </Card>
      </>
    )
  }

  const cadastro = eu.data.cadastro
  return (
    <>
      <PageHeader titulo="Bater ponto" acoes={gestao} />
      {eu.data.rosto ? (
        <MeuPontoAbas
          liberadoFora={eu.data.liberadoFora}
          voltaIntervalo={eu.data.cadastro.volta_intervalo}
          saidaNoDia={(data) => saidaDoCadastro(cadastro, diaDaSemana(data))}
          almocoMin={
            minutosDe(eu.data.cadastro.volta_intervalo) -
            minutosDe(eu.data.cadastro.saida_intervalo)
          }
        />
      ) : (
        <CadastrarMeuRosto />
      )}
    </>
  )
}

/** Celular de cada um: bater o ponto ou anotar a extra do almoço. */
function MeuPontoAbas({
  liberadoFora,
  voltaIntervalo,
  saidaNoDia,
  almocoMin,
}: {
  liberadoFora: boolean
  voltaIntervalo: string
  /** Saída prevista do cadastro num dia (sexta pode ser mais cedo). */
  saidaNoDia: (data: string) => string
  almocoMin: number
}) {
  const [aba, setAba] = useState<'bater' | 'almoco'>('bater')
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4">
      <nav className="flex gap-1 rounded-xl border border-borda bg-white p-1">
        {(
          [
            ['bater', 'Bater ponto'],
            ['almoco', 'Extra do almoço'],
          ] as const
        ).map(([a, rotulo]) => (
          <button
            key={a}
            type="button"
            onClick={() => setAba(a)}
            className={cn(
              'min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold',
              aba === a ? 'bg-verde text-white' : 'text-texto-suave hover:bg-lima-claro',
            )}
          >
            {rotulo}
          </button>
        ))}
      </nav>
      {aba === 'bater' ? (
        <BaterMeuPonto
          liberadoFora={liberadoFora}
          voltaIntervalo={voltaIntervalo}
          saidaNoDia={saidaNoDia}
        />
      ) : (
        <ExtraAlmocoAba almocoMin={almocoMin} />
      )}
    </div>
  )
}

/** Opções de tempo da extra do almoço: de 15 em 15 min até o almoço todo (ex.: 01:20). */
function temposDoAlmoco(almoco: number): number[] {
  const tempos = Array.from({ length: Math.ceil(almoco / 15) - 1 }, (_, i) => (i + 1) * 15)
  return [...tempos, almoco]
}

/**
 * Quem não almoçou (seguiu viagem) anota aqui quanto tempo e o motivo. Entra direto
 * no cálculo de extras; a gestão pode recusar.
 */
function ExtraAlmocoAba({ almocoMin }: { almocoMin: number }) {
  const almoco = almocoMin > 0 ? almocoMin : 80
  const tempos = temposDoAlmoco(almoco)
  const perfil = usePerfil()
  const anotar = useAnotarExtraAlmoco()
  const hoje = hojeISO()
  const minhas = useExtrasAlmoco(perfil.id, somarDias(hoje, -60), hoje)
  const [data, setData] = useState(hoje)
  const [minutos, setMinutos] = useState(almoco)
  const [motivo, setMotivo] = useState('')
  const [enviado, setEnviado] = useState(false)

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3">
        <p className="flex items-center gap-2 font-semibold">
          <UtensilsCrossed className="size-5 text-verde-escuro" aria-hidden /> Não almocei
        </p>
        <p className="text-sm text-texto-suave">
          Bata sempre a saída e a volta do almoço. Só se não almoçou (para seguir o serviço ou a
          viagem) e por isso não bateu, anote aqui o tempo e o motivo. Se bateu o almoço, não anote:
          a extra já sai das batidas.
        </p>
        {enviado ? (
          <>
            <Aviso tipo="sucesso">Extra do almoço anotada.</Aviso>
            <Button
              variante="secundario"
              onClick={() => {
                setEnviado(false)
                setMotivo('')
                anotar.reset()
              }}
            >
              Anotar outro dia
            </Button>
          </>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              anotar.mutate(
                { perfil_id: perfil.id, data, minutos, motivo: motivo.trim() },
                { onSuccess: () => setEnviado(true) },
              )
            }}
          >
            <Campo rotulo="Dia" obrigatorio>
              <Input
                type="date"
                value={data}
                max={hoje}
                onChange={(e) => setData(e.target.value)}
                required
              />
            </Campo>
            <Campo rotulo="Tempo de almoço que você trabalhou" obrigatorio>
              <Select value={minutos} onChange={(e) => setMinutos(Number(e.target.value))}>
                {tempos.map((t) => (
                  <option key={t} value={t}>
                    {hhmm(t)}
                    {t === almoco ? ' (o almoço todo)' : ''}
                  </option>
                ))}
              </Select>
            </Campo>
            <Campo rotulo="Motivo" obrigatorio>
              <Textarea
                rows={3}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ex.: não almocei para seguir viagem até o cliente"
                required
                minLength={3}
                maxLength={300}
              />
            </Campo>
            {anotar.isError && <Aviso tipo="erro">{mensagemDeErro(anotar.error)}</Aviso>}
            <Button type="submit" disabled={anotar.isPending}>
              {anotar.isPending ? 'Salvando…' : 'Anotar extra do almoço'}
            </Button>
          </form>
        )}
      </Card>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">Minhas anotações (últimos 60 dias)</p>
        {minhas.isPending && <Carregando />}
        {minhas.isError && <Aviso tipo="erro">{mensagemDeErro(minhas.error)}</Aviso>}
        {minhas.data?.length === 0 && (
          <p className="text-sm text-texto-suave">Nenhuma anotação ainda.</p>
        )}
        {minhas.data?.map((x) => (
          <Card key={x.id} className="flex flex-col gap-1 py-3 text-sm">
            <div className="flex items-center gap-2">
              <b>{formatarData(x.data)}</b>
              <span className="tabular-nums">· {hhmm(x.minutos)}</span>
              {x.status === 'recusada' && (
                <span className="ml-auto">
                  <Etiqueta cor="perigo">Recusada</Etiqueta>
                </span>
              )}
            </div>
            <p className="text-texto-suave">{x.motivo}</p>
            {x.status === 'recusada' && x.resposta && <p className="text-perigo">{x.resposta}</p>}
          </Card>
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Celular de cada um
// ---------------------------------------------------------------------------
function BaterMeuPonto({
  liberadoFora,
  voltaIntervalo,
  saidaNoDia,
}: {
  liberadoFora: boolean
  voltaIntervalo: string
  saidaNoDia: (data: string) => string
}) {
  const perfil = usePerfil()
  const camera = useRef<CameraRef>(null)
  const diaPonto = useDiaDoPonto(null)
  const hoje = hojeISO()
  const ontem = somarDias(hoje, -1)
  const escalas = useEscalasPonto(perfil.id, ontem, hoje)
  const bater = useBater()
  const [feita, setFeita] = useState<{ m: Marcacao; tipo: string } | null>(null)
  const [esqueci, setEsqueci] = useState(false)
  const [recente, setRecente] = useState<BatidaRecente | null>(null)
  const [conferindo, setConferindo] = useState(false)

  /** Antes de bater: se já bateu há pouco, pergunta (eles não veem os horários). */
  /** Nome da próxima batida, pelo horário de agora no dia do ponto (turno da noite incluso). */
  function tipoAgora() {
    const minhas = escalas.data?.get(perfil.id)
    const d = diaPonto.data
    const q = d?.quantas ?? 0
    const dia = diaDoPontoAgora(
      minutosLocais(new Date()),
      d?.data === ontem,
      minhas?.get(hoje) ?? null,
      minhas?.get(ontem) ?? null,
    )
    const ultimaMin = d?.momento ? minutosDoDia(d.momento, d.data) : null
    const saidaMin = dia.escala?.fim ?? minutosDe(saidaNoDia(dia.ontem ? ontem : hoje))
    return proximaBatida(q, dia.agoraMin, voltaIntervalo, ultimaMin, saidaMin)
  }

  async function aoTocar() {
    setConferindo(true)
    try {
      const r = await batidaRecente(null, minutosDe(saidaNoDia(hoje)))
      if (r) return setRecente(r)
    } catch {
      // Sem conseguir conferir, bate assim mesmo (o banco barra o toque duplo).
    } finally {
      setConferindo(false)
    }
    await aoBater()
  }

  async function aoBater() {
    setRecente(null)
    const foto = await camera.current?.tirar()
    if (!foto) return
    const tipo = tipoAgora()
    bater.mutate(
      { foto, perfilId: perfil.id, paraOutro: false },
      { onSuccess: (m) => setFeita({ m, tipo }), onSettled: () => URL.revokeObjectURL(foto.url) },
    )
  }

  if (feita) {
    return (
      <Confirmacao
        nome={perfil.nome}
        momento={feita.m.momento}
        tipo={feita.tipo}
        aoFechar={() => setFeita(null)}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {liberadoFora && (
        <Aviso tipo="info">
          Hoje você está liberado para bater o ponto fora da empresa (viagem ou liberação).
        </Aviso>
      )}
      <Camera ref={camera} />
      {bater.isError && <Aviso tipo="erro">{mensagemDeErro(bater.error)}</Aviso>}
      <Button
        className="min-h-14 text-lg"
        disabled={bater.isPending || diaPonto.isPending || conferindo}
        onClick={aoTocar}
      >
        <Fingerprint className="size-6" aria-hidden />
        {bater.isPending ? 'Registrando…' : `Bater ponto · ${tipoAgora()}`}
      </Button>
      <p className="flex items-center justify-center gap-1 text-center text-xs text-texto-suave">
        <MapPin className="size-3.5" aria-hidden /> O ponto usa a sua localização e só vale dentro
        da empresa.
      </p>
      <button
        type="button"
        className="text-sm font-semibold text-verde-escuro underline"
        onClick={() => setEsqueci(true)}
      >
        Esqueci de bater o ponto
      </button>
      <EsqueciModal aberto={esqueci} aoFechar={() => setEsqueci(false)} />
      <AvisoJaBateu
        recente={recente}
        aoCancelar={() => setRecente(null)}
        aoBaterDeNovo={aoBater}
        ocupado={bater.isPending}
      />
    </div>
  )
}

/** Última batida de hoje, se foi há menos de 1 hora. */
type BatidaRecente = { momento: string; tipo: string; minutos: number }

const RECENTE_MIN = 60

async function batidaRecente(
  perfilId: string | null,
  /** Saída prevista (min): a 3ª batida depois dela é a entrada da volta à noite. */
  saidaMin: number | null = null,
): Promise<BatidaRecente | null> {
  const u = await ultimaBatidaHoje(perfilId)
  if (!u) return null
  const minutos = Math.floor((Date.now() - new Date(u.momento).getTime()) / 60000)
  if (minutos >= RECENTE_MIN) return null
  const m = minutosDoDia(u.momento, u.data)
  return {
    momento: u.momento,
    tipo: proximaBatida(u.quantas - 1, m, undefined, m, saidaMin),
    minutos: Math.max(0, minutos),
  }
}

/** Menos que isso depois da saída para o almoço é toque repetido, não volta. */
const TOQUE_REPETIDO_MIN = 5

function AvisoJaBateu({
  recente,
  aoCancelar,
  aoBaterDeNovo,
  ocupado,
  nome,
}: {
  recente: BatidaRecente | null
  aoCancelar: () => void
  aoBaterDeNovo: () => void
  ocupado: boolean
  nome?: string
}) {
  // Almoço curto: a última foi a saída para o almoço e já passou do toque repetido.
  // Pergunta se está voltando, em vez de dizer que não precisa bater.
  const voltaCurta =
    !!recente && recente.tipo === 'Saída para o almoço' && recente.minutos >= TOQUE_REPETIDO_MIN
  if (voltaCurta) {
    return (
      <Modal aberto aoFechar={aoCancelar} titulo="Está voltando do almoço?">
        <div className="flex flex-col gap-4 text-center">
          <p className="text-lg">
            {nome && <b className="block">{nome}</b>}
            Você saiu para o almoço às <b className="tabular-nums">
              {hora(recente.momento)}
            </b> (há {recente.minutos} min).
          </p>
          <p className="text-sm text-texto-suave">
            Se bater agora, o seu intervalo de almoço fica com só <b>{recente.minutos} min</b>.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variante="secundario" onClick={aoCancelar}>
              Não, cancelar
            </Button>
            <Button disabled={ocupado} onClick={aoBaterDeNovo}>
              Sim, bater a volta do almoço
            </Button>
          </div>
        </div>
      </Modal>
    )
  }
  return (
    <Modal aberto={!!recente} aoFechar={aoCancelar} titulo="Você já bateu o ponto">
      {recente && (
        <div className="flex flex-col gap-4 text-center">
          <CircleCheck className="mx-auto size-12 text-verde" aria-hidden />
          <p className="text-lg">
            {nome && <b className="block">{nome}</b>}
            Seu ponto de <b>{recente.tipo}</b> já foi batido às{' '}
            <b className="tabular-nums">{hora(recente.momento)}</b>
            <span className="block text-sm text-texto-suave">
              {recente.minutos < 1 ? 'agora há pouco' : `há ${recente.minutos} min`}
            </span>
          </p>
          <p className="text-sm text-texto-suave">Não precisa bater de novo.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variante="secundario" disabled={ocupado} onClick={aoBaterDeNovo}>
              Bater de novo
            </Button>
            <Button onClick={aoCancelar}>Ok, já bati</Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function Confirmacao({
  nome,
  momento,
  tipo,
  aoFechar,
}: {
  nome: string
  momento: string
  tipo: string
  aoFechar: () => void
}) {
  return (
    <Card className="mx-auto flex max-w-sm flex-col items-center gap-3 py-10 text-center">
      <CircleCheck className="size-16 text-verde" aria-hidden />
      <p className="text-xl font-bold">Ponto registrado</p>
      <p className="text-4xl font-extrabold tabular-nums">{hora(momento)}</p>
      <p className="text-texto-suave">
        {tipo} · {nome.split(' ')[0]}
      </p>
      <Button variante="secundario" onClick={aoFechar} className="mt-2">
        OK
      </Button>
    </Card>
  )
}

function EsqueciModal({ aberto, aoFechar }: { aberto: boolean; aoFechar: () => void }) {
  const perfil = usePerfil()
  const pedir = usePedirAjuste()
  const [data, setData] = useState(hojeISO())
  const [horaBatida, setHoraBatida] = useState('')
  const [motivo, setMotivo] = useState('')
  const [enviado, setEnviado] = useState(false)

  function fechar() {
    setEnviado(false)
    setHoraBatida('')
    setMotivo('')
    pedir.reset()
    aoFechar()
  }

  return (
    <Modal aberto={aberto} aoFechar={fechar} titulo="Esqueci de bater o ponto">
      {enviado ? (
        <div className="flex flex-col gap-4">
          <Aviso tipo="sucesso">Pedido enviado. O administrativo vai conferir.</Aviso>
          <Button onClick={fechar}>Fechar</Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            pedir.mutate(
              { perfil_id: perfil.id, data, tipo: 'incluir', hora: horaBatida, motivo },
              { onSuccess: () => setEnviado(true) },
            )
          }}
        >
          <Campo rotulo="Dia" obrigatorio>
            <Input
              type="date"
              value={data}
              max={hojeISO()}
              onChange={(e) => setData(e.target.value)}
              required
            />
          </Campo>
          <Campo rotulo="Hora que você entrou ou saiu" obrigatorio>
            <Input
              type="time"
              value={horaBatida}
              onChange={(e) => setHoraBatida(e.target.value)}
              required
            />
          </Campo>
          {ehMadrugada(horaBatida) && (
            <Aviso tipo="info">
              Hora de madrugada conta como a saída do dia {formatarData(data)} (já no dia{' '}
              {formatarData(somarDias(data, 1))}). Se você trabalhou até a noite de{' '}
              {formatarData(somarDias(data, -1))}, escolha esse dia.
            </Aviso>
          )}
          <Campo rotulo="O que aconteceu" obrigatorio>
            <Textarea
              rows={3}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: esqueci de bater a saída do almoço"
              required
              minLength={3}
            />
          </Campo>
          {pedir.isError && <Aviso tipo="erro">{mensagemDeErro(pedir.error)}</Aviso>}
          <Button type="submit" disabled={pedir.isPending}>
            {pedir.isPending ? 'Enviando…' : 'Enviar ao administrativo'}
          </Button>
        </form>
      )}
    </Modal>
  )
}

/** Primeira vez: cadastra o rosto, com o termo da LGPD. */
function CadastrarMeuRosto() {
  const perfil = usePerfil()
  const camera = useRef<CameraRef>(null)
  const cadastrar = useCadastrarRosto()
  const [aceito, setAceito] = useState(false)

  async function aoCadastrar() {
    const foto = await camera.current?.tirar()
    if (foto) cadastrar.mutate({ perfilId: perfil.id, foto })
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4">
      <Aviso tipo="info">
        Antes de bater o ponto pela primeira vez, cadastre o seu rosto. É ele que confirma que é
        você em cada batida.
      </Aviso>
      {!aceito ? (
        <TermoRosto aoConcordar={() => setAceito(true)} />
      ) : (
        <>
          <Camera ref={camera} />
          {cadastrar.isError && <Aviso tipo="erro">{mensagemDeErro(cadastrar.error)}</Aviso>}
          <Button className="min-h-12" disabled={cadastrar.isPending} onClick={aoCadastrar}>
            <ScanFace className="size-5" aria-hidden />
            {cadastrar.isPending ? 'Cadastrando…' : 'Tirar foto e cadastrar'}
          </Button>
        </>
      )}
    </div>
  )
}

/**
 * Termo da LGPD, antes de abrir a câmera: a pessoa lê e toca em "Concordo"; só
 * então a câmera abre, já com o botão de tirar a foto.
 */
export function TermoRosto({
  aoConcordar,
  desabilitado = false,
}: {
  aoConcordar: () => void
  desabilitado?: boolean
}) {
  // Enquanto a pessoa lê, já prepara o reconhecimento (a foto sai mais rápido).
  useEffect(() => {
    void carregarRosto().catch(() => {})
  }, [])
  return (
    <div className="flex flex-col gap-3">
      <p className="rounded-xl border border-borda bg-fundo-suave p-3 text-sm">
        Autorizo a empresa a guardar a minha foto e os dados do meu rosto{' '}
        <b>só para o controle de ponto</b> (Lei 13.709/2018, LGPD). Eles não são passados a ninguém
        e são apagados quando eu sair da empresa, guardado o prazo exigido pela lei trabalhista.
      </p>
      <Button className="min-h-12" disabled={desabilitado} onClick={aoConcordar}>
        <ScanFace className="size-5" aria-hidden /> Concordo e abrir a câmera
      </Button>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Celular fixo da empresa
// ---------------------------------------------------------------------------
type Candidato = { perfilId: string; nome: string; descritor: number[] | null; foto: Foto }

/** Sem toque por este tempo, a câmera fecha e a tela volta ao botão. */
const PARADO_MS = 30_000

/**
 * Celular fixo na parede: a tela fica só com o botão grande. A câmera abre no
 * toque e fecha sozinha depois da batida, da desistência, de 30 s parada ou
 * quando a tela apaga (assim ninguém bate ponto sem querer passando na frente,
 * e a câmera não volta preta quando a tela acende de novo).
 */
function ModoAparelho({ desativado }: { desativado: boolean }) {
  const camera = useRef<CameraRef>(null)
  const bater = useBater()
  const pessoas = usePessoasDoPonto(true)
  const [cameraAberta, setCameraAberta] = useState(false)
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [candidato, setCandidato] = useState<Candidato | null>(null)
  const [escolher, setEscolher] = useState<{ foto: Foto; descritor: number[] | null } | null>(null)
  const [feita, setFeita] = useState<{ m: Marcacao; nome: string; tipo: string } | null>(null)
  const [jaBateu, setJaBateu] = useState<{ c: Candidato; r: BatidaRecente } | null>(null)
  const [cadastrando, setCadastrando] = useState(false)
  const sairDoCadastro = useCallback(() => setCadastrando(false), [])

  const emAndamento = cameraAberta || !!candidato || !!escolher || !!jaBateu

  function voltarAoInicio() {
    setCameraAberta(false)
    setCandidato(null)
    setEscolher(null)
    setJaBateu(null)
    setErro(null)
  }

  // A confirmação some sozinha, para a próxima pessoa.
  useEffect(() => {
    if (!feita) return
    const t = setTimeout(() => setFeita(null), 6000)
    return () => clearTimeout(t)
  }, [feita])

  // Ninguém mexeu: fecha a câmera e as perguntas, para a próxima pessoa não
  // encontrar o "É você?" de outro.
  useEffect(() => {
    if (!emAndamento || lendo || bater.isPending) return
    const t = setTimeout(voltarAoInicio, PARADO_MS)
    return () => clearTimeout(t)
  }, [emAndamento, lendo, bater.isPending, cameraAberta, candidato, escolher, jaBateu, erro])

  // Tela apagou: volta ao botão.
  useEffect(() => {
    function aoMudar() {
      if (document.visibilityState === 'hidden') {
        voltarAoInicio()
        setFeita(null)
      }
    }
    document.addEventListener('visibilitychange', aoMudar)
    return () => document.removeEventListener('visibilitychange', aoMudar)
  }, [])

  async function aoRegistrar() {
    setErro(null)
    const foto = await camera.current?.tirar()
    if (!foto) {
      setErro('A câmera ainda está abrindo. Espere a imagem aparecer e toque de novo.')
      return
    }
    setLendo(true)
    try {
      const descritor = await descritorDoRosto(foto.canvas)
      if (!descritor) {
        setErro('Não achei um rosto na foto. Fique de frente para a câmera, com boa luz.')
        return
      }
      const achados = await identificar(descritor)
      const melhor = achados?.[0]
      // Foto tirada: a câmera já pode fechar.
      setCameraAberta(false)
      if (melhor && melhor.distancia <= LIMITE_ROSTO) {
        setCandidato({ perfilId: melhor.perfil_id, nome: melhor.nome, descritor, foto })
      } else {
        setEscolher({ foto, descritor })
      }
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setLendo(false)
    }
  }

  /** Confere se a pessoa já bateu há pouco; se sim, pergunta antes. */
  async function confirmar(c: Candidato) {
    try {
      const r = await batidaRecente(c.perfilId)
      if (r) {
        setCandidato(null)
        setEscolher(null)
        return setJaBateu({ c, r })
      }
    } catch {
      // Sem conseguir conferir, bate assim mesmo (o banco barra o toque duplo).
    }
    registrar(c)
  }

  function registrar(c: Candidato) {
    setJaBateu(null)
    bater.mutate(
      { foto: c.foto, perfilId: c.perfilId, paraOutro: true, descritor: c.descritor },
      {
        onSuccess: async (m) => {
          // Qual batida foi (entrada, saída para o intervalo…), pela ordem do dia.
          let tipo = 'Batida'
          try {
            const u = await ultimaBatidaHoje(c.perfilId)
            if (u) tipo = proximaBatida(u.quantas - 1, minutosDoDia(u.momento, u.data))
          } catch {
            // Fica "Batida": o ponto já está registrado.
          }
          setFeita({ m, nome: c.nome, tipo })
        },
        onError: (e) => setErro(mensagemDeErro(e)),
        onSettled: () => {
          setCandidato(null)
          setEscolher(null)
        },
      },
    )
  }

  if (cadastrando) return <CadastroNoAparelho aoSair={sairDoCadastro} />

  if (feita) {
    return (
      <Confirmacao
        nome={feita.nome}
        momento={feita.m.momento}
        tipo={feita.tipo}
        aoFechar={() => setFeita(null)}
      />
    )
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4">
      <h1 className="text-center text-2xl font-bold">Bater ponto</h1>
      {desativado ? (
        <Card className="py-8 text-center text-texto-suave">
          O ponto ainda não começou a valer. Já dá para cadastrar os rostos em “Cadastrar usuário”,
          aqui embaixo.
        </Card>
      ) : cameraAberta ? (
        <>
          <Camera ref={camera} />
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button
              variante="secundario"
              className="min-h-14"
              disabled={lendo}
              onClick={voltarAoInicio}
            >
              Cancelar
            </Button>
            <Button className="min-h-14 text-lg" disabled={lendo} onClick={aoRegistrar}>
              <ScanFace className="size-6" aria-hidden />
              {lendo ? 'Reconhecendo…' : 'Registrar'}
            </Button>
          </div>
        </>
      ) : (
        <Button
          className="min-h-48 flex-col gap-3 text-2xl"
          disabled={bater.isPending}
          onClick={() => {
            setErro(null)
            setCameraAberta(true)
          }}
        >
          <Fingerprint className="size-14" aria-hidden />
          {bater.isPending ? 'Registrando…' : 'Bater ponto'}
        </Button>
      )}
      {!desativado && <RelogioAoVivo />}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {/* Discreto, no canto: cadastrar o rosto de quem ainda não tem (sem senha). */}
      {!cameraAberta && (
        <button
          type="button"
          className="mt-8 inline-flex items-center gap-1 self-end text-xs text-texto-suave underline"
          onClick={() => {
            voltarAoInicio()
            setCadastrando(true)
          }}
        >
          <UserPlus className="size-3.5" aria-hidden /> Cadastrar usuário
        </button>
      )}

      <Modal aberto={!!candidato} aoFechar={voltarAoInicio} titulo="É você?">
        {candidato && (
          <div className="flex flex-col gap-4 text-center">
            <p className="text-2xl font-bold">{candidato.nome}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variante="secundario"
                onClick={() => {
                  setEscolher({ foto: candidato.foto, descritor: candidato.descritor })
                  setCandidato(null)
                }}
              >
                Não sou eu
              </Button>
              <Button disabled={bater.isPending} onClick={() => confirmar(candidato)}>
                Sim, bater
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <AvisoJaBateu
        recente={jaBateu?.r ?? null}
        nome={jaBateu?.c.nome}
        aoCancelar={voltarAoInicio}
        aoBaterDeNovo={() => jaBateu && registrar(jaBateu.c)}
        ocupado={bater.isPending}
      />

      <Modal aberto={!!escolher} aoFechar={voltarAoInicio} titulo="Quem está batendo?">
        <p className="mb-3 text-sm text-texto-suave">
          O rosto não foi reconhecido. Escolha o seu nome: a batida vai para o administrativo
          conferir.
        </p>
        <div className="flex flex-col gap-2">
          {pessoas.data?.map((p) => (
            <Button
              key={p.perfil_id}
              variante="secundario"
              className="justify-start"
              disabled={bater.isPending}
              onClick={() =>
                escolher &&
                confirmar({
                  perfilId: p.perfil_id,
                  nome: p.nome,
                  descritor: escolher.descritor,
                  foto: escolher.foto,
                })
              }
            >
              <UserRound className="size-4" aria-hidden /> {p.nome}
            </Button>
          ))}
        </div>
      </Modal>
    </div>
  )
}

const HORA_BRASILIA = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'America/Sao_Paulo',
})
const DATA_BRASILIA = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
})

/** Celular fixo: hora, minuto e segundo ao vivo embaixo do botão (horário de Brasília). */
function RelogioAoVivo() {
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    // Acerta no começo de cada segundo, para não pular nem repetir número.
    let t: ReturnType<typeof setTimeout>
    const proximo = () => {
      t = setTimeout(
        () => {
          setAgora(new Date())
          proximo()
        },
        1000 - (Date.now() % 1000),
      )
    }
    proximo()
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="text-center" aria-live="off">
      <p className="text-5xl font-bold text-verde-escuro tabular-nums">
        {HORA_BRASILIA.format(agora)}
      </p>
      <p className="text-sm text-texto-suave first-letter:uppercase">
        {DATA_BRASILIA.format(agora)}
      </p>
    </div>
  )
}
