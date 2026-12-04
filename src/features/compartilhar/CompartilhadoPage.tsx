import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { formatarData } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { supabase } from '@/lib/supabase'

import type { Permissao } from '../documentos/permissaoApi'
import {
  nomePermissao,
  preenchimento,
  TITULO_TIPO,
  type TipoPermissao,
} from '../documentos/permissaoModelos'
import { ResumoMedicoes, ResumoPermissao } from '../documentos/PermissaoPages'
import { COR_STATUS_OS, NOME_STATUS_OS, type StatusOs } from '../os/api'
import {
  FORMAS_ISCAGEM,
  NOMES_SITUACAO_ARMADILHA,
  SITUACOES_ISCA,
  SITUACOES_PLACA,
} from '../os/tipos/pragas'

/*
 * /c/:codigo — sem login. Cópia só para ver da O.S, PET ou PT, para o cliente
 * acompanhar (public.ver_compartilhado). Atualiza sozinha a cada 15 s: o que o
 * operador lança chega aqui assim que o celular dele tem sinal.
 */

const INTERVALO = 15_000

type OsCompartilhada = {
  tipo: 'os'
  atualizado_em: string
  os: {
    numero: string
    status: StatusOs
    data_agendada: string
    hora_agendada: string | null
    concluida_em: string | null
    descricao: string | null
    treinamento: boolean
    servico: string
    cliente: {
      nome: string | null
      razao_social: string | null
      unidade: {
        apelido?: string | null
        logradouro?: string
        numero?: string | null
        bairro?: string | null
        cidade?: string
        uf?: string
      } | null
    }
  }
  operadores: string[]
  execucao: {
    data: string | null
    hora_chegada: string | null
    hora_inicio: string | null
    hora_termino: string | null
    hora_saida: string | null
    resultado: string | null
    observacoes: string | null
    nao_realizado: boolean
    motivo_nao_realizado: string | null
    responsavel_nome: string | null
    responsavel_setor: string | null
    operador_nome?: string | null
    sem_acompanhamento?: boolean
    ninguem_para_assinar?: boolean
    assinou_operador?: boolean
    assinou_cliente?: boolean
  } | null
  /** O que o técnico ainda tem que preencher (vazio quando concluída). */
  pendencias?: string[]
  fotos?: FotoCompartilhada[]
  pontos: PontoCompartilhado[]
  produtos: {
    principio_ativo: string
    nome_comercial: string | null
    forma: string
    gramas: number | null
    ml: number | null
    unidades: number | null
  }[]
  insetos: {
    praga: string
    area: string
    procedimento: string | null
    principio_ativo: string | null
    quantidade: string | null
  }[]
}

type FotoCompartilhada = {
  caminho: string
  categoria: 'foto_antes' | 'foto_depois' | 'foto_os'
  descricao: string | null
  criado_em: string
}

type PontoCompartilhado = {
  numero: number
  tipo: string
  area: string
  conferido: boolean
  situacao: string | null
  situacao_armadilha: string | null
  forma_iscagem: string | null
  tipo_isca: string | null
  nao_realizado: string | null
  observacao: string | null
  limpo: boolean | null
  coletado: boolean | null
  filtro_trocado: boolean | null
  refil: string | null
}

type PermissaoCompartilhada = {
  tipo: 'permissao'
  atualizado_em: string
  permissao: Omit<Permissao, 'participantes'>
  participantes: { nome: string; funcao: string; ordem: number; assinada_em: string | null }[]
}

type Compartilhado = OsCompartilhada | PermissaoCompartilhada

