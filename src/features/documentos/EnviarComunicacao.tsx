import { FunctionsHttpError } from '@supabase/supabase-js'
import { Mail, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Textarea } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Modal } from '@/components/ui/Modal'
import { emailsInvalidos, juntarEmails } from '@/lib/emails'
import { mensagemDeErro } from '@/lib/erros'
import { supabase } from '@/lib/supabase'
import { UNIDADE } from '@/lib/unidade'

import { usePerfil } from '../auth/useAuth'
import { paraBase64, useEmailsDocumentos, useUltimoEnvioDocumentos } from '../certificados/api'
import { trocarTratamento, tratamentoDe, type Tratamento } from '../propostas/saudacao'
import type { Comunicacao } from './comunicacaoApi'
import { datasDaComunicacao, lerConteudo, linhasDeDatas } from './comunicacaoModelos'

/** O PDF e o nome do arquivo (o gerador só é baixado quando alguém pede). */
async function pdfDaComunicacao(c: Comunicacao) {
  const { gerarPdfComunicacao, nomeArquivoComunicacao } = await import('./comunicacaoPdf')
  return { blob: await gerarPdfComunicacao(c), nome: `${nomeArquivoComunicacao(c)}.pdf` }
}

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

/**
 * Botões "Enviar por WhatsApp" e "Enviar por e-mail" da comunicação de serviço, iguais
 * aos da proposta. `obter` devolve a comunicação gravada (na tela de emissão, salva
 * antes); null quando falta algo no formulário (a própria tela mostra o erro).
 */
