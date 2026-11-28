import { NOME_CATEGORIA_OS, type CategoriaOs } from './api'

const DICA: Record<CategoriaOs, string> = {
  contrato: 'Cliente com contrato: as visitas se repetem.',
  avulsa: 'Serviço pontual, fora de contrato.',
}

/**
 * Botões "Contrato | Avulsa" — obrigatório escolher ao emitir ou montar uma O.S.
 * Na emissão também aparece "O.S Avaliação" (aoAvaliacao), que leva à tela própria.
 */
export function SeletorCategoria({
  valor,
  aoMudar,
  aoAvaliacao,
  id,
}: {
  valor: CategoriaOs | ''
  aoMudar: (c: CategoriaOs) => void
  aoAvaliacao?: () => void
  id?: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <div
        id={id}
        role="radiogroup"
        aria-label="Tipo da O.S"
        className={`grid gap-2 ${aoAvaliacao ? 'grid-cols-3' : 'grid-cols-2'}`}
      >
        {(['contrato', 'avulsa'] as const).map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={valor === c}
            onClick={() => aoMudar(c)}
            className={`min-h-11 rounded-xl border px-3 font-semibold ${
              valor === c
                ? 'border-verde bg-verde text-white'
                : 'border-borda bg-white text-texto hover:border-verde'
            }`}
          >
            {NOME_CATEGORIA_OS[c]}
          </button>
        ))}
        {aoAvaliacao && (
          <button
            type="button"
            role="radio"
            aria-checked={false}
            onClick={aoAvaliacao}
            className="min-h-11 rounded-xl border border-borda bg-white px-3 font-semibold text-texto hover:border-verde"
          >
            O.S Avaliação
          </button>
        )}
      </div>
      {valor && <p className="text-sm text-texto-suave">{DICA[valor]}</p>}
    </div>
  )
}
