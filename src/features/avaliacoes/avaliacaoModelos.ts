/*
 * Fichas da O.S de Avaliação, reformuladas das planilhas de papel (Reservatório,
 * Bebedouro, Coifa, Pragas Diversas, Insetos e Roedores, Limpeza de Teto e
 * Paredes, Limpeza de Pisos e Estacionamentos, Sucção/Desentupimento).
 *
 * Cada ficha é uma lista de seções com campos. A tela do celular e o PDF leem
 * daqui; as respostas ficam em avaliacoes.respostas[<modelo>][<chave do campo>].
 */

export type Opcao = { valor: string; nome: string }

type Base = { chave: string; rotulo: string; dica?: string }

export type Campo =
  | (Base & { tipo: 'texto'; longo?: boolean })
  | (Base & { tipo: 'numero'; unidade?: string })
  | (Base & { tipo: 'simnao' })
  | (Base & { tipo: 'opcao'; opcoes: Opcao[] })
  | (Base & { tipo: 'marcar'; opcoes: Opcao[]; outro?: boolean })
  | (Base & { tipo: 'tabela'; colunas: CampoSimples[]; rotuloLinha: string })

export type CampoSimples = Exclude<Campo, { tipo: 'tabela' }>

export type Secao = { titulo: string; campos: Campo[] }

export type ModeloAvaliacao = {
  chave: ChaveModelo
  nome: string
  secoes: Secao[]
}

export const CHAVES_MODELO = [
  'reservatorio',
  'bebedouro',
  'coifa',
  'pragas_diversas',
  'insetos_roedores',
  'teto_paredes',
  'pisos_estacionamentos',
  'succao',
] as const

export type ChaveModelo = (typeof CHAVES_MODELO)[number]

/** Valor de um campo: texto/número/opção = string; marcar = string[]; tabela = linhas. */
export type Valor = string | string[] | Linha[]
export type Linha = Record<string, string | string[]>
export type RespostasModelo = Record<string, Valor>
export type Respostas = Partial<Record<ChaveModelo, RespostasModelo>> & {
  _visita?: RespostasModelo
}

// -----------------------------------------------------------------------------
// Peças repetidas entre as fichas
// -----------------------------------------------------------------------------

const op = (...pares: [string, string][]): Opcao[] =>
  pares.map(([valor, nome]) => ({ valor, nome }))

const POSICAO = op(['superior', 'Superior'], ['inferior', 'Inferior'])
const LADO = op(['interna', 'Interna'], ['externa', 'Externa'])
const NIVEL = op(['baixo', 'Baixo'], ['medio', 'Médio'], ['alto', 'Alto'])
const TIPO_ESCADA = op(['ajustavel', 'Ajustável'], ['corda', 'Corda'], ['aluminio', 'Alumínio'])
const VOLTAGEM = op(['110', '110 V'], ['220', '220 V'], ['ambas', '110 e 220 V'])

/** Torneiras e registros (códigos das planilhas). */
const ESTADO_REGISTRO = op(
  ['B', 'Bom'],
  ['T', 'Trocar'],
  ['SA', 'Sem acesso'],
  ['SR', 'Sem registro'],
  ['SB', 'Sem torneira bóia'],
)

const sn = (chave: string, rotulo: string, dica?: string): Campo => ({
  chave,
  rotulo,
  tipo: 'simnao',
  dica,
})
const txt = (chave: string, rotulo: string, longo = false, dica?: string): Campo => ({
  chave,
  rotulo,
  tipo: 'texto',
  longo,
  dica,
})
const num = (chave: string, rotulo: string, unidade?: string): Campo => ({
  chave,
  rotulo,
  tipo: 'numero',
  unidade,
})

