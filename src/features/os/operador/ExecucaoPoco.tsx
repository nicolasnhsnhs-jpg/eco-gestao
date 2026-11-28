import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Campo, Input, Textarea } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import type { Json } from '@/lib/database.types'
import { mensagemDeErro } from '@/lib/erros'

import type { CamposExecucao, OsCompleta } from '../api'
import { useAnotarPontos, usePontosOs, type PontoOs } from '../pragasApi'
import {
  BOMBA,
  REFERENCIA_CLORO,
  avisoCloro,
  medicaoDe,
  type BombaDosadora,
  type MedicaoPoco,
} from '../tipos/poco'
import { Etapa, Pergunta } from './ExecucaoBebedouro'
import { BotoesCodigo } from './ExecucaoPragas'

type Props = {
  os: OsCompleta
  campos: CamposExecucao
  alterar: (novos: CamposExecucao) => void
  aberta: boolean
  primeira: number
}

const SIM_NAO = { sim: 'Sim', nao: 'Não' }
const deSimNao = (v: 'sim' | 'nao' | null) => (v === null ? undefined : v === 'sim')
const paraSimNao = (b: boolean | undefined) => (b == null ? null : b ? 'sim' : 'nao')

/** "0,8" ou "0.8" → 0.8; vazio ou inválido → undefined. */
function lerNumero(texto: string): number | undefined {
  const t = texto.trim().replace(',', '.')
  if (!t) return undefined
  const n = Number(t)
  return Number.isFinite(n) && n >= 0 ? n : undefined
}
const mostrarNumero = (n: number | undefined) => (n == null ? '' : String(n).replace('.', ','))

/** Etapas do monitoramento de poço (cloração) na tela do operador. */
export function ExecucaoPoco({ os, campos, alterar, aberta, primeira }: Props) {
  const pontos = usePontosOs(os.id)
  const anotar = useAnotarPontos(os.id)
  const lista = (pontos.data ?? [])
    .filter((p) => p.tipo === 'ponto_coleta')
    .sort((a, b) => a.numero - b.numero)

  return (
    <>
      <Etapa numero={primeira} titulo="Controle da cloração">
        <p className="text-sm text-texto-suave">{REFERENCIA_CLORO}</p>
        {pontos.isPending && <Carregando />}
        {pontos.isError && <Aviso tipo="erro">{mensagemDeErro(pontos.error)}</Aviso>}
        {anotar.isError && <Aviso tipo="erro">{mensagemDeErro(anotar.error)}</Aviso>}
        {lista.map((p) => (
          <Poco
            key={p.id}
            ponto={p}
            aberta={aberta}
            anotar={(campos) => anotar.mutate({ ids: [p.id], campos })}
          />
        ))}
        {pontos.isSuccess && lista.length === 0 && (
          <Aviso tipo="info">
            Nenhum poço cadastrado nesta OS. Peça ao escritório para cadastrar o poço na O.S salva.
          </Aviso>
        )}
      </Etapa>

      <Etapa numero={primeira + 1} titulo="Observações">
        <Campo rotulo="Observações" htmlFor="ex-observacoes">
          <Textarea
            id="ex-observacoes"
            rows={3}
            disabled={!aberta}
            value={(campos.observacoes as string | null) ?? ''}
            onChange={(e) => alterar({ observacoes: e.target.value })}
          />
        </Campo>
      </Etapa>
    </>
  )
}

