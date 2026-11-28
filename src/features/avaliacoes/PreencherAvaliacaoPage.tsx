import { CheckCircle2, ChevronDown, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { PageHeader } from '@/components/PageHeader'
import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Carregando } from '@/components/ui/Carregando'
import { formatarData } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { cn } from '@/lib/utils'

import { usePerfil } from '../auth/useAuth'
import { PAPEIS_ESCRITORIO_OS } from '@/lib/papeis'
import { useAvaliacao, useSalvarRespostas } from './avaliacaoApi'
import {
  lerRespostas,
  lerSolicitacao,
  MODELOS,
  modelosDa,
  nomeAvaliacao,
  respondidos,
  VISITA,
  type ChaveModelo,
  type Respostas,
  type RespostasModelo,
  type Valor,
} from './avaliacaoModelos'
import { SecaoFicha } from './CamposFicha'
import { FotosAvaliacao } from './FotosAvaliacao'

const chaveRascunho = (id: string) => `eco-avaliacao-rascunho-${id}`

function lerRascunho(id: string): Respostas | null {
  try {
    const t = localStorage.getItem(chaveRascunho(id))
    return t ? lerRespostas(JSON.parse(t)) : null
  } catch {
    return null
  }
}

function guardarRascunho(id: string, r: Respostas | null) {
  try {
    if (r) localStorage.setItem(chaveRascunho(id), JSON.stringify(r))
    else localStorage.removeItem(chaveRascunho(id))
  } catch {
    // Sem espaço ou bloqueado: segue só com o que está na tela.
  }
}

/**
 * /avaliacao/:id — o técnico preenche as fichas no celular. O que ele digita fica
 * guardado no celular até gravar (se cair o sinal, não perde).
 */
export function PreencherAvaliacaoPage() {
  const { id } = useParams()
  const avaliacao = useAvaliacao(id)
  if (avaliacao.isPending) return <Carregando />
  if (avaliacao.isError) return <Aviso tipo="erro">{mensagemDeErro(avaliacao.error)}</Aviso>
  if (!avaliacao.data) return <Aviso tipo="erro">Avaliação não encontrada.</Aviso>
  return <Preencher key={avaliacao.data.id} a={avaliacao.data} />
}

