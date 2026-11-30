import { CalendarClock, FileText, Plus, Undo2, XCircle } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input, Select } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { formatarData, formatarMes, hojeISO, mesDe, somarMeses } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { PAPEIS_GESTAO } from '@/lib/papeis'
import { cn } from '@/lib/utils'

import { usePerfil } from '../auth/useAuth'
import { equipeComercial, useEquipe } from '../clientes/api'
import { NOME_SITUACAO_PROPOSTA, type SituacaoProposta } from './api'
import {
  textoDias,
  useDesligarProposta,
  useNaoRenovar,
  useVencimentosAvulsos,
  type VencimentoAvulso,
} from './vencimentosApi'

const VER = {
  proximos: 'Vencidos e próximos 30 dias',
  mes: 'Por mês',
  todos: 'Todos',
  nao_renovar: 'Marcados "Não renovar"',
} as const
type Ver = keyof typeof VER

/**
 * Serviços avulsos dos clientes com a data em que vencem (validade do
 * certificado; sem certificado, a data do serviço + a periodicidade). O vendedor
 * faz a proposta de renovação daqui; 30 dias antes ele recebe um aviso.
 */
export function VencimentosAvulsosPage() {
  const perfil = usePerfil()
  const gestao = PAPEIS_GESTAO.includes(perfil.papel)
  const [parametros, setParametros] = useSearchParams()
  const ver = (parametros.get('ver') as Ver) in VER ? (parametros.get('ver') as Ver) : 'proximos'
  const atual = mesDe(hojeISO())
  const mes = parametros.get('mes') || atual
  const vendedor = parametros.get('vendedor') ?? ''
  const vencimentos = useVencimentosAvulsos()

  function mudar(chave: string, valor: string) {
    const p = new URLSearchParams(parametros)
    if (valor) p.set(chave, valor)
    else p.delete(chave)
    setParametros(p, { replace: true })
  }

  // O banco já entrega ao vendedor só os clientes dele; a gestão recebe todos e
  // escolhe no filtro de quem quer ver ("-" = clientes sem vendedor).
  const equipe = useEquipe()
  const vendedores = equipeComercial(equipe.data)
  const todos = (vencimentos.data ?? []).filter(
    (v) => !gestao || !vendedor || (vendedor === '-' ? !v.vendedor_id : v.vendedor_id === vendedor),
  )
  const lista = todos.filter((v) => {
    if (ver === 'nao_renovar') return !v.ativo
    if (!v.ativo) return false
    if (ver === 'proximos') return v.dias <= 30
    if (ver === 'mes') return mesDe(v.vence_em) === mes
    return true
  })
  const semProposta = lista.filter((v) => v.ativo && !v.proposta_id && v.dias <= 30).length

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">Vencimentos</h1>
        <p className="text-sm text-texto-suave">
          Serviços avulsos dos {gestao ? '' : 'seus '}clientes e quando vencem (validade do
          certificado). 30 dias antes chega um aviso para mandar a nova proposta.
        </p>
      </div>

      <Card className="flex flex-wrap items-center gap-2 p-3">
        <Select
          aria-label="Mostrar"
          className="min-h-10 w-auto"
          value={ver}
          onChange={(e) => mudar('ver', e.target.value === 'proximos' ? '' : e.target.value)}
        >
          {Object.entries(VER).map(([k, nome]) => (
            <option key={k} value={k}>
              {nome}
            </option>
          ))}
        </Select>
        {ver === 'mes' && (
          <>
            <Input
              type="month"
              aria-label="Mês"
              className="min-h-10 w-auto"
              value={mes}
              onChange={(e) =>
                e.target.value && mudar('mes', e.target.value === atual ? '' : e.target.value)
              }
            />
            <Button
              variante="fantasma"
              className="min-h-10"
              onClick={() => mudar('mes', mesDe(somarMeses(`${mes}-01`, 1)))}
            >
              Próximo mês
            </Button>
          </>
        )}
        {gestao && (
          <Select
            aria-label="Vendedor"
            className="min-h-10 w-auto sm:ml-auto"
            value={vendedor}
            onChange={(e) => mudar('vendedor', e.target.value)}
          >
            <option value="">Todos os vendedores</option>
            {vendedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
            <option value="-">Clientes sem vendedor</option>
          </Select>
        )}
      </Card>

      {vencimentos.isPending && <Carregando />}
      {vencimentos.isError && <Aviso tipo="erro">{mensagemDeErro(vencimentos.error)}</Aviso>}

      {vencimentos.isSuccess && semProposta > 0 && (
        <Aviso tipo="info">
          {semProposta === 1
            ? '1 serviço vence em até 30 dias (ou já venceu) e ainda está sem proposta.'
            : `${semProposta} serviços vencem em até 30 dias (ou já venceram) e ainda estão sem proposta.`}
        </Aviso>
      )}

      {vencimentos.isSuccess && lista.length === 0 && (
        <Card className="py-10 text-center text-texto-suave">
          {ver === 'mes'
            ? `Nenhum serviço avulso vence em ${formatarMes(`${mes}-01`)}.`
            : ver === 'nao_renovar'
              ? 'Nenhum vencimento marcado "Não renovar".'
              : ver === 'proximos'
                ? 'Nenhum serviço avulso vencido ou vencendo nos próximos 30 dias.'
                : 'Nenhum serviço avulso com vencimento.'}
        </Card>
      )}

      <ul className="flex flex-col gap-3">
        {lista.map((v) => (
          <li key={v.id}>
            <CartaoVencimento v={v} mostrarVendedor={gestao && !vendedor} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function CartaoVencimento({
  v,
  mostrarVendedor,
}: {
  v: VencimentoAvulso
  mostrarVendedor: boolean
}) {
  const naoRenovar = useNaoRenovar()
  const desligar = useDesligarProposta()
  const erro = naoRenovar.error ?? desligar.error

  const cor = !v.ativo
    ? 'cinza'
    : v.proposta_id
      ? 'verde'
      : v.dias < 0
        ? 'perigo'
        : v.dias <= 30
          ? 'alerta'
          : 'cinza'

  const novaProposta = new URLSearchParams({
    cliente: v.cliente_id,
    cliente_nome: v.cliente_nome,
    vencimento: v.id,
  })
  if (v.endereco_id) novaProposta.set('unidade', v.endereco_id)
  if (v.vendedor_id) novaProposta.set('vendedor', v.vendedor_id)

  function marcarNaoRenovar() {
    const motivo = window.prompt(
      `Não renovar ${v.servico.toLowerCase()} de ${v.cliente_nome}? Escreva o motivo (ex.: cliente não quer mais, fechou, trocou de empresa).`,
    )
    if (motivo === null) return
    naoRenovar.mutate({ id: v.id, naoRenovar: true, motivo })
  }

  return (
    <Card
      className={cn(
        'flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between',
        v.ativo && !v.proposta_id && v.dias < 0 && 'border-perigo/40',
        v.ativo && !v.proposta_id && v.dias >= 0 && v.dias <= 30 && 'border-alerta/50',
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <Link to={`/clientes/${v.cliente_id}`} className="font-bold text-verde-escuro underline">
          {v.cliente_nome}
        </Link>
        {v.unidade && <span className="text-sm text-texto-suave">{v.unidade}</span>}
        <span className="font-semibold">{v.servico}</span>
        <span className="text-sm text-texto-suave">
          Último serviço em {formatarData(v.data_ultimo_servico)}
          {v.os_numero && ` (${v.os_numero})`}
          {v.certificado_numero && ` · certificado ${v.certificado_numero}`}
        </span>
        <span className="flex flex-wrap items-center gap-2 text-sm">
          <CalendarClock className="size-4 text-texto-suave" aria-hidden />
          Vence em <strong>{formatarData(v.vence_em)}</strong>
          {v.ativo && <Etiqueta cor={cor}>{textoDias(v.dias)}</Etiqueta>}
        </span>
        {mostrarVendedor && (
          <span className="text-xs text-texto-suave">
            Vendedor: {v.vendedor_nome ?? 'sem vendedor'}
          </span>
        )}
        {v.proposta_id && (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <FileText className="size-4 text-verde" aria-hidden />
            Proposta{' '}
            <Link to={`/propostas/${v.proposta_id}`} className="font-semibold text-verde underline">
              {v.proposta_numero}
            </Link>
            {v.proposta_situacao && (
              <Etiqueta cor="verde">
                {NOME_SITUACAO_PROPOSTA[v.proposta_situacao as SituacaoProposta] ??
                  v.proposta_situacao}
              </Etiqueta>
            )}
          </span>
        )}
        {!v.ativo && (
          <span className="text-sm">
            <strong>Não renovar:</strong> {v.motivo_inativo}
          </span>
        )}
        {erro && <Aviso tipo="erro">{mensagemDeErro(erro)}</Aviso>}
      </div>

      <div className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch">
        {v.ativo && !v.proposta_id && (
          <Link
            to={`/propostas/nova?${novaProposta}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-verde px-4 font-semibold text-white hover:bg-verde-escuro"
          >
            <Plus className="size-5" aria-hidden /> Fazer proposta
          </Link>
        )}
        {v.ativo && v.proposta_id && (
          <Button
            variante="fantasma"
            disabled={desligar.isPending}
            onClick={() => {
              if (
                window.confirm(
                  `Tirar a proposta ${v.proposta_numero} deste vencimento? A proposta continua; só deixa de contar como a renovação.`,
                )
              )
                desligar.mutate(v.id)
            }}
          >
            <Undo2 className="size-4" aria-hidden /> Tirar proposta
          </Button>
        )}
        {v.ativo ? (
          <Button variante="fantasma" disabled={naoRenovar.isPending} onClick={marcarNaoRenovar}>
            <XCircle className="size-4" aria-hidden /> Não renovar
          </Button>
        ) : (
          <Button
            variante="secundario"
            disabled={naoRenovar.isPending}
            onClick={() => naoRenovar.mutate({ id: v.id, naoRenovar: false })}
          >
            <Undo2 className="size-4" aria-hidden /> Voltar a acompanhar
          </Button>
        )}
      </div>
    </Card>
  )
}
