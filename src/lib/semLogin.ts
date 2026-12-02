import { estaOnline } from './offline'
import { supabase } from './supabase'

/**
 * "permission denied for table X": a consulta chegou ao banco sem o login (como visitante).
 * Acontece quando o login venceu e não renovou na hora (ex.: computador voltando da
 * suspensão, internet piscando): o Supabase manda a consulta só com a chave pública.
 * O "new row violates row-level security" também é 42501, mas tem outra mensagem.
 */
export function ehSemLogin(erro: unknown) {
  const e = erro as { code?: string; message?: string } | null
  return e?.code === '42501' && /^permission denied for /i.test(e.message ?? '')
}

let renovando: Promise<void> | null = null

/**
 * Renova o login. Se o login venceu de vez (não renova e há internet), sai do
 * sistema para aparecer a tela de entrar, em vez de cada tela dar "permissão negada".
 * Várias consultas falhando juntas fazem uma renovação só.
 */
export function renovarLogin() {
  renovando ??= (async () => {
    const { data, error } = await supabase.auth.refreshSession()
    if (data.session || !estaOnline()) return
    // Falha de rede: o login continua guardado e o Supabase tenta de novo sozinho.
    if (error?.name === 'AuthRetryableFetchError') return
    await supabase.auth.signOut({ scope: 'local' })
  })()
    .catch(() => undefined)
    .finally(() => {
      renovando = null
    })
  return renovando
}
