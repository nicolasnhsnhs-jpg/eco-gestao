import {
  Download,
  FileImage,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  MessageSquarePlus,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Button } from '@/components/ui/Button'
import { Carregando } from '@/components/ui/Carregando'
import { ACCEPT, formatarTamanho } from '@/lib/arquivos'
import { formatarDataHora } from '@/lib/datas'
import { mensagemDeErro } from '@/lib/erros'
import { PAPEIS_GESTAO, podeApagar as podeApagarAlgo } from '@/lib/papeis'

import { usePerfil } from '../auth/useAuth'
import { useEquipe } from '../clientes/api'
import {
  abrirArquivo,
  baixarArquivo,
  salvarNoCelular,
  useArquivos,
  useEnviarArquivos,
  useLinksDasImagens,
  useRemoverArquivo,
  type Arquivo,
  type CategoriaArquivo,
  type Vinculo,
} from './api'

type Props = Vinculo & {
  /** Categoria gravada nos arquivos enviados por aqui. */
  categoria: CategoriaArquivo
  podeEnviar?: boolean
  /** Mostra a lixeira mesmo sem o botão de enviar (fotos da OS no celular). Padrão: igual a podeEnviar. */
  podeApagar?: boolean
  textoVazio?: string
  /** Mostra só os arquivos desta categoria (ex.: só as fotos de "antes"). */
  filtrarPorCategoria?: boolean
  /** Mostra as imagens como miniaturas (fotos de antes e depois). */
  miniaturas?: boolean
  /** Esconde estas categorias (ex.: quando antes e depois já aparecem à parte). */
  semCategorias?: CategoriaArquivo[]
  /** Botão de salvar a foto no celular (fotos da OS na tela do operador). */
  podeSalvar?: boolean
  /** Botão de observação (legenda) em cada foto (fotos da OS no celular). */
  aoLegendar?: (arquivo: Arquivo) => void
}

function IconeArquivo({ tipo }: { tipo: string | null }) {
  const Icone = tipo?.startsWith('image/')
    ? FileImage
    : tipo?.includes('sheet') || tipo?.includes('excel')
      ? FileSpreadsheet
      : FileText
  return <Icone className="size-6 shrink-0 text-verde" aria-hidden />
}

