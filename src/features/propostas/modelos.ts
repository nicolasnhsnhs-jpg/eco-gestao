import { reaisPorExtenso } from '@/lib/extenso'
import { formatarReais } from '@/lib/dinheiro'
import { UNIDADE } from '@/lib/unidade'

/*
 * Modelos de serviço da proposta, tirados das propostas em Word usadas hoje.
 *
 * Cada serviço da proposta escolhe um modelo, que preenche o título da seção, o
 * escopo, a metodologia e os recursos. Tudo pode ser editado na proposta; o que
 * vale é o que ficou gravado no item. O PDF junta tudo assim:
 *
 *   1. SERVIÇO DE … / SEMESTRAL     (uma seção por serviço, com o escopo)
 *   2. SERVIÇO DE … / AVULSO
 *   3. METODOLOGIA                   (as metodologias dos serviços, sem repetir)
 *   4. RECURSOS                      (os recursos dos serviços, sem repetir linha)
 *   5. CUSTOS                        (valores, pagamento, acréscimo, validade)
 *
 * Nos textos, "**assim**" sai em negrito e linha começando com "- " vira marcador.
 */

type DadosUnidade = (typeof UNIDADE)['proposta']

export type ModeloServico = {
  nome: string
  /** Nome no catálogo de tipos de serviço (liga o item ao serviço/certificado). */
  tipo: string | null
  /** Como aparece na apresentação: "prestação de serviços {assunto}". */
  assunto: string
  titulo: string
  /** Linha do serviço nos custos. */
  descricao: string
  escopo: string
  metodologia: string
  recursos: (u: DadosUnidade) => (string | null | false | undefined)[]
  /** Frequência sugerida (meses); vazio = avulso. */
  periodicidade?: number
  /** Cobrança que o serviço já vem (ex.: "Por mês"). */
  cobranca?: Cobranca
  /**
   * Cobrado por unidade (ex.: por armadilha): a quantidade é o número de unidades e o
   * valor é o de cada uma. O PDF mostra o valor de cada e o total.
   */
  porUnidade?: { singular: string; plural: string }
}

// -----------------------------------------------------------------------------
// Textos que se repetem
// -----------------------------------------------------------------------------

const ASSUNTO_PRAGAS = 'em Controle de Pragas Urbanas'
const ASSUNTO_AGUA = 'em Controle de Potabilidade de Água'

const MET_INSETOS =
  '**Insetos:** Técnicas gerais de pulverização, além de atomização e termonebulização, tratamento de polvilhamento preventivo da rede cloacal com infestação ativa.\n' +
  '**Gel e iscas:** Poderão ser utilizados estes processos com abrangência total ou parcial dos ambientes, não sendo nestes casos necessário o isolamento dos mesmos, podendo ser realizados nas visitas de monitoramento e inspeções.'
const MET_ROEDORES =
  '**Roedores:** Técnicas com iscas e outros expedientes eficazes. Ênfase em princípio ativo que atua no sistema de coagulação sanguínea do roedor, com resultado letal retardado. Isto evita que os roedores associem o efeito ao consumo. Forma de aplicação e riscos extremamente seguros ao ambiente.'
const MET_CIP =
  '**Sistema CIP:** O sistema CIP (clean in place) é utilizado na limpeza e higienização interna de equipamentos e tubulações. Quando necessário, realizamos a abertura da mesma e, em seguida, a raspagem mecânica interna, eliminando toda a gordura. O processo é realizado em circuito fechado, por meio da circulação da solução de limpeza/sanitizante.'

const NR33 =
  'Mão de obra especializada com técnicos devidamente qualificados e certificados na **NR 33 e NR 35**, trabalhos executados com toda segurança e qualidade; possuímos Equipamentos de Proteção Individual, Coletivos, Resgate, além de Detector de Gases Atmosférico;'
const PRODUTOS =
  'Produtos de menor risco, aprovados pelo Ministério da Saúde e recomendados pela OMS (Organização Mundial da Saúde);'
const CERTIFICADO_180 = 'Emissão do certificado válido por 180 dias;'