/** Fim de toda ficha: equipe, tempo e quando dá para fazer. */
const CONDICOES: Secao = {
  titulo: 'Condições da execução',
  campos: [
    num('operadores', 'Nº de operadores'),
    txt('tempo', 'Tempo estimado', false, 'Ex.: 4 horas, 2 dias'),
    sn('chuva', 'A chuva impede o serviço?'),
    sn('integracao', 'Precisa de integração no cliente?'),
    txt('melhor_dia', 'Melhor dia'),
    txt('melhor_horario', 'Melhor horário'),
    txt('contato', 'Contato para agendar'),
    txt('obs', 'Observações', true),
  ],
}

const ESCADA: Campo[] = [
  sn('escada', 'Escada'),
  { chave: 'escada_tipo', rotulo: 'Tipo de escada', tipo: 'opcao', opcoes: TIPO_ESCADA },
]

/** Limpeza de teto/paredes e de pisos: mesmas perguntas, muda a tabela. */
function fichaLimpeza(
  chave: 'teto_paredes' | 'pisos_estacionamentos',
  nome: string,
  rotuloLinha: string,
  condicoes: CampoSimples[],
): ModeloAvaliacao {
  return {
    chave,
    nome,
    secoes: [
      {
        titulo: 'Áreas',
        campos: [
          {
            chave: 'itens',
            rotulo: 'Áreas avaliadas',
            rotuloLinha,
            tipo: 'tabela',
            colunas: [
              {
                chave: 'qtde',
                rotulo: chave === 'teto_paredes' ? 'Salas' : 'Qtde',
                tipo: 'numero',
              },
              { chave: 'setor', rotulo: 'Setor', tipo: 'texto' },
              ...(chave === 'teto_paredes'
                ? ([
                    { chave: 'posicao', rotulo: 'Posição', tipo: 'opcao', opcoes: POSICAO },
                    { chave: 'lado', rotulo: 'Interna/externa', tipo: 'opcao', opcoes: LADO },
                  ] as CampoSimples[])
                : []),
              { chave: 'm2', rotulo: 'Área', tipo: 'numero', unidade: 'm²' },
              { chave: 'material', rotulo: 'Tipo de material', tipo: 'texto' },
              ...condicoes,
            ],
          },
        ],
      },
      {
        titulo: 'Execução',
        campos: [
          num('etapas', 'Nº de etapas'),
          sn(
            'com_pessoas',
            chave === 'teto_paredes'
              ? 'Dá para limpar com pessoas no local?'
              : 'Dá para limpar com o local em uso (carros, pessoas)?',
          ),
          txt('procedimentos', 'Procedimentos a adotar', true),
          {
            chave: 'torneira',
            rotulo: 'Torneira/registro para jato de baixa pressão',
            tipo: 'opcao',
            opcoes: ESTADO_REGISTRO,
          },
          txt('torneira_obs', 'Obs. da torneira/registro'),
        ],
      },
      {
        titulo: 'EPIs e materiais',
        campos: [
          ...ESCADA,
          sn('cinto', 'Cinto de segurança'),
          { chave: 'voltagem', rotulo: 'Voltagem', tipo: 'opcao', opcoes: VOLTAGEM },
          sn('espaco_confinado', 'Espaço confinado'),
          sn('altura', 'Trabalho em altura'),
          sn('extensao', 'Extensão elétrica'),
          sn('andaimes', 'Andaimes'),
          num('andaime_lances', 'Lances de andaime'),
          sn('iluminacao', 'Iluminação'),
          txt('mangueiras', 'Mangueiras (tipo e quantidade)'),
          sn('cordas', 'Cordas'),
        ],
      },
      CONDICOES,
    ],
  }
}

const snc = (chave: string, rotulo: string): CampoSimples => ({ chave, rotulo, tipo: 'simnao' })

// -----------------------------------------------------------------------------
// As fichas
// -----------------------------------------------------------------------------

