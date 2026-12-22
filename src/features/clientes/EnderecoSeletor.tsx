import { Search, X } from 'lucide-react'
import { useState } from 'react'

import { Input, Select } from '@/components/ui/Campo'

import { filtrarEnderecos, nomeDoEndereco, type EnderecoDaLista } from './buscaEndereco'

/** Até aqui a lista comum resolve; acima disso o campo vira uma busca. */
const LISTA_CURTA = 5

/**
 * Escolhe o endereço (unidade) do cliente. Com muitos endereços (há CNPJ com 90), dá para
 * digitar parte do nome, da rua, do bairro, da cidade, do CEP ou do CNPJ.
 */
export function EnderecoSeletor({
  id,
  valor,
  enderecos,
  aoMudar,
  textoVazio = 'Escolha…',
}: {
  id: string
  valor: string
  enderecos: readonly EnderecoDaLista[]
  aoMudar: (id: string) => void
  /** Texto da opção sem escolha; null tira a opção. */
  textoVazio?: string | null
}) {
  const [termo, setTermo] = useState('')
  const [aberto, setAberto] = useState(false)

  if (enderecos.length <= LISTA_CURTA)
    return (
      <Select id={id} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {textoVazio !== null && <option value="">{textoVazio}</option>}
        {enderecos.map((e) => (
          <option key={e.id} value={e.id}>
            {nomeDoEndereco(e)}
          </option>
        ))}
      </Select>
    )

  const escolhido = enderecos.find((e) => e.id === valor)
  if (escolhido)
    return (
      <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-borda bg-lima-claro px-3">
        <span className="py-1 font-semibold text-verde-escuro">{nomeDoEndereco(escolhido)}</span>
        <button
          type="button"
          onClick={() => aoMudar('')}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-verde-escuro hover:bg-white"
          aria-label="Trocar endereço"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    )

  const achados = filtrarEnderecos(enderecos, termo)
  function escolher(e: EnderecoDaLista) {
    aoMudar(e.id)
    setTermo('')
    setAberto(false)
  }

  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-3 left-3 size-5 text-texto-suave"
        aria-hidden
      />
      <Input
        id={id}
        type="search"
        className="pl-10"
        placeholder={`Pesquise entre ${enderecos.length} endereços`}
        value={termo}
        autoComplete="off"
        role="combobox"
        aria-expanded={aberto}
        aria-controls={`${id}-lista`}
        onChange={(e) => {
          setTermo(e.target.value)
          setAberto(true)
        }}
        onFocus={() => setAberto(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setAberto(false)
          if (e.key !== 'Enter') return
          // Enter não envia o formulário: escolhe, quando só sobrou um.
          e.preventDefault()
          if (achados.length === 1) escolher(achados[0])
        }}
        // Pequena espera para dar tempo de o clique na lista acontecer.
        onBlur={() => setTimeout(() => setAberto(false), 150)}
      />
      {aberto && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-borda bg-white shadow-lg"
        >
          {achados.length === 0 && (
            <li className="px-3 py-2 text-sm text-texto-suave">Nenhum endereço encontrado.</li>
          )}
          {achados.map((e) => (
            <li key={e.id} role="option" aria-selected={false}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left hover:bg-lima-claro"
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={() => escolher(e)}
              >
                <span className="block font-semibold">
                  {e.apelido?.trim() || `${e.logradouro}, ${e.numero || 's/n'}`}
                </span>
                <span className="block text-xs text-texto-suave">
                  {[
                    e.apelido?.trim() ? `${e.logradouro}, ${e.numero || 's/n'}` : null,
                    e.bairro,
                    e.cidade,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