function Poco({
  ponto,
  aberta,
  anotar,
}: {
  ponto: PontoOs
  aberta: boolean
  anotar: (campos: { medicao_poco?: Json; observacao?: string | null }) => void
}) {
  const m = medicaoDe(ponto.medicao_poco)
  const mudar = (parcial: MedicaoPoco) =>
    anotar({ medicao_poco: JSON.parse(JSON.stringify({ ...m, ...parcial })) as Json })
  const [injecao, setInjecao] = useState(mostrarNumero(m.injecao_pct))
  const [cloro, setCloro] = useState(mostrarNumero(m.cloro_livre))
  const [reposta, setReposta] = useState(mostrarNumero(m.quantidade_reposta))
  const [obs, setObs] = useState(ponto.observacao ?? '')
  const aviso = avisoCloro(lerNumero(cloro))
  const id = ponto.id

  const numeroCampo = (
    rotulo: string,
    chave: 'injecao_pct' | 'cloro_livre' | 'quantidade_reposta',
    valor: string,
    setValor: (v: string) => void,
    sufixo: string,
  ) => (
    <Campo rotulo={rotulo} htmlFor={`${chave}-${id}`}>
      <div className="flex items-center gap-2">
        <Input
          id={`${chave}-${id}`}
          inputMode="decimal"
          className="w-32"
          disabled={!aberta}
          value={valor}
          onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ''))}
          onBlur={() => {
            const n = lerNumero(valor)
            if (n !== m[chave]) mudar({ [chave]: n })
          }}
        />
        <span className="text-texto-suave">{sufixo}</span>
      </div>
    </Campo>
  )

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borda p-3">
      <p className="font-semibold">
        {String(ponto.numero).padStart(2, '0')} · {ponto.area}
      </p>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <Pergunta texto="Consumo humano?">
          <BotoesCodigo
            opcoes={SIM_NAO}
            valor={paraSimNao(m.consumo_humano)}
            desabilitado={!aberta}
            aoMudar={(v) => mudar({ consumo_humano: deSimNao(v) })}
          />
        </Pergunta>
        <Pergunta texto="Utilização em processos?">
          <BotoesCodigo
            opcoes={SIM_NAO}
            valor={paraSimNao(m.processos)}
            desabilitado={!aberta}
            aoMudar={(v) => mudar({ processos: deSimNao(v) })}
          />
        </Pergunta>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {numeroCampo('% de injeção de hipoclorito *', 'injecao_pct', injecao, setInjecao, '%')}
        {numeroCampo('Cloro livre *', 'cloro_livre', cloro, setCloro, 'mg/L')}
      </div>
      {aviso && <Aviso tipo="erro">{aviso}</Aviso>}
      <Pergunta texto="Bomba dosadora *">
        <BotoesCodigo<BombaDosadora>
          opcoes={BOMBA}
          valor={m.bomba ?? null}
          desabilitado={!aberta}
          aoMudar={(v) => mudar({ bomba: v ?? undefined })}
        />
      </Pergunta>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <Pergunta texto="Vazamentos aparentes? *">
          <BotoesCodigo
            opcoes={SIM_NAO}
            valor={paraSimNao(m.vazamentos)}
            desabilitado={!aberta}
            aoMudar={(v) => mudar({ vazamentos: deSimNao(v) })}
          />
        </Pergunta>
        <Pergunta texto="Repôs hipoclorito? *">
          <BotoesCodigo
            opcoes={SIM_NAO}
            valor={paraSimNao(m.reposicao)}
            desabilitado={!aberta}
            aoMudar={(v) => {
              const repos = deSimNao(v)
              if (!repos) setReposta('')
              mudar({
                reposicao: repos,
                quantidade_reposta: repos ? m.quantidade_reposta : undefined,
              })
            }}
          />
        </Pergunta>
        {m.reposicao &&
          numeroCampo('Quantidade reposta *', 'quantidade_reposta', reposta, setReposta, 'litros')}
      </div>
      <Input
        aria-label={`Observação de ${ponto.area}`}
        placeholder="Obs. do poço (opcional)"
        disabled={!aberta}
        value={obs}
        onChange={(e) => setObs(e.target.value)}
        onBlur={() => {
          if (obs.trim() !== (ponto.observacao ?? '')) anotar({ observacao: obs.trim() || null })
        }}
      />
    </div>
  )
}
