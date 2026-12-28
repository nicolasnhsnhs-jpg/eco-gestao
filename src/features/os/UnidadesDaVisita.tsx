import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { formatarData } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { supabase } from '@/lib/supabase'

import { litrosParaM3 } from './EscopoReservatorio'
import { usePontosModelo, useUltimasLimpezasModelo, type PontoControle } from './pragasApi'
import { etiqueta, TIPOS_BEBEDOURO } from './tipos/bebedouro'

/**
 * Unidades desta visita: na limpeza de coifa, reservatório e bebedouro o escritório
 * escolhe quais unidades do local serão limpas nesta O.S. As outras não vão para a
 * O.S (o técnico não preenche nem marca "não realizado"); a próxima nasce com todas.
 */
const GRUPOS: Record<string, { tipo: string; titulo: string }[]> = {
  coifa: [{ tipo: 'coifa', titulo: 'Coifas' }],
  reservatorio: [{ tipo: 'reservatorio', titulo: 'Reservatórios' }],
  bebedouro: [
    { tipo: 'bebedouro', titulo: TIPOS_BEBEDOURO.bebedouro.titulo },
    { tipo: 'bebedouro_garrafao', titulo: TIPOS_BEBEDOURO.bebedouro_garrafao.titulo },
  ],
}

export const temUnidadesDaVisita = (formulario: string | null | undefined) =>
  !!formulario && formulario in GRUPOS

/** Reservatório leva a metragem: no mesmo local há vários com o mesmo nome (Medplex Sul). */
function nomeUnidade(p: PontoControle) {
  if (p.tipo === 'bebedouro' || p.tipo === 'bebedouro_garrafao')
    return `${etiqueta(p.numero)} · ${p.area}`
  const nome = `${p.quantidade ?? 1}× ${p.area}`
  if (p.tipo !== 'reservatorio' || !p.capacidade_litros) return nome
  return `${nome} · ${litrosParaM3(p.capacidade_litros)} m³${(p.quantidade ?? 1) > 1 ? ' cada' : ''}`
}

/** Lista de unidades com caixa de marcar; `fora` são as que NÃO entram nesta visita. */
export function SeletorUnidades({
  modeloId,
  formulario,
  fora,
  aoMudar,
  desabilitado = false,
}: {
  modeloId: string | null
  formulario: string
  fora: string[]
  aoMudar: (fora: string[]) => void
  desabilitado?: boolean
}) {
  const pontos = usePontosModelo(modeloId)
  const limpezas = useUltimasLimpezasModelo(modeloId)
  const grupos = (GRUPOS[formulario] ?? [])
    .map((g) => ({
      ...g,
      itens: (pontos.data ?? []).filter((p) => p.ativo && p.tipo === g.tipo),
    }))
    .filter((g) => g.itens.length > 0)
  const todas = grupos.flatMap((g) => g.itens)
  // Com uma unidade só não há o que escolher.
  if (todas.length < 2) return null
  const foraSet = new Set(fora)
  const marcadas = todas.filter((p) => !foraSet.has(p.id)).length

  return (
    <fieldset className="flex flex-col gap-2 rounded-xl border border-borda p-3">
      <legend className="px-1 font-semibold">
        Unidades desta visita ({marcadas} de {todas.length})
      </legend>
      <p className="text-sm text-texto-suave">
        Desmarque as que não serão limpas nesta visita: elas não vão para a O.S e o técnico não
        precisa preenchê-las. A próxima O.S do local vem com todas de novo.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variante="secundario"
          disabled={desabilitado || marcadas === todas.length}
          onClick={() => aoMudar([])}
        >
          Marcar todas
        </Button>
      </div>
      {grupos.map((g) => (
        <div key={g.tipo} className="flex flex-col gap-1">
          {grupos.length > 1 && <h4 className="font-semibold text-verde-escuro">{g.titulo}</h4>}
          {g.itens.map((p) => {
            const ultima = limpezas.data?.get(p.id)?.data
            const informada = p.limpeza_informada
            const data = informada && (!ultima || informada > ultima) ? informada : ultima
            return (
              <label key={p.id} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-verde"
                  disabled={desabilitado}
                  checked={!foraSet.has(p.id)}
                  onChange={(e) =>
                    aoMudar(e.target.checked ? fora.filter((id) => id !== p.id) : [...fora, p.id])
                  }
                />
                <span>
                  {nomeUnidade(p)}
                  {data ? (
                    <> · última limpeza {formatarData(data)}</>
                  ) : (
                    limpezas.isSuccess && (
                      <span className="text-texto-suave"> · última limpeza sem registro</span>
                    )
                  )}
                </span>
              </label>
            )
          })}
        </div>
      ))}
      {marcadas === 0 && (
        <p className="text-sm font-semibold text-perigo">Deixe pelo menos uma unidade marcada.</p>
      )}
    </fieldset>
  )
}

export function useEscolherUnidadesVisita(osId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (fora: string[]) => {
      const { error } = await supabase.rpc('escolher_unidades_visita', { os: osId, fora })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['os'] }),
  })
}

/** Na tela da O.S (escritório, antes de começar): troca as unidades desta visita. */
export function UnidadesDaVisitaOs({
  os,
  formulario,
}: {
  os: { id: string; modelo_id: string | null; pontos_fora_visita: string[] }
  formulario: string
}) {
  const [fora, setFora] = useState(os.pontos_fora_visita)
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState(false)
  const salvar = useEscolherUnidadesVisita(os.id)
  const pontos = usePontosModelo(os.modelo_id)
  const ativos = new Set((pontos.data ?? []).filter((p) => p.ativo).map((p) => p.id))
  const mudou =
    [...fora]
      .filter((id) => ativos.has(id))
      .sort()
      .join() !==
    [...os.pontos_fora_visita]
      .filter((id) => ativos.has(id))
      .sort()
      .join()
  const nenhuma = [...ativos].every((id) => fora.includes(id))
  const tipos = new Set((GRUPOS[formulario] ?? []).map((g) => g.tipo))
  if ((pontos.data ?? []).filter((p) => p.ativo && tipos.has(p.tipo)).length < 2) return null

  return (
    <Card className="flex flex-col gap-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {sucesso && !mudou && <Aviso tipo="sucesso">Unidades desta visita salvas.</Aviso>}
      <SeletorUnidades
        modeloId={os.modelo_id}
        formulario={formulario}
        fora={fora}
        aoMudar={(f) => {
          setSucesso(false)
          setFora(f)
        }}
        desabilitado={salvar.isPending}
      />
      {mudou && (
        <div>
          <Button
            disabled={salvar.isPending || nenhuma}
            onClick={async () => {
              setErro(null)
              try {
                await salvar.mutateAsync(fora.filter((id) => ativos.has(id)))
                setSucesso(true)
              } catch (e) {
                setErro(mensagemDeErro(e))
              }
            }}
          >
            {salvar.isPending ? 'Salvando…' : 'Salvar unidades desta visita'}
          </Button>
        </div>
      )}
    </Card>
  )
}