const recursosPragas = (execucao: string) => (u: DadosUnidade) => [
  'Mão de obra especializada;',
  'Emissão do certificado;',
  u.responsavel && `Responsável técnica - ${u.responsavel};`,
  u.alvara && `${u.alvara};`,
  PRODUTOS,
  `Execução do serviço: ${execucao}.`,
]

const recursosAgua = (u: DadosUnidade) => [
  NR33,
  CERTIFICADO_180,
  u.responsavel && `Responsável técnica - ${u.responsavel};`,
  ...u.normas,
  u.alvara && `${u.alvara};`,
  u.licencaSaude && `${u.licencaSaude};`,
  'Execução do serviço: 02 operadores técnicos.',
]

const recursosCoifa = (tempo: string) => (u: DadosUnidade) => [
  NR33,
  `Execução do serviço: 02 técnicos, tempo previsto de ${tempo};`,
  CERTIFICADO_180,
  u.responsavel && `Responsável técnica - ${u.responsavel};`,
  'Portaria 3523 MS, RDC 175 de 08/07/03, NBR 14679 ABNT;',
  'Procedimento com utilização dos EPIs necessários para execução (macacão, luvas, máscara e óculos).',
]

const recursosSuccao = (execucao: string) => (u: DadosUnidade) => [
  'Emissão do certificado de destinação dos resíduos;',
  u.succao && `Responsável técnica: ${u.succao.responsavel};`,
  'Transporte conforme Resolução nº 5998, de 03/11/2022, da Agência Nacional de Transportes Terrestres - ANTT, e resíduos classificados conforme NBR 10004 e NBR 13221 da ABNT;',
  u.succao && `${u.succao.licenca};`,
  `Execução do serviço: ${execucao}.`,
]

// -----------------------------------------------------------------------------
// Modelos
// -----------------------------------------------------------------------------

