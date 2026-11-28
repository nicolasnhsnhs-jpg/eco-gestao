import { useQueryClient } from '@tanstack/react-query'
import { Camera, Download, Images, MessageSquarePlus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { BotaoIcone } from '@/components/ui/BotaoIcone'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Campo'
import { Modal } from '@/components/ui/Modal'
import { comprimirSeForFoto } from '@/lib/arquivos'
import { mensagemDeErro } from '@/lib/erros'
import { estaOnline } from '@/lib/offline'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

import { salvarNoCelular, type Arquivo } from '../../arquivos/api'
import { ListaArquivos } from '../../arquivos/ListaArquivos'
import { guardarArquivoDaOs, type CategoriaFotoOs } from '../api'
import { descreverReservatorio } from '../EscopoReservatorio'
import { usePontosOs } from '../pragasApi'
import { arquivoGuardado, desistirDoArquivo, mudarDescricaoNaFila, useFila } from './fila'

/**
 * Fotos da OS na tela do operador. A foto fica no celular na hora (com ou sem
 * sinal) e sobe pela fila. As que já subiram aparecem logo abaixo.
 * A categoria separa as fotos gerais das de antes e depois do serviço.
 *
 * Cada foto tem: salvar no celular, observação (legenda: o reservatório ou a
 * coifa da OS, ou um texto) e apagar.
 */
export function FotosOs({
  clienteId,
  osId,
  aberta,
  categoria = 'foto_os',
  rotuloBotao = 'Tirar foto',
  textoVazio = 'Nenhuma foto enviada ainda.',
}: {
  clienteId: string
  osId: string
  aberta: boolean
  categoria?: CategoriaFotoOs
  rotuloBotao?: string
  textoVazio?: string
}) {
  const fila = useFila()
  const [erro, setErro] = useState<string | null>(null)
  const [legendando, setLegendando] = useState<{
    id: string
    atual: string | null
    naFila: boolean
  } | null>(null)
  const pendentes = fila.itens.filter(
    (i) => i.tipo === 'arquivo' && i.osId === osId && i.registro.categoria === categoria,
  )

  // Quando uma foto sai da fila (subiu), a lista das já enviadas precisa se atualizar.
  const queryClient = useQueryClient()
  const antes = useRef(pendentes.length)
  useEffect(() => {
    if (pendentes.length < antes.current) {
      void queryClient.invalidateQueries({ queryKey: ['arquivos', clienteId, osId] })
    }
    antes.current = pendentes.length
  }, [pendentes.length, queryClient, clienteId, osId])

  async function adicionar(arquivos: File[]) {
    setErro(null)
    try {
      for (const original of arquivos) {
        const foto = await comprimirSeForFoto(original)
        await guardarArquivoDaOs(clienteId, osId, foto, {
          nome: foto.name || original.name,
          tipo: foto.type || original.type || 'image/jpeg',
          categoria,
        })
      }
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  async function gravarLegenda(descricao: string | null) {
    if (!legendando) return
    if (legendando.naFila) {
      await mudarDescricaoNaFila(legendando.id, descricao)
    } else {
      const { error } = await supabase
        .from('arquivos')
        .update({ descricao })
        .eq('id', legendando.id)
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['arquivos', clienteId, osId] })
    }
    setLegendando(null)
  }

  return (
    <div className="flex flex-col gap-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {aberta && (
        <div className="grid grid-cols-2 gap-2">
          <BotaoFoto camera rotulo={rotuloBotao} aoEscolher={adicionar} />
          <BotaoFoto rotulo="Galeria" aoEscolher={adicionar} />
        </div>
      )}
      {pendentes.length > 0 && (
        <>
          <p className="text-sm text-texto-suave">
            {pendentes.length} foto(s) no celular, esperando envio
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {pendentes.map(
              (i) =>
                i.tipo === 'arquivo' && (
                  <Miniatura
                    key={i.registro.id}
                    id={i.registro.id}
                    nome={i.registro.nome_original}
                    legenda={i.registro.descricao}
                    aoLegendar={
                      aberta
                        ? () =>
                            setLegendando({
                              id: i.registro.id,
                              atual: i.registro.descricao ?? null,
                              naFila: true,
                            })
                        : undefined
                    }
                    aoApagar={
                      aberta
                        ? () => {
                            if (window.confirm('Apagar esta foto?')) {
                              void desistirDoArquivo(i.registro.id)
                            }
                          }
                        : undefined
                    }
                  />
                ),
            )}
          </ul>
        </>
      )}
      {estaOnline() && (
        <ListaArquivos
          clienteId={clienteId}
          osId={osId}
          categoria={categoria}
          filtrarPorCategoria
          miniaturas
          podeSalvar
          aoLegendar={
            aberta
              ? (a: Arquivo) => setLegendando({ id: a.id, atual: a.descricao, naFila: false })
              : undefined
          }
          podeEnviar={false}
          podeApagar={aberta}
          textoVazio={pendentes.length ? '' : textoVazio}
        />
      )}
      <Modal aberto={!!legendando} aoFechar={() => setLegendando(null)} titulo="Observação da foto">
        {legendando && (
          <EscolherLegenda
            osId={osId}
            atual={legendando.atual}
            aoGravar={gravarLegenda}
            aoFechar={() => setLegendando(null)}
          />
        )}
      </Modal>
    </div>
  )
}

