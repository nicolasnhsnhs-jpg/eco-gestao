import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { usePerfil } from '@/features/auth/useAuth'
import { formatarData, formatarMes } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { mensagemDeErro } from '@/lib/erros'

import { useMinhasComissoes, useVendasAConferir } from './comissoesApi'

/**
 * Comissões do vendedor logado, mês a mês (serviço: mês do agendamento; contrato:
 * mês da mensalidade). O banco só devolve as comissões do próprio vendedor.
 * Vendas avulsas com a OS cancelada aparecem no mês com um "Conferir" amarelo.
 */
export function MinhasComissoesPage() {
  const perfil = usePerfil()
  const comissoes = useMinhasComissoes()
  const conferir = useVendasAConferir()
  const lista = comissoes.data ?? []
  const listaConferir = (conferir.data ?? []).filter((v) => v.vendedor_id === perfil.id)

  const meses = [
    ...new Set([...lista.map((c) => c.competencia), ...listaConferir.map((v) => v.competencia)]),
  ].sort((a, b) => b.localeCompare(a))

  return (
    <>
      <PageHeader
        titulo="Minhas comissões"
        descricao="Cada serviço que você vendeu gera comissão no mês em que foi agendado (contratos: no mês de cada mensalidade), mesmo que o cliente ainda não tenha pago. O pagamento é feito no mês seguinte."
      />
      {comissoes.isPending && <Carregando />}
      {comissoes.isError && <Aviso tipo="erro">{mensagemDeErro(comissoes.error)}</Aviso>}
      {conferir.isError && <Aviso tipo="erro">{mensagemDeErro(conferir.error)}</Aviso>}
      {comissoes.isSuccess && meses.length === 0 && (
        <Card className="py-10 text-center text-texto-suave">
          Nenhuma comissão ainda. Ela aparece quando um serviço ou contrato seu vira conta a
          receber.
        </Card>
      )}

      <div className="flex flex-col gap-4">
        {meses.map((mes) => {
          const itens = lista.filter((c) => c.competencia === mes)
          const aConferir = listaConferir.filter((v) => v.competencia === mes)
          const total = itens.reduce((s, c) => s + Number(c.valor), 0)
          const pago = itens.length > 0 && itens.every((c) => c.status === 'paga')
          return (
            <Card key={mes}>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">{formatarMes(mes)}</h2>
                <span className="flex items-center gap-2">
                  <strong className="text-lg">{formatarReais(total)}</strong>
                  {itens.length > 0 && (
                    <Etiqueta cor={pago ? 'verde' : 'alerta'}>
                      {pago ? 'Paga' : 'A receber'}
                    </Etiqueta>
                  )}
                  {aConferir.length > 0 && <Etiqueta cor="amarelo">Conferir</Etiqueta>}
                </span>
              </div>
              <ul className="divide-y divide-borda text-sm">
                {itens.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {c.descricao}
                      {c.cliente && (
                        <span className="text-texto-suave">
                          {' '}
                          · {c.cliente.nome_fantasia || c.cliente.nome}
                        </span>
                      )}
                    </span>
                    <span className="text-texto-suave">
                      {Number(c.percentual).toLocaleString('pt-BR')}% de {formatarReais(c.base)} ={' '}
                      <strong className="text-texto">{formatarReais(c.valor)}</strong>
                    </span>
                  </li>
                ))}
                {aConferir.map((v) => (
                  <LinhaConferir key={v.os_id} venda={v} />
                ))}
              </ul>
            </Card>
          )
        })}
      </div>
    </>
  )
}

export function LinhaConferir({
  venda: v,
  comVendedor = false,
}: {
  venda: {
    os_numero: string
    data_agendada: string
    vendedor_nome: string
    cliente_nome: string
    tipo_servico: string | null
    proposta_numero: string | null
    valor_proposta: number | null
    motivo: string
  }
  comVendedor?: boolean
}) {
  return (
    <li className="flex flex-col gap-1 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {comVendedor && <strong>{v.vendedor_nome} · </strong>}
          {v.os_numero}
          {v.tipo_servico && ` · ${v.tipo_servico}`}
          <span className="text-texto-suave"> · {v.cliente_nome}</span>
        </span>
        <span className="flex items-center gap-2 text-texto-suave">
          {v.proposta_numero && `Proposta ${v.proposta_numero}`}
          {v.valor_proposta != null && ` · ${formatarReais(v.valor_proposta)}`}
          <Etiqueta cor="amarelo">Conferir</Etiqueta>
        </span>
      </div>
      <p className="rounded-lg bg-yellow-50 px-2 py-1 text-yellow-950">
        Agendada para {formatarData(v.data_agendada)}. {v.motivo}
      </p>
    </li>
  )
}
