export type EnderecoDaLista = {
  id: string
  apelido: string | null
  logradouro: string
  numero: string | null
  bairro?: string | null
  cidade: string
  cep?: string | null
  cnpj?: string | null
  razao_social?: string | null
}

/** "Matriz · Av. Brasil, 10 · Esteio" */
export function nomeDoEndereco(e: EnderecoDaLista) {
  return [e.apelido?.trim(), `${e.logradouro}, ${e.numero || 's/n'}`, e.cidade]
    .filter(Boolean)
    .join(' · ')
}

const simples = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/**
 * Endereços que têm todas as palavras digitadas, em qualquer ordem, sem ligar para acento
 * nem maiúscula. CEP e CNPJ também valem, com ou sem pontuação.
 */
export function filtrarEnderecos<T extends EnderecoDaLista>(lista: readonly T[], termo: string) {
  const palavras = simples(termo)
    .split(/[\s,·]+/)
    .filter(Boolean)
  return lista.filter((e) => {
    const texto = simples(
      [e.apelido, e.logradouro, e.numero, e.bairro, e.cidade, e.razao_social]
        .filter(Boolean)
        .join(' '),
    )
    const numeros = [e.cep, e.cnpj].map((n) => (n ?? '').replace(/\D/g, ''))
    return palavras.every((p) => {
      if (texto.includes(p)) return true
      const digitos = /^[\d./-]+$/.test(p) ? p.replace(/\D/g, '') : ''
      return digitos.length >= 5 && numeros.some((n) => n.includes(digitos))
    })
  })
}
