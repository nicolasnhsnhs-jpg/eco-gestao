// Peças da busca de licitações no PNCP (função "licitacoes"), sem nada do Deno, para a
// tela e os testes usarem as mesmas regras.
//
// API pública de consulta do PNCP (sem login):
//   GET https://pncp.gov.br/api/consulta/v1/contratacoes/proposta
//       ?dataFinal=AAAAMMDD&uf=RS&pagina=1&tamanhoPagina=50
// devolve as contratações com proposta aberta que encerram até dataFinal. O máximo é
// 50 por página; cada página leva de 10 a 30 s e pedir rápido demais dá HTTP 429.

export const URL_PNCP_PROPOSTAS = 'https://pncp.gov.br/api/consulta/v1/contratacoes/proposta'
export const TAMANHO_PAGINA = 50

/** Contratação como vem do PNCP (só o que usamos). */
export type ContratacaoPncp = {
  numeroControlePNCP: string
  anoCompra?: number | null
  sequencialCompra?: number | null
  numeroCompra?: string | null
  processo?: string | null
  objetoCompra?: string | null
  informacaoComplementar?: string | null
  modalidadeNome?: string | null
  situacaoCompraNome?: string | null
  srp?: boolean | null
  valorTotalEstimado?: number | null
  dataPublicacaoPncp?: string | null
  dataAberturaProposta?: string | null
  dataEncerramentoProposta?: string | null
  linkSistemaOrigem?: string | null
  orgaoEntidade?: { cnpj?: string | null; razaoSocial?: string | null } | null
  unidadeOrgao?: {
    nomeUnidade?: string | null
    municipioNome?: string | null
    ufSigla?: string | null
  } | null
}

export type PaginaPncp = {
  data?: ContratacaoPncp[]
  totalRegistros?: number
  totalPaginas?: number
}

/**
 * Texto para comparar: minúsculas, sem acento, sem apóstrofo, só letras e números.
 * "Caixas D'Água" → "caixas dagua"; "ar-condicionado" → "ar condicionado".
 */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’‘`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bd agua\b/g, 'dagua')
    .trim()
}

/**
 * Palavras da lista que aparecem no texto. Cada palavra tem de começar no início de
 * uma palavra do texto, mas pode terminar no meio ("dedetiza" acha "dedetização",
 * "fossa" acha "fossas", mas "ralo" não acha "intervalo").
 */
export function palavrasEncontradas(texto: string, palavras: readonly string[]): string[] {
  const alvo = ` ${normalizar(texto)}`
  return palavras.filter((p) => {
    const n = normalizar(p)
    return n.length >= 3 && alvo.includes(` ${n}`)
  })
}

/** Data do PNCP (horário de Brasília, sem fuso) → ISO com -03:00. */
export function dataPncp(valor: string | null | undefined): string | null {
  if (!valor) return null
  const m = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}(?::\d{2})?))?/.exec(valor)
  if (!m) return null
  const hora = m[2] ? (m[2].length === 5 ? `${m[2]}:00` : m[2]) : '00:00:00'
  return `${m[1]}T${hora}-03:00`
}

/** Página da contratação no PNCP (edital e anexos), pelo número de controle. */
export function linkPncp(c: ContratacaoPncp): string {
  // 87612826000190-1-000123/2026 → /app/editais/87612826000190/2026/123
  const m = /^(\d{14})-\d+-0*(\d+)\/(\d{4})$/.exec(c.numeroControlePNCP ?? '')
  if (m) return `https://pncp.gov.br/app/editais/${m[1]}/${m[3]}/${m[2]}`
  const cnpj = c.orgaoEntidade?.cnpj
  if (cnpj && c.anoCompra && c.sequencialCompra)
    return `https://pncp.gov.br/app/editais/${cnpj}/${c.anoCompra}/${c.sequencialCompra}`
  return ''
}

/** "[Portal de Compras Públicas] - Objeto..." → "Objeto..." (o portal já sai no link). */
export function limparObjeto(objeto: string): string {
  return objeto.replace(/^\s*\[[^\]]{3,60}\]\s*[-–:]?\s*/, '').trim()
}

/** Linha de public.licitacoes (sem as colunas que o Administrador preenche). */
export function linhaDaContratacao(c: ContratacaoPncp, palavras: string[]) {
  return {
    numero_controle_pncp: c.numeroControlePNCP,
    orgao: c.orgaoEntidade?.razaoSocial?.trim() ?? '',
    orgao_cnpj: c.orgaoEntidade?.cnpj ?? '',
    unidade: c.unidadeOrgao?.nomeUnidade?.trim() ?? '',
    municipio: c.unidadeOrgao?.municipioNome ?? '',
    uf: c.unidadeOrgao?.ufSigla ?? '',
    modalidade: c.modalidadeNome ?? '',
    numero: c.numeroCompra ?? '',
    processo: c.processo ?? '',
    objeto: c.objetoCompra?.trim() ?? '',
    informacao: (c.informacaoComplementar ?? '').trim().slice(0, 4000),
    valor_estimado: typeof c.valorTotalEstimado === 'number' ? c.valorTotalEstimado : null,
    registro_precos: !!c.srp,
    situacao_pncp: c.situacaoCompraNome ?? '',
    publicada_em: dataPncp(c.dataPublicacaoPncp),
    abertura_proposta: dataPncp(c.dataAberturaProposta),
    encerramento_proposta: dataPncp(c.dataEncerramentoProposta),
    link_origem: c.linkSistemaOrigem?.trim() ?? '',
    link_pncp: linkPncp(c),
    palavras,
  }
}

/** Contratações da página que são do ramo, já no formato da tabela. */
export function licitacoesDoRamo(pagina: PaginaPncp, palavras: readonly string[]) {
  const linhas = []
  for (const c of pagina.data ?? []) {
    if (!c?.numeroControlePNCP) continue
    const achadas = palavrasEncontradas(
      `${c.objetoCompra ?? ''} ${c.informacaoComplementar ?? ''}`,
      palavras,
    )
    if (achadas.length) linhas.push(linhaDaContratacao(c, achadas))
  }
  return linhas
}

/** "20261209" a partir de uma data. */
export function dataAmd(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, '')
}

/**
 * Até quantos dias para a frente a proposta pode encerrar (pedido de 09/12: no máximo
 * um mês, para não sobrecarregar; credenciamento aberto por anos fica de fora).
 */
export const DIAS_PARA_FRENTE = 30

/** Endereço de uma página da consulta (propostas abertas que encerram em até 30 dias). */
export function urlPagina(uf: string, pagina: number, hoje = new Date()): string {
  const limite = new Date(hoje.getTime() + DIAS_PARA_FRENTE * 24 * 60 * 60 * 1000)
  const q = new URLSearchParams({
    dataFinal: dataAmd(limite),
    uf,
    pagina: String(pagina),
    tamanhoPagina: String(TAMANHO_PAGINA),
  })
  return `${URL_PNCP_PROPOSTAS}?${q}`
}
