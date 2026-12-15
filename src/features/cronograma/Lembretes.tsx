import { Pencil, Plus, StickyNote, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import { useApagarLembrete, useLembretes, useSalvarLembrete, type Lembrete } from './api'

/*
 * Lembretes internos do cronograma ("avisar um dia antes no WhatsApp da Cristiane",
 * "enviar os dados do técnico por e-mail", "conferir o portal Randon"…). Só o
 * escritório vê: ficam numa tabela à parte, que o e-mail do aviso ao cliente não lê.
 */

const SO_NOS = 'Só para nós: não vai no e-mail ao cliente.'

/** Os lembretes de um cliente numa rota (os da rota e os do cliente em qualquer rota). */
export function lembretesDoCliente(
  todos: readonly Lembrete[] | undefined,
  rotaId: string | null,
  clienteId: string,
) {
  return (todos ?? []).filter(
    (l) => l.cliente_id === clienteId && (l.rota_id === null || l.rota_id === rotaId),
  )
}

function FormLembrete({
  inicial,
  aoSalvar,
  aoCancelar,
  salvando,
}: {
  inicial: string
  aoSalvar: (texto: string) => void
  aoCancelar: () => void
  salvando: boolean
}) {
  const [texto, setTexto] = useState(inicial)
  return (
    <div className="flex flex-col gap-2">
      <Textarea
        autoFocus
        rows={3}
        maxLength={2000}
        value={texto}
        aria-label="Lembrete"
        placeholder="Ex.: avisar a visita um dia antes (WhatsApp da Cristiane)"
        onChange={(e) => setTexto(e.target.value)}
      />
      <div className="flex gap-2">
        <Button
          className="min-h-9"
          disabled={salvando || !texto.trim()}
          onClick={() => aoSalvar(texto)}
        >
          {salvando ? 'Salvando…' : 'Salvar lembrete'}
        </Button>
        <Button variante="fantasma" className="min-h-9" onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

/** Lista editável de lembretes, com o "+ Lembrete" para um novo no mesmo lugar. */
function ListaLembretes({
  lembretes,
  novo,
  compacto = false,
}: {
  lembretes: Lembrete[]
  novo: { rota_id: string | null; cliente_id: string | null }
  compacto?: boolean
}) {
  const salvar = useSalvarLembrete()
  const apagar = useApagarLembrete()
  // id do lembrete em edição, ou 'novo'.
  const [editando, setEditando] = useState<string | null>(null)

  function gravar(texto: string, id?: string) {
    salvar.mutate(id ? { id, texto } : { ...novo, texto }, { onSuccess: () => setEditando(null) })
  }

  return (
    <div className="flex flex-col gap-1.5">
      {lembretes.map((l) =>
        editando === l.id ? (
          <FormLembrete
            key={l.id}
            inicial={l.texto}
            salvando={salvar.isPending}
            aoSalvar={(t) => gravar(t, l.id)}
            aoCancelar={() => setEditando(null)}
          />
        ) : (
          <div
            key={l.id}
            className={cn(
              'flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-950',
              compacto ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm',
            )}
          >
            <StickyNote className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <p className="flex-1 whitespace-pre-line">{l.texto}</p>
            <button
              type="button"
              className="rounded p-1 hover:bg-amber-200"
              title="Editar lembrete"
              onClick={() => setEditando(l.id)}
            >
              <Pencil className="size-3.5" aria-hidden />
              <span className="sr-only">Editar lembrete</span>
            </button>
            <button
              type="button"
              className="rounded p-1 text-perigo hover:bg-amber-200"
              title="Apagar lembrete"
              disabled={apagar.isPending}
              onClick={() => {
                if (confirm('Apagar este lembrete?')) apagar.mutate(l.id)
              }}
            >
              <Trash2 className="size-3.5" aria-hidden />
              <span className="sr-only">Apagar lembrete</span>
            </button>
          </div>
        ),
      )}
      {editando === 'novo' ? (
        <FormLembrete
          inicial=""
          salvando={salvar.isPending}
          aoSalvar={(t) => gravar(t)}
          aoCancelar={() => setEditando(null)}
        />
      ) : (
        <button
          type="button"
          className="self-start rounded px-1 text-xs font-semibold text-amber-800 hover:underline"
          title={SO_NOS}
          onClick={() => setEditando('novo')}
        >
          <Plus className="mr-0.5 inline size-3.5" aria-hidden />
          Lembrete
        </button>
      )}
      {salvar.isError && <Aviso tipo="erro">{mensagemDeErro(salvar.error)}</Aviso>}
      {apagar.isError && <Aviso tipo="erro">{mensagemDeErro(apagar.error)}</Aviso>}
    </div>
  )
}

/** Topo da aba: os lembretes gerais (portais, ASOs, EPI…), recolhidos. */
export function LembretesGerais() {
  const lembretes = useLembretes()
  const gerais = (lembretes.data ?? []).filter((l) => !l.rota_id && !l.cliente_id)
  if (lembretes.isError) return <Aviso tipo="erro">{mensagemDeErro(lembretes.error)}</Aviso>
  return (
    <Card className="p-0">
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-2 text-sm font-semibold">
          <StickyNote className="size-4 text-amber-700" aria-hidden />
          Lembretes gerais ({gerais.length})
          <span className="font-normal text-texto-suave">· {SO_NOS}</span>
          <span className="ml-auto text-xs text-texto-suave group-open:hidden">Mostrar</span>
          <span className="ml-auto hidden text-xs text-texto-suave group-open:inline">
            Esconder
          </span>
        </summary>
        <div className="px-4 pb-4">
          <ListaLembretes lembretes={gerais} novo={{ rota_id: null, cliente_id: null }} />
        </div>
      </details>
    </Card>
  )
}

/** Topo da rota: os lembretes da rota toda. */
export function LembretesDaRota({ rotaId }: { rotaId: string }) {
  const lembretes = useLembretes()
  const daRota = (lembretes.data ?? []).filter((l) => l.rota_id === rotaId && !l.cliente_id)
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs font-semibold tracking-wide text-amber-800 uppercase">
        Lembretes da rota <span className="font-normal normal-case">· {SO_NOS}</span>
      </p>
      <ListaLembretes lembretes={daRota} novo={{ rota_id: rotaId, cliente_id: null }} />
    </div>
  )
}

/** Na linha da unidade: os lembretes do cliente (nesta rota ou em qualquer uma). */
export function LembretesDoCliente({
  lembretes,
  rotaId,
  clienteId,
}: {
  lembretes: Lembrete[]
  rotaId: string | null
  clienteId: string
}) {
  return (
    <ListaLembretes
      compacto
      lembretes={lembretes}
      novo={{ rota_id: rotaId, cliente_id: clienteId }}
    />
  )
}