export const MODELOS = {
  pragas: {
    nome: 'Controle de insetos e roedores',
    tipo: 'Controle de pragas',
    assunto: ASSUNTO_PRAGAS,
    titulo: 'Serviço de controle de pragas urbanas',
    descricao: 'Desinsetização e desratização',
    escopo:
      'Controle de insetos e roedores (baratas, formigas, traças, aranhas e roedores).\n' +
      'Nas dependências de ...',
    metodologia: `${MET_INSETOS}\n${MET_ROEDORES}`,
    recursos: recursosPragas('02 horas / 02 operadores técnicos'),
  },
  insetos: {
    nome: 'Controle de insetos (desinsetização)',
    tipo: 'Controle de insetos',
    assunto: ASSUNTO_PRAGAS,
    titulo: 'Serviço de controle de pragas urbanas',
    descricao: 'Controle de insetos',
    escopo: 'Controle de insetos em geral.\nDesinsetização de ...\n- Prédio ... m²',
    metodologia: MET_INSETOS,
    recursos: recursosPragas('02 horas / 01 operador técnico'),
  },
  roedores: {
    nome: 'Controle de roedores (desratização)',
    tipo: 'Controle de roedores',
    assunto: ASSUNTO_PRAGAS,
    titulo: 'Serviço de controle de pragas urbanas',
    descricao: 'Desratização',
    escopo: 'Desratização: ...\nMonitoramento dos porta-iscas em todas as dependências.',
    metodologia: MET_ROEDORES,
    recursos: recursosPragas('01h30 / 02 operadores técnicos'),
  },
  alados: {
    nome: 'Insetos alados (marimbondos, abelhas)',
    tipo: 'Controle de insetos',
    assunto: ASSUNTO_PRAGAS,
    titulo: 'Serviço de controle de pragas urbanas',
    descricao: 'Controle de insetos alados',
    escopo:
      'Controle de insetos alados (marimbondos, caçotinhos e abelhas).\n' +
      '- 01 ponto de marimbondos ...\nTrabalho em altura entre 3 e 4 metros.',
    metodologia:
      '**Insetos:** Técnicas gerais de pulverização, além de atomização e termonebulização, em ambientes com infestação ativa.',
    recursos: recursosPragas('01 hora / 02 operadores técnicos'),
  },
  cupins: {
    nome: 'Cupins (descupinização)',
    tipo: 'Controle de insetos',
    assunto: ASSUNTO_PRAGAS,
    titulo: 'Serviço de controle de pragas urbanas / descupinização',
    descricao: 'Controle de cupins',
    escopo:
      '**Escopo dos serviços:** tratamento corretivo em ... de madeira, compreendendo uma área de aproximadamente ... m².\n' +
      '- Aplicação de inseticida cupinicida por meio de pulverização em toda a superfície do madeiramento onde houver evidências de atividade de cupins;\n' +
      '- Aplicação injetável nos pontos em que forem identificados focos de infestação ou galerias, visando maior penetração do produto na madeira.',
    metodologia: '',
    recursos: recursosPragas('02 técnicos especializados, entre 2 e 3 horas, podendo variar'),
  },
  reservatorio: {
    nome: "Limpeza de reservatórios (caixa d'água)",
    tipo: 'Limpeza de reservatórios',
    assunto: ASSUNTO_AGUA,
    titulo: 'Serviço de controle de potabilidade da água',
    descricao: 'Limpeza e desinfecção de reservatórios',
    escopo:
      'Limpeza e desinfecção de reservatórios:\n- 02 reservatórios de fibra, capacidade de 500 litros.',
    metodologia: '',
    recursos: recursosAgua,
    periodicidade: 6,
  },
  analise_agua: {
    nome: 'Coleta de água para análise',
    tipo: 'Análise de água',
    assunto: ASSUNTO_AGUA,
    titulo: 'Coleta de água para análise',
    descricao: 'Coleta de água para análise',
    escopo: '01 ponto de coleta.',
    metodologia: '',
    recursos: recursosAgua,
  },
  bebedouro: {
    nome: 'Limpeza de bebedouros',
    tipo: 'Limpeza de bebedouros',
    assunto: ASSUNTO_AGUA,
    titulo: 'Serviço de sanitização de bebedouros',
    descricao: 'Limpeza e desinfecção de bebedouros',
    escopo: 'Limpeza e desinfecção de bebedouros:\n- 01 bebedouro ...',
    metodologia: '',
    recursos: (u: DadosUnidade) => [
      'Mão de obra especializada com técnicos devidamente uniformizados e identificados;',
      ...recursosAgua(u).slice(1, -1),
      'Execução do serviço: 01 operador técnico.',
    ],
    periodicidade: 6,
  },
  ar_condicionado: {
    nome: 'Limpeza de ar-condicionado',
    tipo: 'Limpeza de ar-condicionado',
    assunto: 'em Higienização de Ar-Condicionado',
    titulo: 'Serviço de limpeza e desbacterização de ar-condicionado',
    descricao: 'Higienização dos aparelhos de ar-condicionado',
    escopo: 'Limpeza e desbacterização de ar-condicionado:\n- 06 aparelhos de ar-condicionado ...',
    metodologia:
      '**Limpeza e desbacterização de aparelhos de ar-condicionado:** remoção das impurezas dos aparelhos na evaporadora com aplicação de biocida e desbactericida, eliminando e combatendo os microrganismos e desinfetando todo o sistema de ar refrigerado, deixando-o livre de bactérias, leveduras e fungos.',
    recursos: (u: DadosUnidade) => [
      'Mão de obra especializada;',
      u.responsavel && `Controle técnico - ${u.responsavel};`,
      'Garantia de 90 dias;',
      PRODUTOS,
      'Execução do serviço: 04 horas / 02 operadores técnicos.',
    ],
    periodicidade: 6,
  },
  coifa: {
    nome: 'Limpeza de coifa',
    tipo: 'Limpeza de coifa',
    assunto: 'de limpeza de coifa',
    titulo: 'Serviço de limpeza de coifa',
    descricao: 'Limpeza e higienização técnica de coifa',
    escopo:
      '**Limpeza, higienização e descontaminação das coifas industriais, de acordo com a NBR 14518 da ABNT e a Portaria 326 ANVISA.**\n' +
      '- 01 coifa ..., com tubulação interna até o alcance das ferramentas de limpeza.\n' +
      '**Obs.:** o plano de serviços prevê a interrupção total da cozinha, ou seja, sem a permanência de pessoas no local.',
    metodologia: MET_CIP,
    recursos: recursosCoifa('1 etapa entre 1h30 e 3 horas'),
    periodicidade: 6,
  },
  exaustor: {
    // Serviço próprio: antes era lançado como limpeza de coifa.
    nome: 'Limpeza de exaustores',
    tipo: 'Limpeza de exaustores',
    assunto: 'de limpeza de exaustores',
    titulo: 'Serviço de limpeza de exaustores',
    descricao: 'Limpeza e higienização técnica de exaustores',
    escopo:
      '**Limpeza, higienização e desengorduramento dos exaustores, de acordo com a NBR 14518 da ABNT.**\n' +
      '- 01 exaustor ..., incluindo hélice/rotor, carcaça e duto até o alcance das ferramentas de limpeza.',
    metodologia:
      '**Limpeza técnica dos exaustores:** remoção da gordura acumulada com detergente específico desengordurante, raspagem manual com espátulas, escovas e jato de baixa pressão, repetindo o processo até que o objetivo seja atingido.',
    recursos: recursosCoifa('1 etapa entre 1h30 e 3 horas'),
    periodicidade: 6,
  },
  limpeza_tecnica: {
    // Limpeza técnica de estruturas industriais (ex.: centrais de óleo, tanques,
    // galerias), muitas vezes em espaço confinado. Pedido de 18/12.
    nome: 'Limpeza técnica',
    tipo: 'Limpeza técnica',
    assunto: 'de limpeza técnica',
    titulo: 'Serviço de limpeza técnica',
    descricao: 'Limpeza técnica de ...',
    escopo:
      '- Limpeza técnica de ..., com aproximadamente ... metros de extensão, ... m de largura e ... m de altura, com acesso por ...\n' +
      '- Inicialmente, o cliente realizará a retirada do volume máximo do material, deixando o mínimo necessário para que a equipe da Eco Ambiental efetue a remoção dos resíduos remanescentes.\n' +
      '- Em seguida, será feita a raspagem manual e o recolhimento dos resíduos onde houver acúmulo, garantindo a completa limpeza das superfícies internas.\n' +
      '- A destinação do material recolhido será realizada conforme orientação e procedimentos internos definidos pelo cliente.',
    metodologia:
      '**Limpeza técnica:** raspagem manual com espátulas, rodos e escovas, recolhimento dos resíduos em recipientes próprios e limpeza final das superfícies, repetindo o processo até que o objetivo seja atingido.',
    recursos: (u: DadosUnidade) => [
      NR33,
      'Execução do serviço: 02 técnicos;',
      u.responsavel && `Responsável técnica - ${u.responsavel};`,
      'Procedimento com utilização dos EPIs necessários para execução (macacão, luvas, botas, máscara e óculos).',
    ],
  },
  forro: {
    nome: 'Limpeza de forro',
    tipo: null,
    assunto: 'de higienização técnica',
    titulo: 'Serviço de limpeza de forros',
    descricao: 'Limpeza do forro',
    escopo:
      '**Higienização técnica desengordurante estrutural:** limpeza completa do forro em PVC, aproximadamente ... metros quadrados.',
    metodologia:
      '**Limpeza técnica do ambiente:** demanda realizada com utilização de detergente específico desengordurante, efetuando raspagem manual com esponjas, escovas, jato de baixa pressão e a repetição do processo até que o objetivo seja atingido.',
    recursos: recursosCoifa('1 etapa entre 2 e 3 horas'),
  },
  ralos: {
    nome: 'Limpeza de ralos',
    tipo: null,
    assunto: '',
    titulo: 'Serviço de limpeza de ralos',
    descricao: 'Limpeza de ralos',
    escopo:
      'Limpeza mecânica de ... ralos lineares e desinsetização após a limpeza.\n**Obs.:** não contempla hidrojateamento da tubulação.',
    metodologia: '',
    recursos: recursosPragas('02 horas / 01 operador técnico'),
  },
  succao: {
    nome: 'Sucção de fossa / ETE',
    tipo: 'Sucção de fossa',
    assunto: '',
    titulo: 'Serviço de limpeza e sucção de resíduos',
    descricao: 'Sucção de resíduos, transporte e descarte',
    escopo:
      '- Serviço de sucção da fossa séptica / ETE até ... m³, com transporte e destinação dos resíduos.',
    metodologia: '',
    recursos: recursosSuccao('02 horas / 02 operadores técnicos'),
  },
  caixa_gordura: {
    nome: 'Limpeza de caixa de gordura',
    tipo: 'Limpeza de caixa de gordura',
    assunto: '',
    titulo: 'Serviço de limpeza de caixa de gordura',
    descricao: 'Limpeza e sucção da caixa de gordura',
    escopo:
      '- Limpeza e sucção de ... caixa(s) de gordura, com transporte e destinação dos resíduos.',
    metodologia: '',
    recursos: recursosSuccao('02 horas / 02 operadores técnicos'),
  },
  hidrojateamento: {
    // Hidrojateamento com caminhão: não é o desentupimento simples.
    nome: 'Hidrojateamento',
    tipo: 'Hidrojateamento',
    assunto: '',
    titulo: 'Serviço de hidrojateamento',
    descricao: 'Hidrojateamento de tubulação',
    escopo:
      '- Hidrojateamento da tubulação de ..., aproximadamente ... metros, com caminhão hidrojato de alta pressão, removendo gordura, resíduos e incrustações.',
    metodologia:
      '**Hidrojateamento:** limpeza da tubulação por jato de água em alta pressão, com mangueira e bico próprios que avançam pela rede removendo gordura, resíduos e incrustações; os resíduos são succionados pelo caminhão de auto vácuo e levados para destinação.',
    recursos: recursosSuccao('02 operadores / caminhão de auto vácuo e hidrojato'),
  },
  hidrojato: {
    nome: 'Diária de caminhão / hidrojato',
    tipo: 'Hidrojateamento',
    assunto: '',
    titulo: 'Serviços de saneamento e manutenção preventiva / transporte e descarte',
    descricao: 'Diária do caminhão',
    escopo: 'Serviço de diária do caminhão realizando hidrojateamento na unidade.',
    metodologia: '',
    recursos: recursosSuccao('02 operadores / caminhão de auto vácuo e hidrojato'),
  },
  desentupimento: {
    nome: 'Desentupimento',
    tipo: 'Desentupimento',
    assunto: '',
    titulo: 'Serviço de desentupimento',
    descricao: 'Desentupimento',
    escopo: 'Desentupimento de ...',
    metodologia: '',
    recursos: () => [
      'Mão de obra especializada, com equipamentos próprios para o serviço;',
      'Execução do serviço: 02 operadores técnicos.',
    ],
  },
  tanque_industrial: {
    nome: 'Limpeza de tanque industrial',
    // Mesmo serviço da caixa d'água no sistema (OS, certificado de 180 dias).
    tipo: 'Limpeza de reservatórios',
    assunto: 'em Limpeza Técnica e Sanitização de Tanques Industriais',
    titulo: 'Limpeza técnica de tanque industrial',
    descricao: 'Limpeza técnica de tanque industrial',
    escopo:
      '**Limpeza e sanitização de tanque industrial / remoção de biofilme.**\n' +
      '- 01 tanque de ... de ..., capacidade de ... litros.\n' +
      'Realizaremos a limpeza técnica conforme padrões de segurança e sanitização adequados ao setor alimentício:\n' +
      '- Remoção mecânica e manual de biofilme das superfícies internas dos tanques;\n' +
      '- Aplicação de produto específico de limpeza compatível com alimentos (sem resíduos tóxicos);\n' +
      '- Lavagem, enxágue e inspeção final, garantindo ausência de impurezas, biofilme ou resíduos.',
    metodologia: '',
    recursos: (u: DadosUnidade) => [
      NR33,
      CERTIFICADO_180,
      u.responsavel && `Responsável técnica - ${u.responsavel};`,
      ...u.normas,
      u.alvara && `${u.alvara};`,
      u.licencaSaude && `${u.licencaSaude};`,
      'Execução do serviço: 1 turno / 02 operadores técnicos.',
    ],
    periodicidade: 6,
  },
  armadilha_luminosa: {
    nome: 'Inclusão de armadilha luminosa',
    tipo: 'Controle de pragas',
    assunto: ASSUNTO_PRAGAS,
    titulo: 'Inclusão de armadilhas luminosas',
    descricao: 'Inclusão de armadilhas luminosas',
    escopo:
      'Inclusão de ... armadilhas luminosas para captura de insetos voadores (moscas, mosquitos e mariposas).\n' +
      'Locais de instalação: ...\n' +
      'Monitoramento das armadilhas nas visitas, com troca das placas adesivas e registro das capturas.',
    metodologia:
      '**Armadilhas luminosas:** atraem os insetos voadores pela luz ultravioleta e os prendem em placa adesiva, sem choque elétrico e sem produto químico, seguras para áreas de produção e manipulação de alimentos. As capturas de cada armadilha são registradas e analisadas a cada visita, indicando os pontos de maior incidência.',
    recursos: (u) => [
      'Mão de obra especializada;',
      'Instalação, manutenção e monitoramento das armadilhas luminosas;',
      'Troca das placas adesivas e registro das capturas em cada visita;',
      u.responsavel && `Responsável técnica - ${u.responsavel};`,
      u.alvara && `${u.alvara};`,
    ],
    periodicidade: 1,
    cobranca: 'mensal',
    porUnidade: { singular: 'armadilha luminosa', plural: 'armadilhas luminosas' },
  },
  outro: {
    nome: 'Outro serviço',
    tipo: null,
    assunto: '',
    titulo: 'Serviço de ...',
    descricao: '',
    escopo: '',
    metodologia: '',
    recursos: () => [],
  },
} satisfies Record<string, ModeloServico>

