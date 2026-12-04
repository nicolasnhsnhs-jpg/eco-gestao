import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { Mail } from 'lucide-react'
import { useState } from 'react'

import { Aviso } from '@/components/ui/Aviso'
import { Button } from '@/components/ui/Button'
import { Campo, Input, Select, Textarea } from '@/components/ui/Campo'
import { Carregando } from '@/components/ui/Carregando'
import { Modal } from '@/components/ui/Modal'
import { formatarData } from '@/lib/datas'
import { formatarReais } from '@/lib/dinheiro'
import { juntarEmails } from '@/lib/emails'
import { mensagemDeErro } from '@/lib/erros'
import { supabase } from '@/lib/supabase'

import { paraBase64, useEmailsDocumentos } from '../certificados/api'
import type { ClienteCompleto } from '../clientes/api'
import { buscarProposta, NOME_SITUACAO_PROPOSTA, type PropostaCompleta } from './api'
import {
  buscarVendedorPdf,
  copiarPropostaNoDrive,
  pdfDaProposta,
  propostaGravadaParaBase,
} from './pdf/usoPdf'
import { tratamentoDe, trocarTratamento, type Tratamento } from './saudacao'

/** Começos prontos do e-mail (o primeiro é o padrão); o texto continua editável na janela. */
const MODELOS = {
  nova: {
    nome: 'Proposta nova',
    texto:
      'Conforme conversamos, estou encaminhando em anexo a nossa proposta para o serviço ' +
      'solicitado.\n\nAguardo seu retorno para seguirmos com o agendamento ou esclarecer dúvidas.',
  },
  vencimento: {
    nome: 'Certificado vencendo ou vencido',
    texto:
      'Verificamos que o certificado está próximo do vencimento ou já venceu. Por conta disso, ' +
      'estou encaminhando em anexo uma proposta atualizada para refazermos o serviço.\n\n' +
      'Aguardo seu retorno para seguirmos com o agendamento ou esclarecer dúvidas.',
  },
  livre: { nome: 'Escrever do zero', texto: '' },
} as const
type Modelo = keyof typeof MODELOS

/** Quantas propostas a mais cabem no mesmo e-mail (a função "propostas" confere). */
const MAXIMO_OUTRAS = 5

/**
 * Botão "Enviar por e-mail" da proposta: manda o PDF ao cliente no e-mail bonito (igual ao
 * do certificado), saindo do e-mail do vendedor da proposta, com ele em cópia oculta.
 * Quem envia escolhe/edita o início do texto e pode juntar outras propostas do mesmo
 * cliente no mesmo e-mail (ex.: desinsetização + limpeza de reservatório), um PDF de cada.
 */
export function EnviarPropostaPorEmail({
  p,
  cliente,
  gerarPdf,
  desativado,
}: {
  p: PropostaCompleta
  cliente: ClienteCompleto | null | undefined
  gerarPdf: () => Promise<Blob>
  desativado?: boolean
}) {
  const [aberto, setAberto] = useState(false)
  return (
    <>
      <Button variante="secundario" disabled={desativado} onClick={() => setAberto(true)}>
        <Mail className="size-4" aria-hidden /> Enviar por e-mail
      </Button>
      <Modal aberto={aberto} aoFechar={() => setAberto(false)} titulo="Enviar proposta por e-mail">
        <Formulario
          p={p}
          cliente={cliente}
          gerarPdf={gerarPdf}
          aoTerminar={() => setAberto(false)}
        />
      </Modal>
    </>
  )
}

/** Nome e e-mail do vendedor da proposta (de onde o e-mail sai). */
function useRemetente(id: string | null | undefined) {
  return useQuery({
    queryKey: ['equipe', 'email', id],
    enabled: !!id,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('perfis')
        .select('nome, email')
        .eq('id', id!)
        .maybeSingle()
      return data
    },
  })
}

/**
 * As outras propostas do mesmo cliente que podem ir junto: só as que ainda esperam
 * resposta (enviadas, também as que passaram da validade), mais novas primeiro, com os
 * serviços de cada uma para saber qual é qual. Aprovada (agendada/realizada) ou recusada
 * não aparece: não faz sentido mandar de novo.
 */