export function EnviarComunicacao({
  obter,
  desativado,
}: {
  obter: () => Promise<Comunicacao | null>
  desativado?: boolean
}) {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<'whatsapp' | 'email' | null>(null)
  const [arquivoPronto, setArquivoPronto] = useState<File | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [paraEmail, setParaEmail] = useState<Comunicacao | null>(null)
  // Compartilhar arquivo só existe no celular (Android e iPhone), como na proposta.
  const [podeCompartilhar] = useState(
    () =>
      typeof navigator !== 'undefined' &&
      window.matchMedia('(pointer: coarse)').matches &&
      !!navigator.canShare?.({
        files: [new File([''], 'teste.pdf', { type: 'application/pdf' })],
      }),
  )

  /**
   * "Enviar por WhatsApp": no celular, monta o PDF e abre o compartilhar do próprio
   * celular, onde se escolhe o WhatsApp Business (ou o pessoal) e o contato. No
   * computador, baixa o PDF e abre o WhatsApp Web para anexá-lo.
   */
  async function whatsapp() {
    setErro(null)
    setAviso(null)
    setArquivoPronto(null)
    // No computador a aba abre já no clique (senão o navegador bloqueia).
    const aba = podeCompartilhar ? null : window.open('', '_blank')
    setOcupado('whatsapp')
    try {
      const c = await obter()
      if (!c) {
        aba?.close()
        return
      }
      const { blob, nome } = await pdfDaComunicacao(c)
      if (!podeCompartilhar) {
        baixar(blob, nome)
        if (aba) aba.location.href = 'https://web.whatsapp.com/'
        setAviso(
          `O PDF "${nome}" foi baixado. ${
            aba ? 'O WhatsApp Web abriu em outra aba' : 'Abra o WhatsApp Web (web.whatsapp.com)'
          }: escolha o contato e anexe o arquivo (clipe → Documento).`,
        )
        return
      }
      const arquivo = new File([blob], nome, { type: 'application/pdf' })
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
    } catch (e) {
      aba?.close()
      setErro(mensagemDeErro(e))
    } finally {
      setOcupado(null)
    }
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

  async function email() {
    setErro(null)
    setAviso(null)
    setOcupado('email')
    try {
      const c = await obter()
      if (c) setParaEmail(c)
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setOcupado(null)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variante="secundario"
          disabled={desativado || !!ocupado}
          onClick={() => void whatsapp()}
        >
          <MessageCircle className="size-4" aria-hidden />
          {ocupado === 'whatsapp' ? 'Montando o PDF…' : 'Enviar por WhatsApp'}
        </Button>
        <Button
          variante="secundario"
          disabled={desativado || !!ocupado}
          onClick={() => void email()}
        >
          <Mail className="size-4" aria-hidden />
          {ocupado === 'email' ? 'Salvando…' : 'Enviar por e-mail'}
        </Button>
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
      {aviso && <Aviso tipo="info">{aviso}</Aviso>}
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {/* Fora do <form> da emissão: Enter num campo daqui não pode salvar o comunicado. */}
      {createPortal(
        <Modal
          aberto={!!paraEmail}
          aoFechar={() => setParaEmail(null)}
          titulo="Enviar comunicação por e-mail"
        >
          {paraEmail && (
            <FormularioEmail
              key={paraEmail.id}
              c={paraEmail}
              aoTerminar={() => setParaEmail(null)}
            />
          )}
        </Modal>,
        document.body,
      )}
    </div>
  )
}

function FormularioEmail({ c, aoTerminar }: { c: Comunicacao; aoTerminar: () => void }) {
  const perfil = usePerfil()
  const emails = useEmailsDocumentos(c.cliente_id)
  const ultimo = useUltimoEnvioDocumentos(c.cliente_id, c.endereco_id)
  const conteudo = lerConteudo(c.conteudo)
  // "Aviso - Desinsetização" → "Desinsetização" (o mesmo que a função põe no e-mail).
  const servico = (conteudo.subtitulo.trim() || c.titulo).replace(/^aviso\s*[-–:]\s*/i, '')
  const datas = linhasDeDatas(datasDaComunicacao(c.data, conteudo))
  const varias = datasDaComunicacao(c.data, conteudo).length > 1
  const local = conteudo.local.trim()

  const [assunto, setAssunto] = useState(
    `Comunicação de serviço${servico ? ` – ${servico}` : ''} – ${UNIDADE.nome}`,
  )
  const [mensagem, setMensagem] = useState(
    `Encaminhamos em anexo a comunicação do serviço${servico ? ` de ${servico.toLowerCase()}` : ''}` +
      ` agendado para ${varias ? 'os dias' : 'o dia'} ${datas.join('; ')}` +
      `${local ? `, em ${local}` : ''}. Nela estão os técnicos autorizados, como preparar o ` +
      'local e os cuidados depois do serviço.\n\nQualquer dúvida, estamos à disposição.',
  )
  const [para, setPara] = useState<string | null>(null)
  const [saudacao, setSaudacao] = useState<string | null>(null)
  const [etapa, setEtapa] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(
    null,
  )

  if (emails.isPending || ultimo.isPending) return <Carregando />

  const padrao = ultimo.data || juntarEmails(emails.data?.emails ?? [])
  const destinatarios = para ?? padrao
  const nome = saudacao ?? c.cliente_nome
  const tratamento = tratamentoDe(nome)
  const invalidos = emailsInvalidos(destinatarios)

  async function enviar() {
    setResultado(null)
    try {
      setEtapa('Montando o PDF…')
      const { blob } = await pdfDaComunicacao(c)
      const pdf = paraBase64(new Uint8Array(await blob.arrayBuffer()))
      setEtapa('Enviando o e-mail…')
      const { data, error } = await supabase.functions.invoke('comunicacoes', {
        body: {
          acao: 'enviar',
          comunicacaoId: c.id,
          para: destinatarios.trim() || undefined,
          assunto: assunto.trim(),
          mensagem,
          saudacao: nome.trim(),
          pdf,
        },
      })
      if (error) {
        const detalhe =
          error instanceof FunctionsHttpError
            ? ((await error.context.json().catch(() => null)) as { erro?: string } | null)
            : null
        throw new Error(detalhe?.erro ?? 'Não foi possível falar com o servidor de e-mail.')
      }
      const r = data as { para: string[]; de: string }
      setResultado({
        tipo: 'sucesso',
        texto: `Enviada para ${juntarEmails(r.para)}, saindo de ${r.de} (com cópia oculta para você e o ADM). Está em E-mails enviados.`,
      })
    } catch (e) {
      setResultado({ tipo: 'erro', texto: mensagemDeErro(e) })
    } finally {
      setEtapa(null)
    }
  }

  const enviando = etapa !== null

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        Sai do seu e-mail,{' '}
        <strong>
          {perfil.nome}
          {perfil.email ? ` (${perfil.email})` : ''}
        </strong>
        , com cópia oculta para você e o ADM. A comunicação vai em PDF anexada.
      </p>

      <Campo
        rotulo="Para"
        htmlFor="para-comunicacao"
        dica={
          ultimo.data
            ? 'O mesmo do último envio deste endereço. Separe vários com ;'
            : 'Veio do cadastro do cliente (nunca o e-mail do financeiro). Separe vários com ;'
        }
        erro={invalidos.length ? `E-mail com erro: ${invalidos.join(', ')}` : undefined}
      >
        <Input
          id="para-comunicacao"
          type="text"
          inputMode="email"
          autoComplete="off"
          value={destinatarios}
          disabled={enviando}
          onChange={(e) => setPara(e.target.value)}
        />
      </Campo>

      <Campo rotulo="Assunto" htmlFor="assunto-comunicacao">
        <Input
          id="assunto-comunicacao"
          type="text"
          autoComplete="off"
          maxLength={200}
          value={assunto}
          disabled={enviando}
          onChange={(e) => setAssunto(e.target.value)}
        />
      </Campo>

      <Campo
        rotulo="Saudação"
        htmlFor="saudacao-comunicacao"
        dica={`O e-mail começa com “Olá${nome.trim() ? `, ${nome.trim()}` : ''}!”. Corrija o nome se precisar.`}
      >
        <div className="flex gap-2">
          <Input
            id="saudacao-comunicacao"
            type="text"
            autoComplete="off"
            className="min-w-0 flex-1"
            value={nome}
            disabled={enviando}
            onChange={(e) => setSaudacao(e.target.value)}
          />
          {(['Sr.', 'Sra.'] as Tratamento[]).map((t) => (
            <Button
              key={t}
              type="button"
              variante={tratamento === t ? 'primario' : 'secundario'}
              aria-pressed={tratamento === t}
              disabled={enviando}
              onClick={() => setSaudacao(trocarTratamento(nome, tratamento === t ? null : t))}
            >
              {t}
            </Button>
          ))}
        </div>
      </Campo>

      <Campo
        rotulo={`Texto (vem depois de “Olá${nome.trim() ? `, ${nome.trim()}` : ''}!”)`}
        htmlFor="texto-comunicacao"
        dica="Pode mudar à vontade. Deixe uma linha em branco para começar outro parágrafo. Abaixo vão o serviço, as datas, o local e a sua assinatura."
      >
        <Textarea
          id="texto-comunicacao"
          rows={6}
          value={mensagem}
          disabled={enviando}
          onChange={(e) => setMensagem(e.target.value)}
        />
      </Campo>

      {resultado && <Aviso tipo={resultado.tipo}>{resultado.texto}</Aviso>}

      <div className="flex flex-wrap gap-2">
        {resultado?.tipo === 'sucesso' ? (
          <Button onClick={aoTerminar}>Fechar</Button>
        ) : (
          <Button
            disabled={
              enviando || mensagem.trim().length < 5 || !destinatarios.trim() || !!invalidos.length
            }
            onClick={() => void enviar()}
          >
            <Mail className="size-4" aria-hidden />
            {etapa ?? 'Enviar'}
          </Button>
        )}
      </div>
    </div>
  )
}
