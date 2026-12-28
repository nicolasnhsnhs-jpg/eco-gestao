import { nomeVeiculo } from '../nomeVeiculo'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CloudOff,
  Copy,
  MapPin,
  Phone,
  RefreshCw,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router'

import { Assinatura } from '@/components/ui/Assinatura'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { formatarData, hojeISO } from '@/lib/datas'
import { formatarTelefone } from '@/lib/documentos'
import { mensagemDeErro } from '@/lib/erros'
import { enderecoParaMapa, linkGps } from '@/lib/mapa'
import { concluiComPendencias } from '@/lib/papeis'
import { cn } from '@/lib/utils'
import { BotaoCompartilhar } from '@/features/compartilhar/BotaoCompartilhar'

import { useArquivos } from '../../arquivos/api'
import { BotaoLayout } from '../../layouts/BotaoLayout'
import { usePerfil } from '../../auth/useAuth'
import { pendenteDaOs, useFila } from '../offline/fila'
import { FotosOs } from '../offline/FotosOs'
import {
  etapaDaPendencia,
  horariosComVirada,
  horariosForaDeOrdem,
  pendenciasLocais,
  type FotosDaOs,
} from '../offline/pendencias'
import { textoEtapa } from '../../propostas/etapas'
import {
  enderecoDaFicha,
  enviarAssinatura,
  fichaDaOs,
  NOME_STATUS_OS,
  osAberta,
  useConcluirOs,
  useIniciarOs,
  useOrdemServico,
  useVeiculos,
  type CamposExecucao,
  type OsCompleta,
} from '../api'
import { FotoOcorrencia } from '../FotoOcorrencia'
import { ocorrenciasDaOs, respostasDe, type RespostaOcorrencia } from '../ocorrencias'
import { usePontosOs } from '../pragasApi'
import { ETAPAS_AGUA } from '../tipos/agua'
import { ETAPAS_POCO } from '../tipos/poco'
import { ETAPAS_AR } from '../tipos/arCondicionado'
import { ETAPAS_BEBEDOURO } from '../tipos/bebedouro'
import { ETAPAS_COIFA } from '../tipos/coifa'
import { ETAPAS_TELAS } from '../tipos/telas'
import { quantasEtapasPragas } from '../tipos/pragas'
import { ExecucaoAgua } from './ExecucaoAgua'
import { ExecucaoPoco } from './ExecucaoPoco'
import { ExecucaoReservatorio } from './ExecucaoReservatorio'
import { ExecucaoArCondicionado } from './ExecucaoArCondicionado'
import { ExecucaoBebedouro } from './ExecucaoBebedouro'
import { ExecucaoCoifa } from './ExecucaoCoifa'
import { ExecucaoPragas, Produtos } from './ExecucaoPragas'
import { areasAtendidas, type ChecklistAreas } from '../EscopoAreas'
import { MarcarProdutosProgramados } from '../ProdutosProgramados'
import type { ChecklistProgramas } from '../tipos/programas'
import { ExecucaoTelas } from './ExecucaoTelas'
import { CadastroImplantacao } from './CadastroImplantacao'
import { ExecucaoResiduo } from './ExecucaoResiduo'
import { AvisoPontosNovos } from './AvisoPontosNovos'
import { useRascunhoExecucao, type EstadoEnvio } from './rascunho'

type CampoHora = 'hora_chegada' | 'hora_inicio' | 'hora_termino' | 'hora_saida'

const HORARIOS: { campo: CampoHora; rotulo: string }[] = [
  { campo: 'hora_chegada', rotulo: 'Chegada' },
  { campo: 'hora_inicio', rotulo: 'Início' },
  { campo: 'hora_termino', rotulo: 'Término' },
  { campo: 'hora_saida', rotulo: 'Saída' },
]

/** "2026-11-05T11:10:00Z" → "08:10" (horário de Brasília). */
function horaDe(valor: string | null | undefined) {
  if (!valor) return ''
  return new Date(valor).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}

/** Data + "08:10" → horário completo (o Brasil não tem mais horário de verão). */
function comporHora(data: string, hora: string) {
  return `${data}T${hora}:00-03:00`
}

