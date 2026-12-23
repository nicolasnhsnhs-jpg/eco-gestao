import { Pencil, Plus, Trash2, UserCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Modal } from '@/components/ui/Modal'
import { formatarData, hojeISO, somarDias } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { PAPEIS_GESTAO } from '@/lib/papeis'

import { usePerfil } from '../auth/useAuth'
import { useApagarAtestado, useAtestados, useCadastroAgenda, useSalvarAtestado } from './api'
import type { Atestado } from './regras'

/*
 * Atestados dos técnicos: lançados uma vez aqui, aparecem na escala operacional de
 * todas as agendas do período (com o nº do técnico) até alguém remover.
 */

export function AtestadosPage() {
  const perfil = usePerfil()
  const pode = PAPEIS_GESTAO.includes(perfil.papel)
  const atestados = useAtestados()
  const cadastro = useCadastroAgenda()
  const apagar = useApagarAtestado()
  const salvar = useSalvarAtestado()
  const [editando, setEditando] = useState<Atestado | 'novo' | null>(null)
  const hoje = hojeISO()
  const nomeDe = new Map((cadastro.data?.tecnicos ?? []).map((t) => [t.numero, t.nome]))

  const lista = atestados.data ?? []
  const valendo = lista.filter((a) => !a.fim || a.fim >= hoje)
  const encerrados = lista.filter((a) => a.fim && a.fim < hoje).slice(0, 30)

  /** Voltou ao trabalho: fecha ontem; se ainda nem começou, some. */
  const remover = (a: Atestado) => {
    const nome = `${a.tecnico} ${nomeDe.get(a.tecnico) ?? ''}`.trim()
    if (a.inicio >= hoje) {
      if (confirm(`Apagar o atestado de ${nome}? Ele ainda não começou.`)) apagar.mutate(a.id)
      return
    }
    if (confirm(`${nome} voltou? O atestado sai da agenda a partir de hoje.`))
      salvar.mutate({ ...a, fim: somarDias(hoje, -1) })
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Atestados</h1>
          <p className="text-sm text-texto-suave">
            Quem está aqui aparece na escala operacional de todas as agendas, com o número, até ser
            removido.
          </p>
        </div>
        {pode && (
          <Button onClick={() => setEditando('novo')}>
            <Plus className="size-5" aria-hidden /> Lançar atestado
          </Button>
        )}
      </div>

      {(atestados.isPending || cadastro.isPending) && <Carregando />}
      {atestados.isError && <Aviso tipo="erro">{mensagemDeErro(atestados.error)}</Aviso>}
      {(apagar.isError || salvar.isError) && (
        <Aviso tipo="erro">{mensagemDeErro(apagar.error ?? salvar.error)}</Aviso>
      )}

      {atestados.data && (
        <Card className="p-0">
          <h2 className="border-b border-borda px-4 py-3 font-bold">
            De atestado agora ou a começar ({valendo.length})
          </h2>
          {valendo.length === 0 ? (
            <p className="p-4 text-sm text-texto-suave">Ninguém de atestado.</p>
          ) : (
            <ul className="divide-y divide-borda">
              {valendo.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-amber-500 text-lg font-bold text-white">
                    {a.tecnico}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {nomeDe.get(a.tecnico) ?? 'Técnico sem cadastro'}
                    </p>
                    <p className="text-sm text-texto-suave">
                      {a.inicio > hoje ? 'Começa em ' : 'Desde '}
                      {formatarData(a.inicio)}
                      {a.fim ? ` até ${formatarData(a.fim)}` : ' · até remover'}
                    </p>
                    {a.observacao && (
                      <p className="text-sm whitespace-pre-line text-texto-suave">{a.observacao}</p>
                    )}
                  </div>
                  {pode && (
                    <div className="flex items-center gap-1">
                      <Button variante="secundario" onClick={() => remover(a)}>
                        <UserCheck className="size-4" aria-hidden />
                        {a.inicio >= hoje ? 'Apagar' : 'Voltou (remover)'}
                      </Button>
                      <BotaoIcone rotulo="Editar atestado" onClick={() => setEditando(a)}>
                        <Pencil className="size-4" />
                      </BotaoIcone>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {encerrados.length > 0 && (
        <Card className="p-0">
          <h2 className="border-b border-borda px-4 py-3 font-bold">Encerrados</h2>
          <ul className="divide-y divide-borda text-sm">
            {encerrados.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
                <span className="flex-1">
                  <strong>{a.tecnico}</strong> {nomeDe.get(a.tecnico) ?? ''} ·{' '}
                  {formatarData(a.inicio)} a {formatarData(a.fim)}
                  {a.observacao && <span className="text-texto-suave"> · {a.observacao}</span>}
                </span>
                {pode && (
                  <BotaoIcone
                    rotulo="Apagar atestado"
                    onClick={() =>
                      confirm(
                        'Apagar este atestado? Ele some também das agendas que já passaram.',
                      ) && apagar.mutate(a.id)
                    }
                  >
                    <Trash2 className="size-4" />
                  </BotaoIcone>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        aberto={!!editando}
        aoFechar={() => setEditando(null)}
        titulo={editando === 'novo' ? 'Lançar atestado' : 'Editar atestado'}
      >
        {editando && (
          <FormAtestado
            atestado={editando === 'novo' ? null : editando}
            tecnicos={(cadastro.data?.tecnicos ?? []).filter(
              (t) => t.ativo || (editando !== 'novo' && t.numero === editando.tecnico),
            )}
            aoTerminar={() => setEditando(null)}
          />
        )}
      </Modal>
    </div>
  )
}

function FormAtestado({
  atestado,
  tecnicos,
  aoTerminar,
}: {
  atestado: Atestado | null
  tecnicos: { numero: number; nome: string }[]
  aoTerminar: () => void
}) {
  const salvar = useSalvarAtestado()
  const [tecnico, setTecnico] = useState(atestado ? String(atestado.tecnico) : '')
  const [inicio, setInicio] = useState(atestado?.inicio ?? hojeISO())
  const [fim, setFim] = useState(atestado?.fim ?? '')
  const [observacao, setObservacao] = useState(atestado?.observacao ?? '')
  const [erro, setErro] = useState('')

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!tecnico) return setErro('Escolha o técnico.')
    if (fim && fim < inicio) return setErro('O "até" não pode ser antes do início.')
    setErro('')
    salvar.mutate(
      {
        id: atestado?.id,
        tecnico: Number(tecnico),
        inicio,
        fim: fim || null,
        observacao: observacao.trim(),
      },
      { onSuccess: aoTerminar },
    )
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <Campo rotulo="Técnico" obrigatorio htmlFor="at-tecnico">
        <Select id="at-tecnico" value={tecnico} onChange={(e) => setTecnico(e.target.value)}>
          <option value="">Escolha…</option>
          {tecnicos.map((t) => (
            <option key={t.numero} value={t.numero}>
              {t.numero} · {t.nome}
            </option>
          ))}
        </Select>
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="A partir de" obrigatorio htmlFor="at-inicio">
          <Input
            id="at-inicio"
            type="date"
            required
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Até (opcional)" htmlFor="at-fim" dica="Vazio: fica até remover.">
          <Input
            id="at-fim"
            type="date"
            min={inicio}
            value={fim}
            onChange={(e) => setFim(e.target.value)}
          />
        </Campo>
      </div>
      <Campo rotulo="Observação" htmlFor="at-obs">
        <Textarea
          id="at-obs"
          rows={2}
          placeholder="Ex.: 5 dias, cirurgia"
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
        />
      </Campo>
      {(erro || salvar.isError) && (
        <Aviso tipo="erro">{erro || mensagemDeErro(salvar.error)}</Aviso>
      )}
      <Button type="submit" disabled={salvar.isPending}>
        {salvar.isPending ? 'Salvando…' : 'Salvar'}
      </Button>
    </form>
  )
}
