import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { usePerfil } from '@/features/auth/useAuth'
import { ClienteSeletor, type ClienteEscolhido } from '@/features/clientes/ClienteSeletor'
import { formatarData, hojeISO } from '@/lib/datas'
import { emailsInvalidos, juntarEmails } from '@/lib/emails'
import { mensagemDeErro } from '@/lib/erros'
import { supabase } from '@/lib/supabase'
import { UNIDADE } from '@/lib/unidade'

import {
  nomeTecnico,
  useDocumentacao,
  useEnviarDocumentacao,
  useRemetentesDocumentacao,
  useTecnicosDocumentacao,
  type Documento,
  type TecnicoDocumentacao,
} from './api'
import { podeEnviar, situacaoDocumento } from './classificar'

/** Resend: até 40 MB por e-mail em base64 (≈ 30 MB de arquivo); a função recusa acima. */
const LIMITE_BYTES = 26 * 1024 * 1024

const mb = (b: number) =>
  `${(b / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`

type ServicoAgendado = {
  id: string
  numero: string
  data_agendada: string | null
  hora_agendada: string | null
  servico: string
  local: string | null
  cliente_id: string
  cliente_nome: string
  operadores: string[]
}

/**
 * Serviços agendados (de hoje em diante) do cliente, ou a O.S de onde veio (?os=).
 * Escolhendo um, a data e os técnicos vêm da O.S.
 */
function useServicosAgendados(clienteId: string | null, osId: string | null) {
  return useQuery({
    queryKey: ['documentacao', 'servicos', clienteId, osId],
    enabled: !!clienteId || !!osId,
    queryFn: async (): Promise<ServicoAgendado[]> => {
      const { data, error } = await supabase.rpc('documentacao_servicos_agendados', {
        p_cliente: clienteId ?? '00000000-0000-0000-0000-000000000000',
        ...(osId ? { p_os: osId } : {}),
      })
      if (error) throw error
      return data
    },
  })
}

const rotuloServico = (s: ServicoAgendado) =>
  [
    s.data_agendada ? formatarData(s.data_agendada) : 'sem data',
    s.hora_agendada?.slice(0, 5),
    s.servico,
    s.local,
    s.numero,
  ]
    .filter(Boolean)
    .join(' · ')