function Preencher({ a }: { a: NonNullable<ReturnType<typeof useAvaliacao>['data']> }) {
  const navigate = useNavigate()
  const perfil = usePerfil()
  const escritorio = PAPEIS_ESCRITORIO_OS.includes(perfil.papel)
  const salvar = useSalvarRespostas(a.id)
  const [rascunho] = useState(() => lerRascunho(a.id))
  const [r, setR] = useState<Respostas>(() => rascunho ?? lerRespostas(a.respostas))
  const [mudou, setMudou] = useState(!!rascunho)
  const [aberto, setAberto] = useState<string>(modelosDa(a)[0] ?? '')
  const [erro, setErro] = useState<string | null>(null)
  const [gravado, setGravado] = useState(false)
  const sol = lerSolicitacao(a.solicitacao)
  const somenteLeitura = a.status === 'cancelada' || (a.status === 'concluida' && !escritorio)

  useEffect(() => {
    if (mudou) guardarRascunho(a.id, r)
  }, [a.id, r, mudou])

  function mudar(ficha: ChaveModelo | '_visita', chave: string, v: Valor) {
    setGravado(false)
    setMudou(true)
    setR((atual) => ({ ...atual, [ficha]: { ...(atual[ficha] ?? {}), [chave]: v } }))
  }

  async function gravar(concluir: boolean) {
    setErro(null)
    if (concluir) {
      const vazias = modelosDa(a).filter((m) => respondidos(MODELOS[m], r[m]) === 0)
      if (vazias.length > 0) {
        return setErro(`Falta preencher: ${vazias.map((m) => MODELOS[m].nome).join(', ')}.`)
      }
      if (!window.confirm('Concluir a avaliação? Depois só o escritório pode reabrir.')) return
    }
    try {
      await salvar.mutateAsync({ respostas: r, concluir })
      guardarRascunho(a.id, null)
      setMudou(false)
      setGravado(true)
      if (concluir) navigate(escritorio ? `/os/avaliacoes/${a.id}` : '/')
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  return (
    <>
      <PageHeader
        titulo={`Avaliação ${nomeAvaliacao(a).replace('AV ', '')}`}
        descricao={`${a.cliente_nome}${a.local ? ` · ${a.local}` : ''} · ${formatarData(a.data)}${a.hora ? ` às ${a.hora.slice(0, 5)}` : ''}`}
      />
      <div className="flex flex-col gap-4 pb-28">
        {a.status === 'concluida' && (
          <Aviso tipo={escritorio ? 'info' : 'sucesso'}>
            Avaliação concluída{escritorio ? ': o escritório ainda pode corrigir.' : '.'}
          </Aviso>
        )}
        {a.status === 'cancelada' && <Aviso tipo="erro">Avaliação cancelada.</Aviso>}
        {rascunho && !somenteLeitura && (
          <Aviso tipo="info">
            Continuando o que ficou guardado no celular. Toque em <strong>Gravar</strong> para
            enviar.
          </Aviso>
        )}

        <Card className="flex flex-col gap-1 text-sm">
          {a.endereco_texto && (
            <p>
              <strong>Endereço:</strong> {a.endereco_texto}
            </p>
          )}
          {sol.ponto_referencia && (
            <p>
              <strong>Referência:</strong> {sol.ponto_referencia}
            </p>
          )}
          {sol.solicitante && (
            <p>
              <strong>Pedido por:</strong>{' '}
              {[sol.solicitante, sol.setor, sol.telefone].filter(Boolean).join(' · ')}
            </p>
          )}
          {a.observacoes && (
            <p className="whitespace-pre-line">
              <strong>Recado do escritório:</strong> {a.observacoes}
            </p>
          )}
        </Card>

        <fieldset disabled={somenteLeitura} className="flex flex-col gap-4">
          <Card>
            <SecaoFicha
              prefixo="visita"
              secao={VISITA}
              valores={r._visita ?? {}}
              aoMudar={(k, v) => mudar('_visita', k, v)}
            />
          </Card>

          {modelosDa(a).map((m) => {
            const modelo = MODELOS[m]
            const valores: RespostasModelo = r[m] ?? {}
            const n = respondidos(modelo, valores)
            const estaAberto = aberto === m
            return (
              <Card key={m} className="flex flex-col gap-4">
                <button
                  type="button"
                  className="flex items-center justify-between gap-2 text-left"
                  aria-expanded={estaAberto}
                  onClick={() => setAberto(estaAberto ? '' : m)}
                >
                  <span>
                    <span className="block font-titulo text-lg font-bold text-verde-escuro">
                      {modelo.nome}
                    </span>
                    <span
                      className={cn(
                        'flex items-center gap-1 text-sm',
                        n > 0 ? 'text-verde' : 'text-texto-suave',
                      )}
                    >
                      {n > 0 ? (
                        <>
                          <CheckCircle2 className="size-4" aria-hidden /> {n} resposta(s)
                        </>
                      ) : (
                        'Não preenchida'
                      )}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn('size-6 shrink-0 text-verde', estaAberto && 'rotate-180')}
                    aria-hidden
                  />
                </button>
                {estaAberto &&
                  modelo.secoes.map((s) => (
                    <SecaoFicha
                      key={s.titulo}
                      prefixo={`${m}-${s.titulo}`}
                      secao={s}
                      valores={valores}
                      aoMudar={(k, v) => mudar(m, k, v)}
                    />
                  ))}
              </Card>
            )
          })}
        </fieldset>

        <Card className="flex flex-col gap-3">
          <h2 className="font-titulo text-lg font-bold text-verde-escuro">Fotos</h2>
          <FotosAvaliacao avaliacao={a} podeMexer={!somenteLeitura} />
        </Card>
      </div>

      {!somenteLeitura && (
        <div className="fixed inset-x-0 bottom-16 z-10 border-t border-borda bg-white/95 p-3 backdrop-blur lg:bottom-0">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {erro && <Aviso tipo="erro">{erro}</Aviso>}
            {gravado && !mudou && <p className="text-center text-sm text-verde">Gravado.</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button
                variante="secundario"
                disabled={salvar.isPending}
                onClick={() => void gravar(false)}
              >
                <Save className="size-5" aria-hidden /> Gravar
              </Button>
              {a.status === 'pendente' ? (
                <Button disabled={salvar.isPending} onClick={() => void gravar(true)}>
                  <CheckCircle2 className="size-5" aria-hidden /> Concluir
                </Button>
              ) : (
                <Button variante="fantasma" onClick={() => navigate(`/os/avaliacoes/${a.id}`)}>
                  Voltar
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