export const MODELOS: Record<ChaveModelo, ModeloAvaliacao> = {
  reservatorio: {
    chave: 'reservatorio',
    nome: 'Reservatório',
    secoes: [
      {
        titulo: 'Reservatórios',
        campos: [
          {
            chave: 'itens',
            rotulo: 'Reservatórios avaliados',
            rotuloLinha: 'Reservatório',
            tipo: 'tabela',
            colunas: [
              { chave: 'qtde', rotulo: 'Qtde', tipo: 'numero' },
              { chave: 'setor', rotulo: 'Setor/local', tipo: 'texto' },
              { chave: 'posicao', rotulo: 'Posição', tipo: 'opcao', opcoes: POSICAO },
              { chave: 'lado', rotulo: 'Interna/externa', tipo: 'opcao', opcoes: LADO },
              { chave: 'm3', rotulo: 'Volume', tipo: 'numero', unidade: 'm³' },
              {
                chave: 'material',
                rotulo: 'Material',
                tipo: 'opcao',
                opcoes: op(
                  ['fibra', 'Fibra'],
                  ['concreto', 'Concreto'],
                  ['polietileno', 'Polietileno'],
                  ['metalico', 'Metálico'],
                  ['alvenaria', 'Alvenaria'],
                  ['fibrocimento', 'Fibrocimento'],
                  ['outro', 'Outro'],
                ),
              },
              snc('tampas', 'Tampas'),
              snc('vedacao', 'Vedação'),
              snc('tela', 'Tela milimétrica'),
              snc('celulas', 'Dividido em células'),
              snc('interligadas', 'Interligados'),
              snc('facil_acesso', 'Fácil acesso'),
            ],
          },
        ],
      },
      {
        titulo: 'Execução',
        campos: [
          num('etapas', 'Nº de etapas'),
          sn('sem_faltar_agua', 'Dá para limpar sem faltar água para o cliente?'),
          txt('procedimentos', 'Procedimentos a adotar', true),
        ],
      },
      {
        titulo: 'Registros e torneiras',
        campos: [
          {
            chave: 'torneira_boia',
            rotulo: 'Torneira bóia',
            tipo: 'opcao',
            opcoes: ESTADO_REGISTRO,
          },
          {
            chave: 'registro_limpeza',
            rotulo: 'Registro de limpeza/expurgo',
            tipo: 'opcao',
            opcoes: ESTADO_REGISTRO,
          },
          {
            chave: 'registro_entrada',
            rotulo: 'Registro de entrada',
            tipo: 'opcao',
            opcoes: ESTADO_REGISTRO,
          },
          {
            chave: 'registro_saida',
            rotulo: 'Registro de consumo/saída',
            tipo: 'opcao',
            opcoes: ESTADO_REGISTRO,
          },
          sn('expurgo', 'Tem expurgo?'),
          sn('expurgo_seguro', 'O expurgo vai para local seguro?'),
        ],
      },
      {
        titulo: 'EPIs e materiais',
        campos: [
          ...ESCADA,
          sn('cinto', 'Cinto de segurança'),
          { chave: 'voltagem', rotulo: 'Voltagem', tipo: 'opcao', opcoes: VOLTAGEM },
          sn('oximetro', 'Oxímetro'),
          sn('espaco_confinado', 'Espaço confinado'),
          sn('altura', 'Trabalho em altura'),
          sn('extensao', 'Extensão elétrica'),
          txt('bombas', 'Bombas (tipo e quantidade)'),
          sn('iluminacao', 'Iluminação'),
          txt('mangueiras', 'Mangueiras (tipo e quantidade)'),
          sn('cordas', 'Cordas'),
        ],
      },
      CONDICOES,
    ],
  },

  bebedouro: {
    chave: 'bebedouro',
    nome: 'Bebedouro',
    secoes: [
      {
        titulo: 'Bebedouros',
        campos: [
          {
            chave: 'itens',
            rotulo: 'Bebedouros avaliados',
            rotuloLinha: 'Bebedouro',
            tipo: 'tabela',
            colunas: [
              { chave: 'qtde', rotulo: 'Qtde', tipo: 'numero' },
              { chave: 'setor', rotulo: 'Setor/local', tipo: 'texto' },
              {
                chave: 'tipo',
                rotulo: 'Tipo',
                tipo: 'opcao',
                opcoes: op(['BP', 'Pressão (BP)'], ['BG', 'Garrafão (BG)']),
              },
              {
                chave: 'condicoes',
                rotulo: 'Condições',
                tipo: 'opcao',
                opcoes: op(['bom', 'Bom'], ['regular', 'Regular'], ['ruim', 'Ruim']),
              },
              {
                chave: 'filtro',
                rotulo: 'Filtro',
                tipo: 'opcao',
                opcoes: op(
                  ['externo', 'Externo'],
                  ['interno', 'Interno'],
                  ['nenhum', 'Sem filtro'],
                ),
              },
              snc('trocar_filtro', 'Precisa trocar o filtro'),
              snc('instalar_filtro', 'Precisa instalar filtro externo'),
            ],
          },
        ],
      },
      {
        titulo: 'Conexões e registros',
        campos: [
          {
            chave: 'ligacao_filtro',
            rotulo: 'Ligação do filtro',
            tipo: 'opcao',
            opcoes: op(['cobre', 'Cobre'], ['mangueira', 'Mangueira flexível']),
          },
          {
            chave: 'torneira_boia',
            rotulo: 'Torneira bóia',
            tipo: 'opcao',
            opcoes: op(['FE', 'Ferro'], ['PL', 'Plástico'], ['nao', 'Não tem']),
          },
          {
            chave: 'registro_entrada',
            rotulo: 'Registro de entrada',
            tipo: 'opcao',
            opcoes: op(
              ['RF', 'Rosca sem fim'],
              ['GV', 'Gaveta'],
              ['ES', 'Esfera'],
              ['nao', 'Não tem'],
            ),
          },
          sn('registros_fechar', 'Tem registros para fechar a entrada?'),
          sn('pode_instalar_registro', 'Pode ser instalado registro?'),
          {
            chave: 'trocar',
            rotulo: 'Precisa trocar',
            tipo: 'marcar',
            opcoes: op(
              ['mangueiras', 'Mangueiras'],
              ['torneira', 'Torneira'],
              ['reparos', 'Reparos internos'],
            ),
          },
        ],
      },
      {
        titulo: 'Execução',
        campos: [sn('relatorio_fotografico', 'Relatório fotográfico')],
      },
      CONDICOES,
    ],
  },

  coifa: {
    chave: 'coifa',
    nome: 'Coifa',
    secoes: [
      {
        titulo: 'Coifas',
        campos: [
          {
            chave: 'itens',
            rotulo: 'Coifas avaliadas',
            rotuloLinha: 'Coifa',
            tipo: 'tabela',
            colunas: [
              { chave: 'qtde', rotulo: 'Qtde', tipo: 'numero' },
              { chave: 'local', rotulo: 'Localização', tipo: 'texto' },
              { chave: 'altura', rotulo: 'Altura', tipo: 'numero', unidade: 'm' },
              { chave: 'largura', rotulo: 'Largura', tipo: 'numero', unidade: 'm' },
              { chave: 'comprimento', rotulo: 'Comprimento', tipo: 'numero', unidade: 'm' },
              { chave: 'tubulacao', rotulo: 'Tubulação', tipo: 'numero', unidade: 'm' },
              {
                chave: 'material',
                rotulo: 'Material',
                tipo: 'opcao',
                opcoes: op(
                  ['galvanizado', 'Galvanizado'],
                  ['inox', 'Inox'],
                  ['aluminio', 'Alumínio'],
                ),
              },
              snc('facil_acesso', 'Fácil acesso'),
            ],
          },
        ],
      },
      {
        titulo: 'Execução',
        campos: [
          num('etapas', 'Nº de etapas'),
          sn('relatorio_fotografico', 'Relatório fotográfico'),
        ],
      },
      {
        titulo: 'EPIs e materiais',
        campos: [
          ...ESCADA,
          sn('andaime', 'Andaime'),
          sn('altura', 'Trabalho em altura'),
          sn('espaco_confinado', 'Espaço confinado'),
          sn('oximetro', 'Oxímetro'),
          sn('cinto', 'Cinto de segurança'),
          sn('cordas', 'Cordas'),
          sn('escoamento', 'Tem escoamento?'),
          sn('lava_jato', 'Lava-jato'),
          sn('agua_quente', 'Água quente'),
          txt('agua_quente_obs', 'Água quente: especifique'),
        ],
      },
      CONDICOES,
    ],
  },

  pragas_diversas: {
    chave: 'pragas_diversas',
    nome: 'Pragas diversas',
    secoes: [
      {
        titulo: 'Pragas',
        campos: [
          {
            chave: 'pragas',
            rotulo: 'Pragas encontradas',
            tipo: 'marcar',
            outro: true,
            opcoes: op(
              ['cobras', 'Cobras'],
              ['morcegos', 'Morcegos'],
              ['abelhas', 'Abelhas'],
              ['marimbondos', 'Marimbondos'],
              ['pulgas', 'Pulgas'],
              ['carrapatos', 'Carrapatos'],
              ['cupins', 'Cupins'],
              ['formigas', 'Formigas'],
            ),
          },
          { chave: 'nivel', rotulo: 'Nível de infestação', tipo: 'opcao', opcoes: NIVEL },
          num('area', 'Área a tratar', 'm²'),
          txt('areas', 'Descrição das áreas', true),
          txt('equipamentos', 'Equipamentos'),
        ],
      },
      {
        titulo: 'Método de aplicação',
        campos: [
          {
            chave: 'metodos',
            rotulo: 'Métodos',
            tipo: 'marcar',
            opcoes: op(
              ['polvilhamento', 'Polvilhamento'],
              ['atomizacao', 'Atomização'],
              ['termonebulizacao', 'Termonebulização'],
              ['pulverizacao', 'Pulverização'],
            ),
          },
          txt('polvilhamento_local', 'Local do polvilhamento'),
          txt('produtos_choque', 'Quantidade de produtos — choque'),
          txt('produtos_residual', 'Quantidade de produtos — residual'),
          sn('garantia', 'Dá para dar garantia?'),
          txt('garantia_obs', 'Garantia: especifique'),
          {
            chave: 'veiculo',
            rotulo: 'Veículo',
            tipo: 'opcao',
            opcoes: op(['carro', 'Carro'], ['moto', 'Moto']),
          },
        ],
      },
      CONDICOES,
    ],
  },

  insetos_roedores: {
    chave: 'insetos_roedores',
    nome: 'Insetos e roedores',
    secoes: [
      {
        titulo: 'Pedido do cliente',
        campos: [
          {
            chave: 'pedido',
            rotulo: 'O cliente pediu',
            tipo: 'marcar',
            opcoes: op(['insetos', 'Insetos'], ['roedores', 'Roedores']),
          },
        ],
      },
      {
        titulo: 'Insetos',
        campos: [
          {
            chave: 'insetos',
            rotulo: 'Insetos encontrados',
            tipo: 'marcar',
            outro: true,
            opcoes: op(
              ['aranhas', 'Aranhas'],
              ['formigas', 'Formigas'],
              ['blatella', 'Baratas germânicas (Blattella)'],
              ['periplaneta', 'Baratas de esgoto (Periplaneta)'],
              ['tracas', 'Traças'],
              ['moscas', 'Moscas'],
              ['mosquitos', 'Mosquitos'],
            ),
          },
          { chave: 'insetos_nivel', rotulo: 'Nível de infestação', tipo: 'opcao', opcoes: NIVEL },
          num('insetos_area', 'Área a tratar', 'm²'),
          txt('insetos_areas', 'Descrição das áreas', true),
          txt('insetos_equipamentos', 'Equipamentos'),
          {
            chave: 'insetos_metodos',
            rotulo: 'Métodos',
            tipo: 'marcar',
            opcoes: op(
              ['polvilhamento', 'Polvilhamento'],
              ['gel', 'Gel'],
              ['atomizacao', 'Atomização'],
              ['termonebulizacao', 'Termonebulização'],
              ['pulverizacao', 'Pulverização'],
            ),
          },
          txt('insetos_polvilhamento_local', 'Local do polvilhamento'),
          txt('insetos_gel_local', 'Local do gel'),
          txt('insetos_produtos', 'Quantidade de produtos'),
        ],
      },
      {
        titulo: 'Roedores',
        campos: [
          {
            chave: 'roedores',
            rotulo: 'Roedores',
            tipo: 'marcar',
            opcoes: op(
              ['ratazana', 'Ratazana'],
              ['rato_preto', 'Rato preto'],
              ['camundongo', 'Camundongo'],
            ),
          },
          {
            chave: 'vestigios',
            rotulo: 'Vestígios vistos',
            tipo: 'marcar',
            opcoes: op(
              ['tocas', 'Tocas'],
              ['fezes', 'Fezes'],
              ['roeduras', 'Roeduras'],
              ['rastros', 'Rastros'],
              ['consumidos', 'Produtos consumidos'],
            ),
          },
          { chave: 'roedores_nivel', rotulo: 'Nível de infestação', tipo: 'opcao', opcoes: NIVEL },
          num('roedores_area', 'Área a tratar', 'm²'),
          {
            chave: 'roedores_areas',
            rotulo: 'Áreas',
            tipo: 'marcar',
            outro: true,
            opcoes: op(['internas', 'Internas'], ['externas', 'Externas']),
          },
          sn('local_propicio', 'O local é propício a roedores?'),
          sn('segunda_aplicacao', 'Precisa de 2ª aplicação?'),
          sn('garantia', 'Dá para dar garantia?'),
          txt('roedores_produtos', 'Quantidade de produtos'),
        ],
      },
      CONDICOES,
    ],
  },

  teto_paredes: fichaLimpeza('teto_paredes', 'Limpeza de teto e paredes', 'Sala/área', [
    snc('ralos', 'Ralos'),
    snc('tomadas', 'Tomadas'),
    snc('moveis', 'Móveis que não podem molhar'),
    snc('lona', 'Isolar com lona'),
    snc('interligadas', 'Peças interligadas'),
    snc('torneiras', 'Torneiras'),
  ]),

  pisos_estacionamentos: fichaLimpeza(
    'pisos_estacionamentos',
    'Limpeza de pisos e estacionamentos',
    'Área',
    [
      snc('ralos', 'Ralos'),
      snc('tomadas', 'Tomadas'),
      snc('canaletas', 'Canaletas pluviais'),
      snc('torneiras', 'Torneiras'),
    ],
  ),

  succao: {
    chave: 'succao',
    nome: 'Sucção e desentupimento',
    secoes: [
      {
        titulo: 'Desentupimento de peças/rede',
        campos: [
          {
            chave: 'desentupimento',
            rotulo: 'Peças/rede',
            rotuloLinha: 'Peça',
            tipo: 'tabela',
            colunas: [
              {
                chave: 'tipo',
                rotulo: 'Tipo',
                tipo: 'opcao',
                opcoes: op(['C', 'Cloacal'], ['P', 'Pluvial'], ['M', 'Misto'], ['O', 'Outro']),
              },
              {
                chave: 'material',
                rotulo: 'Material',
                tipo: 'opcao',
                opcoes: op(
                  ['ferro', 'Ferro'],
                  ['pvc', 'PVC'],
                  ['manilha', 'Manilha'],
                  ['concreto', 'Concreto'],
                  ['outro', 'Outro'],
                ),
              },
              { chave: 'qtde', rotulo: 'Qtde', tipo: 'numero' },
              { chave: 'local', rotulo: 'Local', tipo: 'texto' },
              { chave: 'obstrucao', rotulo: 'Obstrução', tipo: 'texto' },
              {
                chave: 'operacao',
                rotulo: 'Operação',
                tipo: 'opcao',
                opcoes: op(['gas', 'Gás'], ['remocao', 'Remoção'], ['outro', 'Outro']),
              },
              { chave: 'tiros', rotulo: 'Tiros', tipo: 'numero' },
              snc('substituir', 'Substituir'),
              { chave: 'obs', rotulo: 'Obs.', tipo: 'texto' },
            ],
          },
        ],
      },
      {
        titulo: 'Sucção/limpeza de caixas ou fossas',
        campos: [
          {
            chave: 'succao',
            rotulo: 'Caixas e fossas',
            rotuloLinha: 'Caixa',
            tipo: 'tabela',
            colunas: [
              {
                chave: 'item',
                rotulo: 'Item',
                tipo: 'opcao',
                opcoes: op(['F', 'Fossa'], ['P', 'Passagem'], ['I', 'Inspeção'], ['G', 'Gordura']),
              },
              { chave: 'qtde', rotulo: 'Qtde', tipo: 'numero' },
              { chave: 'medidas', rotulo: 'Medidas ou m³', tipo: 'texto' },
              { chave: 'saturacao', rotulo: 'Saturação', tipo: 'texto' },
              { chave: 'distancia', rotulo: 'Distância', tipo: 'numero', unidade: 'm' },
              { chave: 'desnivel', rotulo: 'Desnível', tipo: 'numero', unidade: 'm' },
              snc('caminhao', 'Acesso do caminhão'),
              snc('tampa', 'Tampa'),
              {
                chave: 'residuo',
                rotulo: 'Tipo do resíduo',
                tipo: 'opcao',
                opcoes: op(
                  ['cloacal', 'Cloacal'],
                  ['gordura', 'Gordura'],
                  ['resina', 'Resina'],
                  ['outro', 'Outro'],
                ),
              },
              { chave: 'destino', rotulo: 'Destino', tipo: 'texto' },
            ],
          },
        ],
      },
      {
        titulo: 'Avaliação',
        campos: [
          txt('local_avaliado', 'Local avaliado'),
          txt('problema', 'Descrição do problema', true),
          {
            chave: 'condicoes_gerais',
            rotulo: 'Condições gerais do sistema',
            tipo: 'opcao',
            dica: 'Ruim = compromete o resultado e a garantia. Péssimo = não há como garantir o resultado.',
            opcoes: op(
              ['excelente', 'Excelente'],
              ['bom', 'Bom'],
              ['regular', 'Regular'],
              ['ruim', 'Ruim'],
              ['pessimo', 'Péssimo'],
            ),
          },
        ],
      },
      {
        titulo: 'Condições da execução',
        campos: [
          txt('dias', 'Dia(s) da semana'),
          txt('horario', 'Horário', false, 'Ex.: das 8h às 12h'),
          txt('outras_condicoes', 'Outras condições'),
          num('operadores', 'Nº de técnicos'),
          txt('tempo', 'Tempo estimado'),
          txt(
            'materiais',
            'Materiais e equipamentos',
            true,
            'Inclui itens de apoio (cola, serras, escada, martelete…), próprios ou de locação.',
          ),
          txt('obs', 'Observações técnicas adicionais', true),
        ],
      },
    ],
  },
}

