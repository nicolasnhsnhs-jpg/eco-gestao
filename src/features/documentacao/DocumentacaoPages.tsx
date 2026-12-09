import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ExternalLink,
  FilePlus2,
  Pencil,
  Send,
  Trash2,
  Upload,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/features/auth/useAuth'
import { formatarData, hojeISO } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import {
  abrirDocumento,
  nomeTecnico,
  useAlterarDocumento,
  useApagarDocumento,
  useDocumentacao,
  useMarcarSubstituido,
  useSubirDocumento,
  useTecnicosDocumentacao,
  type Documento,
} from './api'
import {
  classificarEmpresa,
  classificarFuncionario,
  situacaoDocumento,
  tipoEnviaCliente,
  TIPOS_SUGERIDOS_FUNCIONARIO,
  type Situacao,
} from './classificar'

const PAPEIS_EDITAM = ['admin', 'financeiro', 'administrativo']

function usePodeEditar() {
  const { perfil } = useAuth()
  return !!perfil && PAPEIS_EDITAM.includes(perfil.papel)
}

const ETIQUETA: Record<Situacao, { texto: string; cor: 'verde' | 'alerta' | 'perigo' | 'cinza' }> =
  {
    valido: { texto: 'Válido', cor: 'verde' },
    vencendo: { texto: 'Vencendo', cor: 'alerta' },
    vencido: { texto: 'Vencido', cor: 'perigo' },
    substituido: { texto: 'Substituído', cor: 'cinza' },
  }

const emVencidos = (s: Situacao) => s === 'vencido' || s === 'substituido'

/** Contagem para a lista de técnicos/pastas: quantos vencendo e vencidos (só os atuais). */
function resumo(docs: Documento[], hoje: string) {
  let vencendo = 0
  let vencidos = 0
  for (const d of docs) {
    if (d.substituido_em) continue
    const s = situacaoDocumento(d, hoje)
    if (s === 'vencendo') vencendo++
    if (s === 'vencido') vencidos++
  }
  return { vencendo, vencidos }
}

function Resumo({ docs, hoje }: { docs: Documento[]; hoje: string }) {
  const r = resumo(docs, hoje)
  return (
    <>
      {r.vencidos > 0 && <Etiqueta cor="perigo">{r.vencidos} vencido(s)</Etiqueta>}
      {r.vencendo > 0 && <Etiqueta cor="alerta">{r.vencendo} vencendo</Etiqueta>}
    </>
  )
}

