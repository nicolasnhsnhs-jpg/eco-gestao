/**
 * Lista de e-mails no padrão do Outlook: ponto e vírgula e um espaço
 * ("a@x.com; b@y.com"). A vírgula só funciona no Outlook com uma opção ligada,
 * então nunca usamos vírgula para juntar e-mails.
 */
export const SEPARADOR_EMAILS = '; '

export function juntarEmails(lista: readonly (string | null | undefined)[]): string {
  return lista
    .map((e) => e?.trim())
    .filter(Boolean)
    .join(SEPARADOR_EMAILS)
}

/** Um e-mail no formato nome@dominio.ext. */
export const EMAIL_VALIDO = /^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$/

/** Separa uma lista de e-mails (aceita "; ", vírgula ou espaço), sem repetidos. */
export function separarEmails(texto: string | null | undefined): string[] {
  const vistos = new Set<string>()
  for (const e of (texto ?? '').split(/[;,\s]+/)) {
    const x = e.trim().toLowerCase()
    if (EMAIL_VALIDO.test(x)) vistos.add(x)
  }
  return [...vistos]
}

/**
 * Formato que o servidor de e-mail aceita: domínio só com letras, números, hífen e
 * ponto, terminando em letras (ex.: "_" no domínio é recusado, como em
 * "geral@atlantica_hotels.com.br").
 */
export const EMAIL_ACEITO =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/

/** Os e-mails da lista que o servidor vai recusar (para mostrar qual corrigir). */
export function emailsInvalidos(texto: string | null | undefined): string[] {
  return (texto ?? '')
    .split(/[;,\s]+/)
    .map((e) => e.trim())
    .filter((e) => e && !EMAIL_ACEITO.test(e))
}