/** Cabeçalho que o técnico preenche em toda avaliação. */
export const VISITA: Secao = {
  titulo: 'Visita',
  campos: [
    {
      chave: 'turno',
      rotulo: 'Turno',
      tipo: 'opcao',
      opcoes: op(['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']),
    },
    txt('hora_inicio', 'Horário de início', false, 'Ex.: 08:30'),
    txt('hora_termino', 'Horário de término'),
    txt('veiculo', 'Veículo'),
    num('km_inicial', 'Km inicial'),
    num('km_final', 'Km final'),
    txt('contato_nome', 'Contato no local'),
    txt('contato_setor', 'Setor do contato'),
    txt('contato_celular', 'Celular do contato'),
  ],
}

/** O que o escritório anota na emissão (avaliacoes.solicitacao). */
export type Solicitacao = {
  solicitante: string
  setor: string
  telefone: string
  email: string
  atendente: string
  data_atendimento: string
  proposta: '' | 'avulso' | 'contrato'
  ponto_referencia: string
}

export const SOLICITACAO_VAZIA: Solicitacao = {
  solicitante: '',
  setor: '',
  telefone: '',
  email: '',
  atendente: '',
  data_atendimento: '',
  proposta: '',
  ponto_referencia: '',
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

export function lerSolicitacao(v: unknown): Solicitacao {
  const o = obj(v)
  const s = (k: keyof Solicitacao) => (typeof o[k] === 'string' ? (o[k] as string) : '')
  const proposta = s('proposta')
  return {
    solicitante: s('solicitante'),
    setor: s('setor'),
    telefone: s('telefone'),
    email: s('email'),
    atendente: s('atendente'),
    data_atendimento: s('data_atendimento'),
    proposta: proposta === 'avulso' || proposta === 'contrato' ? proposta : '',
    ponto_referencia: s('ponto_referencia'),
  }
}

function lerValor(v: unknown): Valor | undefined {
  if (typeof v === 'string') return v
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x === 'string')) return v as string[]
    return v.map((l) => {
      const o = obj(l)
      const linha: Linha = {}
      for (const [k, x] of Object.entries(o)) {
        if (typeof x === 'string') linha[k] = x
        else if (Array.isArray(x)) linha[k] = x.filter((y): y is string => typeof y === 'string')
      }
      return linha
    })
  }
  return undefined
}

