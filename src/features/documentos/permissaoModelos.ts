/*
 * PET (Permissão de Entrada e Trabalho em espaço confinado, NR-33) e PT (Permissão
 * para Trabalho). Partiram dos formulários em papel da Eco Ambiental (PET.pdf e
 * PT 2026.pdf). O conteúdo de cada uma fica no jsonb "dados" da permissão; as
 * medições de gás da PET, no jsonb "medicoes" (preenchido pelo técnico no celular).
 */

export type TipoPermissao = 'pet' | 'pt'

export const NOME_TIPO: Record<TipoPermissao, string> = {
  pet: 'PET',
  pt: 'PT',
}

export const TITULO_TIPO: Record<TipoPermissao, string> = {
  pet: 'Permissão de Entrada e Trabalho',
  pt: 'Permissão para Trabalho',
}

export const SUBTITULO_TIPO: Record<TipoPermissao, string> = {
  pet: 'Espaço confinado · NR-33',
  pt: 'NR-33 · NR-35',
}

export const numeroPermissao = (a: { numero: number; ano: number }) =>
  // Número 0 = ainda não emitido (prévia): o banco dá o número ao salvar.
  a.numero ? `${String(a.numero).padStart(3, '0')}/${a.ano}` : `—/${a.ano}`

export const nomePermissao = (a: { tipo: string; numero: number; ano: number }) =>
  `${a.tipo === 'pt' ? 'PT' : 'PET'} Nº ${numeroPermissao(a)}`

// -----------------------------------------------------------------------------
// PET
// -----------------------------------------------------------------------------

export type Resposta = 'na' | 's' | 'n'
export const RESPOSTAS: { valor: Resposta; nome: string }[] = [
  { valor: 's', nome: 'Sim' },
  { valor: 'n', nome: 'Não' },
  { valor: 'na', nome: 'N/A' },
]
export const nomeResposta = (r: string | undefined) =>
  r === 's' ? 'S' : r === 'n' ? 'N' : r === 'na' ? 'N/A' : '-'

/** Procedimentos antes da entrada (os números são os do formulário em papel). */
export const PROCEDIMENTOS_PET = [
  { chave: 'isolamento', n: 1, nome: 'Isolamento' },
  { chave: 'bloqueios', n: 3, nome: 'Bloqueios, travamentos e etiquetagens' },
  { chave: 'purga', n: 4, nome: 'Purga e/ou lavagem' },
  { chave: 'ventilacao', n: 5, nome: 'Ventilação/exaustão (tipo, equipamento, tempo)' },
  { chave: 'iluminacao', n: 7, nome: 'Iluminação geral' },
  { chave: 'comunicacao', n: 8, nome: 'Procedimento de comunicação' },
  { chave: 'resgate', n: 9, nome: 'Procedimento de resgate' },
  { chave: 'mov_vertical', n: 10, nome: 'Procedimento e proteção de movimentação vertical' },
  { chave: 'treinamento', n: 11, nome: 'Treinamento de todos os trabalhadores? É atual?' },
] as const

/** Item 13: equipamentos. */
export const EQUIPAMENTOS_PET = [
  {
    chave: 'monitor_gases',
    nome: 'Equipamento de monitoramento contínuo de gases aprovado e certificado (OCC/INMETRO) para áreas potencialmente explosivas, de leitura direta com alarme, em condições',
  },
  { chave: 'lanternas', nome: 'Lanternas' },
  { chave: 'roupa', nome: 'Roupa de proteção' },
  { chave: 'extintores', nome: 'Extintores de incêndio' },
  { chave: 'capacetes', nome: 'Capacetes, botas, luvas' },
  {
    chave: 'respiratorio',
    nome: 'Proteção respiratória/autônomo ou sistema de ar mandado com cilindro de escape',
  },
  {
    chave: 'cinto_trabalhadores',
    nome: 'Cinturão de segurança e linhas de vida para os trabalhadores autorizados',
  },
  {
    chave: 'cinto_resgate',
    nome: 'Cinturão de segurança e linhas de vida para a equipe de resgate',
  },
  { chave: 'escada', nome: 'Escada' },
  { chave: 'mov_vertical_equip', nome: 'Equipamentos de movimentação vertical/suportes externos' },
  {
    chave: 'comunicacao_eletronica',
    nome: 'Equipamentos de comunicação eletrônica aprovados e certificados (OCC/INMETRO) para áreas potencialmente explosivas',
  },
] as const

export type DadosPet = {
  espaco_numero: string
  supervisor: string
  vigia: string
  equipe_resgate: string
  /** Item 12: equipamentos usados no trabalho (texto livre). */
  equipamentos: string
  procedimentos: Record<string, Resposta>
  itens: Record<string, Resposta>
  /** Gravados pelo banco quando o técnico preenche. */
  preenchido_por?: string
  preenchido_em?: string
}

