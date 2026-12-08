import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { formatarData } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'

import {
  usePontosModelo,
  useSalvarPontos,
  useUltimasLimpezasModelo,
  type AlvoEscopo,
  type PontoControle,
} from './pragasApi'
import { etiqueta, TIPOS_BEBEDOURO, type TipoBebedouro } from './tipos/bebedouro'

/**
 * Escopo da limpeza de bebedouros (escritório): os bebedouros industriais e os de
 * garrafão do local. Como as coifas, ficam no modelo e valem para as próximas visitas.
 */
export function EscopoBebedouro({ alvo }: { alvo: AlvoEscopo }) {
  const { modeloId, antesDeComecar } = alvo
  const pontos = usePontosModelo(modeloId)
  const salvarPontos = useSalvarPontos(alvo.osId, antesDeComecar || !!alvo.emExecucao)
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)

  async function executar(acao: () => Promise<unknown>, mensagem: string) {
    setErro(null)
    setSucesso(null)
    try {
      await acao()
      setSucesso(mensagem)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-titulo text-lg font-bold text-verde-escuro">
        Escopo da limpeza de bebedouros
      </h2>
      {alvo.osId && !antesDeComecar && (
        <Aviso tipo="info">
          A execução já começou: o que for <strong>adicionado</strong> entra nesta OS (o técnico
          recebe quando tiver sinal). Mudanças no que já está nela valem a partir da próxima visita.
        </Aviso>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {sucesso && <Aviso tipo="sucesso">{sucesso}</Aviso>}
      {pontos.isPending && <Carregando />}

      {(Object.keys(TIPOS_BEBEDOURO) as TipoBebedouro[]).map((tipo) => {
        const todos = (pontos.data ?? []).filter((p) => p.tipo === tipo)
        const ativos = todos.filter((p) => p.ativo)
        return (
          <section key={tipo} className="flex flex-col gap-2 border-t border-borda pt-3">
            <h3 className="font-semibold text-verde-escuro">
              {TIPOS_BEBEDOURO[tipo].titulo} ({ativos.length})
            </h3>
            <ul className="flex flex-col gap-1">
              {ativos.map((b) => (
                <Bebedouro
                  key={b.id}
                  bebedouro={b}
                  ocupado={salvarPontos.isPending}
                  aoAlterar={(dados, mensagem) =>
                    executar(
                      () => salvarPontos.mutateAsync({ alterar: { id: b.id, dados } }),
                      mensagem,
                    )
                  }
                />
              ))}
              {pontos.isSuccess && ativos.length === 0 && (
                <li className="text-texto-suave">Nenhum cadastrado.</li>
              )}
            </ul>
            <NovoBebedouro
              tipo={tipo}
              proximoNumero={Math.max(0, ...todos.map((p) => p.numero)) + 1}
              ocupado={salvarPontos.isPending}
              aoAdicionar={(novo) =>
                executar(
                  () =>
                    salvarPontos.mutateAsync({ novos: [{ ...novo, modelo_id: modeloId, tipo }] }),
                  `${etiqueta(novo.numero)} · ${novo.area} cadastrado.`,
                )
              }
            />
          </section>
        )
      })}
    </Card>
  )
}

function Bebedouro({
  bebedouro,
  ocupado,
  aoAlterar,
}: {
  bebedouro: PontoControle
  ocupado: boolean
  aoAlterar: (
    dados: { ativo?: boolean; codigo_filtro?: string | null; limpeza_informada?: string | null },
    mensagem: string,
  ) => Promise<void>
}) {
  const [filtro, setFiltro] = useState(bebedouro.codigo_filtro ?? '')
  const mudou = filtro.trim() !== (bebedouro.codigo_filtro ?? '')
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1">
        <strong>{etiqueta(bebedouro.numero)}</strong> · {bebedouro.area}
      </span>
      <Input
        className="w-44"
        aria-label={`Código do filtro de ${bebedouro.area}`}
        placeholder="Cód. do filtro"
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
      />
      {mudou && (
        <Button
          variante="secundario"
          disabled={ocupado}
          onClick={() =>
            void aoAlterar(
              { codigo_filtro: filtro.trim() || null },
              `Filtro de ${bebedouro.area} salvo.`,
            )
          }
        >
          Salvar
        </Button>
      )}
      <DataUltimaLimpeza
        ponto={bebedouro}
        ocupado={ocupado}
        aoSalvar={(data, mensagem) => aoAlterar({ limpeza_informada: data }, mensagem)}
      />
      <Button
        variante="fantasma"
        disabled={ocupado}
        onClick={() => void aoAlterar({ ativo: false }, `${bebedouro.area} retirado.`)}
      >
        Retirar
      </Button>
    </li>
  )
}

function NovoBebedouro({
  tipo,
  proximoNumero,
  ocupado,
  aoAdicionar,
}: {
  tipo: TipoBebedouro
  proximoNumero: number
  ocupado: boolean
  aoAdicionar: (novo: {
    numero: number
    area: string
    codigo_filtro: string | null
  }) => Promise<void>
}) {
  const [numero, setNumero] = useState('')
  const [area, setArea] = useState('')
  const [filtro, setFiltro] = useState('')
  const id = `beb-${tipo}`

  return (
    <div className="grid grid-cols-[5rem_1fr] gap-2 rounded-xl bg-fundo-suave p-3 sm:grid-cols-[5rem_1fr_12rem_auto] sm:items-end">
      <Campo rotulo="Etiqueta" htmlFor={`${id}-numero`}>
        <Input
          id={`${id}-numero`}
          inputMode="numeric"
          placeholder={etiqueta(proximoNumero)}
          value={numero}
          onChange={(e) => setNumero(e.target.value.replace(/\D/g, ''))}
        />
      </Campo>
      <Campo rotulo="Setor" htmlFor={`${id}-area`} dica='Ex.: "Montagem".'>
        <Input id={`${id}-area`} value={area} onChange={(e) => setArea(e.target.value)} />
      </Campo>
      <div className="col-span-2 sm:col-span-1">
        <Campo
          rotulo="Cód. do filtro"
          htmlFor={`${id}-filtro`}
          dica={TIPOS_BEBEDOURO[tipo].dicaFiltro}
        >
          <Input id={`${id}-filtro`} value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        </Campo>
      </div>
      <div className="col-span-2 sm:col-span-1">
        <Button
          disabled={!area.trim() || ocupado}
          onClick={() =>
            void aoAdicionar({
              numero: Number(numero) || proximoNumero,
              area: area.trim(),
              codigo_filtro: filtro.trim() || null,
            }).then(() => {
              setNumero('')
              setArea('')
              setFiltro('')
            })
          }
        >
          Adicionar
        </Button>
      </div>
    </div>
  )
}

/**
 * Última limpeza do item: vem sozinha das O.S concluídas (com o número da O.S).
 * O campo é só para limpeza feita fora do sistema; o técnico vê na OS a mais
 * recente entre as duas.
 */
export function DataUltimaLimpeza({
  ponto,
  ocupado,
  aoSalvar,
}: {
  ponto: PontoControle
  ocupado: boolean
  aoSalvar: (data: string | null, mensagem: string) => Promise<unknown>
}) {
  const [data, setData] = useState(ponto.limpeza_informada ?? '')
  const historico = useUltimasLimpezasModelo(ponto.modelo_id).data?.get(ponto.id)
  const informada = ponto.limpeza_informada
  const valeInformada = !!informada && (!historico || informada > historico.data)
  const salvar = () => {
    if (data === (ponto.limpeza_informada ?? '')) return
    void aoSalvar(
      data || null,
      data
        ? `${ponto.area}: última limpeza em ${formatarData(data)}.`
        : `${ponto.area}: data da última limpeza retirada.`,
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-texto-suave">
      <span>
        Última limpeza:{' '}
        {valeInformada ? (
          <strong className="text-texto">{formatarData(informada)} (informada)</strong>
        ) : historico ? (
          <strong className="text-texto">
            {formatarData(historico.data)} ({historico.os_numero})
          </strong>
        ) : (
          'sem registro'
        )}
      </span>
      <label className="flex items-center gap-1">
        Informar outra
        <Input
          type="date"
          className="w-40"
          aria-label={`Informar a data da última limpeza de ${ponto.area}`}
          title="Só para limpeza feita fora do sistema; a das O.S concluídas já entra sozinha."
          disabled={ocupado}
          value={data}
          onChange={(e) => setData(e.target.value)}
          onBlur={salvar}
        />
      </label>
    </div>
  )
}
