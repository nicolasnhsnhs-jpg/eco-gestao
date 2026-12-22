import { Trash2 } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Button } from '@/components/ui/Button'
import { Campo, Input } from '@/components/ui/Campo'
import { formatarData, hojeISO } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'

import { useApagarFeito, useFeitos, useRegistrarFeito } from './api'
import { contarItens, type Linha } from './regras'

/** Serviço feito sem O.S no sistema (ou para acertar a data), e o histórico da linha. */
export function FormFeito({ linha, aoTerminar }: { linha: Linha; aoTerminar: () => void }) {
  const registrar = useRegistrarFeito()
  const apagar = useApagarFeito()
  const feitos = useFeitos(linha.id)
  const pontos = (linha.grupos ?? []).flatMap((g) => g.pontos).sort((a, b) => a.numero - b.numero)
  const [data, setData] = useState(hojeISO())
  const [operadores, setOperadores] = useState('')
  const [observacao, setObservacao] = useState('')
  const [marcados, setMarcados] = useState(() => new Set(pontos.map((p) => p.id)))
  const invalido = !data || data > hojeISO() || (pontos.length > 0 && !marcados.size)

  return (
    <div className="flex flex-col gap-4">
      <p className="font-semibold">{linha.nome}</p>
      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="Data" htmlFor="feito-data">
          <Input
            id="feito-data"
            type="date"
            max={hojeISO()}
            value={data}
            onChange={(e) => setData(e.target.value)}
          />
        </Campo>
        <Campo rotulo="Quem fez" htmlFor="feito-oper">
          <Input
            id="feito-oper"
            maxLength={300}
            value={operadores}
            onChange={(e) => setOperadores(e.target.value)}
          />
        </Campo>
      </div>
      {pontos.length > 1 && (
        <fieldset>
          <legend className="mb-1 text-sm font-semibold">O que foi feito</legend>
          {pontos.map((p) => (
            <label key={p.id} className="flex min-h-9 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-5 accent-verde"
                checked={marcados.has(p.id)}
                onChange={(e) => {
                  const novos = new Set(marcados)
                  if (e.target.checked) novos.add(p.id)
                  else novos.delete(p.id)
                  setMarcados(novos)
                }}
              />
              {p.numero}. {p.area}
              {p.litros ? ` · ${(p.litros / 1000).toLocaleString('pt-BR')} m³` : ''}
            </label>
          ))}
        </fieldset>
      )}
      <Campo rotulo="Observação" htmlFor="feito-obs">
        <Input
          id="feito-obs"
          maxLength={1000}
          value={observacao}
          onChange={(e) => setObservacao(e.target.value)}
        />
      </Campo>
      {registrar.isError && <Aviso tipo="erro">{mensagemDeErro(registrar.error)}</Aviso>}
      <Button
        disabled={invalido || registrar.isPending}
        onClick={() =>
          registrar.mutate(
            {
              linha_id: linha.id,
              data,
              operadores: operadores.trim() || null,
              observacao: observacao.trim() || null,
              // Todos marcados: vale para a linha inteira.
              pontos: marcados.size < pontos.length ? [...marcados] : null,
            },
            { onSuccess: aoTerminar },
          )
        }
      >
        {registrar.isPending ? 'Salvando…' : 'Registrar'}
      </Button>

      {!!feitos.data?.length && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Histórico</h3>
          <ul className="divide-y divide-borda text-sm">
            {feitos.data.map((f) => (
              <li key={f.id} className="flex items-center gap-2 py-1.5">
                <span className="flex-1">
                  <strong>{formatarData(f.data)}</strong>
                  {[
                    '',
                    f.pontos && contarItens(linha.categoria, f.pontos.length),
                    f.operadores,
                    f.os?.numero ?? 'digitado à mão',
                    f.observacao,
                  ]
                    .filter((t) => t != null)
                    .join(' · ')}
                </span>
                {!f.os_id && (
                  <BotaoIcone
                    rotulo="Apagar este registro"
                    onClick={() => {
                      if (confirm(`Apagar o registro de ${formatarData(f.data)}?`))
                        apagar.mutate(f.id)
                    }}
                  >
                    <Trash2 className="size-4 text-perigo" />
                  </BotaoIcone>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {apagar.isError && <Aviso tipo="erro">{mensagemDeErro(apagar.error)}</Aviso>}
    </div>
  )
}