/** Vazio: quem responde cada item é o técnico, no local. */
export const PET_PADRAO: DadosPet = {
  espaco_numero: '',
  supervisor: '',
  vigia: '',
  equipe_resgate: '',
  equipamentos: '',
  procedimentos: {},
  itens: {},
}

/** Medições de gás (o técnico preenche; o supervisor é quem gravou). */
export type Medicao = {
  hora?: string
  oxigenio?: string
  inflamaveis?: string
  toxicos?: string
  poeiras?: string
  supervisor?: string
  registrado_em?: string
}
export type Medicoes = { inicial?: Medicao; apos?: Medicao }

export const CAMPOS_MEDICAO: {
  chave: 'oxigenio' | 'inflamaveis' | 'toxicos' | 'poeiras'
  nome: string
  unidade: string
  limite?: string
  soInicial?: boolean
}[] = [
  { chave: 'oxigenio', nome: 'Oxigênio', unidade: '% O²', limite: 'entre 19,5% e 23,0%' },
  { chave: 'inflamaveis', nome: 'Inflamáveis', unidade: '% LIE', limite: 'abaixo de 10%' },
  { chave: 'toxicos', nome: 'Gases/vapores tóxicos', unidade: 'ppm' },
  { chave: 'poeiras', nome: 'Poeiras/fumos/névoas tóxicas', unidade: 'mg/m³', soInicial: true },
]

/** Lê um número digitado com vírgula ("20,9"). */
const numero = (v: string | undefined) => {
  const n = Number(String(v ?? '').replace(',', '.'))
  return v && Number.isFinite(n) ? n : null
}

/** Valores fora do limite da NR-33 (para avisar o técnico e marcar no PDF). */
export function foraDoLimite(m: Medicao | undefined): string[] {
  const saida: string[] = []
  const o2 = numero(m?.oxigenio)
  if (o2 !== null && (o2 < 19.5 || o2 > 23)) saida.push('Oxigênio fora de 19,5% a 23,0%')
  const lie = numero(m?.inflamaveis)
  if (lie !== null && lie >= 10) saida.push('Inflamáveis a 10% do LIE ou mais')
  return saida
}

export const medicaoCompleta = (m: Medicao | undefined) =>
  !!(m?.hora && m.oxigenio && m.inflamaveis)

export function lerDadosPet(j: unknown): DadosPet {
  const o = (j && typeof j === 'object' ? j : {}) as Partial<DadosPet>
  return {
    ...PET_PADRAO,
    ...o,
    procedimentos: { ...PET_PADRAO.procedimentos, ...(o.procedimentos ?? {}) },
    itens: { ...PET_PADRAO.itens, ...(o.itens ?? {}) },
  }
}

export function lerMedicoes(j: unknown): Medicoes {
  return (j && typeof j === 'object' ? j : {}) as Medicoes
}

// -----------------------------------------------------------------------------
// PT
// -----------------------------------------------------------------------------

export const TIPOS_SERVICO_PT = [
  { valor: '1', nome: 'Quente' },
  { valor: '2', nome: 'Frio' },
  { valor: '3', nome: 'Confinado' },
  { valor: '4', nome: 'Altura' },
]

export const SERVICOS_PT = [
  'Desratização',
  'Desinsetização',
  'Limpeza e desinfecção de caixas de água',
  'Limpeza de coifa',
  'Sucção de resíduos',
  'Limpeza de fossa',
  'Desentupimento',
]

export const EQUIPAMENTOS_PT = [
  'Solda elétrica',
  'Solda oxiacetileno',
  'Lixadeira/esmerilhadeira',
  'Multigás',
  'Maçarico',
  'Ferramentas manuais',
  'Andaimes',
  'Martelete',
  'Escada',
  'Ferramenta pneumática',
  'Sistema 4x1',
  'Guincho/guindaste',
  'Ponte',
  'Plataforma elevatória',
  'Talha manual',
]

export const RISCOS_PT = [
  'Produto inflamável',
  'Produto tóxico',
  'Produto corrosivo',
  'Comburente',
  'Combustível',
  'Asfixiante',
  'Ruído',
  'Explosão',
  'Choque elétrico',
  'Piso escorregadio',
  'Desmoronamento',
  'Pressões/temp. alta',
  'Queda de altura',
  'Tráfego interno',
  'Poeira',
  'Queda de material em nível',
  'Umidade',
  'Queimadura',
  'Vapores e gases',
]

