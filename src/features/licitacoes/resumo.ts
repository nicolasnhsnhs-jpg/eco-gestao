/*
 * Resumo do pregão (página de cada licitação). O Administrador analisa o edital na IA
 * dele e cola a resposta aqui; o sistema separa cada assunto no seu campo.
 * O resumo fica em public.licitacoes.resumo como {chave: texto}.
 */

export type Secao = {
  chave: string
  titulo: string
  /** O que pedir à IA nesse assunto (vai no "Copiar pedido para a IA"). */
  pedido: string
  /** Outros jeitos de a IA escrever o título. */
  outrosNomes?: string[]
}

export const SECOES: readonly Secao[] = [
  {
    chave: 'objeto',
    titulo: 'Objeto e itens',
    pedido: 'o que será contratado, itens/lotes com quantidades e unidades',
    outrosNomes: ['objeto', 'itens', 'lotes', 'itens e lotes', 'objeto e lotes'],
  },
  {
    chave: 'valores',
    titulo: 'Valores',
    pedido:
      'valor estimado total e por item/lote, valor máximo aceitável, intervalo mínimo de lances',
    outrosNomes: ['valor', 'valor estimado', 'preços', 'precos', 'orçamento', 'orcamento'],
  },
  {
    chave: 'disputa',
    titulo: 'Disputa',
    pedido:
      'data e hora da sessão, portal, prazo para enviar proposta e documentos, modo de disputa, prazo para impugnação e esclarecimentos',
    outrosNomes: ['sessão', 'sessao', 'datas', 'sessão pública', 'datas e prazos', 'cronograma'],
  },
  {
    chave: 'julgamento',
    titulo: 'Proposta e julgamento',
    pedido:
      'critério de julgamento, o que a proposta precisa conter, validade da proposta, amostra ou planilha de custos',
    outrosNomes: ['julgamento', 'proposta', 'critério de julgamento', 'criterio de julgamento'],
  },
  {
    chave: 'execucao',
    titulo: 'Execução e entrega',
    pedido:
      'prazo para começar, frequência dos serviços, prazo de entrega/execução, local, horário, materiais e equipe exigidos',
    outrosNomes: [
      'entrega',
      'execução',
      'prazo de entrega',
      'prazos',
      'local de execução',
      'prestação do serviço',
    ],
  },
  {
    chave: 'pagamento',
    titulo: 'Pagamento',
    pedido: 'prazo e forma de pagamento, nota fiscal, medição, reajuste, retenções',
    outrosNomes: ['pagamentos', 'forma de pagamento', 'condições de pagamento', 'faturamento'],
  },
  {
    chave: 'vigencia',
    titulo: 'Vigência',
    pedido: 'duração do contrato ou da ata, prorrogação, se é registro de preços',
    outrosNomes: [
      'vigência do contrato',
      'prazo de vigência',
      'contrato',
      'ata de registro de preços',
    ],
  },
  {
    chave: 'habilitacao',
    titulo: 'Habilitação',
    pedido:
      'documentos jurídicos, fiscais, trabalhistas e econômico-financeiros exigidos (certidões, balanço, índices)',
    outrosNomes: ['documentos de habilitação', 'documentação', 'documentos exigidos'],
  },
  {
    chave: 'tecnico',
    titulo: 'Exigências técnicas',
    pedido:
      'licenças (ambiental, sanitária), responsável técnico e conselho (CRQ, CRBio, CREA), atestados de capacidade técnica, visita técnica, produtos registrados na Anvisa',
    outrosNomes: [
      'qualificação técnica',
      'qualificacao tecnica',
      'requisitos técnicos',
      'exigências técnicas e licenças',
      'capacidade técnica',
    ],
  },
  {
    chave: 'garantia',
    titulo: 'Garantia',
    pedido: 'garantia da proposta ou do contrato (percentual e forma)',
    outrosNomes: ['garantia contratual', 'garantias'],
  },
  {
    chave: 'penalidades',
    titulo: 'Multas e penalidades',
    pedido: 'multas por atraso ou descumprimento, impedimento de licitar',
    outrosNomes: ['penalidades', 'multas', 'sanções', 'sancoes', 'sanções administrativas'],
  },
  {
    chave: 'atencao',
    titulo: 'Pontos de atenção',
    pedido:
      'riscos, exigências fora do comum, o que pode nos desclassificar, dúvidas para pedir esclarecimento',
    outrosNomes: ['atenção', 'riscos', 'observações importantes', 'alertas', 'cuidados'],
  },
  {
    chave: 'anotacoes',
    titulo: 'Minhas anotações',
    pedido: '',
    outrosNomes: ['anotações', 'observações', 'outros', 'outras informações'],
  },
]