const NOME_TIPO_PONTO: Record<string, string> = {
  porta_isca: 'Porta-isca',
  armadilha_luminosa: 'Armadilha luminosa',
  coifa: 'Coifa',
  bebedouro: 'Bebedouro',
  bebedouro_garrafao: 'Bebedouro de garrafão',
  ponto_coleta: 'Ponto de coleta',
  ar_condicionado: 'Ar-condicionado',
  reservatorio: 'Reservatório',
  feromonio: 'Armadilha de feromônio',
  armadilha_moscas: 'Armadilha de moscas',
}

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
/** "14:30" (hora agendada) ou data e hora completas (horários da execução) → "14:30". */
const hora = (h: string | null) => {
  if (!h) return '-'
  if (/^\d{2}:\d{2}/.test(h)) return h.slice(0, 5)
  return new Date(h).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}
const A_PREENCHER = <span className="font-normal text-texto-suave italic">a preencher</span>

export function CompartilhadoPage() {
  const { codigo = '' } = useParams()
  const consulta = useQuery({
    queryKey: ['compartilhado', codigo],
    refetchInterval: INTERVALO,
    refetchIntervalInBackground: false,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('ver_compartilhado', { codigo })
      if (error) throw error
      return (data as unknown as Compartilhado | null) ?? null
    },
  })

  return (
    <div className="min-h-dvh bg-fundo-suave">
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <p className="text-sm font-semibold text-verde-escuro">Eco Ambiental · acompanhamento</p>
        {consulta.isPending && <Carregando />}
        {consulta.isError && !consulta.data && (
          <Aviso tipo="erro">{mensagemDeErro(consulta.error)}</Aviso>
        )}
        {consulta.isSuccess && !consulta.data && (
          <Aviso tipo="erro">Este link não existe mais ou foi desativado.</Aviso>
        )}
        {consulta.data?.tipo === 'os' && <VerOs d={consulta.data} />}
        {consulta.data?.tipo === 'permissao' && <VerPermissao d={consulta.data} />}
        {consulta.data && (
          <p className="text-center text-xs text-texto-suave">
            Última informação recebida do técnico: {dataHora(consulta.data.atualizado_em)}.
            {consulta.isError
              ? ' Sem conexão agora: tentando de novo.'
              : ' Esta página se atualiza sozinha.'}
          </p>
        )}
      </div>
    </div>
  )
}

