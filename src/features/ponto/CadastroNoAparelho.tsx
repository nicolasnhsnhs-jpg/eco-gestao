import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ArrowLeft, KeyRound, ScanFace, Search, UserRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Etiqueta } from '@/components/ui/Etiqueta'
import { mensagemDeErro } from '@/lib/erros'
import { DOMINIO_OPERADOR, gerePonto, NOME_DO_PAPEL, type Papel } from '@/lib/papeis'
import { criarConexaoAvulsa } from '@/lib/supabase'

import { ConexaoPonto, useAparelhos, useFuncionariosPonto, usePessoasAtivas } from './api'
import {
  CadastrarRostoDe,
  EditarFuncionario,
  jornadaPadrao,
  MODELOS,
  type Edicao,
} from './CadastroPontoAba'

type Conexao = ReturnType<typeof criarConexaoAvulsa>

/** Sem mexer por este tempo, o cadastro fecha e pede a senha de novo. */
const PARADO_MS = 3 * 60_000

/**
 * Celular fixo do ponto: cadastrar o ponto e o rosto de quem já tem cadastro no
 * sistema. Só abre com o login de um gestor do ponto (Administrador, Financeiro ou
 * ADM principal), que vale só nesta tela: não fica guardado no aparelho, não troca
 * o login do celular e sai ao fechar, ao apagar a tela ou depois de 3 min parado.
 * Pessoa nova não se cria aqui: primeiro o cadastro no sistema.
 */
export function CadastroNoAparelho({ aoSair }: { aoSair: () => void }) {
  const [conexao, setConexao] = useState<Conexao | null>(null)
  const [nomeGestor, setNomeGestor] = useState('')
  // Consultas do gestor num cache à parte, que não fica guardado no aparelho.
  const [cache] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }))

  // Ao sair, encerra o login do gestor só neste aparelho (scope local: os outros
  // aparelhos dele continuam logados).
  useEffect(() => {
    if (!conexao) return
    return () => void conexao.auth.signOut({ scope: 'local' }).catch(() => {})
  }, [conexao])

  useEffect(() => {
    function aoMudar() {
      if (document.visibilityState === 'hidden') aoSair()
    }
    document.addEventListener('visibilitychange', aoMudar)
    return () => document.removeEventListener('visibilitychange', aoMudar)
  }, [aoSair])

  // Parado demais: fecha (qualquer toque na tela recomeça a contar).
  useEffect(() => {
    let t = setTimeout(aoSair, PARADO_MS)
    const mexeu = () => {
      clearTimeout(t)
      t = setTimeout(aoSair, PARADO_MS)
    }
    window.addEventListener('pointerdown', mexeu)
    window.addEventListener('keydown', mexeu)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pointerdown', mexeu)
      window.removeEventListener('keydown', mexeu)
    }
  }, [aoSair])

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <div className="flex items-center gap-2">
        <Button variante="fantasma" className="min-h-10 px-2" onClick={aoSair}>
          <ArrowLeft className="size-5" aria-hidden /> Voltar ao ponto
        </Button>
      </div>
      {conexao ? (
        <ConexaoPonto.Provider value={conexao}>
          <QueryClientProvider client={cache}>
            <p className="text-sm text-texto-suave">
              Liberado por <b>{nomeGestor}</b>. Fecha sozinho depois de 3 min parado.
            </p>
            <ListaDePessoas />
          </QueryClientProvider>
        </ConexaoPonto.Provider>
      ) : (
        <SenhaDoGestor
          aoLiberar={(c, nome) => {
            setNomeGestor(nome)
            setConexao(c)
          }}
        />
      )}
    </div>
  )
}