// ---------------------------------------------------------------------------
// Documentos > Funcionários
// ---------------------------------------------------------------------------
export function DocumentacaoFuncionariosPage() {
  const docs = useDocumentacao()
  const tecnicos = useTecnicosDocumentacao()
  const [params, setParams] = useSearchParams()
  const hoje = hojeISO()
  const escolhido = Number(params.get('tecnico')) || null
  const [mostrarInativos, setMostrarInativos] = useState(false)

  const porTecnico = new Map<number, Documento[]>()
  for (const d of docs.data ?? [])
    if (d.tecnico_numero !== null)
      porTecnico.set(d.tecnico_numero, [...(porTecnico.get(d.tecnico_numero) ?? []), d])

  const lista = (tecnicos.data ?? []).filter(
    (t) => t.ativo || mostrarInativos || porTecnico.has(t.numero) || t.numero === escolhido,
  )
  const tecnico = tecnicos.data?.find((t) => t.numero === escolhido)

  return (
    <div className="flex flex-col gap-4">
      <Cabecalho
        titulo="Documentos dos funcionários"
        texto="Uma pasta por técnico da agenda. Vencidos e versões antigas vão para Vencidos e nunca são enviados ao cliente."
      />
      {(docs.isError || tecnicos.isError) && (
        <Aviso tipo="erro">{mensagemDeErro(docs.error ?? tecnicos.error)}</Aviso>
      )}
      {(docs.isPending || tecnicos.isPending) && <Carregando />}
      {tecnicos.data && (
        <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <nav aria-label="Funcionários" className="flex flex-col gap-1">
            {lista.map((t) => (
              <button
                key={t.numero}
                type="button"
                onClick={() => setParams({ tecnico: String(t.numero) })}
                className={cn(
                  'flex min-h-11 flex-wrap items-center gap-1.5 rounded-xl border px-3 py-2 text-left text-sm',
                  t.numero === escolhido
                    ? 'border-verde bg-lima-claro font-semibold'
                    : 'border-borda bg-white hover:bg-lima-claro',
                )}
              >
                <span className="flex-1">{nomeTecnico(t)}</span>
                {!t.ativo && <Etiqueta>Inativo</Etiqueta>}
                <Resumo docs={porTecnico.get(t.numero) ?? []} hoje={hoje} />
              </button>
            ))}
            {!mostrarInativos &&
              tecnicos.data.some((t) => !t.ativo && !porTecnico.has(t.numero)) && (
                <Button
                  variante="fantasma"
                  className="text-sm"
                  onClick={() => setMostrarInativos(true)}
                >
                  Mostrar técnicos inativos
                </Button>
              )}
          </nav>
          <div>
            {tecnico ? (
              <Pasta
                key={tecnico.numero}
                titulo={nomeTecnico(tecnico)}
                docs={porTecnico.get(tecnico.numero) ?? []}
                tecnicoNumero={tecnico.numero}
                nomeTecnico={tecnico.nome}
                hoje={hoje}
              />
            ) : (
              <Card className="text-sm text-texto-suave">Escolha um funcionário ao lado.</Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Documentos > Empresa
// ---------------------------------------------------------------------------
export function DocumentacaoEmpresaPage() {
  const docs = useDocumentacao()
  const hoje = hojeISO()
  const empresa = (docs.data ?? []).filter((d) => d.tecnico_numero === null)
  const pastas = [...new Set(empresa.map((d) => d.pasta || 'Geral'))].sort((a, b) =>
    a.localeCompare(b),
  )

  return (
    <div className="flex flex-col gap-4">
      <Cabecalho
        titulo="Documentos da empresa"
        texto="Alvarás, licenças, certidões, caminhões… Vencidos e versões antigas vão para Vencidos e nunca são enviados."
      />
      {docs.isError && <Aviso tipo="erro">{mensagemDeErro(docs.error)}</Aviso>}
      {docs.isPending && <Carregando />}
      {docs.data && (
        <Pasta titulo="Empresa" docs={empresa} tecnicoNumero={null} pastas={pastas} hoje={hoje} />
      )}
    </div>
  )
}

function Cabecalho({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold">{titulo}</h2>
        <p className="text-sm text-texto-suave">{texto}</p>
      </div>
      <Link
        to="/documentacao/enviar"
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-verde px-4 text-sm font-semibold text-white hover:bg-verde-escuro"
      >
        <Send className="size-4" aria-hidden /> Enviar documentação ao cliente
      </Link>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Pasta: os atuais (agrupados por pasta na empresa) + Vencidos
// ---------------------------------------------------------------------------
function Pasta({
  titulo,
  docs,
  tecnicoNumero,
  nomeTecnico: apelido,
  pastas,
  hoje,
}: {
  titulo: string
  docs: Documento[]
  tecnicoNumero: number | null
  nomeTecnico?: string
  pastas?: string[]
  hoje: string
}) {
  const podeEditar = usePodeEditar()
  const [novo, setNovo] = useState<{ tipo?: string; pasta?: string } | null>(null)
  const [verVencidos, setVerVencidos] = useState(false)
  const atuais = docs.filter((d) => !emVencidos(situacaoDocumento(d, hoje)))
  const vencidos = docs
    .filter((d) => emVencidos(situacaoDocumento(d, hoje)))
    .sort((a, b) => (b.validade ?? '').localeCompare(a.validade ?? ''))
  const grupos = pastas
    ? pastas
        .map((p) => ({ pasta: p, docs: atuais.filter((d) => (d.pasta || 'Geral') === p) }))
        .filter((g) => g.docs.length)
    : [
        { pasta: 'Vão ao cliente', docs: atuais.filter((d) => d.envia_cliente) },
        { pasta: 'Pessoais · não vão ao cliente', docs: atuais.filter((d) => !d.envia_cliente) },
      ].filter((g) => g.docs.length)

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-titulo text-lg font-bold text-verde-escuro">{titulo}</h3>
        {podeEditar && (
          <Button variante="secundario" onClick={() => setNovo({})}>
            <FilePlus2 className="size-5" aria-hidden /> Adicionar documento
          </Button>
        )}
      </div>
      {atuais.length === 0 && (
        <Card className="text-sm text-texto-suave">Nenhum documento em dia nesta pasta.</Card>
      )}
      {grupos.map((g) => (
        <section key={g.pasta} className="flex flex-col gap-2">
          {g.pasta && <h4 className="text-sm font-bold text-texto-suave uppercase">{g.pasta}</h4>}
          <TabelaDocumentos
            docs={g.docs}
            hoje={hoje}
            podeEditar={podeEditar}
            aoNovaVersao={(d) => setNovo({ tipo: d.tipo, pasta: d.pasta })}
          />
        </section>
      ))}
      {vencidos.length > 0 && (
        <section className="flex flex-col gap-2">
          <button
            type="button"
            className="flex items-center gap-2 self-start text-sm font-bold text-texto-suave uppercase"
            onClick={() => setVerVencidos((v) => !v)}
            aria-expanded={verVencidos}
          >
            <ChevronDown
              className={cn('size-4 transition', verVencidos && 'rotate-180')}
              aria-hidden
            />
            <Archive className="size-4" aria-hidden /> Vencidos ({vencidos.length})
          </button>
          {verVencidos && (
            <TabelaDocumentos docs={vencidos} hoje={hoje} podeEditar={podeEditar} vencidos />
          )}
        </section>
      )}
      {novo && (
        <NovoDocumentoModal
          tecnicoNumero={tecnicoNumero}
          nomeTecnico={apelido}
          tipoInicial={novo.tipo}
          pastaInicial={novo.pasta}
          pastas={pastas}
          tiposExistentes={[...new Set(docs.map((d) => d.tipo))]}
          aoFechar={() => setNovo(null)}
        />
      )}
    </div>
  )
}

function TabelaDocumentos({
  docs,
  hoje,
  podeEditar,
  vencidos,
  aoNovaVersao,
}: {
  docs: Documento[]
  hoje: string
  podeEditar: boolean
  vencidos?: boolean
  aoNovaVersao?: (d: Documento) => void
}) {
  const [editando, setEditando] = useState<Documento | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const marcar = useMarcarSubstituido()
  const apagar = useApagarDocumento()

  return (
    <Card className={cn('flex flex-col divide-y divide-borda p-0', vencidos && 'opacity-80')}>
      {erro && (
        <div className="p-3">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
      {docs.map((d) => {
        const s = situacaoDocumento(d, hoje)
        return (
          <div key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {d.tipo}
                <Etiqueta cor={ETIQUETA[s].cor}>{ETIQUETA[s].texto}</Etiqueta>
                {!d.envia_cliente && (vencidos || d.tecnico_numero === null) && (
                  <Etiqueta>Não vai ao cliente</Etiqueta>
                )}
              </p>
              <p className="text-sm text-texto-suave">
                {d.validade ? `Vale até ${formatarData(d.validade)}` : 'Sem validade'}
                {d.observacao && ` · ${d.observacao}`}
                {' · '}
                <span className="break-all">{d.nome_arquivo}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button
                variante="fantasma"
                className="min-h-9 px-2 text-sm"
                onClick={() => abrirDocumento(d).catch((e: unknown) => setErro(mensagemDeErro(e)))}
              >
                <ExternalLink className="size-4" aria-hidden /> Abrir
              </Button>
              {podeEditar && !vencidos && aoNovaVersao && (
                <Button
                  variante="fantasma"
                  className="min-h-9 px-2 text-sm"
                  onClick={() => aoNovaVersao(d)}
                >
                  <Upload className="size-4" aria-hidden /> Nova versão
                </Button>
              )}
              {podeEditar && (
                <Button
                  variante="fantasma"
                  className="min-h-9 px-2 text-sm"
                  aria-label={`Editar ${d.tipo}`}
                  onClick={() => setEditando(d)}
                >
                  <Pencil className="size-4" aria-hidden />
                </Button>
              )}
              {podeEditar && !vencidos && (
                <Button
                  variante="fantasma"
                  className="min-h-9 px-2 text-sm"
                  aria-label={`Mandar ${d.tipo} para Vencidos`}
                  title="Mandar para Vencidos"
                  onClick={() =>
                    marcar.mutate(
                      { id: d.id, vencido: true },
                      { onError: (e) => setErro(mensagemDeErro(e)) },
                    )
                  }
                >
                  <Archive className="size-4" aria-hidden />
                </Button>
              )}
              {podeEditar && vencidos && d.substituido_em && (
                <Button
                  variante="fantasma"
                  className="min-h-9 px-2 text-sm"
                  title="Voltar para os atuais"
                  onClick={() =>
                    marcar.mutate(
                      { id: d.id, vencido: false },
                      { onError: (e) => setErro(mensagemDeErro(e)) },
                    )
                  }
                >
                  <ArchiveRestore className="size-4" aria-hidden /> Voltar
                </Button>
              )}
              {podeEditar && vencidos && (
                <Button
                  variante="fantasma"
                  className="min-h-9 px-2 text-sm text-perigo"
                  aria-label={`Apagar ${d.tipo}`}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Apagar de vez "${d.tipo}" (${d.nome_arquivo})? Não dá para desfazer.`,
                      )
                    )
                      apagar.mutate(d, { onError: (e) => setErro(mensagemDeErro(e)) })
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              )}
            </div>
          </div>
        )
      })}
      {editando && <EditarDocumentoModal doc={editando} aoFechar={() => setEditando(null)} />}
    </Card>
  )
}

// ---------------------------------------------------------------------------
// Adicionar / editar
// ---------------------------------------------------------------------------
function NovoDocumentoModal({
  tecnicoNumero,
  nomeTecnico: apelido,
  tipoInicial,
  pastaInicial,
  pastas,
  tiposExistentes,
  aoFechar,
}: {
  tecnicoNumero: number | null
  nomeTecnico?: string
  tipoInicial?: string
  pastaInicial?: string
  pastas?: string[]
  tiposExistentes: string[]
  aoFechar: () => void
}) {
  const subir = useSubirDocumento()
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [f, setF] = useState({
    tipo: tipoInicial ?? '',
    validade: '',
    semValidade: false,
    enviaCliente: tipoInicial ? tipoEnviaCliente(tipoInicial) : true,
    observacao: '',
    pasta: pastaInicial ?? '',
  })
  const empresa = tecnicoNumero === null
  const sugestoes = [
    ...new Set([...(empresa ? [] : TIPOS_SUGERIDOS_FUNCIONARIO), ...tiposExistentes]),
  ].sort((a, b) => a.localeCompare(b))

  function escolherArquivo(a: File | null) {
    setArquivo(a)
    if (!a) return
    const c = empresa
      ? classificarEmpresa(a.name)
      : classificarFuncionario(a.name, apelido ? apelido.split(' ') : [])
    setF((v) => ({
      ...v,
      tipo: tipoInicial ?? (c.conferir && v.tipo ? v.tipo : c.tipo),
      validade: c.validade ?? v.validade,
      enviaCliente: tipoInicial ? v.enviaCliente : c.enviaCliente,
      observacao: c.observacao || v.observacao,
    }))
  }

  const faltaValidade = !f.semValidade && !f.validade
  return (
    <Modal
      aberto
      aoFechar={aoFechar}
      titulo={tipoInicial ? `Nova versão: ${tipoInicial}` : 'Adicionar documento'}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (!arquivo || !f.tipo.trim() || faltaValidade) return
          subir.mutate(
            {
              arquivo,
              tecnicoNumero,
              pasta: f.pasta,
              tipo: f.tipo,
              validade: f.semValidade ? null : f.validade,
              enviaCliente: f.enviaCliente,
              observacao: f.observacao,
            },
            { onSuccess: aoFechar },
          )
        }}
      >
        <Campo rotulo="Arquivo (PDF ou foto)" obrigatorio>
          <Input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            className="py-2"
            onChange={(e) => escolherArquivo(e.target.files?.[0] ?? null)}
            required
          />
        </Campo>
        <p className="text-sm text-texto-suave">
          Com o nome no padrão da pasta ("NR 35 WENDEL 23.06.27"), o tipo e a validade se preenchem
          sozinhos.
        </p>
        <Campo rotulo="Tipo do documento" obrigatorio>
          <Input
            list="documentacao-tipos"
            value={f.tipo}
            onChange={(e) =>
              setF({
                ...f,
                tipo: e.target.value,
                enviaCliente: empresa ? f.enviaCliente : tipoEnviaCliente(e.target.value),
              })
            }
            required
            disabled={!!tipoInicial}
          />
          <datalist id="documentacao-tipos">
            {sugestoes.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Campo>
        {empresa && (
          <Campo rotulo="Pasta">
            <Input
              list="documentacao-pastas"
              value={f.pasta}
              onChange={(e) => setF({ ...f, pasta: e.target.value })}
              placeholder="Alvarás e licenças, LO FEPAM…"
            />
            <datalist id="documentacao-pastas">
              {pastas?.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Campo>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Vale até" obrigatorio={!f.semValidade}>
            <Input
              type="date"
              value={f.validade}
              disabled={f.semValidade}
              onChange={(e) => setF({ ...f, validade: e.target.value })}
            />
          </Campo>
          <label className="flex items-center gap-2 self-end pb-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-verde"
              checked={f.semValidade}
              onChange={(e) => setF({ ...f, semValidade: e.target.checked })}
            />
            Sem validade / indeterminada
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-verde"
            checked={f.enviaCliente}
            onChange={(e) => setF({ ...f, enviaCliente: e.target.checked })}
          />
          Vai no envio ao cliente (desmarque para documento pessoal)
        </label>
        <Campo rotulo="Observação">
          <Input
            value={f.observacao}
            maxLength={500}
            onChange={(e) => setF({ ...f, observacao: e.target.value })}
          />
        </Campo>
        {tipoInicial && (
          <Aviso tipo="info">A versão atual vai para Vencidos quando esta for salva.</Aviso>
        )}
        {subir.isError && <Aviso tipo="erro">{mensagemDeErro(subir.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={!arquivo || !f.tipo.trim() || faltaValidade || subir.isPending}
          >
            {subir.isPending ? 'Enviando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function EditarDocumentoModal({ doc, aoFechar }: { doc: Documento; aoFechar: () => void }) {
  const alterar = useAlterarDocumento()
  const [f, setF] = useState({
    tipo: doc.tipo,
    validade: doc.validade ?? '',
    envia_cliente: doc.envia_cliente,
    observacao: doc.observacao,
    pasta: doc.pasta,
  })
  return (
    <Modal aberto aoFechar={aoFechar} titulo={`Editar: ${doc.tipo}`}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          alterar.mutate(
            { id: doc.id, ...f, validade: f.validade || null },
            { onSuccess: aoFechar },
          )
        }}
      >
        <Campo rotulo="Tipo do documento" obrigatorio>
          <Input value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })} required />
        </Campo>
        {doc.tecnico_numero === null && (
          <Campo rotulo="Pasta">
            <Input value={f.pasta} onChange={(e) => setF({ ...f, pasta: e.target.value })} />
          </Campo>
        )}
        <Campo rotulo="Vale até" dica="Vazio = sem validade.">
          <Input
            type="date"
            value={f.validade}
            onChange={(e) => setF({ ...f, validade: e.target.value })}
          />
        </Campo>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-verde"
            checked={f.envia_cliente}
            onChange={(e) => setF({ ...f, envia_cliente: e.target.checked })}
          />
          Vai no envio ao cliente
        </label>
        <Campo rotulo="Observação">
          <Input
            value={f.observacao}
            maxLength={500}
            onChange={(e) => setF({ ...f, observacao: e.target.value })}
          />
        </Campo>
        {alterar.isError && <Aviso tipo="erro">{mensagemDeErro(alterar.error)}</Aviso>}
        <div className="flex justify-end gap-2">
          <Button variante="secundario" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={alterar.isPending}>
            {alterar.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