function VerOs({ d }: { d: OsCompartilhada }) {
  const { os, execucao: e } = d
  const u = os.cliente.unidade
  const endereco = u
    ? [
        [u.logradouro, u.numero].filter(Boolean).join(', '),
        u.bairro,
        u.cidade && `${u.cidade}/${u.uf}`,
      ]
        .filter(Boolean)
        .join(' - ')
    : ''
  const emAndamento = os.status === 'em_execucao'
  const conferidos = d.pontos.filter((p) => p.conferido).length

  return (
    <>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-titulo text-xl font-bold text-verde-escuro">{os.servico}</h1>
          <Etiqueta cor={COR_STATUS_OS[os.status]}>{NOME_STATUS_OS[os.status]}</Etiqueta>
        </div>
        <p className="text-sm text-texto-suave">
          {os.numero} · {formatarData(os.data_agendada)}
          {os.hora_agendada && ` às ${hora(os.hora_agendada)}`}
        </p>
        <p className="font-semibold">
          {os.cliente.nome}
          {u?.apelido && ` · ${u.apelido}`}
        </p>
        {endereco && <p className="text-sm text-texto-suave">{endereco}</p>}
        {d.operadores.length > 0 && (
          <p className="text-sm">
            <strong>Equipe:</strong> {d.operadores.join(', ')}
          </p>
        )}
        {os.descricao && <p className="text-sm whitespace-pre-line">{os.descricao}</p>}
      </Card>

      {emAndamento && (
        <Aviso tipo="info">
          Serviço em execução. Se o técnico estiver sem sinal no local, as informações chegam aqui
          quando a internet dele voltar.
        </Aviso>
      )}
      {e?.nao_realizado && (
        <Aviso tipo="erro">
          Serviço não realizado{e.motivo_nao_realizado ? `: ${e.motivo_nao_realizado}` : '.'}
        </Aviso>
      )}

      {(os.status === 'agendada' || emAndamento) && <Pendencias lista={d.pendencias ?? []} />}

      {(e || emAndamento || os.status === 'agendada') && (
        <Card>
          <h2 className="mb-2 font-bold">Horários</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Item rotulo="Chegada">{e?.hora_chegada ? hora(e.hora_chegada) : A_PREENCHER}</Item>
            <Item rotulo="Início">{e?.hora_inicio ? hora(e.hora_inicio) : A_PREENCHER}</Item>
            <Item rotulo="Término">{e?.hora_termino ? hora(e.hora_termino) : A_PREENCHER}</Item>
            <Item rotulo="Saída">{e?.hora_saida ? hora(e.hora_saida) : A_PREENCHER}</Item>
          </dl>
          {e && (e.responsavel_nome || e.responsavel_setor) && (
            <p className="mt-2 text-sm">
              <strong>Acompanhou:</strong>{' '}
              {[e.responsavel_nome, e.responsavel_setor].filter(Boolean).join(' · ')}
            </p>
          )}
        </Card>
      )}

      {d.pontos.length > 0 && (
        <Card>
          <h2 className="mb-1 font-bold">Pontos</h2>
          <p className="mb-2 text-sm text-texto-suave">
            {conferidos} de {d.pontos.length} já registrados pelo técnico.
          </p>
          <ul className="flex flex-col divide-y divide-borda text-sm">
            {d.pontos.map((p) => (
              <li
                key={`${p.tipo}-${p.numero}`}
                className="flex flex-wrap justify-between gap-2 py-2"
              >
                <span className="min-w-0">
                  <strong>
                    {NOME_TIPO_PONTO[p.tipo] ?? p.tipo} {p.numero}
                  </strong>
                  {p.area && <span className="text-texto-suave"> · {p.area}</span>}
                  {p.observacao && <span className="block text-texto-suave">{p.observacao}</span>}
                </span>
                <span className={p.conferido ? 'font-semibold' : 'text-texto-suave'}>
                  {situacaoPonto(p)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {d.insetos.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Aplicações</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {d.insetos.map((i, n) => (
              <li key={n}>
                <strong>{i.praga}</strong> · {i.area}
                {i.procedimento && ` · ${i.procedimento}`}
                {i.principio_ativo && ` · ${i.principio_ativo}`}
                {i.quantidade && ` · ${i.quantidade}`}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {d.produtos.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">Produtos utilizados</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {d.produtos.map((x, n) => (
              <li key={n}>
                <strong>{x.nome_comercial || x.principio_ativo}</strong>
                {x.nome_comercial && ` (${x.principio_ativo})`} · {x.forma}
                {quantidadeProduto(x)}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {e && (e.resultado || e.observacoes) && (
        <Card className="flex flex-col gap-2 text-sm">
          {e.resultado && (
            <p className="whitespace-pre-line">
              <strong>Serviço realizado:</strong> {e.resultado}
            </p>
          )}
          {e.observacoes && (
            <p className="whitespace-pre-line">
              <strong>Observações:</strong> {e.observacoes}
            </p>
          )}
        </Card>
      )}

      <Fotos fotos={d.fotos ?? []} />

      {(e || emAndamento) && <Assinaturas e={e} />}

      {os.concluida_em && (
        <Aviso tipo="sucesso">Serviço concluído em {dataHora(os.concluida_em)}.</Aviso>
      )}
    </>
  )
}

/** O que o técnico ainda tem que preencher para concluir. */
function Pendencias({ lista }: { lista: string[] }) {
  return (
    <Card>
      <h2 className="mb-1 font-bold">Falta preencher</h2>
      {lista.length === 0 ? (
        <p className="text-sm text-verde-escuro">
          Tudo preenchido. Falta só o técnico concluir a ordem de serviço.
        </p>
      ) : (
        <>
          <p className="mb-2 text-sm text-texto-suave">
            O técnico ainda vai preencher {lista.length === 1 ? 'este item' : 'estes itens'}:
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {lista.map((p) => (
              <li key={p}>
                <Etiqueta cor="alerta">{p}</Etiqueta>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

const GRUPOS_FOTO = [
  ['foto_antes', 'Fotos de antes'],
  ['foto_depois', 'Fotos de depois'],
  ['foto_os', 'Outras fotos'],
] as const

/** Fotos que já subiram do celular do técnico (aparecem conforme ele envia). */
function Fotos({ fotos }: { fotos: FotoCompartilhada[] }) {
  const caminhos = fotos.map((f) => f.caminho)
  const links = useQuery({
    queryKey: ['compartilhado', 'fotos', caminhos],
    enabled: caminhos.length > 0,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from('arquivos')
        .createSignedUrls(caminhos, 3600)
      if (error) throw error
      return new Map(data.map((l, i) => [caminhos[i], l.signedUrl ?? null]))
    },
  })
  const temAntes = fotos.some((f) => f.categoria === 'foto_antes')
  return (
    <Card>
      <h2 className="mb-2 font-bold">Fotos</h2>
      {!temAntes && (
        <p className="mb-2 text-sm text-texto-suave">
          As fotos de antes aparecem aqui assim que o técnico enviar.
        </p>
      )}
      {GRUPOS_FOTO.map(([categoria, titulo]) => {
        const doGrupo = fotos.filter((f) => f.categoria === categoria)
        if (doGrupo.length === 0) return null
        return (
          <div key={categoria} className="mb-3 last:mb-0">
            <p className="mb-1 text-sm font-semibold">
              {titulo} ({doGrupo.length})
            </p>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {doGrupo.map((f) => {
                const url = links.data?.get(f.caminho)
                return (
                  <li key={f.caminho}>
                    {url ? (
                      <a href={url} target="_blank" rel="noreferrer">
                        <img
                          src={url}
                          alt={f.descricao || titulo}
                          loading="lazy"
                          className="aspect-square w-full rounded-lg border border-borda object-cover"
                        />
                      </a>
                    ) : (
                      <div className="aspect-square w-full rounded-lg bg-fundo-suave" />
                    )}
                    {f.descricao && (
                      <p className="mt-0.5 truncate text-xs text-texto-suave">{f.descricao}</p>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </Card>
  )
}

function Assinaturas({ e }: { e: OsCompartilhada['execucao'] }) {
  const cliente = e?.assinou_cliente
    ? { texto: 'Assinou', cor: 'verde' as const }
    : e?.ninguem_para_assinar
      ? { texto: 'Ninguém no local para assinar', cor: 'cinza' as const }
      : { texto: 'Falta assinar', cor: 'alerta' as const }
  return (
    <Card>
      <h2 className="mb-2 font-bold">Assinaturas</h2>
      <ul className="flex flex-col divide-y divide-borda text-sm">
        <li className="flex flex-wrap justify-between gap-2 py-2">
          <span>
            <strong>Técnico</strong>
            {e?.operador_nome && ` · ${e.operador_nome}`}
          </span>
          {e?.assinou_operador ? (
            <Etiqueta cor="verde">Assinou</Etiqueta>
          ) : (
            <Etiqueta cor="alerta">Falta assinar</Etiqueta>
          )}
        </li>
        <li className="flex flex-wrap justify-between gap-2 py-2">
          <span>
            <strong>{e?.sem_acompanhamento ? 'Quem recebeu' : 'Quem acompanhou'}</strong>
            {e?.responsavel_nome && ` · ${e.responsavel_nome}`}
          </span>
          <Etiqueta cor={cliente.cor}>{cliente.texto}</Etiqueta>
        </li>
      </ul>
    </Card>
  )
}

function quantidadeProduto(x: OsCompartilhada['produtos'][number]) {
  const partes = [
    x.gramas != null && `${x.gramas} g`,
    x.ml != null && `${x.ml} mL`,
    x.unidades != null && `${x.unidades} un.`,
  ].filter(Boolean)
  return partes.length ? ` · ${partes.join(' · ')}` : ''
}

function situacaoPonto(p: PontoCompartilhado) {
  if (!p.conferido) return 'Aguardando'
  if (p.nao_realizado) return `Não realizado: ${p.nao_realizado}`
  if (p.tipo === 'armadilha_luminosa' && p.situacao_armadilha)
    return (
      NOMES_SITUACAO_ARMADILHA[p.situacao_armadilha as keyof typeof NOMES_SITUACAO_ARMADILHA] ??
      p.situacao_armadilha
    )
  if (p.tipo === 'porta_isca' && p.situacao) {
    const nome =
      SITUACOES_ISCA[p.situacao as keyof typeof SITUACOES_ISCA] ??
      SITUACOES_PLACA[p.situacao as keyof typeof SITUACOES_PLACA] ??
      p.situacao
    const forma = p.forma_iscagem
      ? FORMAS_ISCAGEM[p.forma_iscagem as keyof typeof FORMAS_ISCAGEM]
      : null
    return forma ? `${nome} · ${forma}` : nome
  }
  if (p.limpo) return 'Limpo'
  if (p.coletado) return 'Coletado'
  if (p.filtro_trocado) return 'Filtro trocado'
  return 'Registrado'
}

function Item({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-texto-suave">{rotulo}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  )
}

function VerPermissao({ d }: { d: PermissaoCompartilhada }) {
  // As telas da PET/PT esperam a permissão com os participantes juntos.
  const a = {
    ...d.permissao,
    participantes: d.participantes.map((p) => ({
      ...p,
      perfil_id: `${p.ordem}`,
      assinatura_caminho: null,
    })),
  } as unknown as Permissao
  const tipo = a.tipo as TipoPermissao
  const preenchido = preenchimento(a.dados)
  const situacao =
    a.status === 'cancelada'
      ? { texto: 'Cancelada', cor: 'cinza' as const }
      : a.status === 'concluida'
        ? { texto: 'Concluída', cor: 'verde' as const }
        : { texto: 'Em andamento', cor: 'alerta' as const }

  return (
    <>
      <Card className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-titulo text-xl font-bold text-verde-escuro">{nomePermissao(a)}</h1>
          <Etiqueta cor={situacao.cor}>{situacao.texto}</Etiqueta>
        </div>
        <p className="text-sm text-texto-suave">
          {TITULO_TIPO[tipo]} · {formatarData(a.data)}
          {a.hora_inicio && ` às ${hora(a.hora_inicio)}`}
        </p>
        <p className="font-semibold">
          {a.cliente_nome}
          {a.local && ` · ${a.local}`}
        </p>
        {a.endereco_texto && <p className="text-sm text-texto-suave">{a.endereco_texto}</p>}
        {a.descricao && <p className="text-sm">{a.descricao}</p>}
      </Card>

      <Card>
        {preenchido ? (
          <p className="mb-3 text-sm text-texto-suave">
            Preenchida por {preenchido.por || 'técnico'} em {dataHora(preenchido.em)}
          </p>
        ) : (
          <p className="mb-3 text-sm text-texto-suave">O técnico ainda está preenchendo.</p>
        )}
        <ResumoPermissao a={a} />
      </Card>

      {tipo === 'pet' && (
        <Card>
          <h2 className="mb-3 font-bold">Medições de gás</h2>
          <ResumoMedicoes a={a} />
        </Card>
      )}

      <Card>
        <h2 className="mb-2 font-bold">Assinaturas</h2>
        <ul className="flex flex-col divide-y divide-borda text-sm">
          {d.participantes.map((p) => (
            <li key={p.ordem} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                <strong>{p.nome}</strong> · {p.funcao}
              </span>
              {p.assinada_em ? (
                <Etiqueta cor="verde">Assinou em {dataHora(p.assinada_em)}</Etiqueta>
              ) : (
                <Etiqueta cor="alerta">Falta assinar</Etiqueta>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