/**
 * Escolha da legenda: os reservatórios e as coifas cadastrados na OS (o texto é o
 * mesmo que aparece na tela da OS), ou um texto livre.
 */
function EscolherLegenda({
  osId,
  atual,
  aoGravar,
  aoFechar,
}: {
  osId: string
  atual: string | null
  aoGravar: (descricao: string | null) => Promise<void>
  aoFechar: () => void
}) {
  const pontos = usePontosOs(osId)
  const opcoes = (pontos.data ?? []).flatMap((p) =>
    p.tipo === 'reservatorio'
      ? [`${p.area} · ${descreverReservatorio(p)}`]
      : p.tipo === 'coifa'
        ? [`Coifa · ${p.area}`]
        : [],
  )
  const [texto, setTexto] = useState(atual && !opcoes.includes(atual) ? atual : '')
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function gravar(descricao: string | null) {
    setErro(null)
    setGravando(true)
    try {
      await aoGravar(descricao?.trim().slice(0, 200) || null)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setGravando(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {opcoes.length > 0 && (
        <>
          <p className="text-sm text-texto-suave">De qual item é esta foto?</p>
          <div className="flex flex-col gap-2">
            {opcoes.map((o) => (
              <button
                key={o}
                type="button"
                disabled={gravando}
                onClick={() => void gravar(o)}
                className={cn(
                  'min-h-12 rounded-xl border-2 px-3 text-left font-semibold',
                  atual === o
                    ? 'border-verde bg-verde text-white'
                    : 'border-borda bg-white text-verde-escuro hover:bg-lima-claro',
                )}
              >
                {o}
              </button>
            ))}
          </div>
        </>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void gravar(texto)
        }}
      >
        <label htmlFor="legenda-texto" className="text-sm text-texto-suave">
          {opcoes.length > 0 ? 'Ou escreva:' : 'Escreva a observação:'}
        </label>
        <Input
          id="legenda-texto"
          value={texto}
          maxLength={200}
          placeholder="Ex.: tampa do reservatório"
          onChange={(e) => setTexto(e.target.value)}
        />
        <div className="flex flex-wrap justify-end gap-2">
          {atual && (
            <Button
              variante="fantasma"
              type="button"
              disabled={gravando}
              onClick={() => void gravar(null)}
            >
              Tirar observação
            </Button>
          )}
          <Button variante="fantasma" type="button" onClick={aoFechar}>
            Voltar
          </Button>
          <Button type="submit" disabled={gravando || !texto.trim()}>
            Gravar
          </Button>
        </div>
      </form>
    </div>
  )
}

/**
 * Botão que abre a câmera (camera) ou a galeria do celular. Na galeria dá para
 * escolher várias fotos de uma vez.
 */
function BotaoFoto({
  camera,
  rotulo,
  aoEscolher,
}: {
  camera?: boolean
  rotulo: string
  aoEscolher: (arquivos: File[]) => Promise<void>
}) {
  const Icone = camera ? Camera : Images
  return (
    <label
      className={
        camera
          ? 'flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-verde px-4 font-semibold text-white'
          : 'flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-verde px-4 font-semibold text-verde'
      }
    >
      <Icone className="size-5" aria-hidden /> {rotulo}
      <input
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
        multiple
        className="sr-only"
        onChange={(e) => {
          // Copia antes de limpar o campo: limpar esvazia a lista de arquivos escolhidos.
          void aoEscolher([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
    </label>
  )
}

function Miniatura({
  id,
  nome,
  legenda,
  aoLegendar,
  aoApagar,
}: {
  id: string
  nome: string
  legenda?: string | null
  aoLegendar?: () => void
  aoApagar?: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar() {
    setErro(null)
    try {
      const blob = await arquivoGuardado(id)
      if (blob) await salvarNoCelular(blob, nome)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  useEffect(() => {
    let link: string | null = null
    void arquivoGuardado(id).then((blob) => {
      if (!blob) return
      link = URL.createObjectURL(blob)
      setUrl(link)
    })
    return () => {
      if (link) URL.revokeObjectURL(link)
    }
  }, [id])
  return (
    <li className="relative aspect-square overflow-hidden rounded-xl border border-borda bg-fundo-suave">
      {url && <img src={url} alt="Foto guardada no celular" className="size-full object-cover" />}
      {legenda && (
        <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-2 py-1 text-xs font-semibold text-white">
          {legenda}
        </span>
      )}
      {erro && (
        <span className="absolute inset-x-0 top-0 bg-perigo px-1 text-xs text-white">{erro}</span>
      )}
      <span className="absolute top-1 right-1 flex gap-1">
        <span className="rounded-lg bg-white/90">
          <BotaoIcone rotulo="Salvar a foto no celular" onClick={() => void salvar()}>
            <Download className="size-4" />
          </BotaoIcone>
        </span>
        {aoLegendar && (
          <span className="rounded-lg bg-white/90">
            <BotaoIcone rotulo="Observação da foto" onClick={aoLegendar}>
              <MessageSquarePlus className="size-4" />
            </BotaoIcone>
          </span>
        )}
        {aoApagar && (
          <span className="rounded-lg bg-white/90">
            <BotaoIcone rotulo="Apagar foto" onClick={aoApagar}>
              <Trash2 className="size-4" />
            </BotaoIcone>
          </span>
        )}
      </span>
    </li>
  )
}