export const ACOES_PT = [
  'Medir oxigênio',
  'Medir gases explosivos',
  'Informar chefia da área',
  'Raquetear entrada/saída',
  'Treinar envolvidos',
  'Drenar',
  'Despressurizar',
  'Isolar área/local',
  'Lavar equipamentos/linhas',
  'Acompanhamento obra',
  'Retirar materiais perigosos',
  'Bloqueio elétrico',
  'Prover equip. comb. incêndio',
  'Sistema exaustão/ventilação',
  'Bloqueio de máq. rotativa',
  'Escoramento',
  'Trava/bloqueio/etiquetagem',
  'Fechar válvulas',
  'Iluminação de 12 volts',
]

export const EPIS_PT = [
  'Protetor facial/máscara de solda',
  'Óculos de proteção',
  'Protetor auricular',
  'Calçado de segurança',
  'Respirador – pó/gases',
  'Capacete com jugular',
  'Avental – raspa/PVC',
  'Luvas – couro/PVC',
  'Perneira raspa',
  'Bota de PVC',
  'Cinto de segurança em Y',
  'Cabo guia',
  'Trava quedas',
  'Aterramento elétrico',
  'Extintor/hidrante',
]

export type DadosPt = {
  solicitante: string
  responsavel_liberacao: string
  area: '' | 'interna' | 'externa' | 'interna_externa'
  tipos_servico: string[]
  servicos: string[]
  equipamentos: string[]
  riscos: string[]
  acoes: string[]
  epis: string[]
  preenchido_por?: string
  preenchido_em?: string
}

export const PT_PADRAO: DadosPt = {
  solicitante: '',
  responsavel_liberacao: '',
  area: '',
  tipos_servico: [],
  servicos: [],
  equipamentos: [],
  riscos: [],
  acoes: [],
  epis: [],
}

export const NOME_AREA: Record<DadosPt['area'], string> = {
  '': '',
  interna: 'Área interna',
  externa: 'Área externa',
  interna_externa: 'Área interna e externa',
}

const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [])

export function lerDadosPt(j: unknown): DadosPt {
  const o = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>
  return {
    solicitante: typeof o.solicitante === 'string' ? o.solicitante : '',
    responsavel_liberacao:
      typeof o.responsavel_liberacao === 'string' ? o.responsavel_liberacao : '',
    area: (['interna', 'externa', 'interna_externa'].includes(o.area as string)
      ? o.area
      : '') as DadosPt['area'],
    tipos_servico: lista(o.tipos_servico),
    servicos: lista(o.servicos),
    equipamentos: lista(o.equipamentos),
    riscos: lista(o.riscos),
    acoes: lista(o.acoes),
    epis: lista(o.epis),
    ...(typeof o.preenchido_por === 'string' && { preenchido_por: o.preenchido_por }),
    ...(typeof o.preenchido_em === 'string' && { preenchido_em: o.preenchido_em }),
  }
}

/** Quem preenche a PET/PT é o técnico, no celular (o escritório só lança). */
export function preenchimento(dados: unknown): { por: string; em: string } | null {
  const o = (dados && typeof dados === 'object' ? dados : {}) as Record<string, unknown>
  return typeof o.preenchido_em === 'string'
    ? { por: typeof o.preenchido_por === 'string' ? o.preenchido_por : '', em: o.preenchido_em }
    : null
}

/** O que falta o técnico preencher (vazio = pode gravar). */
export function faltaPreencher(tipo: TipoPermissao, d: DadosPet | DadosPt): string | null {
  if (tipo === 'pet') {
    const p = d as DadosPet
    if (PROCEDIMENTOS_PET.some((x) => !p.procedimentos[x.chave]))
      return 'Responda todos os procedimentos antes da entrada (Sim, Não ou N/A).'
    if (EQUIPAMENTOS_PET.some((x) => !p.itens[x.chave]))
      return 'Responda todos os equipamentos de segurança do item 13 (Sim, Não ou N/A).'
    return null
  }
  const t = d as DadosPt
  if (t.tipos_servico.length === 0)
    return 'Marque o tipo de serviço (quente, frio, confinado ou altura).'
  if (t.epis.length === 0) return 'Marque os EPIs obrigatórios.'
  return null
}

/** "3 e 4" / "1, 2 e 4": tipos de serviço marcados. */
export function tiposServicoTexto(tipos: string[]) {
  const nomes = TIPOS_SERVICO_PT.filter((t) => tipos.includes(t.valor)).map(
    (t) => `${t.valor} ${t.nome.toLowerCase()}`,
  )
  return nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`
}

export const DECLARACAO_PET =
  'Declaramos que estamos autorizados a adentrar o espaço confinado relacionado e cientes dos riscos que estão estabelecidos para liberação, execução e acompanhamento. Foram divulgadas as ações emergenciais (acidentes, alarmes, evasão etc.).'

export const DECLARACAO_PT =
  'Declaramos que conhecemos os riscos, as ações preventivas e os EPIs desta permissão e que vamos adotá-los na execução do serviço.'