function useOutrasDoCliente(p: PropostaCompleta) {
  return useQuery({
    queryKey: ['propostas', 'para-juntar', p.cliente_id, p.id],
    enabled: !!p.cliente_id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('v_propostas')
        .select(
          'id, numero, status, situacao, data_envio, valor_total, itens:proposta_itens(titulo, descricao, ordem)',
        )
        .eq('cliente_id', p.cliente_id!)
        .neq('id', p.id)
        .eq('status', 'enviada')
        .not('data_envio', 'is', null)
        .order('data_envio', { ascending: false })
        .order('numero', { ascending: false })
        .limit(20)
      if (error) throw error
      // a view deixa tudo como "pode ser nulo"; numa proposta gravada id e número existem
      return data.map((o) => ({
        ...o,
        id: o.id!,
        numero: o.numero ?? '',
        servicos: [...o.itens]
          .sort((a, b) => a.ordem - b.ordem)
          .map((i) => (i.titulo || i.descricao).trim())
          .filter((x, i, lista) => x && lista.indexOf(x) === i),
      }))
    },
  })
}

function Formulario({
  p,
  cliente,
  gerarPdf,
  aoTerminar,
}: {
  p: PropostaCompleta
  cliente: ClienteCompleto | null | undefined
  gerarPdf: () => Promise<Blob>
  aoTerminar: () => void
}) {
  const qc = useQueryClient()
  const emails = useEmailsDocumentos(p.cliente_id ?? undefined)
  const remetente = useRemetente(p.vendedor_id)
  const outras = useOutrasDoCliente(p)
  const [juntas, setJuntas] = useState<string[]>([])
  const [modelo, setModelo] = useState<Modelo>('nova')
  const [mensagem, setMensagem] = useState<string>(MODELOS.nova.texto)
  const [para, setPara] = useState<string | null>(null)
  const [saudacao, setSaudacao] = useState<string | null>(null)
  const [etapa, setEtapa] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(
    null,
  )

  if (emails.isPending || remetente.isPending) return <Carregando />

  const padrao = p.contato_email?.trim()
    ? p.contato_email.trim()
    : juntarEmails(emails.data?.emails ?? [])
  const destinatarios = para ?? padrao
  const nomeCliente = p.contato_nome?.trim() || p.cliente?.nome_fantasia || p.cliente?.nome || ''
  const nome = saudacao ?? nomeCliente
  const tratamento = tratamentoDe(nome)

  function trocarModelo(m: Modelo) {
    setModelo(m)
    setMensagem(MODELOS[m].texto)
  }

  function alternar(id: string) {
    setJuntas((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]))
  }

  /** PDF de outra proposta do cliente, igual ao do botão "Baixar" dela. */
  async function pdfDeOutra(id: string) {
    const outra = await qc.fetchQuery({
      queryKey: ['propostas', 'uma', id],
      queryFn: () => buscarProposta(id),
    })
    if (!outra) throw new Error('Uma das propostas escolhidas não foi encontrada.')
    const vendedor = outra.vendedor_id
      ? await qc.fetchQuery({
          queryKey: ['equipe', 'contato', outra.vendedor_id],
          queryFn: () => buscarVendedorPdf(outra.vendedor_id!),
          staleTime: 5 * 60_000,
        })
      : null
    const blob = await pdfDaProposta(
      propostaGravadaParaBase(outra),
      cliente,
      outra.endereco_id,
      vendedor,
    )
    copiarPropostaNoDrive(outra.id, blob)
    return paraBase64(new Uint8Array(await blob.arrayBuffer()))
  }

  async function enviar() {
    setResultado(null)
    try {
      setEtapa('Montando o PDF…')
      const pdf = paraBase64(new Uint8Array(await (await gerarPdf()).arrayBuffer()))
      const escolhidas = (outras.data ?? []).filter((o) => juntas.includes(o.id))
      const pdfsOutras: { propostaId: string; pdf: string }[] = []
      for (const [i, o] of escolhidas.entries()) {
        setEtapa(`Montando o PDF ${i + 2} de ${escolhidas.length + 1}…`)
        pdfsOutras.push({ propostaId: o.id, pdf: await pdfDeOutra(o.id) })
      }
      setEtapa('Enviando o e-mail…')
      const { data, error } = await supabase.functions.invoke('propostas', {
        body: {
          acao: 'enviar',
          propostaId: p.id,
          para: destinatarios.trim() || undefined,
          mensagem,
          saudacao: nome.trim(),
          pdf,
          outras: pdfsOutras.length ? pdfsOutras : undefined,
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
        texto: `${
          escolhidas.length
            ? `Propostas ${[p.numero, ...escolhidas.map((o) => o.numero)].join(', ')} enviadas`
            : 'Enviada'
        } para ${juntarEmails(r.para)}, saindo de ${r.de} (com cópia oculta para ele).`,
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
        Sai do e-mail de{' '}
        <strong>
          {remetente.data
            ? `${remetente.data.nome}${remetente.data.email ? ` (${remetente.data.email})` : ''}`
            : (p.vendedor?.nome ?? 'vendedor da proposta')}
        </strong>
        , o vendedor da proposta, que recebe uma cópia oculta. A proposta {p.numero} vai em PDF
        anexada.
      </p>

      {!!outras.data?.length && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Mandar junto, no mesmo e-mail</legend>
          <p className="text-sm text-texto-suave">
            Outras propostas deste cliente. Cada uma vai no seu PDF, e o e-mail mostra os dados de
            todas.
          </p>
          <ul className="flex flex-col divide-y divide-borda rounded-xl border border-borda">
            {outras.data.map((o) => {
              const marcada = juntas.includes(o.id)
              const cheio = !marcada && juntas.length >= MAXIMO_OUTRAS
              const situacao = (o.situacao ?? o.status) as keyof typeof NOME_SITUACAO_PROPOSTA
              return (
                <li key={o.id}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      className="mt-1 size-5 shrink-0 accent-verde"
                      checked={marcada}
                      disabled={enviando || cheio}
                      onChange={() => alternar(o.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        Proposta {o.numero}
                        <span className="font-normal text-texto-suave">
                          {' '}
                          · {formatarData(o.data_envio)} · {NOME_SITUACAO_PROPOSTA[situacao]} ·{' '}
                          {formatarReais(o.valor_total)}
                        </span>
                      </span>
                      {!!o.servicos.length && (
                        <span className="block text-sm text-texto-suave">
                          {o.servicos.join(' · ')}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          {juntas.length >= MAXIMO_OUTRAS && (
            <p className="text-sm text-texto-suave">
              Dá para mandar até {MAXIMO_OUTRAS + 1} propostas no mesmo e-mail.
            </p>
          )}
        </fieldset>
      )}

      <Campo rotulo="Início do e-mail" htmlFor="modelo-email">
        <Select
          id="modelo-email"
          value={modelo}
          disabled={enviando}
          onChange={(e) => trocarModelo(e.target.value as Modelo)}
        >
          {(Object.keys(MODELOS) as Modelo[]).map((m) => (
            <option key={m} value={m}>
              {MODELOS[m].nome}
            </option>
          ))}
        </Select>
      </Campo>

      <Campo
        rotulo="Saudação"
        htmlFor="saudacao-email"
        dica={`O e-mail começa com “Olá${nome.trim() ? `, ${nome.trim()}` : ''}!”. Corrija o nome se precisar.`}
      >
        <div className="flex gap-2">
          <Input
            id="saudacao-email"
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
        htmlFor="texto-email"
        dica="Pode mudar à vontade. Deixe uma linha em branco para começar outro parágrafo. Abaixo vão os dados da proposta e a sua assinatura."
      >
        <Textarea
          id="texto-email"
          rows={6}
          value={mensagem}
          disabled={enviando}
          onChange={(e) => setMensagem(e.target.value)}
        />
      </Campo>

      <Campo
        rotulo="Para"
        htmlFor="para-proposta"
        dica={
          p.contato_email
            ? 'Veio do A/C da proposta. Separe vários com ;'
            : 'Veio do cadastro do cliente (nunca o e-mail do financeiro). Separe vários com ;'
        }
      >
        <Input
          id="para-proposta"
          type="text"
          inputMode="email"
          autoComplete="off"
          value={destinatarios}
          disabled={enviando}
          onChange={(e) => setPara(e.target.value)}
        />
      </Campo>

      {resultado && <Aviso tipo={resultado.tipo}>{resultado.texto}</Aviso>}

      <div className="flex flex-wrap gap-2">
        {resultado?.tipo === 'sucesso' ? (
          <Button onClick={aoTerminar}>Fechar</Button>
        ) : (
          <Button
            disabled={enviando || mensagem.trim().length < 5 || !destinatarios.trim()}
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
