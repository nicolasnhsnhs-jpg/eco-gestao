import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import type { Json } from '@/lib/database.types'
import { mensagemDeErro } from '@/lib/erros'
import { supabase } from '@/lib/supabase'

import { DataUltimaLimpeza } from './EscopoBebedouro'
import { usePontosModelo, useSalvarEscopo, useSalvarPontos, type AlvoEscopo } from './pragasApi'
import { MATERIAIS, PRODUTO_PADRAO, type EscopoCoifa as Escopo } from './tipos/coifa'

/**
 * Escopo da limpeza de coifa (escritório): as coifas do local e o produto padrão.
 * Como os porta-iscas, as coifas ficam no modelo e valem para as próximas visitas.
 * Na entrega de telas é o mesmo cadastro, só com localização, quantidade e telas.
 */
export function EscopoCoifa({
  alvo,
  entregaTelas = false,
}: {
  alvo: AlvoEscopo
  entregaTelas?: boolean
}) {
  const { modeloId, antesDeComecar } = alvo
  const pontos = usePontosModelo(modeloId)
  const queryClient = useQueryClient()
  const salvarPontos = useSalvarPontos(alvo.osId, antesDeComecar || !!alvo.emExecucao)
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const coifas = pontos.data?.filter((p) => p.tipo === 'coifa' && p.ativo) ?? []

  async function executar(acao: () => Promise<unknown>, mensagem: string) {
    setErro(null)
    setSucesso(null)
    try {
      await acao()
      setSucesso(mensagem)
      return true
    } catch (e) {
      setErro(mensagemDeErro(e))
      return false
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-titulo text-lg font-bold text-verde-escuro">
        {entregaTelas ? 'Escopo da entrega de telas' : 'Escopo da limpeza de coifa'}
      </h2>
      {alvo.osId && !antesDeComecar && (
        <Aviso tipo="info">
          A execução já começou: o que for <strong>adicionado</strong> entra nesta OS (o técnico
          recebe quando tiver sinal). Errou a localização, o material, a quantidade ou as telas? Use{' '}
          <strong>Editar</strong>: corrige esta OS e as próximas visitas.
        </Aviso>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {sucesso && <Aviso tipo="sucesso">{sucesso}</Aviso>}

      {!entregaTelas && <Produto alvo={alvo} aoSalvar={executar} />}

      <section
        className={
          entregaTelas ? 'flex flex-col gap-2' : 'flex flex-col gap-2 border-t border-borda pt-3'
        }
      >
        <h3 className="font-semibold text-verde-escuro">Coifas ({coifas.length})</h3>
        {pontos.isPending && <Carregando />}
        <ul className="flex flex-col gap-1">
          {coifas.map((c) =>
            editando === c.id ? (
              <li key={c.id}>
                <EditarCoifa
                  coifa={c}
                  comMaterial={!entregaTelas}
                  ocupado={salvarPontos.isPending}
                  aoCancelar={() => setEditando(null)}
                  aoSalvar={(dados) =>
                    executar(async () => {
                      await salvarPontos.mutateAsync({ alterar: { id: c.id, dados } })
                      // OS já começada ou concluída não é recopiada do cadastro: corrige ela também.
                      if (alvo.osId && !antesDeComecar) {
                        const { error } = await supabase.rpc('os_corrigir_ponto', {
                          os: alvo.osId,
                          ponto: c.id,
                          area: dados.area,
                          quantidade: dados.quantidade,
                          capacidade_litros: null as unknown as number,
                          material: dados.material ?? undefined,
                          quantidade_telas: dados.quantidade_telas,
                        })
                        if (error) throw error
                        await queryClient.invalidateQueries({ queryKey: ['os'] })
                      }
                    }, `${dados.area}: corrigida.`).then((ok) => {
                      if (ok) setEditando(null)
                    })
                  }
                />
              </li>
            ) : (
              <li key={c.id} className="flex flex-wrap items-center gap-2">
                <span className="min-w-56 flex-1">
                  {c.quantidade ?? 1}× <strong>{c.area}</strong> ·{' '}
                  {c.material && <>{MATERIAIS[c.material as keyof typeof MATERIAIS]} · </>}
                  {c.quantidade_telas ?? 0} tela(s)
                </span>
                {!entregaTelas && (
                  <DataUltimaLimpeza
                    ponto={c}
                    ocupado={salvarPontos.isPending}
                    aoSalvar={(data, mensagem) =>
                      executar(
                        () =>
                          salvarPontos.mutateAsync({
                            alterar: { id: c.id, dados: { limpeza_informada: data } },
                          }),
                        mensagem,
                      )
                    }
                  />
                )}
                <Button
                  variante="secundario"
                  disabled={salvarPontos.isPending}
                  onClick={() => {
                    setSucesso(null)
                    setEditando(c.id)
                  }}
                >
                  Editar
                </Button>
                <Button
                  variante="fantasma"
                  disabled={salvarPontos.isPending}
                  onClick={() =>
                    void executar(
                      () =>
                        salvarPontos.mutateAsync({
                          alterar: { id: c.id, dados: { ativo: false } },
                        }),
                      `${c.area} retirada.`,
                    )
                  }
                >
                  Retirar
                </Button>
              </li>
            ),
          )}
          {pontos.isSuccess && coifas.length === 0 && (
            <li className="text-texto-suave">Nenhuma coifa cadastrada.</li>
          )}
        </ul>
        <NovaCoifa
          proximoNumero={
            Math.max(
              0,
              ...(pontos.data ?? []).filter((p) => p.tipo === 'coifa').map((p) => p.numero),
            ) + 1
          }
          ocupado={salvarPontos.isPending}
          comMaterial={!entregaTelas}
          aoAdicionar={(nova) =>
            executar(
              () =>
                salvarPontos.mutateAsync({
                  novos: [{ ...nova, modelo_id: modeloId, tipo: 'coifa' }],
                }),
              `${nova.area} cadastrada.`,
            )
          }
        />
      </section>
    </Card>
  )
}

function Produto({
  alvo,
  aoSalvar,
}: {
  alvo: AlvoEscopo
  aoSalvar: (acao: () => Promise<unknown>, mensagem: string) => Promise<unknown>
}) {
  const salvarEscopo = useSalvarEscopo(alvo.osId, alvo.modeloId)
  const [produto, setProduto] = useState(((alvo.escopo ?? {}) as Escopo).produto ?? PRODUTO_PADRAO)

  async function salvar() {
    const escopo = { ...((alvo.escopo ?? {}) as Escopo), produto: produto.trim() } as Json
    await salvarEscopo.mutateAsync(escopo)
  }

  return (
    <div className="flex flex-col gap-2">
      <Campo rotulo="Produto padrão" htmlFor="coifa-produto">
        <Textarea
          id="coifa-produto"
          rows={2}
          value={produto}
          onChange={(e) => setProduto(e.target.value)}
        />
      </Campo>
      <Button
        variante="secundario"
        onClick={() => void aoSalvar(salvar, 'Produto salvo neste local.')}
      >
        Salvar produto
      </Button>
    </div>
  )
}

/** Corrige uma coifa já lançada: localização, material, quantidade e telas. */
function EditarCoifa({
  coifa: c,
  comMaterial,
  ocupado,
  aoSalvar,
  aoCancelar,
}: {
  coifa: {
    id: string
    area: string
    material: string | null
    quantidade: number | null
    quantidade_telas: number | null
  }
  comMaterial: boolean
  ocupado: boolean
  aoSalvar: (dados: {
    area: string
    material: string | null
    quantidade: number
    quantidade_telas: number
  }) => void
  aoCancelar: () => void
}) {
  const [area, setArea] = useState(c.area)
  const [material, setMaterial] = useState(c.material ?? 'inox')
  const [quantidade, setQuantidade] = useState(String(c.quantidade ?? 1))
  const [telas, setTelas] = useState(String(c.quantidade_telas ?? 0))
  const id = (campo: string) => `coifa-${campo}-${c.id}`

  return (
    <div className="grid grid-cols-2 gap-2 rounded-xl border-2 border-verde/40 bg-white p-3 sm:grid-cols-[8rem_6rem_6rem_1fr] sm:items-end">
      <div className="col-span-2 sm:col-span-4">
        <Campo rotulo="Localização da coifa" htmlFor={id('area')}>
          <Textarea
            id={id('area')}
            rows={2}
            maxLength={300}
            value={area}
            onChange={(e) => setArea(e.target.value.replace(/\n/g, ' '))}
          />
        </Campo>
      </div>
      {comMaterial && (
        <Campo rotulo="Material" htmlFor={id('material')}>
          <Select
            id={id('material')}
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
          >
            {Object.entries(MATERIAIS).map(([codigo, nome]) => (
              <option key={codigo} value={codigo}>
                {nome}
              </option>
            ))}
          </Select>
        </Campo>
      )}
      <Campo rotulo="Qtde" htmlFor={id('qtde')}>
        <Input
          id={id('qtde')}
          inputMode="numeric"
          value={quantidade}
          onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, ''))}
        />
      </Campo>
      <Campo rotulo="Telas" htmlFor={id('telas')}>
        <Input
          id={id('telas')}
          inputMode="numeric"
          value={telas}
          onChange={(e) => setTelas(e.target.value.replace(/\D/g, ''))}
        />
      </Campo>
      <div className="col-span-2 flex gap-2 sm:col-span-1">
        <Button
          disabled={!area.trim() || ocupado}
          onClick={() =>
            aoSalvar({
              area: area.trim(),
              material: comMaterial ? material : c.material,
              quantidade: Math.max(1, Number(quantidade) || 1),
              quantidade_telas: Number(telas) || 0,
            })
          }
        >
          Salvar
        </Button>
        <Button variante="fantasma" disabled={ocupado} onClick={aoCancelar}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

function NovaCoifa({
  proximoNumero,
  ocupado,
  comMaterial,
  aoAdicionar,
}: {
  proximoNumero: number
  ocupado: boolean
  comMaterial: boolean
  aoAdicionar: (nova: {
    numero: number
    area: string
    material: string | null
    quantidade: number
    quantidade_telas: number
  }) => Promise<unknown>
}) {
  const [area, setArea] = useState('')
  const [material, setMaterial] = useState('inox')
  const [quantidade, setQuantidade] = useState('1')
  const [telas, setTelas] = useState('0')

  return (
    <div
      className={
        comMaterial
          ? 'grid grid-cols-2 gap-2 rounded-xl bg-fundo-suave p-3 sm:grid-cols-[1fr_8rem_6rem_6rem_auto] sm:items-end'
          : 'grid grid-cols-2 gap-2 rounded-xl bg-fundo-suave p-3 sm:grid-cols-[1fr_6rem_6rem_auto] sm:items-end'
      }
    >
      <div className="col-span-2 sm:col-span-1">
        <Campo rotulo="Localização da coifa" htmlFor="coifa-area" dica='Ex.: "Coifa do fogão".'>
          <Input
            id="coifa-area"
            maxLength={300}
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </Campo>
      </div>
      {comMaterial && (
        <Campo rotulo="Material" htmlFor="coifa-material">
          <Select
            id="coifa-material"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
          >
            {Object.entries(MATERIAIS).map(([codigo, nome]) => (
              <option key={codigo} value={codigo}>
                {nome}
              </option>
            ))}
          </Select>
        </Campo>
      )}
      <Campo rotulo="Qtde" htmlFor="coifa-quantidade">
        <Input
          id="coifa-quantidade"
          inputMode="numeric"
          value={quantidade}
          onChange={(e) => setQuantidade(e.target.value.replace(/\D/g, ''))}
        />
      </Campo>
      <Campo rotulo="Telas" htmlFor="coifa-telas">
        <Input
          id="coifa-telas"
          inputMode="numeric"
          value={telas}
          onChange={(e) => setTelas(e.target.value.replace(/\D/g, ''))}
        />
      </Campo>
      <Button
        disabled={!area.trim() || ocupado}
        onClick={() =>
          void aoAdicionar({
            numero: proximoNumero,
            area: area.trim(),
            material: comMaterial ? material : null,
            quantidade: Math.max(1, Number(quantidade) || 1),
            quantidade_telas: Number(telas) || 0,
          }).then(() => setArea(''))
        }
      >
        Adicionar
      </Button>
    </div>
  )
}