export type ChaveModelo = keyof typeof MODELOS

export function modeloDe(chave: string | null | undefined): ModeloServico | null {
  return chave && chave in MODELOS ? MODELOS[chave as ChaveModelo] : null
}

/** Recursos do modelo nesta unidade, uma linha por recurso. */
export function recursosDoModelo(m: ModeloServico, u: DadosUnidade = UNIDADE.proposta) {
  return m
    .recursos(u)
    .filter((l): l is string => !!l)
    .join('\n')
}

// -----------------------------------------------------------------------------
// Frequência e cobrança
// -----------------------------------------------------------------------------

/**
 * Opções de frequência da tela. O valor é o número de meses, ou "semanal" /
 * "quinzenal" (que não cabem em meses e vão para a coluna "frequencia").
 */
export const FREQUENCIAS: { valor: string; nome: string }[] = [
  { valor: '', nome: 'Avulso' },
  { valor: 'semanal', nome: 'Semanal' },
  { valor: 'quinzenal', nome: 'Quinzenal' },
  { valor: '1', nome: 'Mensal' },
  { valor: '2', nome: 'Bimestral' },
  { valor: '3', nome: 'Trimestral' },
  { valor: '4', nome: 'Quadrimestral' },
  { valor: '6', nome: 'Semestral' },
  { valor: '12', nome: 'Anual' },
]