/** Lista de arquivos com envio (computador ou celular), abertura e remoção. */
export function ListaArquivos({
  clienteId,
  propostaId,
  servicoId,
  osId,
  categoria,
  podeEnviar = true,
  podeApagar: podeApagarLista = podeEnviar,
  textoVazio = 'Nenhum arquivo.',
  filtrarPorCategoria,
  miniaturas,
  semCategorias,
  podeSalvar,
  aoLegendar,
}: Props) {
  const perfil = usePerfil()
  const equipe = useEquipe()
  const vinculo = { clienteId, propostaId, servicoId, osId }
  const arquivos = useArquivos(vinculo, filtrarPorCategoria ? categoria : undefined)
  const visiveis = semCategorias
    ? arquivos.data?.filter((a) => !semCategorias.includes(a.categoria))
    : arquivos.data
  const enviar = useEnviarArquivos(vinculo)
  const links = useLinksDasImagens(miniaturas ? visiveis : undefined)
  const remover = useRemoverArquivo(clienteId)
  const campo = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function aoEscolher(lista: FileList | null) {
    if (!lista?.length) return
    setErro(null)
    try {
      await enviar.mutateAsync({ arquivos: [...lista], categoria })
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      if (campo.current) campo.current.value = ''
    }
  }

  async function aoAbrir(arquivo: Arquivo) {
    setErro(null)
    try {
      await abrirArquivo(arquivo)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  async function aoSalvar(arquivo: Arquivo) {
    setErro(null)
    try {
      await salvarNoCelular(await baixarArquivo(arquivo), arquivo.nome_original)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  async function aoRemover(arquivo: Arquivo) {
    if (!window.confirm(`Apagar o arquivo “${arquivo.nome_original}”?`)) return
    setErro(null)
    try {
      await remover.mutateAsync(arquivo)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  // Lista só de leitura (ex.: OS concluída) também não deixa apagar.
  const podeApagar = (a: Arquivo) =>
    podeApagarLista &&
    podeApagarAlgo(perfil) &&
    (a.enviado_por === perfil.id || PAPEIS_GESTAO.includes(perfil.papel))
  const nomeDe = (id: string) => equipe.data?.find((p) => p.id === id)?.nome ?? ''

  return (
    <div className="flex flex-col gap-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {arquivos.isPending && <Carregando />}
      {visiveis?.length === 0 && <p className="text-sm text-texto-suave">{textoVazio}</p>}

      {miniaturas && !!visiveis?.length && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {visiveis.map((a) => {
            const link = links.data?.[a.caminho_storage]
            return (
              <li key={a.id} className="relative overflow-hidden rounded-xl border border-borda">
                <button
                  type="button"
                  onClick={() => void aoAbrir(a)}
                  className="block aspect-square w-full bg-fundo-suave"
                  title={`Abrir ${a.nome_original}`}
                >
                  {link ? (
                    <img
                      src={link}
                      alt={a.nome_original}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : (
                    <IconeArquivo tipo={a.tipo_mime} />
                  )}
                </button>
                {/* Observação da foto (ex.: o reservatório ou a coifa em que foi tirada). */}
                {a.descricao && (
                  <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-2 py-1 text-xs font-semibold text-white">
                    {a.descricao}
                  </span>
                )}
                {(podeSalvar || aoLegendar || podeApagar(a)) && (
                  <span className="absolute top-1 right-1 flex gap-1">
                    {podeSalvar && (
                      <span className="rounded-lg bg-white/90">
                        <BotaoIcone
                          rotulo={`Salvar ${a.nome_original} no celular`}
                          onClick={() => void aoSalvar(a)}
                        >
                          <Download className="size-4" />
                        </BotaoIcone>
                      </span>
                    )}
                    {aoLegendar && (
                      <span className="rounded-lg bg-white/90">
                        <BotaoIcone
                          rotulo={`Observação de ${a.nome_original}`}
                          onClick={() => aoLegendar(a)}
                        >
                          <MessageSquarePlus className="size-4" />
                        </BotaoIcone>
                      </span>
                    )}
                    {podeApagar(a) && (
                      <span className="rounded-lg bg-white/90">
                        <BotaoIcone
                          rotulo={`Apagar ${a.nome_original}`}
                          onClick={() => void aoRemover(a)}
                        >
                          <Trash2 className="size-4" />
                        </BotaoIcone>
                      </span>
                    )}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {!miniaturas && !!visiveis?.length && (
        <ul className="flex flex-col gap-2">
          {visiveis.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-xl border border-borda p-3">
              <IconeArquivo tipo={a.tipo_mime} />
              <button
                type="button"
                onClick={() => void aoAbrir(a)}
                className="min-w-0 flex-1 text-left"
                title="Abrir"
              >
                <span className="block truncate font-semibold text-verde-escuro underline">
                  {a.nome_original}
                </span>
                <span className="block text-xs text-texto-suave">
                  {[
                    formatarTamanho(a.tamanho_bytes),
                    formatarDataHora(a.criado_em),
                    nomeDe(a.enviado_por),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
              {podeApagar(a) && (
                <BotaoIcone rotulo={`Apagar ${a.nome_original}`} onClick={() => void aoRemover(a)}>
                  <Trash2 className="size-4" />
                </BotaoIcone>
              )}
            </li>
          ))}
        </ul>
      )}

      {podeEnviar && (
        <>
          {/* No celular, este campo oferece "tirar foto", "galeria" ou "arquivos". */}
          <input
            ref={campo}
            type="file"
            multiple
            accept={ACCEPT}
            className="sr-only"
            id={`enviar-${osId ?? servicoId ?? propostaId ?? clienteId}-${categoria}`}
            onChange={(e) => void aoEscolher(e.target.files)}
          />
          <Button
            variante="secundario"
            className="self-start"
            disabled={enviar.isPending}
            onClick={() => campo.current?.click()}
          >
            {enviar.isPending ? (
              <>
                <LoaderCircle className="size-4 animate-spin" aria-hidden /> Enviando…
              </>
            ) : (
              <>
                <Upload className="size-4" aria-hidden /> Enviar arquivo
              </>
            )}
          </Button>
          <p className="text-xs text-texto-suave">
            PDF, fotos, Word ou Excel, até 20 MB. Fotos grandes são reduzidas automaticamente.
          </p>
        </>
      )}
    </div>
  )
}
