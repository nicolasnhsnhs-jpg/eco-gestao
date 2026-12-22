import { Copy, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Select } from '@/components/ui/Campo'
import { Card } from '@/components/ui/Card'
import { formatarData } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'

import { useOrdensServico } from '../os/api'
import { osDaNota } from './notas'
import { useLigarOsNota, type NotaFiscalCompleta } from './notasApi'

/** De qual O.S é esta nota: o número para mandar ao cliente quando ele pergunta. */
export function OsDaNota({ nota }: { nota: NotaFiscalCompleta }) {
  const ligar = useLigarOsNota()
  const [copiado, setCopiado] = useState('')
  const ligadas = osDaNota(nota)
  const doCliente = useOrdensServico({
    clienteId: nota.cliente_id,
    treinamento: false,
    recentesPrimeiro: true,
  })
  const opcoes = (doCliente.data ?? []).filter(
    (o) =>
      (o.status === 'concluida' || o.status === 'conferida') && !ligadas.some((l) => l.id === o.id),
  )

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">Ordem de serviço desta nota</h2>
      {ligadas.length === 0 && (
        <p className="text-sm text-texto-suave">
          Nenhuma O.S ligada. A nota emitida a partir da O.S vem ligada sozinha; nas outras, escolha
          abaixo.
        </p>
      )}
      <ul className="flex flex-col gap-1">
        {ligadas.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-2">
            <Link to={`/os/${o.id}`} className="text-lg font-bold text-verde underline">
              {o.numero}
            </Link>
            <span className="text-sm text-texto-suave">
              {[formatarData(o.data_agendada), o.tipo?.nome].filter(Boolean).join(' · ')}
            </span>
            <BotaoIcone
              rotulo={`Copiar o número ${o.numero}`}
              onClick={() => {
                void navigator.clipboard.writeText(o.numero).then(() => setCopiado(o.id))
              }}
            >
              <Copy className="size-4" />
            </BotaoIcone>
            <BotaoIcone
              rotulo={`Tirar a ${o.numero} desta nota`}
              onClick={() => ligar.mutate({ notaId: nota.id, osId: o.id, tirar: true })}
            >
              <X className="size-4 text-perigo" />
            </BotaoIcone>
            {copiado === o.id && (
              <span role="status" className="text-sm font-semibold text-verde">
                Copiado
              </span>
            )}
          </li>
        ))}
      </ul>
      {opcoes.length > 0 && (
        <Select
          aria-label="Ligar uma O.S a esta nota"
          value=""
          disabled={ligar.isPending}
          onChange={(e) => ligar.mutate({ notaId: nota.id, osId: e.target.value })}
        >
          <option value="">{ligadas.length ? 'Ligar mais uma O.S…' : 'Escolher a O.S…'}</option>
          {opcoes.map((o) => (
            <option key={o.id} value={o.id}>
              {o.numero} · {formatarData(o.data_agendada)} · {o.tipo?.nome}
            </option>
          ))}
        </Select>
      )}
      {ligar.isError && <Aviso tipo="erro">{mensagemDeErro(ligar.error)}</Aviso>}
      {doCliente.isError && <Aviso tipo="erro">{mensagemDeErro(doCliente.error)}</Aviso>}
    </Card>
  )
}