function lerModelo(v: unknown): RespostasModelo {
  const r: RespostasModelo = {}
  for (const [k, x] of Object.entries(obj(v))) {
    const valor = lerValor(x)
    if (valor !== undefined) r[k] = valor
  }
  return r
}

export function lerRespostas(v: unknown): Respostas {
  const o = obj(v)
  const r: Respostas = {}
  for (const k of [...CHAVES_MODELO, '_visita'] as const) {
    if (o[k] !== undefined) r[k] = lerModelo(o[k])
  }
  return r
}

export const ehModelo = (v: string): v is ChaveModelo =>
  (CHAVES_MODELO as readonly string[]).includes(v)

export const modelosDa = (a: { modelos: string[] }): ChaveModelo[] =>
  CHAVES_MODELO.filter((c) => a.modelos.includes(c))

export const numeroAvaliacao = (a: { numero: number; ano: number }) =>
  `${String(a.numero).padStart(3, '0')}/${a.ano}`

export const nomeAvaliacao = (a: { numero: number; ano: number }) => `AV Nº ${numeroAvaliacao(a)}`

/** Texto de uma resposta (tela de resumo e PDF). Vazio = não respondido. */
export function textoDoValor(campo: CampoSimples, v: Valor | undefined): string {
  if (v === undefined) return ''
  if (campo.tipo === 'simnao') return v === 's' ? 'Sim' : v === 'n' ? 'Não' : ''
  if (campo.tipo === 'opcao') {
    return typeof v === 'string' ? (campo.opcoes.find((o) => o.valor === v)?.nome ?? v) : ''
  }
  if (campo.tipo === 'marcar') {
    if (!Array.isArray(v)) return ''
    return (v as string[]).map((x) => campo.opcoes.find((o) => o.valor === x)?.nome ?? x).join(', ')
  }
  if (typeof v !== 'string') return ''
  const t = v.trim()
  if (campo.tipo === 'numero' && t && campo.unidade) return `${t} ${campo.unidade}`
  return t
}

/** "Outro" escrito num campo de marcar (ex.: outra praga) fica em <chave>_outro. */
export const chaveOutro = (chave: string) => `${chave}_outro`

/** Quantas respostas uma ficha já tem (para mostrar "preenchida" no celular). */
export function respondidos(modelo: ModeloAvaliacao, r: RespostasModelo | undefined): number {
  if (!r) return 0
  let n = 0
  for (const s of modelo.secoes) {
    for (const c of s.campos) {
      const v = r[c.chave]
      if (c.tipo === 'tabela') {
        if (Array.isArray(v) && v.length > 0) n++
      } else if (textoDoValor(c, v)) n++
    }
  }
  return n
}
