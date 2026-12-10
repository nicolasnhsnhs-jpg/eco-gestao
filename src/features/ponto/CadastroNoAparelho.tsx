import { ArrowLeft, ScanFace, Search, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Modal } from '@/components/ui/Modal'
import { mensagemDeErro } from '@/lib/erros'
import { NOME_DO_PAPEL, type Papel } from '@/lib/papeis'
import { cn } from '@/lib/utils'

import { useCadastrarNoAparelho, usePendentesNoAparelho } from './api'
import { Camera, type CameraRef } from './Camera'
import { MODELOS } from './CadastroPontoAba'
import { TermoRosto } from './PontoPage'

/** Sem mexer por este tempo, o cadastro fecha e volta ao botão do ponto. */
const PARADO_MS = 3 * 60_000

type Modelo = 'administrativo' | 'operacional'
type Pessoa = { perfil_id: string; nome: string; papel: string; no_ponto: boolean }

/**
 * Celular fixo do ponto: cadastrar o rosto de quem já tem cadastro no sistema e
 * ainda não tem rosto. Não pede senha (o aparelho fica longe do Administrador); o
 * banco só deixa cadastrar quem ainda não tem rosto, então ninguém troca o rosto de
 * outra pessoa por aqui: trocar fica na Gestão do ponto. Pessoa nova não se cria
 * aqui: primeiro o cadastro no sistema.
 */
export function CadastroNoAparelho({ aoSair }: { aoSair: () => void }) {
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
      <h1 className="text-xl font-bold">Cadastrar usuário no ponto</h1>
      <ListaDePendentes />
    </div>
  )
}

function ListaDePendentes() {
  const pendentes = usePendentesNoAparelho()
  const [busca, setBusca] = useState('')
  const [pessoa, setPessoa] = useState<Pessoa | null>(null)
  const [feito, setFeito] = useState<string | null>(null)

  if (pendentes.isError) return <Aviso tipo="erro">{mensagemDeErro(pendentes.error)}</Aviso>
  if (pendentes.isPending) return <Carregando />

  const termo = busca.trim().toLowerCase()
  const lista = pendentes.data.filter((p) => !termo || p.nome.toLowerCase().includes(termo))

  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-texto-suave">
        Toque no seu nome para cadastrar o rosto. Só aparece quem já tem cadastro no sistema e ainda
        não cadastrou o rosto.
      </p>
      {feito && <Aviso tipo="sucesso">Rosto de {feito} cadastrado. Já pode bater o ponto.</Aviso>}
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
        {lista.map((p) => (
          <li key={p.perfil_id}>
            <button
              type="button"
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-borda p-3 text-left hover:bg-fundo-suave"
              onClick={() => {
                setFeito(null)
                setPessoa(p)
              }}
            >
              <UserRound className="size-5 text-texto-suave" aria-hidden />
              <span className="flex-1 font-semibold">{p.nome}</span>
              <span className="text-xs text-texto-suave">
                {NOME_DO_PAPEL[p.papel as Papel] ?? p.papel}
              </span>
            </button>
          </li>
        ))}
        {lista.length === 0 && (
          <li className="text-sm text-texto-suave">
            {termo ? 'Ninguém pendente com esse nome.' : 'Todo mundo já tem o rosto cadastrado.'}
          </li>
        )}
      </ul>

      {pessoa && (
        <CadastrarPessoa
          pessoa={pessoa}
          aoFechar={() => setPessoa(null)}
          aoCadastrar={() => {
            setFeito(pessoa.nome)
            setPessoa(null)
          }}
        />
      )}
    </section>
  )
}

function CadastrarPessoa({
  pessoa,
  aoFechar,
  aoCadastrar,
}: {
  pessoa: Pessoa
  aoFechar: () => void
  aoCadastrar: () => void
}) {
  const camera = useRef<CameraRef>(null)
  const cadastrar = useCadastrarNoAparelho()
  const [modelo, setModelo] = useState<Modelo | null>(
    pessoa.no_ponto ? 'operacional' : pessoa.papel === 'operador' ? 'operacional' : null,
  )
  const [aceito, setAceito] = useState(false)
  const [erroFoto, setErroFoto] = useState<string | null>(null)

  return (
    <Modal aberto aoFechar={aoFechar} titulo={pessoa.nome}>
      <div className="flex flex-col gap-3">
        {/* Quem já está no ponto mantém o horário da gestão: só escolhe quem entra agora. */}
        {!aceito && !pessoa.no_ponto && (
          <div>
            <p className="mb-2 text-sm font-semibold">Seu horário</p>
            <div className="grid grid-cols-2 gap-2">
              {(['administrativo', 'operacional'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModelo(m)}
                  className={cn(
                    'rounded-xl border p-3 text-left text-sm',
                    modelo === m ? 'border-verde bg-lima-claro font-semibold' : 'border-borda',
                  )}
                >
                  {MODELOS[m].rotulo}
                  <span className="block text-xs text-texto-suave">
                    {MODELOS[m].entrada}–{MODELOS[m].saida_intervalo} · {MODELOS[m].volta_intervalo}
                    –{MODELOS[m].saida}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        {!aceito ? (
          <TermoRosto aoConcordar={() => setAceito(true)} desabilitado={!modelo} />
        ) : (
          <>
            <Camera ref={camera} />
            {(erroFoto || cadastrar.isError) && (
              <Aviso tipo="erro">{erroFoto ?? mensagemDeErro(cadastrar.error)}</Aviso>
            )}
            <Button
              className="min-h-12"
              disabled={cadastrar.isPending}
              onClick={async () => {
                setErroFoto(null)
                const foto = await camera.current?.tirar()
                if (!foto) {
                  setErroFoto(
                    'A câmera ainda está abrindo. Espere a imagem aparecer e toque de novo.',
                  )
                  return
                }
                cadastrar.mutate(
                  { perfilId: pessoa.perfil_id, modelo: modelo!, foto },
                  { onSuccess: aoCadastrar },
                )
              }}
            >
              <ScanFace className="size-5" aria-hidden />{' '}
              {cadastrar.isPending ? 'Cadastrando…' : 'Tirar foto e cadastrar'}
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
