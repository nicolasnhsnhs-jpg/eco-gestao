import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  ArrowLeft,
  ClipboardCopy,
  ClipboardPaste,
  ExternalLink,
  FileText,
  Paperclip,
  Pencil,
  Save,
  Trash2,
} from 'lucide-react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Textarea } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Modal } from '@/components/ui/Modal'
import { formatarTamanho } from '@/lib/arquivos'
import { formatarDataHora } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import {
  abrirDocumentoLicitacao,
  nomeDoPortal,
  objetoLimpo,
  useAnexarDocumentos,
  useDescreverDocumento,
  useDocumentosLicitacao,
  useLicitacao,
  useSalvarResumo,
  useTirarDocumento,
  type DocumentoLicitacao,
  type Licitacao,
} from './api'
import { EtiquetaPrazo } from './LicitacoesPage'
import {
  assuntosPreenchidos,
  juntarResumo,
  lerResumo,
  pedidoParaIa,
  SECOES,
  separarResposta,
  type Resumo,
} from './resumo'

type Aba = 'resumo' | 'documentos'

/** Página de um pregão: o resumo (colado da IA do Administrador) e os documentos. */
export function PregaoPage() {
  const { id = '' } = useParams()
  const licitacao = useLicitacao(id)
  const documentos = useDocumentosLicitacao(id)
  const [aba, setAba] = useState<Aba>('resumo')

  if (licitacao.isPending) return <Carregando />
  if (licitacao.isError) return <Aviso tipo="erro">{mensagemDeErro(licitacao.error)}</Aviso>

  const l = licitacao.data
  const qtdDocs = documentos.data?.length ?? 0

  return (
    <div>
      <Link
        to="/licitacoes"
        className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-verde-escuro"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Licitações
      </Link>
      <Cabecalho licitacao={l} />

      <div className="mb-4 flex gap-2 border-b border-borda" role="tablist">
        {(
          [
            ['resumo', `Resumo (${assuntosPreenchidos(lerResumo(l.resumo))}/${SECOES.length})`],
            ['documentos', `Documentos (${qtdDocs})`],
          ] as const
        ).map(([chave, rotulo]) => (
          <button
            key={chave}
            type="button"
            role="tab"
            aria-selected={aba === chave}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 font-semibold',
              aba === chave
                ? 'border-verde text-verde-escuro'
                : 'border-transparent text-texto-suave hover:text-texto',
            )}
            onClick={() => setAba(chave)}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {aba === 'resumo' ? (
        <ResumoDoPregao key={l.id} licitacao={l} />
      ) : (
        <Documentos licitacaoId={l.id} documentos={documentos.data ?? []} erro={documentos.error} />
      )}
    </div>
  )
}

function Cabecalho({ licitacao: l }: { licitacao: Licitacao }) {
  const portal = nomeDoPortal(l.link_origem)
  return (
    <Card className="mb-4 p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <EtiquetaPrazo encerramento={l.encerramento_proposta} />
        <span className="text-sm text-texto-suave">
          {l.modalidade}
          {l.numero && ` nº ${l.numero}`}
          {l.processo && ` · Processo ${l.processo}`}
        </span>
      </div>
      <h1 className="text-lg font-bold">{objetoLimpo(l.objeto)}</h1>
      <p className="mt-1 text-sm text-texto-suave">
        {l.orgao} · {l.municipio}/{l.uf}
        {l.encerramento_proposta && ` · Propostas até ${formatarDataHora(l.encerramento_proposta)}`}
        {l.valor_estimado ? ` · Estimado ${formatarReais(l.valor_estimado)}` : ''}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {l.link_origem && (
          <a
            href={l.link_origem}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center gap-2 rounded-xl bg-verde px-3 text-sm font-semibold text-white hover:bg-verde-escuro"
          >
            <ExternalLink className="size-4" aria-hidden />
            Abrir no {portal || 'portal'}
          </a>
        )}
        {l.link_pncp && (
          <a
            href={l.link_pncp}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-borda bg-white px-3 text-sm font-semibold text-verde-escuro hover:bg-lima-claro"
          >
            <FileText className="size-4" aria-hidden />
            Edital no PNCP
          </a>
        )}
      </div>
    </Card>
  )
}

function ResumoDoPregao({ licitacao: l }: { licitacao: Licitacao }) {
  const salvo = lerResumo(l.resumo)
  const vazio = assuntosPreenchidos(salvo) === 0
  const [editando, setEditando] = useState(vazio)
  const [rascunho, setRascunho] = useState<Resumo>(salvo)
  const [colando, setColando] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const salvar = useSalvarResumo()

  const copiarPedido = async () => {
    await navigator.clipboard.writeText(
      pedidoParaIa({ objeto: objetoLimpo(l.objeto), orgao: l.orgao, municipio: l.municipio }),
    )
    setCopiado(true)
    setTimeout(() => setCopiado(false), 3000)
  }

  const gravar = () =>
    salvar.mutate({ id: l.id, resumo: rascunho }, { onSuccess: () => setEditando(false) })

  return (
    <div>
      <Card className="mb-4 flex flex-wrap items-center gap-2 p-3">
        <Button variante="secundario" onClick={copiarPedido}>
          <ClipboardCopy className="size-5" aria-hidden />
          {copiado ? 'Copiado!' : 'Copiar pedido para a IA'}
        </Button>
        <Button
          variante="secundario"
          onClick={() => {
            setEditando(true)
            setColando(true)
          }}
        >
          <ClipboardPaste className="size-5" aria-hidden />
          Colar resposta da IA
        </Button>
        <div className="ml-auto flex gap-2">
          {editando ? (
            <>
              {!vazio && (
                <Button
                  variante="fantasma"
                  onClick={() => {
                    setRascunho(salvo)
                    setEditando(false)
                  }}
                >
                  Cancelar
                </Button>
              )}
              <Button disabled={salvar.isPending} onClick={gravar}>
                <Save className="size-5" aria-hidden />
                {salvar.isPending ? 'Salvando…' : 'Salvar resumo'}
              </Button>
            </>
          ) : (
            <Button
              onClick={() => {
                setRascunho(salvo)
                setEditando(true)
              }}
            >
              <Pencil className="size-5" aria-hidden />
              Editar
            </Button>
          )}
        </div>
      </Card>

      {vazio && (
        <Aviso tipo="info">
          Como usar: toque em <b>Copiar pedido para a IA</b>, cole na sua IA junto com o edital e os
          anexos, copie a resposta e toque em <b>Colar resposta da IA</b>. Cada assunto vai para o
          seu campo; confira e salve.
        </Aviso>
      )}
      {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
      {l.resumo_em && !editando && (
        <p className="mb-3 text-sm text-texto-suave">Salvo em {formatarDataHora(l.resumo_em)}</p>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {SECOES.map((s) =>
          editando ? (
            <Card key={s.chave} className="p-4">
              <label className="flex flex-col gap-1">
                <span className="font-bold">{s.titulo}</span>
                {s.pedido && <span className="text-xs text-texto-suave">{s.pedido}</span>}
                <Textarea
                  rows={Math.min(12, Math.max(3, (rascunho[s.chave] ?? '').split('\n').length + 1))}
                  value={rascunho[s.chave] ?? ''}
                  onChange={(e) => setRascunho((r) => ({ ...r, [s.chave]: e.target.value }))}
                />
              </label>
            </Card>
          ) : (salvo[s.chave] ?? '').trim() ? (
            <Card
              key={s.chave}
              className={cn('p-4', s.chave === 'atencao' && 'border-alerta/40 bg-amber-50')}
            >
              <h2 className="mb-1 font-bold">{s.titulo}</h2>
              <p className="text-sm whitespace-pre-line">{limparMarcacao(salvo[s.chave])}</p>
            </Card>
          ) : null,
        )}
      </div>

      <ColarResposta
        aberto={colando}
        aoFechar={() => setColando(false)}
        aoAplicar={(novo) => {
          setRascunho((r) => juntarResumo(r, novo))
          setColando(false)
        }}
      />
    </div>
  )
}

/** Tira o negrito e os títulos de markdown que a IA põe no meio do texto. */
function limparMarcacao(texto: string): string {
  return texto.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '')
}

function ColarResposta({
  aberto,
  aoFechar,
  aoAplicar,
}: {
  aberto: boolean
  aoFechar: () => void
  aoAplicar: (r: Resumo) => void
}) {
  const [texto, setTexto] = useState('')
  const separado = texto.trim() ? separarResposta(texto) : {}
  const achados = SECOES.filter((s) => separado[s.chave])

  return (
    <Modal aberto={aberto} aoFechar={aoFechar} titulo="Colar resposta da IA">
      <p className="mb-2 text-sm text-texto-suave">
        Cole aqui a resposta inteira. O sistema reconhece os títulos (Valores, Pagamento,
        Habilitação…) e põe cada parte no seu campo; o que não tiver título vai para Minhas
        anotações. O que já estava escrito nos outros campos fica.
      </p>
      <Textarea
        data-autofocus
        rows={12}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="## Objeto e itens&#10;…"
      />
      {texto.trim() && (
        <p className="mt-2 text-sm">
          {achados.length
            ? `Assuntos encontrados: ${achados.map((s) => s.titulo).join(', ')}.`
            : 'Nenhum título reconhecido: tudo vai para Minhas anotações.'}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variante="secundario" onClick={aoFechar}>
          Cancelar
        </Button>
        <Button
          disabled={!texto.trim()}
          onClick={() => {
            aoAplicar(separado)
            setTexto('')
          }}
        >
          Separar nos campos
        </Button>
      </div>
    </Modal>
  )
}

function Documentos({
  licitacaoId,
  documentos,
  erro,
}: {
  licitacaoId: string
  documentos: DocumentoLicitacao[]
  erro: unknown
}) {
  const anexar = useAnexarDocumentos()
  const tirar = useTirarDocumento()
  const [erroAbrir, setErroAbrir] = useState<unknown>(null)
  const entrada = useRef<HTMLInputElement>(null)

  return (
    <div>
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
        <p className="flex-1 text-sm text-texto-suave">
          Anexe o que quiser rever no dia da disputa: edital, termo de referência, planilha,
          certidões, a proposta que vai mandar… (PDF, imagem, Word, Excel ou ZIP, até 50 MB cada).
        </p>
        <input
          ref={entrada}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const arquivos = [...(e.target.files ?? [])]
            e.target.value = ''
            if (arquivos.length) anexar.mutate({ licitacaoId, arquivos })
          }}
        />
        <Button disabled={anexar.isPending} onClick={() => entrada.current?.click()}>
          <Paperclip className="size-5" aria-hidden />
          {anexar.isPending ? 'Enviando…' : 'Anexar documentos'}
        </Button>
      </Card>
      {erro ? <Aviso tipo="erro">{mensagemDeErro(erro)}</Aviso> : null}
      {anexar.isError && <Aviso tipo="erro">{mensagemDeErro(anexar.error)}</Aviso>}
      {tirar.isError && <Aviso tipo="erro">{mensagemDeErro(tirar.error)}</Aviso>}
      {erroAbrir ? <Aviso tipo="erro">{mensagemDeErro(erroAbrir)}</Aviso> : null}

      {documentos.length === 0 ? (
        <Card className="py-10 text-center text-texto-suave">Nenhum documento anexado.</Card>
      ) : (
        <div className="flex flex-col gap-2">
          {documentos.map((d) => (
            <LinhaDocumento
              key={d.id}
              documento={d}
              aoAbrir={() => abrirDocumentoLicitacao(d).catch(setErroAbrir)}
              aoTirar={() => {
                if (window.confirm(`Tirar "${d.nome_arquivo}"? O arquivo é apagado.`))
                  tirar.mutate(d)
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function LinhaDocumento({
  documento: d,
  aoAbrir,
  aoTirar,
}: {
  documento: DocumentoLicitacao
  aoAbrir: () => void
  aoTirar: () => void
}) {
  const descrever = useDescreverDocumento()
  const [descricao, setDescricao] = useState(d.descricao)
  return (
    <Card className="flex flex-wrap items-center gap-3 p-3">
      <button
        type="button"
        className="flex min-w-48 flex-1 items-center gap-2 text-left font-semibold text-verde-escuro underline"
        onClick={aoAbrir}
      >
        <FileText className="size-5 shrink-0" aria-hidden />
        <span className="break-all">{d.nome_arquivo}</span>
      </button>
      <span className="text-sm text-texto-suave">
        {formatarTamanho(d.tamanho)} · {formatarDataHora(d.criado_em)}
      </span>
      <Input
        className="min-h-9 max-w-xs py-1 text-sm"
        placeholder="Para que serve (ex.: rever item 8.3)"
        value={descricao}
        maxLength={200}
        onChange={(e) => setDescricao(e.target.value)}
        onBlur={() => {
          if (descricao.trim() !== d.descricao)
            descrever.mutate({ id: d.id, descricao, licitacaoId: d.licitacao_id })
        }}
      />
      <Button variante="fantasma" className="min-h-9 px-2" aria-label="Tirar" onClick={aoTirar}>
        <Trash2 className="size-5" aria-hidden />
      </Button>
    </Card>
  )
}