export const FREQUENCIAS_CURTAS = ['semanal', 'quinzenal'] as const
export type FrequenciaCurta = (typeof FREQUENCIAS_CURTAS)[number]

export const ehFrequenciaCurta = (v: string | null | undefined): v is FrequenciaCurta =>
  FREQUENCIAS_CURTAS.includes(v as FrequenciaCurta)

/** Valor da tela → como vai para o banco (meses ou semanal/quinzenal, nunca os dois). */
export function separarFrequencia(valor: string | null | undefined) {
  const v = (valor ?? '').trim()
  if (ehFrequenciaCurta(v)) return { periodicidade_meses: null, frequencia: v }
  return { periodicidade_meses: v ? Number(v) : null, frequencia: null }
}

/** Do banco para a tela. */
export function valorFrequencia(
  meses: number | null | undefined,
  frequencia: string | null | undefined,
) {
  if (ehFrequenciaCurta(frequencia)) return frequencia
  return meses?.toString() ?? ''
}

/** Nome da frequência: aceita o valor da tela (meses ou semanal/quinzenal). */
export function nomeFrequencia(valor: number | string | null | undefined): string {
  const v = valor == null ? '' : String(valor)
  return FREQUENCIAS.find((f) => f.valor === v)?.nome ?? `A cada ${v} meses`
}

