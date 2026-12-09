/*
 * Lê o nome do arquivo como a empresa já salva na pasta do servidor e tira o tipo do
 * documento e a validade:
 *
 *   funcionário: "NR 35 WENDEL 23.06.27 RECICLAGEM.pdf" → NR 35, vale até 23/06/2027
 *   empresa:     "CND FEDERAL - VAL. 27.02.27.pdf"      → CND FEDERAL, vale até 27/02/2027
 *                "CNPJ ECO - VAL. INDETERMINADA.pdf"     → CNPJ ECO, sem validade
 *
 * Usado na importação da pasta e para já preencher a tela quando alguém sobe um arquivo.
 */

export type Classificacao = {
  tipo: string
  validade: string | null
  /** Vai no envio ao cliente (documentos de segurança); pessoal = false. */
  enviaCliente: boolean
  observacao: string
  /** O nome não deu certeza (data quebrada, tipo desconhecido): pedir para conferir. */
  conferir: string | null
}

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')

/** "23.06.27" / "23.06.2027" / "23-06-27" → "2027-06-23" (null se não for data). */
export function lerData(texto: string): string | null {
  const m = texto.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/)
  if (!m) return null
  const dia = Number(m[1])
  const mes = Number(m[2])
  const ano = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia)
    return null
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

const DATA = /\b(\d{1,2}[./-]\d{1,2}[./-]\d{1,4})\b/g

/**
 * Tipos de documento do funcionário, na ordem em que são testados. `valida`: a data no
 * nome é a validade (no contrato, por exemplo, não é).
 */
const TIPOS_FUNCIONARIO: { re: RegExp; tipo: string; envia: boolean; valida: boolean }[] = [
  { re: /^ASO\b/, tipo: 'ASO', envia: true, valida: true },
  { re: /^NR 0?1 LC\b/, tipo: 'NR 1 LC', envia: true, valida: true },
  { re: /^NR 0?1 LR\b/, tipo: 'NR 1 LR', envia: true, valida: true },
  { re: /^NR 0?1 CI\b/, tipo: 'NR 1 CI', envia: true, valida: true },
  { re: /^NR 0?6\b/, tipo: 'NR 6', envia: true, valida: true },
  { re: /^(NR 18 PTA|NR 18|PTA)\b/, tipo: 'NR 18 PTA', envia: true, valida: true },
  { re: /^NR 20\b/, tipo: 'NR 20', envia: true, valida: true },
  { re: /^NR 33 S\b/, tipo: 'NR 33 Supervisor', envia: true, valida: true },
  { re: /^NR 33\b/, tipo: 'NR 33', envia: true, valida: true },
  { re: /^NR 35\b/, tipo: 'NR 35', envia: true, valida: true },
  { re: /^FICHA (DE )?EPI/, tipo: 'Ficha de EPI', envia: true, valida: true },
  { re: /^(OT|OPERADOR TECNICO\w*)\b/, tipo: 'Operador técnico (OT)', envia: true, valida: true },
  { re: /^VEDACAO\b/, tipo: 'Ensaio de vedação', envia: true, valida: true },
  { re: /^CARTA DE ANUENCIA NR 33\b/, tipo: 'Carta de anuência NR 33', envia: true, valida: true },
  { re: /^CARTA DE ANUENCIA NR 35\b/, tipo: 'Carta de anuência NR 35', envia: true, valida: true },
  { re: /^(CERTIFICADO )?ACESSO POR CORDA\b/, tipo: 'Acesso por corda', envia: true, valida: true },
  {
    re: /^(CERTIFICADO )?PRIMEIROS SOCORROS\b/,
    tipo: 'Primeiros socorros',
    envia: true,
    valida: true,
  },
  { re: /^MOPP\b/, tipo: 'MOPP', envia: true, valida: true },
  // Pessoais: ficam guardados, nunca vão ao cliente.
  { re: /^CNH\b/, tipo: 'CNH', envia: false, valida: true },
  { re: /^CTPS ANTERIOR\b/, tipo: 'CTPS anterior', envia: false, valida: false },
  { re: /^CTPS DIGITAL\b/, tipo: 'CTPS digital', envia: false, valida: false },
  { re: /^CTPS\b/, tipo: 'CTPS', envia: false, valida: false },
  { re: /^CONTRATO\b/, tipo: 'Contrato de trabalho', envia: false, valida: false },
  {
    re: /^(COMPROVANTE DE )?RESIDENCIA\b/,
    tipo: 'Comprovante de residência',
    envia: false,
    valida: false,
  },
  {
    re: /^CRACHA RANDON\b|^CARTAO DE IDENTIFICACAO \(RANDON\)/,
    tipo: 'Crachá Randon',
    envia: false,
    valida: false,
  },
  { re: /^CRACHA\b/, tipo: 'Crachá', envia: false, valida: false },
  { re: /^FOTO\b/, tipo: 'Foto', envia: false, valida: false },
  { re: /^FICHA REGISTRO\b/, tipo: 'Ficha de registro', envia: false, valida: false },
  { re: /^RG\b/, tipo: 'RG', envia: false, valida: false },
  { re: /^CPF\b/, tipo: 'CPF', envia: false, valida: false },
  { re: /^LGPD\b/, tipo: 'LGPD', envia: false, valida: false },
  { re: /^VR\b/, tipo: 'Vale-refeição', envia: false, valida: false },
  { re: /^VT\b/, tipo: 'Vale-transporte', envia: false, valida: false },
  { re: /^VA\b/, tipo: 'Vale-alimentação', envia: false, valida: false },
  { re: /^ACORDO\b/, tipo: 'Acordo de prorrogação', envia: false, valida: false },
  { re: /^PRORROGACAO\b/, tipo: 'Prorrogação', envia: false, valida: false },
  { re: /^AUTODECLARACAO\b/, tipo: 'Autodeclaração', envia: false, valida: false },
  {
    re: /^(USO D[AE] IMAGEM|AUTORIZACAO DE USO DE IMAGEM)\b/,
    tipo: 'Uso da imagem',
    envia: false,
    valida: false,
  },
  {
    re: /^AUTORIZACAO( DESCONTOS)?\b/,
    tipo: 'Autorização de descontos',
    envia: false,
    valida: false,
  },
  { re: /^DESCONTOS?\b/, tipo: 'Autorização de descontos', envia: false, valida: false },
  { re: /^E-SOCIAL\b/, tipo: 'eSocial', envia: false, valida: false },
  { re: /^VACINA(CAO)?\b/, tipo: 'Vacinação', envia: false, valida: false },
  { re: /^TC\b/, tipo: 'Termo de compromisso', envia: false, valida: false },
]

