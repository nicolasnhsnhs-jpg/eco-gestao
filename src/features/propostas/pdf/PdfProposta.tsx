import { Download, FileText, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { mensagemDeErro } from '@/lib/erros'
import { UNIDADE } from '@/lib/unidade'

import type { ClienteCompleto } from '../../clientes/api'
import type { PropostaCompleta } from '../api'
import { EnviarPropostaPorEmail } from '../EnviarPropostaPorEmail'
import {
  copiarPropostaNoDrive,
  nomeArquivoProposta,
  pdfDaProposta,
  propostaGravadaParaBase,
  useVendedorPdf,
} from './usoPdf'

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

type JanelaComSalvar = Window & {
  showSaveFilePicker?: (opcoes: {
    suggestedName?: string
    types?: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<{
    createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }>
  }>
}

/**
 * Pergunta onde salvar (Chrome/Edge). Tem de ser chamado direto no clique.
 * Devolve null quando o navegador não oferece a janela de salvar.
 */
async function escolherOndeSalvar(nome: string) {
  const w = window as JanelaComSalvar
  if (!w.showSaveFilePicker) return null
  return w.showSaveFilePicker({
    suggestedName: nome,
    types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }],
  })
}

// -----------------------------------------------------------------------------
// Botões da proposta salva: abrir e baixar
// -----------------------------------------------------------------------------

export function AcoesPdfProposta({
  p,
  cliente,
}: {
  p: PropostaCompleta
  cliente: ClienteCompleto | null | undefined
}) {
  const vendedor = useVendedorPdf(p.vendedor_id)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [arquivoPronto, setArquivoPronto] = useState<File | null>(null)
  // Compartilhar arquivo só existe no celular (Android e iPhone); no computador, "Baixar".
  const [podeCompartilhar] = useState(
    () =>
      typeof navigator !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !!navigator.canShare?.({
        files: [new File([''], 'teste.pdf', { type: 'application/pdf' })],
      }),
  )
  const nomeCliente = p.cliente?.nome_fantasia || p.cliente?.nome || ''
  const nome = nomeArquivoProposta(p.numero, nomeCliente)

  async function comPdf(acao: (blob: Blob) => Promise<void> | void, aba?: Window | null) {
    setErro(null)
    setOcupado(true)
    try {
      const blob = await pdfDaProposta(
        propostaGravadaParaBase(p),
        cliente,
        p.endereco_id,
        vendedor.data,
      )
      copiarPropostaNoDrive(p.id, blob)
      await acao(blob)
    } catch (e) {
      aba?.close()
      if ((e as Error)?.name !== 'AbortError') setErro(mensagemDeErro(e))
    } finally {
      setOcupado(false)
    }
  }

  function abrir() {
    // A aba abre já no clique (senão o navegador bloqueia) e recebe o PDF quando ficar pronto.
    const aba = window.open('', '_blank')
    void comPdf((blob) => {
      const url = URL.createObjectURL(blob)
      if (aba) aba.location.href = url
      else window.location.href = url
    }, aba)
  }

  async function salvar() {
    let destino: Awaited<ReturnType<typeof escolherOndeSalvar>>
    try {
      // A janela de salvar abre já no clique; o PDF é montado depois.
      destino = await escolherOndeSalvar(nome)
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return // cancelou
      destino = null
    }
    await comPdf(async (b) => {
      if (!destino) return baixar(b, nome)
      const arquivo = await destino.createWritable()
      await arquivo.write(b)
      await arquivo.close()
    })
  }

  /**
   * "Enviar por WhatsApp" (só no celular): monta o PDF e abre o compartilhar do próprio
   * celular, com a lista de apps. O vendedor escolhe ali o WhatsApp Business (ou o
   * pessoal) e o contato. O site não consegue escolher sozinho qual dos dois WhatsApp
   * abre, por isso a escolha fica na lista do celular.
   */
  async function whatsapp() {
    setArquivoPronto(null)
    await comPdf(async (b) => {
      const arquivo = new File([b], nome, { type: 'application/pdf' })
      try {
        await navigator.share({ files: [arquivo], title: nome })
      } catch (e) {
        const motivo = e instanceof DOMException ? e.name : ''
        if (motivo === 'AbortError') return // fechou a lista sem escolher
        // O iPhone só abre o compartilhar logo depois do toque; se o PDF demorou, pede
        // um segundo toque com o arquivo já pronto.
        if (motivo === 'NotAllowedError') return setArquivoPronto(arquivo)
        throw e
      }
    })
  }

  async function compartilharPronto() {
    const arquivo = arquivoPronto
    if (!arquivo) return
    setArquivoPronto(null)
    try {
      await navigator.share({ files: [arquivo], title: arquivo.name })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setErro(mensagemDeErro(e))
    }
  }

  const pronto = !vendedor.isPending && cliente !== undefined

  // Proposta salva (nova ou alterada): a cópia vai para o Drive sem ninguém clicar.
  // Uma vez por versão neste navegador, para não reenviar a cada visita.
  useEffect(() => {
    if (!pronto || !UNIDADE.drive) return
    const chave = `drive:proposta:${p.id}:${p.atualizado_em}`
    try {
      if (localStorage.getItem(chave)) return
      // Marca antes de gerar: a página pode rodar isto de novo enquanto o PDF é montado.
      localStorage.setItem(chave, '1')
    } catch {
      /* sem armazenamento: manda assim mesmo */
    }
    void pdfDaProposta(propostaGravadaParaBase(p), cliente, p.endereco_id, vendedor.data)
      .then((blob) => copiarPropostaNoDrive(p.id, blob))
      .catch(() => {})
    // Só quando a versão da proposta muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, p.id, p.atualizado_em])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button onClick={abrir} disabled={!pronto || ocupado}>
          <FileText className="size-4" aria-hidden /> Ver PDF
        </Button>
        <Button variante="secundario" onClick={() => void salvar()} disabled={!pronto || ocupado}>
          <Download className="size-4" aria-hidden /> Baixar
        </Button>
        <EnviarPropostaPorEmail
          p={p}
          cliente={cliente}
          desativado={!pronto || ocupado}
          gerarPdf={() =>
            pdfDaProposta(propostaGravadaParaBase(p), cliente, p.endereco_id, vendedor.data)
          }
        />
        {podeCompartilhar && (
          <Button
            variante="secundario"
            onClick={() => void whatsapp()}
            disabled={!pronto || ocupado}
          >
            <MessageCircle className="size-4" aria-hidden /> Enviar por WhatsApp
          </Button>
        )}
      </div>
      {arquivoPronto && (
        <Aviso tipo="info">
          <span className="flex flex-wrap items-center gap-2">
            O PDF está pronto.
            <Button onClick={() => void compartilharPronto()}>
              <MessageCircle className="size-4" aria-hidden /> Escolher o WhatsApp
            </Button>
          </span>
        </Aviso>
      )}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
    </div>
  )
}