export type Cobranca = 'unica' | 'mensal' | 'por_visita'

export const COBRANCAS: { valor: Cobranca; nome: string; sufixo: string }[] = [
  { valor: 'unica', nome: 'Valor do serviço', sufixo: '' },
  { valor: 'mensal', nome: 'Por mês', sufixo: ' mensais' },
  { valor: 'por_visita', nome: 'Por visita', sufixo: ' por visita' },
]

export const sufixoCobranca = (c: string | null | undefined) =>
  COBRANCAS.find((x) => x.valor === c)?.sufixo ?? ''

/** "SERVIÇO DE LIMPEZA DE COIFA / SEMESTRAL" (não repete se já estiver no título). */
export function tituloComFrequencia(titulo: string, valor: number | string | null | undefined) {
  const freq = nomeFrequencia(valor)
  const t = titulo.trim()
  if (sem(t).includes(sem(freq))) return t
  return `${t} / ${freq}`
}

const sem = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

// -----------------------------------------------------------------------------
// Frases padrão
// -----------------------------------------------------------------------------

/**
 * Gravado em "introducao" quando o vendedor remove a apresentação: a proposta sai
 * sem esse parágrafo (em branco continua indo o texto padrão).
 */
export const SEM_INTRODUCAO = '(sem apresentação)'

