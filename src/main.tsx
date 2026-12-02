import { MutationCache, QueryClient } from '@tanstack/react-query'
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'

import { recarregarSeFaltarArquivo, registrarServiceWorker } from './app/novaVersao'
import { router } from './app/router'
import { AuthProvider } from './features/auth/AuthProvider'
import './index.css'
import { deveGuardarConsulta, persistidor, VALIDADE_CACHE_MS } from './lib/offline'
import { ehSemLogin, renovarLogin } from './lib/semLogin'

// Guarda em memória os dados buscados no banco e evita buscar de novo à toa.
const queryClient = new QueryClient({
  // Salvar sem login (login vencido): renova para o próximo clique funcionar.
  mutationCache: new MutationCache({
    onError: (erro) => {
      if (ehSemLogin(erro)) void renovarLogin()
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Consulta que chegou sem login: renova o login e tenta de novo uma vez.
      retry: (falhas, erro) => {
        if (!ehSemLogin(erro)) return falhas < 1
        if (falhas === 0) void renovarLogin()
        return falhas === 0
      },
      // gcTime longo: o que foi guardado no celular precisa continuar disponível sem internet.
      gcTime: VALIDADE_CACHE_MS,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: persistidor,
        maxAge: VALIDADE_CACHE_MS,
        dehydrateOptions: { shouldDehydrateQuery: deveGuardarConsulta },
      }}
    >
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </PersistQueryClientProvider>
  </StrictMode>,
)

// App instalável que abre sem internet (só no site publicado; em desenvolvimento não).
if (import.meta.env.PROD) {
  registrarServiceWorker()
  recarregarSeFaltarArquivo()
}
