import { createClient } from '@supabase/supabase-js'

import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !chave) {
  throw new Error(
    'Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no arquivo .env.local (veja o .env.example).',
  )
}

/**
 * Conexão com o Supabase usada em todo o sistema.
 * A chave publicável pode ficar no navegador: quem protege os dados são as regras de RLS do banco.
 */
export const supabase = createClient<Database>(url, chave, {
  global: { fetch: fetchComPrazoNoLogin },
})

/**
 * Conexão à parte, com um login que não fica guardado no aparelho nem troca o login
 * principal (ex.: o gestor que libera o cadastro do rosto no celular fixo do ponto).
 * Some quando a tela fecha.
 */
export function criarConexaoAvulsa() {
  return createClient<Database>(url!, chave!, {
    global: { fetch: fetchComPrazoNoLogin },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'sb-conexao-avulsa',
    },
  })
}

/**
 * Renovar o login tem prazo: com sinal fraco ou Wi-Fi do cliente sem internet, o
 * celular "está conectado" mas a resposta nunca chega, e sem prazo o pedido fica
 * pendurado (e o app rodando sem abrir). Passado o prazo, o Supabase trata como
 * falha de rede e tenta de novo sozinho mais tarde. Só o login tem prazo: envio de
 * fotos e PDFs pode demorar de verdade.
 */
const PRAZO_LOGIN_MS = 15_000

function fetchComPrazoNoLogin(entrada: RequestInfo | URL, opcoes?: RequestInit) {
  const endereco = entrada instanceof Request ? entrada.url : String(entrada)
  if (!endereco.includes('/auth/v1/') || opcoes?.signal || !('timeout' in AbortSignal)) {
    return fetch(entrada, opcoes)
  }
  return fetch(entrada, { ...opcoes, signal: AbortSignal.timeout(PRAZO_LOGIN_MS) })
}