/** Texto de apresentação que vai no PDF: o escrito, o padrão, ou nada se foi removido. */
export function introducaoFinal(escrita: string | null | undefined, padrao: () => string) {
  const t = escrita?.trim()
  if (t === SEM_INTRODUCAO) return ''
  return t || padrao()
}

/** "Vimos a V.S. apresentar…", com o nome do cliente em negrito. */
export function introducaoPadrao(cliente: string, assunto: string) {
  const servicos = assunto ? `serviços ${assunto}` : 'serviços'
  return `Vimos a V.S. apresentar a nossa proposta para prestação de ${servicos}, nas instalações da **${cliente.trim() || '...'}**.`
}

/** Assunto da apresentação: o do primeiro serviço que tiver um. */
export function assuntoDosItens(itens: { modelo?: string | null }[]) {
  for (const i of itens) {
    const a = modeloDe(i.modelo)?.assunto
    if (a) return a
  }
  return ''
}

/** A forma de pagamento escrita fala em PIX ou cartão (aí o prazo pode sair). */
export const ehPix = (condicao: string | null | undefined) => /\bpix\b/i.test(condicao ?? '')
export const ehCartao = (condicao: string | null | undefined) => /cart[aã]o/i.test(condicao ?? '')
/** Pago junto com o contrato (aditivo no contrato, contrato mensal): sem prazo próprio. */
export const ehNoContrato = (condicao: string | null | undefined) =>
  /aditivo|contrato mensal/i.test(condicao ?? '')

/** "3" + sem juros → "em **3x sem juros**"; 1 → "**à vista**". */
export function textoCartao(
  parcelas: number | null | undefined,
  juros: boolean | null | undefined,
) {
  if (!parcelas) return ''
  if (parcelas === 1) return '**à vista**'
  return `em **${parcelas}x ${juros ? 'com juros' : 'sem juros'}**`
}

/**
 * "21/42", "21-42", "21, 42" ou "28" → [21, 42] / [28]; vazio → []. Null quando
 * algum pedaço não é um número de 0 a 365 ou os prazos não estão em ordem.
 */
export function lerPrazos(texto: string): number[] | null {
  const t = texto.trim()
  if (!t) return []
  const partes = t.split(/\s*[/\-,;]\s*|\s+/)
  if (partes.some((x) => !/^\d{1,3}$/.test(x))) return null
  const dias = partes.map(Number)
  if (dias.some((d) => d > 365)) return null
  if (dias.some((d, i) => i > 0 && d <= dias[i - 1])) return null
  return dias
}

/** Os prazos gravados na proposta: todos (parcelado) ou só o único. */
export function prazosDe(p: {
  prazo_pagamento_dias: number | null | undefined
  prazos_pagamento?: number[] | null
}): number[] {
  if (p.prazos_pagamento?.length) return p.prazos_pagamento
  return p.prazo_pagamento_dias == null ? [] : [p.prazo_pagamento_dias]
}

/** [21, 42] → "21/42"; para o campo do formulário. */
export const prazosParaCampo = (p: Parameters<typeof prazosDe>[0]) => prazosDe(p).join('/')