function textoPadrao(data: string, nomes: string[], servico: string | null) {
  const quem =
    nomes.length === 0
      ? 'dos técnicos'
      : nomes.length === 1
        ? `do técnico que irá realizar o serviço: ${nomes[0]}`
        : `dos técnicos que irão realizar o serviço: ${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
  const qual = servico ? ` (${servico})` : ''
  return `Serviço agendado para o dia ${data ? formatarData(data) : '___'}${qual}. Segue em anexo a documentação ${quem}.`
}

export function EnviarDocumentacaoPage() {
  const perfil = usePerfil()
  const [params] = useSearchParams()
  const osDaUrl = useServicosAgendados(null, params.get('os'))
  const docs = useDocumentacao()
  const tecnicos = useTecnicosDocumentacao()
  const remetentes = useRemetentesDocumentacao()
  const enviar = useEnviarDocumentacao()
  const hoje = hojeISO()

  const [cliente, setCliente] = useState<ClienteEscolhido | null>(null)
  const [data, setData] = useState('')
  const [escolhidos, setEscolhidos] = useState<number[]>([])
  const [desmarcados, setDesmarcados] = useState<Set<string>>(new Set())
  const [empresa, setEmpresa] = useState<Set<string>>(new Set())
  const [para, setPara] = useState('')
  const [mensagem, setMensagem] = useState<string | null>(null)
  const [remetente, setRemetente] = useState<'sac' | 'eu' | null>(null)
  const [enviado, setEnviado] = useState<string | null>(null)
  const [servico, setServico] = useState<ServicoAgendado | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const servicos = useServicosAgendados(cliente?.id ?? null, null)

  /** Anexa o envio a um serviço agendado: data e técnicos da O.S. */
  function escolherServico(s: ServicoAgendado | null) {
    setServico(s)
    setMensagem(null)
    if (!s) return
    setData(s.data_agendada ?? '')
    setEscolhidos(
      (tecnicos.data ?? [])
        .filter((t) => t.usuario_id && s.operadores.includes(t.usuario_id))
        .map((t) => t.numero),
    )
  }

  // Veio de uma O.S (?os=): cliente, data e técnicos dela, uma vez.
  const [preenchido, setPreenchido] = useState(false)
  useEffect(() => {
    const s = osDaUrl.data?.[0]
    if (preenchido || !s || !tecnicos.data) return
    setPreenchido(true)
    setCliente({ id: s.cliente_id, nome: s.cliente_nome })
    escolherServico(s)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preenchido, osDaUrl.data, tecnicos.data])

  // E-mail do cliente (o principal e os extras do cadastro) para sugerir.
  const emailsCliente = useQuery({
    queryKey: ['documentacao', 'emails-cliente', cliente?.id],
    enabled: !!cliente,
    queryFn: async () => {
      const { data: c } = await supabase
        .from('clientes')
        .select('email, emails_extras')
        .eq('id', cliente!.id)
        .maybeSingle()
      return juntarEmails([c?.email, ...((c?.emails_extras as string[] | null) ?? [])])
    },
  })
  useEffect(() => {
    if (emailsCliente.data !== undefined) setPara((p) => p || emailsCliente.data || '')
  }, [emailsCliente.data])

  const remetenteEscolhido =
    remetente ?? (remetentes.data?.sac ? 'sac' : remetentes.data?.eu ? 'eu' : null)

  const lista = docs.data ?? []
  const tecnicosEscolhidos = (tecnicos.data ?? []).filter((t) => escolhidos.includes(t.numero))
  const docsDoTecnico = (n: number) => lista.filter((d) => d.tecnico_numero === n)
  const enviaveis = (n: number) =>
    docsDoTecnico(n)
      .filter((d) => podeEnviar(d, hoje))
      .sort((a, b) => a.tipo.localeCompare(b.tipo))
  const selecionados: Documento[] = [
    ...tecnicosEscolhidos.flatMap((t) => enviaveis(t.numero).filter((d) => !desmarcados.has(d.id))),
    ...lista.filter((d) => empresa.has(d.id) && podeEnviar(d, hoje)),
  ]
  const total = selecionados.reduce((s, d) => s + (d.tamanho ?? 0), 0)
  const ligados = new Set((tecnicos.data ?? []).map((t) => t.usuario_id).filter(Boolean))
  const semNumero = servico ? servico.operadores.filter((o) => !ligados.has(o)).length : 0
  const nomes = tecnicosEscolhidos.map((t) => t.nome_completo || t.nome)
  const texto = mensagem ?? textoPadrao(data, nomes, servico?.servico ?? null)
  const invalidos = emailsInvalidos(para)
  const empresaEnviavel = lista.filter((d) => d.tecnico_numero === null && podeEnviar(d, hoje))
  const pastasEmpresa = [...new Set(empresaEnviavel.map((d) => d.pasta || 'Geral'))].sort()

  function alternar<T>(conjunto: Set<T>, v: T) {
    const n = new Set(conjunto)
    if (n.has(v)) n.delete(v)
    else n.add(v)
    return n
  }

  const podeMandar =
    selecionados.length > 0 &&
    para.trim() &&
    invalidos.length === 0 &&
    total <= LIMITE_BYTES &&
    !!remetenteEscolhido &&
    !enviar.isPending

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div>
        <Link
          to={
            perfil.papel === 'vendedor' || perfil.papel === 'recepcao'
              ? '/'
              : '/documentos/funcionarios'
          }
          className="inline-flex items-center gap-1 text-sm font-semibold text-verde-escuro"
        >
          <ArrowLeft className="size-4" aria-hidden /> Voltar
        </Link>
        <h1 className="font-titulo text-2xl font-bold text-verde-escuro">
          Enviar documentação ao cliente
        </h1>
        <p className="text-sm text-texto-suave">
          Vão só os documentos em dia que podem ir ao cliente. Vencidos e documentos pessoais nunca
          entram.
        </p>
      </div>

      {(docs.isError || tecnicos.isError) && (
        <Aviso tipo="erro">{mensagemDeErro(docs.error ?? tecnicos.error)}</Aviso>
      )}
      {(docs.isPending || tecnicos.isPending) && <Carregando />}

      <Card className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Cliente">
          <ClienteSeletor
            valor={cliente}
            aoMudar={(c) => {
              setCliente(c)
              setPara('')
              setServico(null)
            }}
          />
        </Campo>
        <Campo rotulo="Data do serviço">
          <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </Campo>
        {cliente && (
          <Campo
            rotulo="Anexar a um serviço agendado"
            className="sm:col-span-2"
            dica="Escolhendo o serviço, a data e os técnicos vêm da O.S."
          >
            {servicos.isPending ? (
              <Carregando />
            ) : (servicos.data ?? []).length === 0 && !servico ? (
              <p className="text-sm text-texto-suave">
                Este cliente não tem serviço agendado daqui para frente.
              </p>
            ) : (
              <Select
                value={servico?.id ?? ''}
                onChange={(e) =>
                  escolherServico(
                    [...(servicos.data ?? []), ...(servico ? [servico] : [])].find(
                      (s) => s.id === e.target.value,
                    ) ?? null,
                  )
                }
              >
                <option value="">Nenhum (só a documentação)</option>
                {[
                  ...(servicos.data ?? []),
                  ...(servico && !servicos.data?.some((s) => s.id === servico.id) ? [servico] : []),
                ].map((s) => (
                  <option key={s.id} value={s.id}>
                    {rotuloServico(s)}
                  </option>
                ))}
              </Select>
            )}
          </Campo>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">Técnicos</h2>
        {semNumero > 0 && (
          <Aviso tipo="info">
            {semNumero === 1
              ? 'Um técnico desta O.S não está ligado a um número da agenda'
              : `${semNumero} técnicos desta O.S não estão ligados a um número da agenda`}
            : marque à mão ou ligue em Documentos › Operadores.
          </Aviso>
        )}
        <div className="flex flex-wrap gap-2">
          {(tecnicos.data ?? [])
            .filter((t) => t.ativo || escolhidos.includes(t.numero))
            .map((t) => (
              <label
                key={t.numero}
                className="flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-borda bg-white px-3 text-sm has-checked:border-verde has-checked:bg-lima-claro"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-verde"
                  checked={escolhidos.includes(t.numero)}
                  onChange={() =>
                    setEscolhidos((e) =>
                      e.includes(t.numero) ? e.filter((x) => x !== t.numero) : [...e, t.numero],
                    )
                  }
                />
                {nomeTecnico(t)}
              </label>
            ))}
        </div>
        {tecnicosEscolhidos.map((t) => (
          <DocsDoTecnico
            key={t.numero}
            tecnico={t}
            docs={docsDoTecnico(t.numero)}
            enviaveis={enviaveis(t.numero)}
            desmarcados={desmarcados}
            hoje={hoje}
            aoAlternar={(id) => setDesmarcados((s) => alternar(s, id))}
          />
        ))}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">
          Documentos da empresa (opcional)
        </h2>
        {empresaEnviavel.length === 0 && (
          <p className="text-sm text-texto-suave">Nenhum documento da empresa em dia.</p>
        )}
        {pastasEmpresa.map((p) => (
          <div key={p} className="flex flex-col gap-1">
            <p className="text-xs font-bold text-texto-suave uppercase">{p}</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {empresaEnviavel
                .filter((d) => (d.pasta || 'Geral') === p)
                .map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-verde"
                      checked={empresa.has(d.id)}
                      onChange={() => setEmpresa((s) => alternar(s, d.id))}
                    />
                    {d.tipo}
                    {d.validade && (
                      <span className="text-texto-suave">(até {formatarData(d.validade)})</span>
                    )}
                  </label>
                ))}
            </div>
          </div>
        ))}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-titulo text-lg font-bold text-verde-escuro">E-mail</h2>
        <Campo
          rotulo="Para"
          dica='Vários e-mails separados por "; ".'
          obrigatorio
          htmlFor="doc-para"
        >
          <Input
            id="doc-para"
            value={para}
            onChange={(e) => setPara(e.target.value)}
            aria-invalid={invalidos.length > 0}
          />
        </Campo>
        {invalidos.length > 0 && <Aviso tipo="erro">E-mail inválido: {invalidos.join(', ')}</Aviso>}
        <Campo rotulo="Mensagem" htmlFor="doc-mensagem">
          <Textarea
            id="doc-mensagem"
            rows={4}
            value={texto}
            onChange={(e) => setMensagem(e.target.value)}
          />
        </Campo>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-sm font-semibold">Enviar por</legend>
          {remetentes.isPending && <Carregando />}
          {remetentes.data && (
            <>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="remetente"
                  className="size-4 accent-verde"
                  disabled={!remetentes.data.sac}
                  checked={remetenteEscolhido === 'sac'}
                  onChange={() => setRemetente('sac')}
                />
                SAC{' '}
                {remetentes.data.sac
                  ? `(${remetentes.data.sac})`
                  : '— não configurado nesta unidade'}
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="remetente"
                  className="size-4 accent-verde"
                  disabled={!remetentes.data.eu}
                  checked={remetenteEscolhido === 'eu'}
                  onChange={() => setRemetente('eu')}
                />
                Meu e-mail{' '}
                {remetentes.data.eu ? `(${remetentes.data.eu})` : '— sem e-mail no seu usuário'}
              </label>
            </>
          )}
          {remetentes.isError && <Aviso tipo="erro">{mensagemDeErro(remetentes.error)}</Aviso>}
        </fieldset>
        <p className="text-sm text-texto-suave">
          {selecionados.length} arquivo(s) · {mb(total)}
          {total > LIMITE_BYTES && (
            <span className="font-semibold text-perigo">
              {' '}
              · passa do limite de {mb(LIMITE_BYTES)} por e-mail: tire alguns ou mande em dois.
            </span>
          )}
        </p>
        {enviar.isError && <Aviso tipo="erro">{mensagemDeErro(enviar.error)}</Aviso>}
        {enviado && <Aviso tipo="sucesso">{enviado}</Aviso>}
        <Button className="self-end" disabled={!podeMandar} onClick={() => setConfirmando(true)}>
          <Send className="size-5" aria-hidden /> Enviar…
        </Button>
        <Modal aberto={confirmando} aoFechar={() => setConfirmando(false)} titulo="Confirmar envio">
          <div className="flex flex-col gap-3 text-sm">
            <p>
              <strong>Para:</strong> {para}
            </p>
            <p>
              <strong>Sai de:</strong>{' '}
              {remetenteEscolhido === 'sac' ? remetentes.data?.sac : remetentes.data?.eu}
            </p>
            {cliente && (
              <p>
                <strong>Cliente:</strong> {cliente.nome}
                {servico && ` · ${rotuloServico(servico)}`}
              </p>
            )}
            <p>
              <strong>Anexos:</strong> {selecionados.length} documento(s), {mb(total)}
              {selecionados.length > 1 && ' (vão juntos num arquivo .zip)'}
            </p>
            <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-texto-suave">
              {selecionados.map((d) => {
                const t = tecnicos.data?.find((x) => x.numero === d.tecnico_numero)
                return (
                  <li key={d.id}>
                    {t ? `${t.nome_completo || t.nome}: ` : 'Empresa: '}
                    {d.tipo}
                  </li>
                )
              })}
            </ul>
            <p className="text-texto-suave">
              Confira se o e-mail do cliente está certo antes de enviar.
            </p>
            {enviar.isError && <Aviso tipo="erro">{mensagemDeErro(enviar.error)}</Aviso>}
            <div className="flex justify-end gap-2">
              <Button variante="secundario" onClick={() => setConfirmando(false)}>
                Voltar e corrigir
              </Button>
              <Button
                disabled={enviar.isPending}
                onClick={() => {
                  setEnviado(null)
                  enviar.mutate(
                    {
                      ids: selecionados.map((d) => d.id),
                      para,
                      assunto: `Documentação dos técnicos${data ? ` – serviço em ${formatarData(data)}` : ''} · ${UNIDADE.nome}`,
                      mensagem: texto,
                      remetente: remetenteEscolhido!,
                      osId: servico?.id ?? null,
                      clienteId: cliente?.id ?? null,
                      clienteNome: cliente?.nome ?? '',
                    },
                    {
                      onSuccess: (r) => {
                        setConfirmando(false)
                        setEnviado(
                          `Enviado para ${juntarEmails(r.para)}, saindo de ${r.remetente}, com ${r.anexos} documento(s).`,
                        )
                      },
                    },
                  )
                }}
              >
                <Send className="size-5" aria-hidden />{' '}
                {enviar.isPending ? 'Enviando…' : 'Confirmar e enviar'}
              </Button>
            </div>
          </div>
        </Modal>
      </Card>
    </div>
  )
}

function DocsDoTecnico({
  tecnico,
  docs,
  enviaveis,
  desmarcados,
  hoje,
  aoAlternar,
}: {
  tecnico: TecnicoDocumentacao
  docs: Documento[]
  enviaveis: Documento[]
  desmarcados: Set<string>
  hoje: string
  aoAlternar: (id: string) => void
}) {
  // Documentos de envio que estão vencidos (sem versão nova): avisa que não vão.
  const vencidos = docs.filter(
    (d) => d.envia_cliente && !d.substituido_em && situacaoDocumento(d, hoje) === 'vencido',
  )
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-borda p-3">
      <p className="font-semibold">{nomeTecnico(tecnico)}</p>
      {enviaveis.length === 0 && (
        <p className="text-sm text-perigo">Nenhum documento em dia para enviar.</p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {enviaveis.map((d) => (
          <label key={d.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-verde"
              checked={!desmarcados.has(d.id)}
              onChange={() => aoAlternar(d.id)}
            />
            {d.tipo}
            {d.validade && (
              <span className="text-texto-suave">(até {formatarData(d.validade)})</span>
            )}
            {situacaoDocumento(d, hoje) === 'vencendo' && (
              <Etiqueta cor="alerta">Vencendo</Etiqueta>
            )}
          </label>
        ))}
      </div>
      {vencidos.length > 0 && (
        <p className="text-sm text-perigo">
          Vencido, não vai:{' '}
          {vencidos.map((d) => `${d.tipo} (${formatarData(d.validade)})`).join(', ')}
        </p>
      )}
    </div>
  )
}
