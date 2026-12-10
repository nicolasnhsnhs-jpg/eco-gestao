import { Check, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input } from '@/components/ui/Campo'
import { Modal } from '@/components/ui/Modal'
import { somarDias } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'

import {
  horaCurta,
  useCriarContratoDaProposta,
  useResponderProposta,
  type PropostaCompleta,
} from './api'
import { dadosDoContrato } from './contratoDaProposta'
import { propostaGravadaParaBase } from './pdf/usoPdf'
import { etapasDaProposta, problemaNasEtapas } from './etapas'

type Etapa = { data: string; hora: string }

/**
 * Aprovar a proposta (ou mudar a data depois): o dia e o horário de execução são
 * opcionais — o vendedor preenche se já combinou com o cliente. Serviço feito em
 * vários dias (ex.: limpeza de reservatório em 3 dias): marca "mais de uma etapa"
 * e põe o dia de cada uma; cada etapa vira uma O.S.
 *
 * Proposta de contrato ou aditivo: pede a data da 1ª visita e, ao aprovar, o
 * contrato vai sozinho para a ficha do cliente (ou o aditivo soma no contrato).
 */
export function JanelaExecucao({
  p,
  modo,
  aoFechar,
}: {
  p: PropostaCompleta
  modo: 'aprovar' | 'alterar' | null
  aoFechar: () => void
}) {
  const responder = useResponderProposta(p.id!)
  const criarContrato = useCriarContratoDaProposta(p.id!)
  const contrato = dadosDoContrato(propostaGravadaParaBase(p))
  const [etapas, setEtapas] = useState<Etapa[]>([{ data: '', hora: '' }])
  const [varias, setVarias] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aberta, setAberta] = useState<typeof modo>(null)

  // Ao abrir, começa com o que já está gravado.
  if (modo !== aberta) {
    setAberta(modo)
    const gravadas = etapasDaProposta(p).map((e) => ({ data: e.data, hora: horaCurta(e.hora) }))
    setEtapas(gravadas.length ? gravadas : [{ data: '', hora: '' }])
    setVarias(gravadas.length > 1)
    setErro(null)
  }

  const primeira = etapas[0]
  const lista = varias ? etapas : [primeira]

  function mudar(i: number, campo: keyof Etapa, valor: string) {
    setEtapas((atual) => atual.map((e, j) => (j === i ? { ...e, [campo]: valor } : e)))
  }

  function adicionar() {
    setEtapas((atual) => {
      const ultima = atual[atual.length - 1]
      // A nova etapa já vem no dia seguinte, no mesmo horário.
      return [...atual, { data: ultima.data ? somarDias(ultima.data, 1) : '', hora: ultima.hora }]
    })
  }

  function marcarVarias(sim: boolean) {
    setVarias(sim)
    if (sim && etapas.length < 2) adicionar()
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    if (varias) {
      const problema = problemaNasEtapas(lista)
      if (problema) return setErro(problema)
    }
    try {
      await responder.mutateAsync({
        ...(modo === 'aprovar' ? { status: 'aprovada' as const, motivo_recusa: null } : {}),
        execucao_data: primeira.data || null,
        execucao_hora: primeira.data && primeira.hora ? primeira.hora : null,
        etapas:
          varias && primeira.data
            ? lista.slice(1).map((x) => ({ data: x.data, hora: x.hora || null }))
            : [],
      })
      if (modo === 'aprovar' && contrato && contrato.valorMensal > 0) {
        try {
          await criarContrato.mutateAsync({
            valorMensal: contrato.valorMensal,
            inicio: primeira.data || null,
            meses: contrato.meses,
            aditivo: contrato.tipo === 'aditivo',
            descricao: contrato.descricao,
          })
        } catch (e) {
          return setErro(
            `A proposta foi aprovada, mas o contrato não foi lançado na ficha do cliente: ${mensagemDeErro(e)} Tente de novo ou crie o contrato pela proposta.`,
          )
        }
      }
      aoFechar()
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <Modal
      aberto={modo !== null}
      aoFechar={aoFechar}
      titulo={modo === 'aprovar' ? `Aprovar proposta ${p.numero}` : 'Data de execução'}
    >
      <form onSubmit={salvar} className="flex flex-col gap-4">
        {contrato ? (
          <>
            <p className="text-sm text-texto-suave">
              Quando vai ser a primeira visita? Preencha para o ADM ver a proposta na consulta por
              dia e emitir a OS. Se ainda não sabe, deixe em branco e preencha depois.
            </p>
            {modo === 'aprovar' && (
              <Aviso>
                {contrato.valorMensal <= 0
                  ? 'Nenhum serviço desta proposta é cobrado por mês: nada vai para o contrato do cliente.'
                  : contrato.tipo === 'contrato'
                    ? `Ao aprovar, o contrato vai para a ficha do cliente (aba Contratos): ${formatarReais(contrato.valorMensal)} por mês, ${contrato.meses} ${contrato.meses === 1 ? 'mês' : 'meses'}, começando no mês da 1ª visita.`
                    : `Aditivo: ao aprovar, ${formatarReais(contrato.valorMensal)} por mês somam no contrato ativo do cliente (aba Contratos). Se ele não tiver contrato ativo, um contrato novo é criado.`}
              </Aviso>
            )}
          </>
        ) : (
          <p className="text-sm text-texto-suave">
            Já está combinado quando o serviço vai ser feito? Preencha para o ADM ver a proposta na
            consulta por dia e emitir a OS. Se ainda não sabe, deixe em branco e preencha depois.
          </p>
        )}

        {!contrato && (
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-verde"
              checked={varias}
              onChange={(e) => marcarVarias(e.target.checked)}
            />
            <span>
              <span className="font-semibold">Mais de uma etapa</span>
              <span className="block text-sm text-texto-suave">
                O serviço é feito em mais de um dia. Cada etapa vira uma O.S.
              </span>
            </span>
          </label>
        )}

        <ol className="flex flex-col gap-3">
          {lista.map((etapa, i) => (
            <li key={i} className={varias ? 'rounded-xl border border-borda p-3' : undefined}>
              {varias && (
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold">Etapa {i + 1}</span>
                  {i > 0 && (
                    <button
                      type="button"
                      onClick={() => setEtapas((atual) => atual.filter((_, j) => j !== i))}
                      aria-label={`Tirar a etapa ${i + 1}`}
                      className="grid size-9 place-items-center rounded-lg text-perigo hover:bg-red-50"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Campo
                  rotulo={contrato ? 'Data da 1ª visita' : 'Dia da execução'}
                  htmlFor={`execucao-data-${i}`}
                >
                  <Input
                    id={`execucao-data-${i}`}
                    type="date"
                    value={etapa.data}
                    onChange={(e) => mudar(i, 'data', e.target.value)}
                    {...(i === 0 ? { 'data-autofocus': true } : {})}
                  />
                </Campo>
                <Campo
                  rotulo="Horário"
                  htmlFor={`execucao-hora-${i}`}
                  dica={etapa.data ? 'Opcional' : undefined}
                >
                  <Input
                    id={`execucao-hora-${i}`}
                    type="time"
                    value={etapa.hora}
                    onChange={(e) => mudar(i, 'hora', e.target.value)}
                    disabled={!etapa.data}
                  />
                </Campo>
              </div>
            </li>
          ))}
        </ol>

        {varias && (
          <Button type="button" variante="secundario" onClick={adicionar} className="self-start">
            <Plus className="size-4" aria-hidden /> Adicionar etapa
          </Button>
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        <div className="flex flex-wrap justify-end gap-2">
          {modo === 'alterar' && p.execucao_data && (
            <Button
              type="button"
              variante="fantasma"
              onClick={() => {
                setEtapas([{ data: '', hora: '' }])
                setVarias(false)
              }}
            >
              Limpar
            </Button>
          )}
          <Button type="submit" disabled={responder.isPending || criarContrato.isPending}>
            <Check className="size-4" aria-hidden />
            {responder.isPending || criarContrato.isPending
              ? 'Salvando…'
              : modo === 'aprovar'
                ? primeira.data
                  ? varias
                    ? `Aprovar com ${lista.length} etapas`
                    : contrato
                      ? 'Aprovar com a 1ª visita'
                      : 'Aprovar com esta data'
                  : 'Aprovar sem data'
                : 'Salvar'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