/** [21, 42] → "21/42 dias (2 parcelas)"; [28] → "28 dias". */
export function descreverPrazos(prazos: number[]) {
  if (prazos.length === 0) return ''
  const dias = `${prazos.join('/')} dias`
  return prazos.length > 1 ? `${dias} (${prazos.length} parcelas)` : dias
}

export function textoPagamento(
  prazo: number | number[] | null | undefined,
  condicao: string | null | undefined,
  cartao?: { parcelas: number | null | undefined; juros: boolean | null | undefined },
) {
  let c = condicao?.trim() || 'boleto bancário'
  const parcelas = ehCartao(c) && cartao ? textoCartao(cartao.parcelas, cartao.juros) : ''
  if (parcelas) c = `${c} ${parcelas}`
  const prazos = prazo == null ? [] : ([] as number[]).concat(prazo)
  if (prazos.length === 0) return c
  if (prazos.length === 1) return `**${prazos[0]} dias** ${c}`
  return `**${prazos.join('/')} dias** ${c}, em ${prazos.length} parcelas`
}

/** Texto do atendimento fora do horário: o escrito na proposta ou o padrão. */
export function textoAtendimentoDaProposta(p: {
  texto_atendimento?: string | null
  acrescimo_fora_horario: number | null
}) {
  return p.texto_atendimento?.trim() || textoAtendimento(p.acrescimo_fora_horario)
}

export function textoAtendimento(acrescimo: number | null | undefined) {
  const base = 'Valor considerando atendimento em horário comercial.'
  if (acrescimo == null) return base
  return (
    `${base} Para execução dos serviços após as 18h, aos sábados, domingos e feriados, acréscimo de ` +
    `**${formatarReais(acrescimo)}**, bem como em caso de deslocamento sem êxito da equipe até o local.`
  )
}

export const valorComExtenso = (v: number) => `${formatarReais(v)} (${reaisPorExtenso(v)})`

// -----------------------------------------------------------------------------
// Juntar sem repetir
// -----------------------------------------------------------------------------

const chaveLinha = (l: string) =>
  sem(l)
    .replace(/\*\*/g, '')
    .replace(/^[-•]\s*/, '')
    .replace(/[\s;.,]+$/g, '')
    .replace(/\s+/g, ' ')

/**
 * Junta as linhas dos serviços sem repetir (ignora maiúsculas, negrito e pontuação final).
 * Quando juntam vários serviços, também tira o que já está dito numa linha maior
 * ("Mão de obra especializada;" some se houver "Mão de obra especializada com técnicos…")
 * e deixa uma linha só de "Execução do serviço" (a primeira).
 */
export function juntarLinhas(textos: (string | null | undefined)[]) {
  const vistas = new Set<string>()
  const linhas: { texto: string; chave: string }[] = []
  let execucao = false
  for (const t of textos) {
    for (const bruta of (t ?? '').split('\n')) {
      const l = bruta.trim()
      if (!l) continue
      const chave = chaveLinha(l)
      if (vistas.has(chave)) continue
      if (chave.startsWith('execucao d')) {
        if (execucao) continue
        execucao = true
      }
      vistas.add(chave)
      linhas.push({ texto: l, chave })
    }
  }
  const ficam = linhas.filter(
    (l) =>
      !linhas.some(
        (o) => o !== l && o.chave.length > l.chave.length && o.chave.startsWith(l.chave),
      ),
  )
  // A execução (equipe e tempo) fecha a lista, como nas propostas em Word.
  const ehExecucao = (l: { chave: string }) => l.chave.startsWith('execucao d')
  return [...ficam.filter((l) => !ehExecucao(l)), ...ficam.filter(ehExecucao)].map((l) => l.texto)
}

/** Metodologias dos serviços, sem repetir o mesmo parágrafo. */
export function juntarMetodologias(textos: (string | null | undefined)[]) {
  const vistas = new Set<string>()
  const linhas: string[] = []
  for (const t of textos) {
    for (const bruta of (t ?? '').split('\n')) {
      const l = bruta.trim()
      if (!l || vistas.has(chaveLinha(l))) continue
      vistas.add(chaveLinha(l))
      linhas.push(l)
    }
  }
  return linhas
}