/** Tipos para sugerir na tela (o primeiro de cada nome). */
export const TIPOS_SUGERIDOS_FUNCIONARIO = [...new Set(TIPOS_FUNCIONARIO.map((t) => t.tipo))]

/** O tipo vai ao cliente? (para um tipo escrito à mão na tela) */
export function tipoEnviaCliente(tipo: string): boolean {
  const t = TIPOS_FUNCIONARIO.find((x) => x.tipo.toLowerCase() === tipo.trim().toLowerCase())
  return t ? t.envia : true
}

const tirarExtensao = (nome: string) => nome.replace(/\.[^.]+$/, '')

/**
 * Documento de funcionário. `nomes`: palavras do nome do funcionário (tiradas do nome
 * do arquivo, ex.: ["WENDEL", "DA", "SILVA"]).
 */
export function classificarFuncionario(arquivo: string, nomes: string[] = []): Classificacao {
  const base = semAcento(tirarExtensao(arquivo)).toUpperCase().replace(/_/g, ' ')
  const limpo = base
    .replace(/\s+-\s+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const regra = TIPOS_FUNCIONARIO.find((t) => t.re.test(limpo))

  const datas = [...limpo.matchAll(DATA)].map((m) => m[1])
  let validade: string | null = null
  let conferir: string | null = null
  if (regra?.valida && datas.length) {
    const ultima = datas[datas.length - 1]
    validade = lerData(ultima)
    if (!validade) conferir = `Data "${ultima}" incompleta no nome do arquivo`
  }

  const observacao = /\bRECICLAGEM\b/.test(limpo) ? 'Reciclagem' : ''
  if (regra) return { tipo: regra.tipo, validade, enviaCliente: regra.envia, observacao, conferir }

  // Desconhecido: o nome sem o do funcionário e sem datas; pessoal até alguém dizer que vai.
  const palavrasNome = new Set(nomes.map((n) => semAcento(n).toUpperCase()))
  const tipo =
    limpo
      .replace(DATA, ' ')
      .split(' ')
      .filter((p) => p && !palavrasNome.has(p))
      .join(' ')
      .trim() || limpo
  return {
    tipo: tipo.charAt(0) + tipo.slice(1).toLowerCase(),
    validade: null,
    enviaCliente: false,
    observacao,
    conferir: 'Tipo de documento não reconhecido',
  }
}

/** Documento da empresa: "TIPO - VAL. dd.mm.aa (obs)" ou "TIPO - VAL. INDETERMINADA". */
export function classificarEmpresa(arquivo: string): Classificacao {
  const nome = tirarExtensao(arquivo).replace(/\s+/g, ' ').trim()
  const m = nome.match(/^(.*?)\s*-?\s*\bVAL\.?\s*(.*)$/i)
  let tipo = (m ? m[1] : nome).replace(/[\s-]+$/, '').trim()
  let validade: string | null = null
  let observacao = ''
  let conferir: string | null = null
  if (m) {
    const resto = m[2].trim()
    if (/^INDETERMINADA/i.test(resto)) {
      observacao = resto.replace(/^INDETERMINADA/i, '').trim()
    } else {
      const d = resto.match(/^(\d{1,2}[./-]\d{1,2}[./-]\d{1,4})\s*(.*)$/)
      validade = d ? lerData(d[1]) : null
      observacao = d ? d[2].trim() : resto
      if (!validade) conferir = `Validade "${resto}" não entendida`
    }
  } else {
    // Sem "VAL." no nome: data solta no fim ("SEGURO DE VIDA APÓLICE 30.06.2031").
    const d = nome.match(/^(.*?)\s+(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})$/)
    if (d && lerData(d[2])) {
      tipo = d[1].trim()
      validade = lerData(d[2])
    }
  }
  observacao = observacao.replace(/^\((.*)\)$/, '$1')
  return { tipo, validade, enviaCliente: true, observacao, conferir }
}

/** Situação para a tela e o envio. */
export type Situacao = 'valido' | 'vencendo' | 'vencido' | 'substituido'

export function situacaoDocumento(
  d: { validade: string | null; substituido_em: string | null },
  hoje: string,
  diasAviso = 30,
): Situacao {
  if (d.substituido_em) return 'substituido'
  if (!d.validade) return 'valido'
  if (d.validade < hoje) return 'vencido'
  const limite = new Date(`${hoje}T12:00:00Z`)
  limite.setUTCDate(limite.getUTCDate() + diasAviso)
  return d.validade <= limite.toISOString().slice(0, 10) ? 'vencendo' : 'valido'
}

/** Dá para mandar ao cliente: vai ao cliente, não venceu e não foi trocado. */
export const podeEnviar = (
  d: { validade: string | null; substituido_em: string | null; envia_cliente: boolean },
  hoje: string,
) => d.envia_cliente && !d.substituido_em && (!d.validade || d.validade >= hoje)
