import { ChevronDown, FileDown, Pencil, Plus, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { ComPrevia } from '@/components/PreviaPdf'
import { BotaoCompartilhar } from '@/features/compartilhar/BotaoCompartilhar'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { formatarData, hojeISO } from '@/lib/datas'
import { formatarCnpj, formatarCpf } from '@/lib/documentos'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import { useCliente } from '../clientes/api'
import { ClienteSeletor, type ClienteEscolhido } from '../clientes/ClienteSeletor'
import { useEquipeApr } from './api'
import { Dado, ListaPessoas } from './AprPages'
import {
  participantesDaPermissao,
  useAtualizarPermissao,
  useCancelarPermissao,
  useEmitirPermissao,
  usePermissao,
  usePermissoes,
  type Permissao,
} from './permissaoApi'
import {
  ACOES_PT,
  CAMPOS_MEDICAO,
  EPIS_PT,
  EQUIPAMENTOS_PET,
  EQUIPAMENTOS_PT,
  foraDoLimite,
  lerDadosPet,
  lerDadosPt,
  lerMedicoes,
  NOME_AREA,
  nomePermissao,
  nomeResposta,
  preenchimento,
  PROCEDIMENTOS_PET,
  RESPOSTAS,
  RISCOS_PT,
  SERVICOS_PT,
  TIPOS_SERVICO_PT,
  tiposServicoTexto,
  TITULO_TIPO,
  type DadosPet,
  type DadosPt,
  type Medicao,
  type Resposta,
  type TipoPermissao,
} from './permissaoModelos'
import { camposNovos, participantesDaPrevia } from './previa'

export function situacaoPermissao(a: Pick<Permissao, 'status' | 'participantes' | 'dados'>) {
  if (a.status === 'cancelada') return { texto: 'Cancelada', cor: 'cinza' as const }
  if (a.status === 'concluida') return { texto: 'Concluída', cor: 'verde' as const }
  const feitas = a.participantes.filter((p) => p.assinada_em).length
  if (feitas === 0 && !preenchimento(a.dados))
    return { texto: 'Aguardando o técnico preencher', cor: 'alerta' as const }
  if (feitas === a.participantes.length)
    return { texto: 'Assinada · medições em andamento', cor: 'alerta' as const }
  return {
    texto: `Aguardando assinaturas (${feitas}/${a.participantes.length})`,
    cor: 'alerta' as const,
  }
}

function useBaixarPdf() {
  const [gerando, setGerando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  async function baixar(a: Permissao) {
    setErro(null)
    setGerando(a.id)
    try {
      const { baixarPdfPermissao } = await import('./permissaoPdf')
      await baixarPdfPermissao(a)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setGerando(null)
    }
  }
  return { gerando, erro, baixar }
}

const horario = (data: string | null, hora: string | null) =>
  [data ? formatarData(data) : '', hora ? hora.slice(0, 5) : ''].filter(Boolean).join(' às ')

// -----------------------------------------------------------------------------
// Lista
// -----------------------------------------------------------------------------

/** /documentos/permissoes: PET e PT emitidas. */
export function PermissoesPage() {
  const [tipo, setTipo] = useState<'' | TipoPermissao>('')
  const [status, setStatus] = useState<'' | 'pendente' | 'concluida' | 'cancelada'>('')
  const lista = usePermissoes({ ...(tipo && { tipo }), ...(status && { status }) })
  const [busca, setBusca] = useState('')
  const pdf = useBaixarPdf()
  const termo = busca.trim().toLowerCase()
  const itens =
    lista.data?.filter(
      (a) =>
        !termo ||
        [nomePermissao(a), a.cliente_nome, a.local, a.descricao]
          .filter(Boolean)
          .some((t) => t!.toLowerCase().includes(termo)),
    ) ?? []

  return (
    <>
      <PageHeader
        titulo="PET e PT"
        descricao="Permissão de Entrada e Trabalho (espaço confinado) e Permissão para Trabalho. O escritório lança; o técnico preenche no celular, em Pendências (checklist, riscos, EPIs e, na PET, as medições de gás) e assina."
        acoes={
          <>
            <Link to="/documentos/permissoes/nova/pet">
              <Button>
                <Plus className="size-5" aria-hidden /> Nova PET
              </Button>
            </Link>
            <Link to="/documentos/permissoes/nova/pt">
              <Button variante="secundario">
                <Plus className="size-5" aria-hidden /> Nova PT
              </Button>
            </Link>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap gap-2">
        <input
          aria-label="Buscar"
          placeholder="Buscar por número, cliente ou local…"
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-borda bg-white px-3"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <Select
          aria-label="Tipo"
          className="w-auto"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as typeof tipo)}
        >
          <option value="">PET e PT</option>
          <option value="pet">Só PET</option>
          <option value="pt">Só PT</option>
        </Select>
        <Select
          aria-label="Situação"
          className="w-auto"
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
        >
          <option value="">Todas</option>
          <option value="pendente">Aguardando assinaturas</option>
          <option value="concluida">Concluídas</option>
          <option value="cancelada">Canceladas</option>
        </Select>
      </div>
      {pdf.erro && (
        <div className="mb-4">
          <Aviso tipo="erro">{pdf.erro}</Aviso>
        </div>
      )}
      {lista.isPending && <Carregando />}
      {lista.isError && <Aviso tipo="erro">{mensagemDeErro(lista.error)}</Aviso>}
      {lista.isSuccess && itens.length === 0 && (
        <p className="rounded-2xl border border-borda bg-white p-6 text-center text-texto-suave">
          {termo || status || tipo ? 'Nada encontrado.' : 'Nenhuma PET ou PT emitida ainda.'}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {itens.map((a) => {
          const s = situacaoPermissao(a)
          return (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-white p-4"
            >
              <Link to={`/documentos/permissoes/${a.id}`} className="min-w-0 hover:underline">
                <p className="font-semibold text-verde-escuro">
                  {nomePermissao(a)} · {a.cliente_nome}
                  {a.local && ` · ${a.local}`}
                </p>
                <p className="text-sm text-texto-suave">
                  {TITULO_TIPO[a.tipo as TipoPermissao]} · {formatarData(a.data)} ·{' '}
                  {participantesDaPermissao(a)
                    .map((p) => p.nome)
                    .join(', ')}
                </p>
              </Link>
              <div className="flex items-center gap-2">
                <Etiqueta cor={s.cor}>{s.texto}</Etiqueta>
                <Button
                  variante="secundario"
                  onClick={() => void pdf.baixar(a)}
                  disabled={pdf.gerando === a.id}
                  aria-label={`Baixar o PDF da ${nomePermissao(a)}`}
                >
                  <FileDown className="size-5" aria-hidden />
                  {pdf.gerando === a.id ? 'Gerando…' : 'PDF'}
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

// -----------------------------------------------------------------------------
// Resumo (detalhe e celular)
// -----------------------------------------------------------------------------

/** O conteúdo da PET/PT em texto (usado no detalhe e na tela de assinar). */
export function ResumoPermissao({ a }: { a: Permissao }) {
  if (a.tipo === 'pet') {
    const d = lerDadosPet(a.dados)
    return (
      <div className="flex flex-col gap-3 text-sm">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {d.espaco_numero && <Dado rotulo="Espaço confinado nº">{d.espaco_numero}</Dado>}
          {d.supervisor && <Dado rotulo="Supervisor de entrada">{d.supervisor}</Dado>}
          {d.vigia && <Dado rotulo="Vigia">{d.vigia}</Dado>}
          {d.equipe_resgate && <Dado rotulo="Equipe de resgate">{d.equipe_resgate}</Dado>}
          {d.equipamentos && <Dado rotulo="Equipamentos">{d.equipamentos}</Dado>}
        </dl>
        <div>
          <h3 className="mb-1 font-bold">Procedimentos antes da entrada</h3>
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {PROCEDIMENTOS_PET.map((p) => (
              <li key={p.chave} className="flex justify-between gap-2 border-b border-borda py-1">
                <span>
                  {p.n}) {p.nome}
                </span>
                <strong>{nomeResposta(d.procedimentos[p.chave])}</strong>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-1 font-bold">Equipamentos (item 13)</h3>
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {EQUIPAMENTOS_PET.map((p) => (
              <li key={p.chave} className="flex justify-between gap-2 border-b border-borda py-1">
                <span>{p.nome}</span>
                <strong>{nomeResposta(d.itens[p.chave])}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  }
  const d = lerDadosPt(a.dados)
  const grupos: [string, string[]][] = [
    ['Serviço', d.servicos],
    ['Equipamentos/aparelhos', d.equipamentos],
    ['Riscos', d.riscos],
    ['Ações preventivas obrigatórias', d.acoes],
    ['EPIs obrigatórios', d.epis],
  ]
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {d.solicitante && <Dado rotulo="Solicitante">{d.solicitante}</Dado>}
        {d.responsavel_liberacao && (
          <Dado rotulo="Responsável pela liberação">{d.responsavel_liberacao}</Dado>
        )}
        {d.tipos_servico.length > 0 && (
          <Dado rotulo="Tipo de serviço">{tiposServicoTexto(d.tipos_servico)}</Dado>
        )}
        {d.area && <Dado rotulo="Área">{NOME_AREA[d.area]}</Dado>}
      </dl>
      {grupos
        .filter(([, v]) => v.length > 0)
        .map(([t, v]) => (
          <p key={t}>
            <strong>{t}:</strong> {v.join(' · ')}
          </p>
        ))}
    </div>
  )
}

export function ResumoMedicoes({ a }: { a: Permissao }) {
  const m = lerMedicoes(a.medicoes)
  const linhas: ['inicial' | 'apos', string][] = [
    ['inicial', '2) Teste inicial da atmosfera'],
    ['apos', '6) Teste após ventilação e isolamento'],
  ]
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {linhas.map(([qual, titulo]) => {
        const v: Medicao | undefined = m[qual]
        const fora = foraDoLimite(v)
        return (
          <div key={qual} className="rounded-xl border border-borda p-3 text-sm">
            <p className="font-bold">{titulo}</p>
            {!v ? (
              <p className="text-texto-suave">Ainda não lançado pelo técnico.</p>
            ) : (
              <>
                <p>Horário: {v.hora ?? '-'}</p>
                {CAMPOS_MEDICAO.filter((c) => qual === 'inicial' || !c.soInicial).map((c) => (
                  <p key={c.chave}>
                    {c.nome}: <strong>{v[c.chave] ? `${v[c.chave]} ${c.unidade}` : '-'}</strong>
                  </p>
                ))}
                {v.supervisor && <p className="text-texto-suave">Medido por {v.supervisor}</p>}
                {fora.length > 0 && <p className="font-bold text-perigo">{fora.join(' · ')}</p>}
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

// -----------------------------------------------------------------------------
// Detalhe
// -----------------------------------------------------------------------------

/** /documentos/permissoes/:id */
export function PermissaoPage() {
  const { id } = useParams()
  const permissao = usePermissao(id)
  const pdf = useBaixarPdf()
  const [cancelando, setCancelando] = useState(false)

  if (permissao.isPending) return <Carregando />
  if (permissao.isError) return <Aviso tipo="erro">{mensagemDeErro(permissao.error)}</Aviso>
  if (!permissao.data) return <Aviso tipo="erro">Permissão não encontrada.</Aviso>
  const a = permissao.data
  const s = situacaoPermissao(a)
  const tipo = a.tipo as TipoPermissao
  const preenchido = preenchimento(a.dados)

  return (
    <>
      <PageHeader
        titulo={nomePermissao(a)}
        descricao={`${a.cliente_nome}${a.local ? ` · ${a.local}` : ''} · ${formatarData(a.data)}`}
        acoes={
          <>
            {a.status !== 'cancelada' && (
              <BotaoCompartilhar tipo="permissao" alvoId={a.id} titulo={nomePermissao(a)} />
            )}
            {a.status !== 'cancelada' && (
              <Link to={`/documentos/permissoes/${a.id}/editar`}>
                <Button variante="secundario">
                  <Pencil className="size-5" aria-hidden /> Editar
                </Button>
              </Link>
            )}
            <Button onClick={() => void pdf.baixar(a)} disabled={pdf.gerando === a.id}>
              <FileDown className="size-5" aria-hidden />
              {pdf.gerando === a.id ? 'Gerando…' : 'Baixar PDF'}
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-4">
        {pdf.erro && <Aviso tipo="erro">{pdf.erro}</Aviso>}
        {a.status === 'pendente' && (
          <Aviso tipo="info">
            O técnico preenche no celular, em <strong>Pendências</strong> (
            {tipo === 'pet'
              ? 'procedimentos, equipamentos e medições de gás'
              : 'tipo de serviço, riscos, ações e EPIs'}
            ) e assina.{' '}
            {tipo === 'pet'
              ? 'Na PET a assinatura vem antes das medições de gás: depois de medir, o técnico encerra e ela fica concluída.'
              : 'Quando todos assinarem, a PT fica concluída.'}
          </Aviso>
        )}
        {a.status === 'cancelada' && (
          <Aviso tipo="erro">Cancelada: {a.motivo_cancelamento ?? 'sem motivo informado'}.</Aviso>
        )}
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-titulo text-lg font-bold text-verde-escuro">{TITULO_TIPO[tipo]}</h2>
            <Etiqueta cor={s.cor}>{s.texto}</Etiqueta>
          </div>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <Dado rotulo="Cliente">{a.cliente_nome}</Dado>
            {a.cliente_documento && <Dado rotulo="CNPJ/CPF">{a.cliente_documento}</Dado>}
            {a.local && <Dado rotulo="Local">{a.local}</Dado>}
            {a.endereco_texto && <Dado rotulo="Endereço">{a.endereco_texto}</Dado>}
            <Dado rotulo="Início">{horario(a.data, a.hora_inicio)}</Dado>
            {(a.data_termino || a.hora_termino) && (
              <Dado rotulo="Término">{horario(a.data_termino, a.hora_termino)}</Dado>
            )}
            {a.descricao && <Dado rotulo="Trabalho a ser realizado">{a.descricao}</Dado>}
          </dl>
        </Card>

        <Card>
          {preenchido ? (
            <p className="mb-3 text-sm text-texto-suave">
              Preenchida por <strong>{preenchido.por || 'técnico'}</strong> em{' '}
              {new Date(preenchido.em).toLocaleString('pt-BR')}
            </p>
          ) : (
            a.status !== 'cancelada' &&
            !a.participantes.some((x) => x.assinada_em) && (
              <p className="mb-3 text-sm font-semibold text-alerta">
                O técnico ainda não preencheu esta {tipo.toUpperCase()}.
              </p>
            )
          )}
          <ResumoPermissao a={a} />
          {a.observacoes && (
            <p className="mt-3 text-sm whitespace-pre-line">
              <strong>{tipo === 'pt' ? 'Parecer/observações' : 'Observações'}:</strong>{' '}
              {a.observacoes}
            </p>
          )}
        </Card>

        {tipo === 'pet' && (
          <Card>
            <h2 className="mb-3 font-titulo text-lg font-bold text-verde-escuro">
              Medições de gás
            </h2>
            <ResumoMedicoes a={a} />
          </Card>
        )}

        <Card>
          <h2 className="mb-3 font-titulo text-lg font-bold text-verde-escuro">Assinaturas</h2>
          <ul className="flex flex-col divide-y divide-borda">
            {participantesDaPermissao(a).map((p) => (
              <li
                key={p.perfil_id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span>
                  <strong>{p.nome}</strong>
                  <span className="text-sm text-texto-suave"> · {p.funcao}</span>
                </span>
                {p.assinada_em ? (
                  <Etiqueta cor="verde">
                    Assinou em {new Date(p.assinada_em).toLocaleString('pt-BR')}
                  </Etiqueta>
                ) : (
                  <Etiqueta cor="alerta">Falta assinar</Etiqueta>
                )}
              </li>
            ))}
          </ul>
        </Card>

        {a.status !== 'cancelada' && (
          <div>
            <Button variante="fantasma" onClick={() => setCancelando(true)}>
              <XCircle className="size-5" aria-hidden /> Cancelar {tipo.toUpperCase()}
            </Button>
          </div>
        )}
      </div>
      <Modal
        aberto={cancelando}
        aoFechar={() => setCancelando(false)}
        titulo={`Cancelar ${tipo.toUpperCase()}`}
      >
        <Cancelar permissao={a} aoFechar={() => setCancelando(false)} />
      </Modal>
    </>
  )
}

function Cancelar({ permissao, aoFechar }: { permissao: Permissao; aoFechar: () => void }) {
  const cancelar = useCancelarPermissao(permissao.id)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setErro(null)
        cancelar.mutate(motivo, {
          onSuccess: aoFechar,
          onError: (err) => setErro(mensagemDeErro(err)),
        })
      }}
    >
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo rotulo="Motivo" htmlFor="permissao-motivo" obrigatorio>
        <Input id="permissao-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </Campo>
      <p className="text-sm text-texto-suave">
        Some das pendências dos técnicos. O PDF passa a sair com &quot;CANCELADA&quot;.
      </p>
      <div className="flex justify-end gap-2">
        <Button variante="fantasma" type="button" onClick={aoFechar}>
          Voltar
        </Button>
        <Button type="submit" disabled={cancelar.isPending}>
          {cancelar.isPending ? 'Cancelando…' : 'Cancelar'}
        </Button>
      </div>
    </form>
  )
}

// -----------------------------------------------------------------------------
// Emitir / editar
// -----------------------------------------------------------------------------

/** /documentos/permissoes/nova/:tipo e /documentos/permissoes/:id/editar */
export function PermissaoFormPage() {
  const { id, tipo } = useParams()
  const permissao = usePermissao(id)
  if (id && permissao.isPending) return <Carregando />
  if (id && permissao.isError) return <Aviso tipo="erro">{mensagemDeErro(permissao.error)}</Aviso>
  if (id && !permissao.data) return <Aviso tipo="erro">Permissão não encontrada.</Aviso>
  const t = (permissao.data?.tipo ?? (tipo === 'pt' ? 'pt' : 'pet')) as TipoPermissao
  return <Formulario key={id ?? `nova-${t}`} tipo={t} permissao={permissao.data ?? null} />
}

function Formulario({ tipo, permissao }: { tipo: TipoPermissao; permissao: Permissao | null }) {
  const navigate = useNavigate()
  const emitir = useEmitirPermissao()
  const atualizar = useAtualizarPermissao(permissao?.id ?? '')
  const equipe = useEquipeApr()
  const p = permissao

  const [cliente, setCliente] = useState<ClienteEscolhido | null>(
    p ? { id: p.cliente_id, nome: p.cliente_nome } : null,
  )
  const dadosCliente = useCliente(cliente?.id ?? '')
  const [enderecoId, setEnderecoId] = useState(p?.endereco_id ?? '')
  const [local, setLocal] = useState(p?.local ?? '')
  const [enderecoTexto, setEnderecoTexto] = useState(p?.endereco_texto ?? '')
  const [descricao, setDescricao] = useState(p?.descricao ?? '')
  const [data, setData] = useState(p?.data ?? hojeISO())
  const [horaInicio, setHoraInicio] = useState(p?.hora_inicio?.slice(0, 5) ?? '')
  const [dataTermino, setDataTermino] = useState(p?.data_termino ?? '')
  const [horaTermino, setHoraTermino] = useState(p?.hora_termino?.slice(0, 5) ?? '')
  const [observacoes, setObservacoes] = useState(p?.observacoes ?? '')
  const [tecnicos, setTecnicos] = useState<string[]>(() =>
    p ? participantesDaPermissao(p).map((x) => x.perfil_id) : [],
  )
  const assinaram = new Set(
    p?.participantes.filter((x) => x.assinada_em).map((x) => x.perfil_id) ?? [],
  )
  const [verOutros, setVerOutros] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const enderecos = dadosCliente.data?.enderecos.filter((e) => e.ativo) ?? []
  // Quem sai no documento: a unidade escolhida (ou a única), senão o cliente.
  const unidade =
    enderecos.find((x) => x.id === enderecoId) ??
    (enderecos.length === 1 ? enderecos[0] : undefined)
  const docCliente = unidade?.cnpj || dadosCliente.data?.cpf_cnpj
  const nomeCliente =
    unidade?.razao_social ||
    dadosCliente.data?.nome_fantasia ||
    dadosCliente.data?.nome ||
    cliente?.nome ||
    ''
  const documentoCliente = docCliente
    ? docCliente.replace(/\D/g, '').length > 11
      ? formatarCnpj(docCliente)
      : formatarCpf(docCliente)
    : null

  function escolherEndereco(id: string) {
    setEnderecoId(id)
    const e = enderecos.find((x) => x.id === id)
    if (!e) return
    if (e.apelido) setLocal(e.apelido)
    setEnderecoTexto(
      [[e.logradouro, e.numero].filter(Boolean).join(', '), e.bairro, `${e.cidade}/${e.uf}`]
        .filter(Boolean)
        .join(' - '),
    )
  }

  function escolherCliente(c: ClienteEscolhido | null) {
    setCliente(c)
    setEnderecoId('')
    setLocal('')
    setEnderecoTexto('')
  }

  function alternarTecnico(id: string) {
    if (assinaram.has(id)) return
    setTecnicos((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]))
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!cliente) return setErro('Escolha o cliente.')
    if (enderecos.length > 1 && !enderecoId && !p) return setErro('Escolha a unidade do cliente.')
    if (descricao.trim().length < 3) return setErro('Escreva o trabalho a ser realizado.')
    if (tecnicos.length === 0) return setErro('Escolha os trabalhadores autorizados.')
    const comuns = {
      local,
      enderecoTexto,
      descricao,
      data,
      horaInicio,
      dataTermino,
      horaTermino,
      observacoes,
      tecnicos,
    }
    try {
      if (p) {
        await atualizar.mutateAsync(comuns)
        navigate(`/documentos/permissoes/${p.id}`)
      } else {
        const id = await emitir.mutateAsync({
          ...comuns,
          tipo,
          clienteId: cliente.id,
          enderecoId: unidade?.id ?? null,
          clienteNome: nomeCliente,
          clienteDocumento: documentoCliente,
        })
        navigate(`/documentos/permissoes/${id}`)
      }
    } catch (err) {
      setErro(mensagemDeErro(err))
    }
  }

  const operadores = equipe.data?.filter((x) => x.papel === 'operador') ?? []
  const outros = equipe.data?.filter((x) => x.papel !== 'operador') ?? []
  const salvando = emitir.isPending || atualizar.isPending
  const sigla = tipo.toUpperCase()

  // A PET/PT como vai ficar, para a prévia ao lado (o que o técnico preenche sai em branco).
  const previa: Permissao = {
    ...camposNovos(),
    dados: {},
    medicoes: {},
    ...p,
    tipo,
    cliente_id: cliente?.id ?? '',
    endereco_id: p ? p.endereco_id : (unidade?.id ?? null),
    cliente_nome: p ? p.cliente_nome : nomeCliente || 'Cliente',
    cliente_documento: p ? p.cliente_documento : documentoCliente,
    local: local.trim() || null,
    endereco_texto: enderecoTexto.trim() || null,
    descricao: descricao.trim() || null,
    data,
    hora_inicio: horaInicio || null,
    data_termino: dataTermino || null,
    hora_termino: horaTermino || null,
    observacoes: observacoes.trim() || null,
    participantes: participantesDaPrevia(tecnicos, equipe.data, p?.participantes),
  }

  return (
    <ComPrevia
      chave={JSON.stringify(previa)}
      gerar={async () => (await import('./permissaoPdf')).gerarPdfPermissao(previa)}
    >
      <form onSubmit={(e) => void salvar(e)} className="flex flex-col gap-4">
        <PageHeader
          titulo={p ? `Editar ${nomePermissao(p)}` : `Nova ${sigla}`}
          descricao={`${TITULO_TIPO[tipo]}. O escritório só lança: os técnicos escolhidos recebem em Pendências, no celular, preenchem ${tipo === 'pet' ? 'os procedimentos, os equipamentos e as medições de gás' : 'o tipo de serviço, os riscos, as ações e os EPIs'} e assinam.`}
        />

        <Card className="flex flex-col gap-4">
          <h2 className="font-titulo text-lg font-bold text-verde-escuro">Cliente e local</h2>
          <Campo rotulo="Nome da empresa (cliente)" htmlFor="pt-cliente" obrigatorio>
            {p ? (
              <p className="font-semibold">{p.cliente_nome}</p>
            ) : (
              <ClienteSeletor id="pt-cliente" valor={cliente} aoMudar={escolherCliente} />
            )}
          </Campo>
          {!p && cliente && enderecos.length > 0 && (
            <Campo rotulo="Unidade" htmlFor="pt-unidade">
              <Select
                id="pt-unidade"
                value={enderecoId}
                onChange={(e) => escolherEndereco(e.target.value)}
              >
                <option value="">Escolha…</option>
                {enderecos.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.apelido || `${e.logradouro}, ${e.numero ?? 's/n'}`} · {e.cidade}/{e.uf}
                  </option>
                ))}
              </Select>
            </Campo>
          )}
          <div className="grid gap-4">
            <Campo
              rotulo={tipo === 'pet' ? 'Local do espaço confinado' : 'Local do serviço'}
              htmlFor="pt-local"
              dica={tipo === 'pet' ? 'Ex.: cisterna inferior, poço de recalque' : undefined}
            >
              <Input id="pt-local" value={local} onChange={(e) => setLocal(e.target.value)} />
            </Campo>
          </div>
          <Campo rotulo="Endereço" htmlFor="pt-endereco">
            <Input
              id="pt-endereco"
              value={enderecoTexto}
              onChange={(e) => setEnderecoTexto(e.target.value)}
            />
          </Campo>
          <div className="grid gap-4 sm:grid-cols-4">
            <Campo rotulo="Data da emissão" htmlFor="pt-data" obrigatorio>
              <Input
                id="pt-data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                required
              />
            </Campo>
            <Campo rotulo="Horário de início" htmlFor="pt-hora">
              <Input
                id="pt-hora"
                type="time"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
              />
            </Campo>
            <Campo rotulo="Data do término" htmlFor="pt-data-fim">
              <Input
                id="pt-data-fim"
                type="date"
                value={dataTermino}
                onChange={(e) => setDataTermino(e.target.value)}
              />
            </Campo>
            <Campo rotulo="Horário do término" htmlFor="pt-hora-fim">
              <Input
                id="pt-hora-fim"
                type="time"
                value={horaTermino}
                onChange={(e) => setHoraTermino(e.target.value)}
              />
            </Campo>
          </div>
          <Campo rotulo="Trabalho a ser realizado" htmlFor="pt-descricao" obrigatorio>
            <Textarea
              id="pt-descricao"
              rows={2}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
            />
          </Campo>
        </Card>

        <Aviso tipo="info">
          {tipo === 'pet'
            ? 'Equipe, procedimentos antes da entrada, equipamentos e medições de gás'
            : 'Solicitante, responsável pela liberação, tipo de serviço, equipamentos, riscos, ações preventivas e EPIs'}{' '}
          quem preenche é o técnico, no local, pelo celular.
        </Aviso>

        <Card className="flex flex-col gap-3">
          <h2 className="font-titulo text-lg font-bold text-verde-escuro">
            Trabalhadores autorizados (assinam) <span className="text-perigo">*</span>
          </h2>
          {equipe.isPending && <Carregando />}
          {equipe.isError && <Aviso tipo="erro">{mensagemDeErro(equipe.error)}</Aviso>}
          <ListaPessoas
            pessoas={operadores}
            escolhidos={tecnicos}
            travados={assinaram}
            aoAlternar={alternarTecnico}
          />
          {outros.length > 0 && (
            <button
              type="button"
              className="flex items-center gap-1 self-start text-sm font-semibold text-verde"
              onClick={() => setVerOutros((v) => !v)}
            >
              <ChevronDown className={cn('size-4', verOutros && 'rotate-180')} aria-hidden />
              Supervisor ou outra pessoa da equipe
            </button>
          )}
          {(verOutros || outros.some((x) => tecnicos.includes(x.id))) && (
            <ListaPessoas
              pessoas={outros}
              escolhidos={tecnicos}
              travados={assinaram}
              aoAlternar={alternarTecnico}
            />
          )}
          {assinaram.size > 0 && (
            <p className="text-sm text-texto-suave">Quem já assinou não sai da {sigla}.</p>
          )}
        </Card>

        <Card>
          <Campo rotulo={tipo === 'pt' ? 'Parecer/observações' : 'Observações'} htmlFor="pt-obs">
            <Textarea
              id="pt-obs"
              rows={3}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          </Campo>
        </Card>

        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button
            variante="fantasma"
            onClick={() =>
              navigate(p ? `/documentos/permissoes/${p.id}` : '/documentos/permissoes')
            }
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando}>
            {salvando ? 'Salvando…' : p ? 'Salvar' : `Emitir ${sigla}`}
          </Button>
        </div>
      </form>
    </ComPrevia>
  )
}

function EscolhaResposta({
  id,
  valor,
  aoMudar,
}: {
  id: string
  valor: Resposta | undefined
  aoMudar: (r: Resposta) => void
}) {
  return (
    <div className="flex shrink-0 gap-1" role="radiogroup" aria-labelledby={id}>
      {RESPOSTAS.map((r) => (
        <button
          key={r.valor}
          type="button"
          role="radio"
          aria-checked={valor === r.valor}
          onClick={() => aoMudar(r.valor)}
          className={cn(
            'min-h-10 min-w-12 rounded-lg border-2 px-2 text-sm font-semibold',
            valor === r.valor
              ? r.valor === 'n'
                ? 'border-perigo bg-perigo text-white'
                : 'border-verde bg-verde text-white'
              : 'border-borda bg-white text-texto-suave',
          )}
        >
          {r.nome}
        </button>
      ))}
    </div>
  )
}

export function EditorPet({ d, aoMudar }: { d: DadosPet; aoMudar: (d: DadosPet) => void }) {
  return (
    <>
      <Card className="flex flex-col gap-4">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">Equipe</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Espaço confinado nº" htmlFor="pet-espaco">
            <Input
              id="pet-espaco"
              value={d.espaco_numero}
              onChange={(e) => aoMudar({ ...d, espaco_numero: e.target.value })}
            />
          </Campo>
          <Campo rotulo="Supervisor de entrada" htmlFor="pet-supervisor">
            <Input
              id="pet-supervisor"
              value={d.supervisor}
              onChange={(e) => aoMudar({ ...d, supervisor: e.target.value })}
            />
          </Campo>
          <Campo rotulo="Vigia" htmlFor="pet-vigia">
            <Input
              id="pet-vigia"
              value={d.vigia}
              onChange={(e) => aoMudar({ ...d, vigia: e.target.value })}
            />
          </Campo>
          <Campo rotulo="Equipe de resgate" htmlFor="pet-resgate">
            <Input
              id="pet-resgate"
              value={d.equipe_resgate}
              onChange={(e) => aoMudar({ ...d, equipe_resgate: e.target.value })}
            />
          </Campo>
        </div>
      </Card>
      <Card className="flex flex-col gap-2">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">
          Procedimentos antes da entrada
        </h2>
        <p className="text-sm text-texto-suave">
          Responda cada item (Sim, Não ou N/A). Os testes de gás (itens 2 e 6) vão mais abaixo.
        </p>
        {PROCEDIMENTOS_PET.map((p) => (
          <div
            key={p.chave}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-borda py-1"
          >
            <span id={`pet-p-${p.chave}`} className="text-sm">
              <strong>{p.n})</strong> {p.nome}
            </span>
            <EscolhaResposta
              id={`pet-p-${p.chave}`}
              valor={d.procedimentos[p.chave]}
              aoMudar={(r) =>
                aoMudar({ ...d, procedimentos: { ...d.procedimentos, [p.chave]: r } })
              }
            />
          </div>
        ))}
        <Campo rotulo="12) Equipamentos" htmlFor="pet-equip" dica="Os usados no trabalho.">
          <Textarea
            id="pet-equip"
            rows={2}
            value={d.equipamentos}
            onChange={(e) => aoMudar({ ...d, equipamentos: e.target.value })}
          />
        </Campo>
        <h3 className="mt-2 font-bold">13) Equipamentos de segurança</h3>
        {EQUIPAMENTOS_PET.map((p) => (
          <div
            key={p.chave}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-borda py-1"
          >
            <span id={`pet-i-${p.chave}`} className="min-w-0 flex-1 text-sm">
              {p.nome}
            </span>
            <EscolhaResposta
              id={`pet-i-${p.chave}`}
              valor={d.itens[p.chave]}
              aoMudar={(r) => aoMudar({ ...d, itens: { ...d.itens, [p.chave]: r } })}
            />
          </div>
        ))}
      </Card>
    </>
  )
}

function Marcar({
  titulo,
  opcoes,
  marcados,
  aoMudar,
}: {
  titulo: string
  opcoes: string[]
  marcados: string[]
  aoMudar: (v: string[]) => void
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">{titulo}</legend>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {opcoes.map((o) => (
          <label
            key={o}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-xl border px-3 text-sm',
              marcados.includes(o) ? 'border-verde bg-lima-claro' : 'border-borda',
            )}
          >
            <input
              type="checkbox"
              className="size-5 accent-verde"
              checked={marcados.includes(o)}
              onChange={() =>
                aoMudar(
                  marcados.includes(o)
                    ? marcados.filter((x) => x !== o)
                    : opcoes.filter((x) => x === o || marcados.includes(x)),
                )
              }
            />
            <span className="font-semibold">{o}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function EditorPt({ d, aoMudar }: { d: DadosPt; aoMudar: (d: DadosPt) => void }) {
  return (
    <Card className="flex flex-col gap-5">
      <h2 className="font-titulo text-lg font-bold text-verde-escuro">Serviço e riscos</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Solicitante" htmlFor="pt-solicitante" dica="Quem pediu, no cliente">
          <Input
            id="pt-solicitante"
            value={d.solicitante}
            onChange={(e) => aoMudar({ ...d, solicitante: e.target.value })}
          />
        </Campo>
        <Campo
          rotulo="Responsável pela liberação"
          htmlFor="pt-liberacao"
          dica="Quem libera o serviço no cliente"
        >
          <Input
            id="pt-liberacao"
            value={d.responsavel_liberacao}
            onChange={(e) => aoMudar({ ...d, responsavel_liberacao: e.target.value })}
          />
        </Campo>
        <Campo rotulo="Área" htmlFor="pt-area">
          <Select
            id="pt-area"
            value={d.area}
            onChange={(e) => aoMudar({ ...d, area: e.target.value as DadosPt['area'] })}
          >
            <option value="">Escolha…</option>
            <option value="interna">Área interna</option>
            <option value="externa">Área externa</option>
            <option value="interna_externa">Interna e externa</option>
          </Select>
        </Campo>
      </div>
      <fieldset>
        <legend className="mb-2 font-bold">
          Tipo de serviço <span className="text-perigo">*</span>
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {TIPOS_SERVICO_PT.map((t) => {
            const marcado = d.tipos_servico.includes(t.valor)
            return (
              <button
                key={t.valor}
                type="button"
                aria-pressed={marcado}
                onClick={() =>
                  aoMudar({
                    ...d,
                    tipos_servico: marcado
                      ? d.tipos_servico.filter((x) => x !== t.valor)
                      : [...d.tipos_servico, t.valor].sort(),
                  })
                }
                className={cn(
                  'min-h-12 rounded-xl border-2 px-3 font-semibold',
                  marcado
                    ? 'border-verde bg-verde text-white'
                    : 'border-borda bg-white text-verde-escuro hover:bg-lima-claro',
                )}
              >
                {t.valor} · {t.nome}
              </button>
            )
          })}
        </div>
      </fieldset>
      <Marcar
        titulo="Descrição do serviço"
        opcoes={SERVICOS_PT}
        marcados={d.servicos}
        aoMudar={(v) => aoMudar({ ...d, servicos: v })}
      />
      <Marcar
        titulo="Equipamentos/aparelhos a utilizar"
        opcoes={EQUIPAMENTOS_PT}
        marcados={d.equipamentos}
        aoMudar={(v) => aoMudar({ ...d, equipamentos: v })}
      />
      <Marcar
        titulo="Riscos"
        opcoes={RISCOS_PT}
        marcados={d.riscos}
        aoMudar={(v) => aoMudar({ ...d, riscos: v })}
      />
      <Marcar
        titulo="Ações preventivas obrigatórias"
        opcoes={ACOES_PT}
        marcados={d.acoes}
        aoMudar={(v) => aoMudar({ ...d, acoes: v })}
      />
      <Marcar
        titulo="Equipamentos de proteção obrigatórios *"
        opcoes={EPIS_PT}
        marcados={d.epis}
        aoMudar={(v) => aoMudar({ ...d, epis: v })}
      />
    </Card>
  )
}