export type Resumo = Record<string, string>

/** O resumo como veio do banco (só os textos). */
export function lerResumo(valor: unknown): Resumo {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {}
  const r: Resumo = {}
  for (const [k, v] of Object.entries(valor)) if (typeof v === 'string') r[k] = v
  return r
}

/** Quantos assuntos já têm texto. */
export const assuntosPreenchidos = (r: Resumo) =>
  SECOES.filter((s) => (r[s.chave] ?? '').trim()).length

/** Texto para colar na IA junto com os arquivos do edital. */
export function pedidoParaIa(dados: { objeto: string; orgao: string; municipio: string }): string {
  const linhas = [
    'Analise o edital e os anexos que estou enviando (licitação de uma empresa de controle de pragas, limpeza de caixas d’água, sucção de fossa, desentupimento e serviços ambientais).',
    `Licitação: ${dados.objeto}`,
    `Órgão: ${dados.orgao} (${dados.municipio})`,
    '',
    'Responda em português, só com o que está nos documentos, citando item/cláusula e página quando der. Se algo não aparecer, escreva "Não informado".',
    'Use exatamente estes títulos, cada um numa linha começando com "## ", nesta ordem:',
    '',
  ]
  for (const s of SECOES) {
    if (!s.pedido) continue
    linhas.push(`## ${s.titulo}`, `(${s.pedido})`, '')
  }
  return linhas.join('\n').trim()
}

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const NOMES = new Map<string, string>()
for (const s of SECOES) {
  NOMES.set(normalizar(s.titulo), s.chave)
  for (const n of s.outrosNomes ?? []) NOMES.set(normalizar(n), s.chave)
}

/**
 * Se a linha é um título de assunto ("## Pagamento", "**3. Pagamento:**",
 * "PAGAMENTO: 30 dias"), devolve a chave e o que veio depois dos dois-pontos.
 */
export function tituloDaLinha(linha: string): { chave: string; resto: string } | null {
  const limpa = linha
    .trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^[-•*]\s*/, '')
    .replace(/^\d{1,2}\s*[).:-]\s*/, '')
    .replace(/\*\*/g, '')
    .trim()
  if (!limpa) return null
  const doisPontos = limpa.indexOf(':')
  const cabeca = doisPontos >= 0 ? limpa.slice(0, doisPontos) : limpa
  // Título de verdade é curto; uma frase comprida com "pagamento" no meio não é.
  if (cabeca.length > 45) return null
  const chave = NOMES.get(normalizar(cabeca))
  if (!chave) return null
  // Sem dois-pontos, só vale se a linha toda for o título (ou estiver marcada como título).
  const marcada = /^\s*(#|\*\*|\d{1,2}\s*[).])/.test(linha)
  if (doisPontos < 0 && !marcada && normalizar(limpa) !== normalizar(cabeca)) return null
  return { chave, resto: doisPontos >= 0 ? limpa.slice(doisPontos + 1).trim() : '' }
}

/**
 * Separa a resposta da IA nos assuntos. O texto antes do primeiro título (ou de um
 * título que não é dos nossos) vai para "Minhas anotações". Linhas "(...)" que
 * repetem o pedido são tiradas.
 */
export function separarResposta(texto: string): Resumo {
  const partes: Record<string, string[]> = {}
  let atual = 'anotacoes'
  for (const linha of texto.replace(/\r\n?/g, '\n').split('\n')) {
    const t = tituloDaLinha(linha)
    if (t) {
      atual = t.chave
      partes[atual] ??= []
      if (t.resto) partes[atual].push(t.resto)
      continue
    }
    ;(partes[atual] ??= []).push(linha)
  }
  const r: Resumo = {}
  for (const [chave, linhas] of Object.entries(partes)) {
    const s = linhas
      .join('\n')
      .replace(/^\s*\n+|\n+\s*$/g, '')
      .trim()
    if (s) r[chave] = s
  }
  return r
}

/** Junta o colado ao que já estava: assunto que veio na resposta substitui o antigo. */
export function juntarResumo(antes: Resumo, novo: Resumo): Resumo {
  const r = { ...antes }
  for (const [k, v] of Object.entries(novo)) {
    if (k === 'anotacoes' && antes.anotacoes?.trim()) r[k] = `${antes.anotacoes.trim()}\n\n${v}`
    else r[k] = v
  }
  return r
}