/** "2026-12-11T03:10:00Z" → "2026-12-11" (dia em Brasília). */
function diaDe(valor: string) {
  return new Date(valor).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

/**
 * Quantas fotos de antes e de depois a OS tem: as que já subiram e as que ainda
 * estão no celular. Sem a lista do servidor (sem sinal e nada guardado), não
 * confere aqui: o banco confere ao receber a conclusão.
 */
function useFotosAntesDepois(os: OsCompleta, fila: ReturnType<typeof useFila>): FotosDaOs {
  const exigidas = !!os.tipo?.fotos_antes_depois
  const enviadas = useArquivos({ clienteId: os.cliente_id, osId: os.id })
  if (!exigidas || !enviadas.data) return { exigidas: false, antes: 0, depois: 0 }
  const ids = { foto_antes: new Set<string>(), foto_depois: new Set<string>() }
  for (const a of enviadas.data) {
    if (a.categoria === 'foto_antes' || a.categoria === 'foto_depois') ids[a.categoria].add(a.id)
  }
  for (const i of pendenteDaOs(fila, os.id)) {
    if (i.tipo !== 'arquivo') continue
    const c = i.registro.categoria
    if (c === 'foto_antes' || c === 'foto_depois') ids[c].add(i.registro.id)
  }
  return { exigidas, antes: ids.foto_antes.size, depois: ids.foto_depois.size }
}

/** Rola a tela até a etapa (pelo título) onde falta preencher algo. */
function irParaEtapa(titulo: string) {
  const etapa = [...document.querySelectorAll<HTMLElement>('[data-etapa]')].find(
    (el) => el.dataset.etapa === titulo,
  )
  etapa?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

export function ExecucaoPage() {
  const { id = '' } = useParams()
  const os = useOrdemServico(id)

  if (os.isPending) return <Carregando />
  if (os.isError) return <Aviso tipo="erro">{mensagemDeErro(os.error)}</Aviso>
  if (!os.data || !os.data.execucao) return <Aviso tipo="erro">OS não encontrada.</Aviso>
  return <Execucao key={os.data.id} os={os.data} />
}

function Execucao({ os }: { os: OsCompleta }) {
  const navigate = useNavigate()
  const execucao = os.execucao!
  const aberta = osAberta(os.status)
  const ficha = fichaDaOs(os.ficha_cliente)
  const veiculos = useVeiculos()
  const iniciar = useIniciarOs(os.id)
  const concluir = useConcluirOs(os.id)
  // Administrador e ADM principal concluem mesmo faltando algo (depois de confirmar).
  const perfil = usePerfil()
  const podeConcluirComPendencias = concluiComPendencias(perfil) && !os.treinamento
  const { campos, alterar, estado, enviarAgora } = useRascunhoExecucao(os.id, execucao, aberta)
  const ocorrencias = ocorrenciasDaOs(os)
  const respostas = respostasDe(campos.ocorrencias_resultado)
  const [erro, setErro] = useState<string | null>(null)
  // Tocou em "Concluir" faltando algo: a lista do que falta aparece (e encolhe
  // conforme o operador preenche). Cada item leva à etapa dele.
  const [mostrarFalta, setMostrarFalta] = useState(false)
  // Cada toque em "Concluir" que não deu certo volta a tela até o aviso.
  const [tentativa, setTentativa] = useState(0)
  const [assinando, setAssinando] = useState<'cliente' | 'operador' | null>(null)
  // A data já vem com o dia agendado pelo escritório; o operador muda se for outro dia.
  // Fica gravada junto com o primeiro horário (ou quando ele mexe nela).
  const dataServico = campos.data ?? os.data_agendada ?? hojeISO()
  const comData = campos.data ? campos : { ...campos, data: dataServico }
  // Serviço não realizado: o formulário recolhe, só o motivo é obrigatório e a OS
  // conclui como cancelada (o escritório reagenda).
  const naoRealizado = !!campos.nao_realizado
  const pragas = os.tipo?.formulario_os === 'pragas'
  // Implantação: só os pontos instalados (quantos e onde); o resto é opcional.
  const implantacao = pragas && os.implantacao
  const pontos = usePontosOs(os.id)
  // Etapas: 1 chegada, depois as do tipo de serviço, depois fotos, cliente e operador.
  const coifa = os.tipo?.formulario_os === 'coifa'
  const bebedouro = os.tipo?.formulario_os === 'bebedouro'
  const telas = os.tipo?.formulario_os === 'telas'
  const agua = os.tipo?.formulario_os === 'agua'
  const poco = os.tipo?.formulario_os === 'poco'
  const simples = os.tipo?.formulario_os === 'pragas_simples'
  const reservatorio = os.tipo?.formulario_os === 'reservatorio'
  const arCondicionado = os.tipo?.formulario_os === 'ar_condicionado'
  const fila = useFila()
  const aguardandoEnvio = pendenteDaOs(fila, os.id).length > 0
  // As fotos o operador ainda troca depois de concluir, até o escritório conferir
  // (o banco confere a mesma regra: privado.os_aceita_fotos).
  const fotosAbertas = aberta || os.status === 'concluida'
  const fotos = useFotosAntesDepois(os, fila)
  const depois =
    2 +
    (pragas
      ? quantasEtapasPragas(os, pontos.data)
      : coifa
        ? ETAPAS_COIFA
        : bebedouro
          ? ETAPAS_BEBEDOURO
          : telas
            ? ETAPAS_TELAS
            : agua
              ? ETAPAS_AGUA
              : poco
                ? ETAPAS_POCO
                : arCondicionado
                  ? ETAPAS_AR
                  : simples
                    ? 2
                    : 1)

  /** Horários com o botão "Registrar agora" (chegada/início no topo, término/saída no fim). */
  const gradeHorarios = (lista: typeof HORARIOS) => (
    <div className="grid grid-cols-2 gap-3">
      {lista.map(({ campo: nome, rotulo }) => (
        <div key={nome} className="flex flex-col gap-1">
          <label htmlFor={`ex-${nome}`} className="font-semibold">
            {rotulo}
          </label>
          {campos[nome] || !aberta ? (
            <Input
              id={`ex-${nome}`}
              type="time"
              disabled={!aberta}
              value={horaDe(campos[nome])}
              onChange={(e) => {
                const novo = {
                  [nome]: e.target.value ? comporHora(dataServico, e.target.value) : null,
                  data: dataServico,
                }
                // Passou da meia-noite (início 21:15, término 00:10): vai para o dia seguinte.
                alterar({ ...novo, ...horariosComVirada({ ...campos, ...novo }) })
              }}
            />
          ) : (
            <Button id={`ex-${nome}`} type="button" onClick={() => void registrarAgora(nome)}>
              Registrar agora
            </Button>
          )}
          {campos[nome] && diaDe(campos[nome]) > dataServico ? (
            <span className="text-sm text-gray-600">Dia seguinte</span>
          ) : null}
        </div>
      ))}
    </div>
  )

  async function registrarAgora(campo: CampoHora) {
    setErro(null)
    if (os.status === 'agendada') {
      try {
        await iniciar.mutateAsync()
      } catch (e) {
        setErro(mensagemDeErro(e))
        return
      }
    }
    // Só hora e minuto, como aparece na tela: assim, ajustar à mão um horário do
    // mesmo minuto não o deixa "antes" do anterior por causa dos segundos.
    const agora = new Date()
    agora.setSeconds(0, 0)
    // "Agora" é hoje: sem data escolhida à mão, vale o dia de hoje (mesmo que a
    // visita tenha sido agendada para outro dia).
    alterar({ [campo]: agora.toISOString(), data: campos.data ?? hojeISO() })
  }

  async function assinar(quem: 'cliente' | 'operador', imagem: Blob) {
    setErro(null)
    setAssinando(quem)
    try {
      const arquivoId = await enviarAssinatura(os.cliente_id, os.id, imagem, quem)
      alterar(
        quem === 'cliente'
          ? { assinatura_cliente_id: arquivoId }
          : { assinatura_operador_id: arquivoId },
      )
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setAssinando(null)
    }
  }

  const subtipoPragas = (os.escopo as { subtipo?: string } | null)?.subtipo

  async function finalizar() {
    setErro(null)
    setTentativa((t) => t + 1)
    if (naoRealizado) {
      setMostrarFalta(false)
      if ((campos.motivo_nao_realizado ?? '').trim().length < 5) {
        setErro('Escreva o motivo de o serviço não ter sido realizado.')
        irParaEtapa('Término e saída')
        return
      }
      if (foraDeOrdem) {
        setErro(`Confira os horários: ${foraDeOrdem}.`)
        return
      }
      void enviarAgora()
      try {
        await concluir.mutateAsync(true)
        navigate('/', { replace: true })
      } catch (e) {
        setErro(mensagemDeErro(e))
      }
      return
    }
    // Confere no próprio celular (funciona sem sinal); o banco confere de novo ao receber.
    const pendencias = pendenciasLocais(
      os.tipo?.formulario_os,
      comData,
      pontos.data ?? [],
      fotos,
      ocorrencias.map((o) => o.id),
      subtipoPragas,
      os.tipo?.registra_residuo,
      implantacao,
    )
    setMostrarFalta(pendencias.length > 0)
    let comPendencias = false
    if (pendencias.length > 0) {
      if (!podeConcluirComPendencias) return
      const confirmou = window.confirm(
        `Falta preencher:\n\n• ${pendencias.join('\n• ')}\n\nRealmente concluir a OS com essas informações faltando?`,
      )
      if (!confirmou) return
      comPendencias = true
    }
    if (foraDeOrdem) {
      setErro(`Confira os horários: ${foraDeOrdem}.`)
      return
    }
    // Tenta mandar agora o que foi digitado; sem sinal, vai junto com a conclusão.
    void enviarAgora()
    try {
      await concluir.mutateAsync({ comPendencias })
      navigate('/', { replace: true })
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  // O.S que já ficou com o término "antes" do início por ter passado da meia-noite
  // (digitada antes desta correção): ajusta sozinha para o dia seguinte.
  const virada = aberta ? horariosComVirada(campos) : null
  useEffect(() => {
    if (virada) alterar(virada)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(virada)])

  const foraDeOrdem = horariosForaDeOrdem(campos)
  const falta =
    mostrarFalta && !naoRealizado
      ? pendenciasLocais(
          os.tipo?.formulario_os,
          comData,
          pontos.data ?? [],
          fotos,
          ocorrencias.map((o) => o.id),
          subtipoPragas,
          os.tipo?.registra_residuo,
          implantacao,
        )
      : []
  // Preencheu tudo: a lista some de vez (até o próximo toque em "Concluir").
  if (mostrarFalta && falta.length === 0 && !naoRealizado) setMostrarFalta(false)
  const campo = (nome: keyof CamposExecucao) => (campos[nome] as string | null | undefined) ?? ''

  // Etapas comuns a todos os serviços. Na implantação elas vão para dentro da parte
  // opcional; nas outras OS, ficam na ordem de sempre.
  const chegada = (
    <Etapa numero={implantacao ? undefined : 1} titulo="Chegada e horários">
      <div className="grid grid-cols-2 gap-3">
        <Campo
          rotulo="Data"
          htmlFor="ex-data"
          dica={aberta && !campos.data ? 'Dia agendado. Mude se for outro dia.' : undefined}
        >
          <Input
            id="ex-data"
            type="date"
            required
            disabled={!aberta}
            value={dataServico}
            onChange={(e) => alterar({ data: e.target.value || null })}
          />
        </Campo>
        <Campo rotulo="KM na chegada" htmlFor="ex-km">
          <Input
            id="ex-km"
            inputMode="numeric"
            disabled={!aberta}
            value={campos.km_chegada?.toString() ?? ''}
            onChange={(e) => {
              const digitos = e.target.value.replace(/\D/g, '')
              alterar({ km_chegada: digitos ? Number(digitos) : null })
            }}
          />
        </Campo>
      </div>
      <Campo rotulo="Veículo" htmlFor="ex-veiculo">
        <Select
          id="ex-veiculo"
          disabled={!aberta}
          value={campo('veiculo_id')}
          onChange={(e) => alterar({ veiculo_id: e.target.value || null })}
        >
          <option value="">Escolha…</option>
          {veiculos.data?.map((v) => (
            <option key={v.id} value={v.id}>
              {nomeVeiculo(v)}
            </option>
          ))}
        </Select>
      </Campo>
      {gradeHorarios(HORARIOS.slice(0, 2))}
      {os.tipo?.fotos_antes_depois && (
        // Serviço de limpeza: a foto de antes fica logo na chegada, para não
        // começar o serviço sem ela. A de depois fica no fim da OS.
        <div className="flex flex-col gap-2 rounded-xl border-2 border-alerta/40 bg-alerta/10 p-3">
          <h3 className="font-semibold text-verde-escuro">
            Foto antes do serviço <span className="text-perigo">*</span>
          </h3>
          <p className="text-sm text-texto-suave">
            Tire antes de começar a limpeza. Pode mandar várias (ex.: uma de cada reservatório ou
            coifa).
          </p>
          <FotosOs
            clienteId={os.cliente_id}
            osId={os.id}
            aberta={fotosAbertas}
            categoria="foto_antes"
            textoVazio="Nenhuma foto de antes ainda."
          />
        </div>
      )}
    </Etapa>
  )
  const quemAcompanhou = (
    <Etapa numero={implantacao ? undefined : depois + 1} titulo="Quem acompanhou (cliente)">
      {/* Ninguém do cliente acompanhou: nome, setor e assinatura ficam opcionais (ex.: portaria na saída). */}
      <button
        type="button"
        disabled={!aberta}
        aria-pressed={!!campos.sem_acompanhamento}
        onClick={() =>
          alterar(
            campos.sem_acompanhamento
              ? { sem_acompanhamento: false, ninguem_para_assinar: false }
              : { sem_acompanhamento: true },
          )
        }
        className={
          campos.sem_acompanhamento
            ? 'min-h-12 rounded-xl border-2 border-verde bg-verde px-4 font-bold text-white'
            : 'min-h-12 rounded-xl border-2 border-borda bg-white px-4 font-bold'
        }
      >
        Não houve acompanhamento
      </button>
      {campos.sem_acompanhamento && (
        <Aviso tipo="info">
          Ninguém do cliente acompanhou o serviço. Peça na saída a assinatura de quem recebeu
          (portaria, recepção…) para mostrar que você esteve lá. Se não tiver ninguém para assinar,
          toque em “Não tem ninguém para assinar”. Se alguém acompanhou, toque de novo no botão para
          desmarcar.
        </Aviso>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Campo
          rotulo="Nome"
          htmlFor="ex-resp-nome"
          obrigatorio={!implantacao && !campos.sem_acompanhamento}
        >
          <Input
            id="ex-resp-nome"
            disabled={!aberta}
            value={campo('responsavel_nome')}
            onChange={(e) => alterar({ responsavel_nome: e.target.value })}
          />
        </Campo>
        <Campo
          rotulo="Setor"
          htmlFor="ex-resp-setor"
          obrigatorio={!implantacao && !campos.sem_acompanhamento}
        >
          <Input
            id="ex-resp-setor"
            disabled={!aberta}
            placeholder={campos.sem_acompanhamento ? 'Ex.: Portaria' : 'Ex.: Manutenção'}
            value={campo('responsavel_setor')}
            onChange={(e) => alterar({ responsavel_setor: e.target.value })}
          />
        </Campo>
      </div>
      {campos.sem_acompanhamento && (
        <button
          type="button"
          disabled={!aberta}
          aria-pressed={!!campos.ninguem_para_assinar}
          onClick={() => alterar({ ninguem_para_assinar: !campos.ninguem_para_assinar })}
          className={
            campos.ninguem_para_assinar
              ? 'min-h-12 rounded-xl border-2 border-verde bg-verde px-4 font-bold text-white'
              : 'min-h-12 rounded-xl border-2 border-borda bg-white px-4 font-bold'
          }
        >
          Não tem ninguém para assinar
        </button>
      )}
      {!(campos.sem_acompanhamento && campos.ninguem_para_assinar) && (
        <QuadroAssinatura
          opcional={implantacao}
          titulo={
            campos.sem_acompanhamento
              ? `Assinatura de quem recebeu na saída${implantacao ? '' : ' (obrigatória)'}`
              : 'Assinatura de quem acompanhou'
          }
          feita={!!campos.assinatura_cliente_id}
          aberta={aberta}
          ocupado={assinando === 'cliente'}
          aoConfirmar={(img) => assinar('cliente', img)}
          aoRefazer={() => alterar({ assinatura_cliente_id: null })}
        />
      )}
    </Etapa>
  )
  const operador = (
    <Etapa numero={implantacao ? undefined : depois + 2} titulo="Operador">
      <Campo rotulo="Seu nome completo" htmlFor="ex-operador" obrigatorio={!implantacao}>
        <Input
          id="ex-operador"
          disabled={!aberta}
          value={campo('operador_nome')}
          onChange={(e) => alterar({ operador_nome: e.target.value })}
        />
      </Campo>
      <QuadroAssinatura
        opcional={implantacao}
        titulo="Seu visto"
        feita={!!campos.assinatura_operador_id}
        aberta={aberta}
        ocupado={assinando === 'operador'}
        aoConfirmar={(img) => assinar('operador', img)}
        aoRefazer={() => alterar({ assinatura_operador_id: null })}
      />
    </Etapa>
  )

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4 pb-24">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-titulo text-2xl font-bold text-verde-escuro">{os.tipo?.nome}</h1>
        <Etiqueta cor={aberta ? 'alerta' : 'verde'}>{NOME_STATUS_OS[os.status]}</Etiqueta>
        <IndicadorEnvio estado={estado} />
        {!os.treinamento && (
          <BotaoCompartilhar
            className="ml-auto"
            tipo="os"
            alvoId={os.id}
            titulo={`${os.numero} · ${os.tipo?.nome ?? 'O.S'}`}
          />
        )}
      </div>
      <p className="-mt-3 text-sm text-texto-suave">
        {os.numero} · {formatarData(os.data_agendada)}
        {os.hora_agendada && ` às ${os.hora_agendada.slice(0, 5)}`}
        {os.etapas_total && (
          <strong className="text-verde-escuro"> · {textoEtapa(os.etapa, os.etapas_total)}</strong>
        )}
      </p>

      {os.treinamento && (
        <Aviso tipo="info">
          <strong>OS de teste (treinamento).</strong> Preencha como se fosse de verdade para
          aprender. Nada disto vai para o cliente.
        </Aviso>
      )}

      {aberta && pontos.data && <AvisoPontosNovos osId={os.id} pontos={pontos.data} />}

      {falta.length > 0 && (
        <Aviso tipo="erro" tentativa={tentativa}>
          <p className="font-semibold">Para concluir a OS, falta preencher:</p>
          {podeConcluirComPendencias && (
            <p className="text-sm">
              Se não der para preencher (ex.: o cliente não deixou tirar foto), toque em Concluir OS
              e confirme para concluir mesmo assim.
            </p>
          )}
          <ul className="mt-1 flex flex-col">
            {falta.map((p) => {
              const etapa = etapaDaPendencia(p)
              return (
                <li key={p}>
                  {etapa ? (
                    <button
                      type="button"
                      className="min-h-9 text-left underline"
                      onClick={() => irParaEtapa(etapa)}
                    >
                      • {p} <span className="text-xs">(etapa “{etapa}”)</span>
                    </button>
                  ) : (
                    <span className="block min-h-9 py-1">• {p}</span>
                  )}
                </li>
              )
            })}
          </ul>
        </Aviso>
      )}
      {erro && (
        <Aviso tipo="erro" tentativa={tentativa}>
          {erro}
        </Aviso>
      )}
      {!aberta &&
        (aguardandoEnvio ? (
          <Aviso tipo="info">
            Concluída no celular, aguardando envio. Ela sobe sozinha quando houver sinal.
          </Aviso>
        ) : (
          <Aviso tipo={os.status === 'cancelada' ? 'info' : 'sucesso'}>
            {os.status === 'cancelada'
              ? 'Serviço não realizado: a OS foi cancelada e o escritório vai reagendar.'
              : os.treinamento
                ? 'Teste concluído! Você preencheu tudo certo.'
                : os.status === 'concluida'
                  ? 'OS concluída. Mandou alguma foto errada? Dá para apagar e mandar outra até o escritório conferir. Para mudar o resto, fale com o escritório.'
                  : 'OS concluída. Para mudar algo, fale com o escritório.'}
          </Aviso>
        ))}

      {/* Escopo: o que o escritório combinou (só leitura) */}
      <Card className="flex flex-col gap-2">
        <p className="text-lg font-semibold">
          {ficha.nome_fantasia || ficha.nome}
          {ficha.unidade?.apelido && ` · ${ficha.unidade.apelido}`}
        </p>
        {ficha.unidade && (
          <EnderecoCopiavel
            texto={enderecoDaFicha(ficha)}
            paraCopiar={enderecoParaMapa(ficha.unidade)}
            gps={linkGps(ficha.unidade)}
          />
        )}
        <div>
          <BotaoLayout
            clienteId={os.cliente_id}
            enderecoId={os.endereco_id}
            titulo={ficha.nome_fantasia || ficha.nome || ''}
          />
        </div>
        {ficha.contatos?.map((c) => (
          <p key={`${c.nome}-${c.telefone}`} className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{c.nome}</span>
            {c.cargo && <span className="text-texto-suave">({c.cargo})</span>}
            {c.telefone && (
              <a
                className="flex min-h-11 items-center gap-1 text-verde underline"
                href={`tel:${c.telefone}`}
              >
                <Phone className="size-4" aria-hidden /> {formatarTelefone(c.telefone)}
              </a>
            )}
          </p>
        ))}
        {os.observacoes_adm && (
          <div className="rounded-xl bg-alerta/10 p-3">
            <p className="text-sm font-semibold">Observações do escritório</p>
            <p className="whitespace-pre-line">{os.observacoes_adm}</p>
          </div>
        )}
        {ocorrencias.length > 0 && (
          // Ocorrências do escritório: o técnico responde cada uma antes de concluir.
          <div
            className="flex scroll-mt-20 flex-col gap-3 rounded-xl border-2 border-perigo/40 bg-red-50 p-3"
            data-etapa="Ocorrência"
          >
            <p className="text-sm font-bold text-perigo">
              {ocorrencias.length > 1 ? 'Ocorrências' : 'Ocorrência'} <span aria-hidden>*</span>
            </p>
            {ocorrencias.map((oc, i) => {
              const resposta = respostas[oc.id]
              const responder = (r: RespostaOcorrencia) =>
                alterar({ ocorrencias_resultado: { ...respostas, [oc.id]: r } })
              return (
                <div
                  key={oc.id}
                  className={cn('flex flex-col gap-2', i > 0 && 'border-t border-perigo/20 pt-3')}
                >
                  <p className="whitespace-pre-line">
                    {ocorrencias.length > 1 && <strong>{i + 1}. </strong>}
                    {oc.texto}
                  </p>
                  {oc.foto_caminho && <FotoOcorrencia caminho={oc.foto_caminho} />}
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={!aberta}
                      aria-pressed={resposta === 'sanado'}
                      onClick={() => responder('sanado')}
                      className={cn(
                        'min-h-12 rounded-xl border-2 border-verde px-3 font-bold',
                        resposta === 'sanado' ? 'bg-verde text-white' : 'bg-white text-verde',
                      )}
                    >
                      Sanado / resolvido
                    </button>
                    <button
                      type="button"
                      disabled={!aberta}
                      aria-pressed={resposta === 'reforco'}
                      onClick={() => responder('reforco')}
                      className={cn(
                        'min-h-12 rounded-xl border-2 border-alerta px-3 font-bold',
                        resposta === 'reforco' ? 'bg-alerta text-white' : 'bg-white text-alerta',
                      )}
                    >
                      Necessita reforço na próxima visita
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {os.descricao && (
          <div>
            <p className="text-sm font-semibold">Serviço a fazer</p>
            <p className="whitespace-pre-line">{os.descricao}</p>
          </div>
        )}
      </Card>

      {naoRealizado ? (
        <Aviso tipo="info">
          <strong>Serviço não realizado.</strong> As etapas do serviço foram recolhidas e não são
          obrigatórias. Escreva o motivo no fim da OS e conclua. Para voltar a preencher, desmarque
          “Serviço não realizado”.
        </Aviso>
      ) : implantacao ? (
        <>
          <Etapa numero={1} titulo="Pontos instalados">
            {pontos.isPending && <Carregando />}
            {pontos.isError && <Aviso tipo="erro">{mensagemDeErro(pontos.error)}</Aviso>}
            {pontos.isSuccess && (
              <CadastroImplantacao osId={os.id} pontos={pontos.data} aberta={aberta} />
            )}
          </Etapa>
          <Etapa numero={2} titulo="Sugestão para a próxima visita">
            <Campo
              rotulo="Opcional"
              htmlFor="ex-observacoes"
              dica="Só se tiver algo a fazer na próxima visita. Ex.: levar mais 2 porta-iscas para o depósito."
            >
              <Textarea
                id="ex-observacoes"
                rows={3}
                disabled={!aberta}
                value={campo('observacoes')}
                onChange={(e) => alterar({ observacoes: e.target.value })}
              />
            </Campo>
          </Etapa>
          <Opcional
            titulo="Horários, produtos, fotos e assinaturas"
            dica="Nada aqui é obrigatório na implantação. Abra só se quiser registrar."
          >
            {chegada}
            <Etapa titulo="Produtos utilizados">
              <Produtos osId={os.id} aberta={aberta} />
            </Etapa>
            <Etapa titulo="Fotos">
              <FotosOs clienteId={os.cliente_id} osId={os.id} aberta={fotosAbertas} />
            </Etapa>
            {quemAcompanhou}
            {operador}
            <Etapa titulo="Término e saída">{gradeHorarios(HORARIOS.slice(2))}</Etapa>
          </Opcional>
        </>
      ) : (
        <>
          {chegada}

          {pragas ? (
            <ExecucaoPragas
              os={os}
              campos={campos}
              alterar={alterar}
              aberta={aberta}
              primeira={2}
            />
          ) : coifa ? (
            <ExecucaoCoifa os={os} campos={campos} alterar={alterar} aberta={aberta} primeira={2} />
          ) : bebedouro ? (
            <ExecucaoBebedouro
              os={os}
              campos={campos}
              alterar={alterar}
              aberta={aberta}
              primeira={2}
            />
          ) : telas ? (
            <ExecucaoTelas os={os} campos={campos} alterar={alterar} aberta={aberta} primeira={2} />
          ) : reservatorio ? (
            <ExecucaoReservatorio
              os={os}
              campos={campos}
              alterar={alterar}
              aberta={aberta}
              primeira={2}
            />
          ) : agua ? (
            <ExecucaoAgua os={os} campos={campos} alterar={alterar} aberta={aberta} primeira={2} />
          ) : poco ? (
            <ExecucaoPoco os={os} campos={campos} alterar={alterar} aberta={aberta} primeira={2} />
          ) : arCondicionado ? (
            <ExecucaoArCondicionado
              os={os}
              campos={campos}
              alterar={alterar}
              aberta={aberta}
              primeira={2}
            />
          ) : (
            <Etapa numero={2} titulo="Serviço realizado">
              {simples && (
                <>
                  <p>
                    <strong>Áreas atendidas:</strong> {areasAtendidas(os.escopo) || '—'}
                  </p>
                  <label className="flex min-h-11 items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      className="size-5 accent-verde"
                      disabled={!aberta}
                      checked={
                        (campos.checklist as ChecklistAreas | null)?.conforme_planejado === true
                      }
                      onChange={(e) =>
                        alterar({
                          checklist: {
                            ...((campos.checklist ?? {}) as object),
                            conforme_planejado: e.target.checked,
                          },
                        })
                      }
                    />
                    Serviço feito conforme planejado
                  </label>
                </>
              )}
              {os.tipo?.registra_residuo && (
                <ExecucaoResiduo campos={campos} alterar={alterar} aberta={aberta} />
              )}
              <Campo
                rotulo={simples ? 'O que foi feito' : 'Resultado'}
                htmlFor="ex-resultado"
                obrigatorio
                dica={
                  simples
                    ? 'Ex.: iscagem exposta nas áreas externas, pulverização na cozinha.'
                    : undefined
                }
              >
                <Textarea
                  id="ex-resultado"
                  rows={4}
                  disabled={!aberta}
                  value={campo('resultado')}
                  onChange={(e) => alterar({ resultado: e.target.value })}
                />
              </Campo>
              <Campo rotulo="Observações" htmlFor="ex-observacoes">
                <Textarea
                  id="ex-observacoes"
                  rows={3}
                  disabled={!aberta}
                  value={campo('observacoes')}
                  onChange={(e) => alterar({ observacoes: e.target.value })}
                />
              </Campo>
            </Etapa>
          )}
          {simples && (
            <Etapa numero={3} titulo="Produtos utilizados">
              <MarcarProdutosProgramados
                escopo={os.escopo}
                checklist={(campos.checklist ?? {}) as ChecklistProgramas}
                aberta={aberta}
                mudar={(parcial) =>
                  alterar({ checklist: { ...((campos.checklist ?? {}) as object), ...parcial } })
                }
              />
              <Produtos osId={os.id} aberta={aberta} />
            </Etapa>
          )}

          {os.tipo?.fotos_antes_depois ? (
            <Etapa numero={depois} titulo="Relatório fotográfico">
              <p className="text-sm text-texto-suave">
                A foto de antes fica na etapa 1. Aqui vai a de depois, tirada com a limpeza pronta.
                Pode mandar várias (ex.: uma de cada reservatório ou coifa).
              </p>
              <h3 className="font-semibold text-verde-escuro">
                Foto após o serviço <span className="text-perigo">*</span>
              </h3>
              <FotosOs
                clienteId={os.cliente_id}
                osId={os.id}
                aberta={fotosAbertas}
                categoria="foto_depois"
                textoVazio="Nenhuma foto de depois ainda."
              />
              <h3 className="mt-2 font-semibold text-verde-escuro">Outras fotos (opcional)</h3>
              <FotosOs
                clienteId={os.cliente_id}
                osId={os.id}
                aberta={fotosAbertas}
                textoVazio="Nenhuma outra foto."
              />
            </Etapa>
          ) : (
            <Etapa numero={depois} titulo="Fotos">
              <FotosOs clienteId={os.cliente_id} osId={os.id} aberta={fotosAbertas} />
            </Etapa>
          )}

          {quemAcompanhou}
          {operador}
        </>
      )}

      <Etapa
        numero={implantacao ? undefined : naoRealizado ? 1 : depois + 3}
        titulo={implantacao ? 'Não deu para fazer?' : 'Término e saída'}
      >
        {!implantacao && (
          <>
            <p className="text-sm text-texto-suave">
              Registre ao terminar o serviço e ao sair do cliente. Depois toque em Concluir OS.
            </p>
            {gradeHorarios(HORARIOS.slice(2))}
          </>
        )}
        {foraDeOrdem && (
          <Aviso tipo="erro">
            Confira os horários: {foraDeOrdem}. A ordem é chegada, início, término e saída.
          </Aviso>
        )}
        <div className={cn('flex flex-col gap-2', !implantacao && 'border-t border-borda pt-3')}>
          <button
            type="button"
            disabled={!aberta}
            aria-pressed={naoRealizado}
            onClick={() => {
              setErro(null)
              alterar({ nao_realizado: !naoRealizado })
            }}
            className={
              naoRealizado
                ? 'min-h-12 rounded-xl border-2 border-perigo bg-perigo px-4 font-bold text-white'
                : 'min-h-12 rounded-xl border-2 border-perigo bg-white px-4 font-bold text-perigo'
            }
          >
            {naoRealizado
              ? 'Serviço não realizado (toque para desmarcar)'
              : 'Serviço não realizado'}
          </button>
          {naoRealizado ? (
            <Campo
              rotulo="Motivo"
              htmlFor="ex-motivo-nao-realizado"
              obrigatorio
              dica="Ex.: não havia ninguém para acompanhar; empresa em auditoria. A OS será cancelada e reagendada pelo escritório."
            >
              <Textarea
                id="ex-motivo-nao-realizado"
                rows={3}
                disabled={!aberta}
                value={campo('motivo_nao_realizado')}
                onChange={(e) => alterar({ motivo_nao_realizado: e.target.value })}
              />
            </Campo>
          ) : (
            aberta && (
              <p className="text-sm text-texto-suave">
                Use só se não deu para fazer o serviço (ex.: ninguém para acompanhar, empresa em
                auditoria).
              </p>
            )
          )}
        </div>
      </Etapa>

      {aberta && (
        <div className="fixed inset-x-0 bottom-16 z-10 border-t border-borda bg-white/95 p-3 lg:bottom-0">
          <div className="mx-auto max-w-xl">
            <Button
              className="w-full"
              variante={naoRealizado ? 'perigo' : 'primario'}
              onClick={() => void finalizar()}
              disabled={concluir.isPending}
            >
              <CheckCircle2 className="size-5" aria-hidden />
              {concluir.isPending
                ? 'Concluindo…'
                : naoRealizado
                  ? 'Concluir: serviço não realizado'
                  : 'Concluir OS'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Etapa({
  numero,
  titulo,
  children,
}: {
  /** Sem número: etapa opcional (implantação). */
  numero?: number
  titulo: string
  children: ReactNode
}) {
  return (
    <Card className="flex scroll-mt-20 flex-col gap-3" data-etapa={titulo}>
      <h2 className="flex items-center gap-2 font-titulo text-lg font-bold text-verde-escuro">
        {numero != null && (
          <span className="grid size-8 place-items-center rounded-full bg-lima text-verde-noite">
            {numero}
          </span>
        )}
        {titulo}
      </h2>
      {children}
    </Card>
  )
}

/** Parte fechada da tela, com o que é opcional (implantação). */
function Opcional({
  titulo,
  dica,
  children,
}: {
  titulo: string
  dica: string
  children: ReactNode
}) {
  const [visivel, setVisivel] = useState(false)
  return (
    <>
      <Card>
        <button
          type="button"
          aria-expanded={visivel}
          onClick={() => setVisivel((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
        >
          <span>
            <span className="block font-semibold text-verde-escuro">{titulo}</span>
            <span className="block text-sm text-texto-suave">{dica}</span>
          </span>
          <ChevronDown
            className={cn('size-5 shrink-0 transition-transform', visivel && 'rotate-180')}
            aria-hidden
          />
        </button>
      </Card>
      {visivel && children}
    </>
  )
}

function QuadroAssinatura({
  titulo,
  opcional = false,
  feita,
  aberta,
  ocupado,
  aoConfirmar,
  aoRefazer,
}: {
  titulo: string
  opcional?: boolean
  feita: boolean
  aberta: boolean
  ocupado: boolean
  aoConfirmar: (imagem: Blob) => Promise<void>
  aoRefazer: () => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold">
        {titulo} {!opcional && <span className="text-perigo">*</span>}
      </p>
      {feita ? (
        <div className="flex items-center gap-3">
          <Etiqueta cor="verde">Assinado</Etiqueta>
          {aberta && (
            <Button type="button" variante="fantasma" onClick={aoRefazer}>
              Refazer
            </Button>
          )}
        </div>
      ) : aberta ? (
        <Assinatura aoConfirmar={aoConfirmar} ocupado={ocupado} />
      ) : (
        <p className="text-texto-suave">Sem assinatura.</p>
      )}
    </div>
  )
}

function IndicadorEnvio({ estado }: { estado: EstadoEnvio }) {
  if (estado === 'enviado') return <Etiqueta cor="verde">Salvo</Etiqueta>
  if (estado === 'enviando')
    return (
      <span className="flex items-center gap-1 text-sm text-texto-suave">
        <RefreshCw className="size-4 animate-spin" aria-hidden /> Enviando…
      </span>
    )
  return (
    <span className="flex items-center gap-1 text-sm text-alerta">
      <CloudOff className="size-4" aria-hidden /> Salvo no celular
    </span>
  )
}

/**
 * Endereço do cliente com o botão Copiar (para colar no GPS). Não abre o mapa direto:
 * com endereço da Receita mal escrito o Maps levava a outro lugar (ex.: Carrefour
 * Caxias, 24/11/2026). Colando, o técnico vê o que o GPS achou antes de sair.
 */
function EnderecoCopiavel({
  texto,
  paraCopiar,
  gps,
}: {
  texto: string
  paraCopiar: string
  gps: string
}) {
  const [copiado, setCopiado] = useState(false)
  const [falhou, setFalhou] = useState(false)

  async function copiar() {
    setFalhou(false)
    try {
      await navigator.clipboard.writeText(paraCopiar)
    } catch {
      // Navegador antigo ou sem permissão: copia pelo jeito antigo.
      const campo = document.createElement('textarea')
      campo.value = paraCopiar
      campo.setAttribute('readonly', '')
      campo.style.position = 'fixed'
      campo.style.opacity = '0'
      document.body.appendChild(campo)
      campo.select()
      const ok = document.execCommand('copy')
      campo.remove()
      if (!ok) {
        setFalhou(true)
        return
      }
    }
    setCopiado(true)
    window.setTimeout(() => setCopiado(false), 2500)
  }

  return (
    <div className="flex flex-col gap-1">
      {/* Tocar no endereço abre o GPS; o botão abaixo só copia. */}
      <a
        className="flex min-h-11 items-start gap-2 text-verde underline"
        href={gps}
        target="_blank"
        rel="noreferrer"
      >
        <MapPin className="mt-0.5 size-5 shrink-0" aria-hidden /> {texto}
      </a>
      <button
        type="button"
        onClick={() => void copiar()}
        className="flex min-h-11 w-fit items-center gap-2 rounded-xl border-2 border-verde px-4 font-bold text-verde"
      >
        {copiado ? (
          <>
            <Check className="size-5" aria-hidden /> Endereço copiado
          </>
        ) : (
          <>
            <Copy className="size-5" aria-hidden /> Copiar endereço
          </>
        )}
      </button>
      {copiado && (
        <p className="text-sm text-texto-suave">
          Cole no Maps ou no Waze e confira se o lugar é o certo antes de sair.
        </p>
      )}
      {falhou && (
        <p className="text-sm text-perigo">
          Não deu para copiar. Toque e segure no endereço acima e escolha copiar.
        </p>
      )}
    </div>
  )
}