function SenhaDoGestor({ aoLiberar }: { aoLiberar: (c: Conexao, nome: string) => void }) {
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [entrando, setEntrando] = useState(false)

  async function liberar(e: React.FormEvent) {
    e.preventDefault()
    setErro(null)
    setEntrando(true)
    const c = criarConexaoAvulsa()
    try {
      const valor = login.trim().toLowerCase()
      const email = valor.includes('@') ? valor : `${valor}@${DOMINIO_OPERADOR}`
      const { data, error } = await c.auth.signInWithPassword({ email, password: senha })
      if (error) throw error
      const { data: perfil, error: e2 } = await c
        .from('perfis')
        .select('nome, papel, adm_principal, ativo')
        .eq('id', data.user.id)
        .single()
      if (e2) throw e2
      if (
        !perfil.ativo ||
        !gerePonto({ papel: perfil.papel as Papel, adm_principal: perfil.adm_principal })
      ) {
        await c.auth.signOut({ scope: 'local' })
        setErro('Só o Administrador, o Financeiro ou o ADM principal liberam o cadastro.')
        return
      }
      setSenha('')
      aoLiberar(c, perfil.nome)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setEntrando(false)
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={liberar}>
      <div>
        <h1 className="text-xl font-bold">Cadastrar usuário no ponto</h1>
        <p className="text-sm text-texto-suave">
          Para liberar, o gestor do ponto (Administrador, Financeiro ou ADM principal) entra com o
          login dele. Não fica salvo no aparelho.
        </p>
      </div>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      <Campo rotulo="E-mail ou login do gestor" htmlFor="gestor-login">
        <Input
          id="gestor-login"
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          inputMode="email"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          required
        />
      </Campo>
      <Campo rotulo="Senha" htmlFor="gestor-senha">
        <Input
          id="gestor-senha"
          type="password"
          autoComplete="off"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          required
        />
      </Campo>
      <Button type="submit" className="min-h-12" disabled={entrando}>
        <KeyRound className="size-5" aria-hidden /> {entrando ? 'Conferindo…' : 'Liberar'}
      </Button>
    </form>
  )
}

/** Todas as pessoas ativas do sistema, com a situação no ponto. */
function ListaDePessoas() {
  const pessoas = usePessoasAtivas()
  const funcionarios = useFuncionariosPonto()
  const aparelhos = useAparelhos()
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState<{ inicial: Edicao; nome: string; novo: boolean } | null>(
    null,
  )
  const [rosto, setRosto] = useState<{ id: string; nome: string } | null>(null)

  const noPonto = useMemo(
    () => new Map((funcionarios.data ?? []).map((f) => [f.perfil_id, f])),
    [funcionarios.data],
  )
  // Só os pendentes: quem já cadastrou o rosto sai da lista (trocar rosto fica na
  // Gestão do ponto, no computador).
  // O próprio celular do ponto não bate ponto: fica fora.
  const celulares = new Set((aparelhos.data ?? []).map((a) => a.perfil_id))
  const ativas = (pessoas.data ?? []).filter((p) => p.ativo && !celulares.has(p.id))
  const comRosto = ativas.filter((p) => noPonto.get(p.id)?.rosto).length
  const lista = ativas
    .filter((p) => !noPonto.get(p.id)?.rosto)
    .filter((p) => !busca.trim() || p.nome.toLowerCase().includes(busca.trim().toLowerCase()))

  if (pessoas.isError) return <Aviso tipo="erro">{mensagemDeErro(pessoas.error)}</Aviso>
  if (funcionarios.isError) return <Aviso tipo="erro">{mensagemDeErro(funcionarios.error)}</Aviso>
  if (pessoas.isPending || funcionarios.isPending) return <Carregando />

  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-texto-suave">
        Pendentes de cadastrar o rosto. Só aparece quem já tem cadastro no sistema: pessoa nova,
        cadastre no sistema primeiro.
        {comRosto > 0 && (
          <span className="block">
            {comRosto} {comRosto === 1 ? 'pessoa já tem' : 'pessoas já têm'} o rosto cadastrado
            (para trocar: Gestão do ponto).
          </span>
        )}
      </p>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-suave"
          aria-hidden
        />
        <Input
          aria-label="Procurar pelo nome"
          placeholder="Procurar pelo nome"
          className="pl-9"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>
      <ul className="flex flex-col gap-2">
        {lista.map((p) => {
          const f = noPonto.get(p.id)
          return (
            <li key={p.id} className="rounded-xl border border-borda p-3">
              <div className="flex flex-wrap items-center gap-2">
                <UserRound className="size-4 text-texto-suave" aria-hidden />
                <span className="font-semibold">{p.nome}</span>
                <span className="text-xs text-texto-suave">
                  {NOME_DO_PAPEL[p.papel as Papel] ?? p.papel}
                </span>
                {!f ? (
                  <Etiqueta>Fora do ponto</Etiqueta>
                ) : !f.ativo ? (
                  <Etiqueta>Não bate ponto</Etiqueta>
                ) : f.rosto ? (
                  <Etiqueta cor="verde">Rosto ok</Etiqueta>
                ) : (
                  <Etiqueta cor="alerta">Sem rosto</Etiqueta>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {f ? (
                  <>
                    <Button
                      className="min-h-10 text-sm"
                      onClick={() => setRosto({ id: p.id, nome: p.nome })}
                    >
                      <ScanFace className="size-4" aria-hidden />{' '}
                      {f.rosto ? 'Trocar rosto' : 'Cadastrar rosto'}
                    </Button>
                    <Button
                      variante="secundario"
                      className="min-h-10 text-sm"
                      onClick={() => setEditando({ inicial: f, nome: p.nome, novo: false })}
                    >
                      Horário e dados
                    </Button>
                  </>
                ) : (
                  <Button
                    className="min-h-10 text-sm"
                    onClick={() =>
                      setEditando({
                        inicial: {
                          perfil_id: p.id,
                          ...MODELOS.operacional,
                          jornada: jornadaPadrao(MODELOS.operacional),
                        },
                        nome: p.nome,
                        novo: true,
                      })
                    }
                  >
                    Colocar no ponto
                  </Button>
                )}
              </div>
            </li>
          )
        })}
        {lista.length === 0 && (
          <li className="text-sm text-texto-suave">
            {busca.trim()
              ? 'Ninguém pendente com esse nome.'
              : 'Todo mundo já tem o rosto cadastrado.'}
          </li>
        )}
      </ul>

      {editando && (
        <EditarFuncionario
          inicial={editando.inicial}
          nome={editando.nome}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            const e = editando
            setEditando(null)
            // Acabou de entrar no ponto: já segue para a foto do rosto.
            if (e.novo) setRosto({ id: e.inicial.perfil_id, nome: e.nome })
          }}
        />
      )}
      {rosto && <CadastrarRostoDe pessoa={rosto} aoFechar={() => setRosto(null)} />}
    </section>
  )
}
