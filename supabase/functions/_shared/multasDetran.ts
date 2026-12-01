// Leitura da resposta da Infosimples (DETRAN / RS / Infrações) para a tabela public.multas.
// Sem nada do Deno: os testes da tela (vitest) também importam daqui.

/** Uma infração como a Infosimples devolve em data[0].infracoes. */
export type InfracaoInfosimples = {
  placa?: string
  uf?: string
  marca_modelo?: string
  codigo_orgao?: string
  serie?: string
  descricao?: string
  data?: string
  hora?: string
  local?: string
  pontuacao?: number | string | null
  valor_normalizado?: number | string | null
  valor?: string
  codigo_infracao?: string
  situacao?: string
  data_limite_apresentacao_condutor?: string
}

export type RespostaInfosimples = {
  code: number
  code_message?: string
  errors?: string[]
  header?: { price?: string | number }
  data?: { infracoes?: InfracaoInfosimples[] }[]
}

/** A multa pronta para gravar (sem veiculo_id). */
export type MultaLida = {
  chave: string
  serie: string
  codigo_infracao: string
  codigo_orgao: string
  uf: string
  descricao: string
  data_infracao: string | null
  hora: string
  local: string
  pontuacao: number | null
  valor: number | null
  situacao: string
  limite_condutor: string | null
  dados: InfracaoInfosimples
}

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim())

/** "05/11/2026" → "2026-11-05"; qualquer outra coisa → null. */
export function dataIso(v: unknown): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto(v))
  if (!m) return null
  const [, d, mes, a] = m
  const dt = new Date(Date.UTC(+a, +mes - 1, +d))
  if (dt.getUTCFullYear() !== +a || dt.getUTCMonth() !== +mes - 1 || dt.getUTCDate() !== +d)
    return null
  return `${a}-${mes}-${d}`
}

/** 195.23, "195.23" ou "R$ 1.195,23" → número; vazio → null. */
export function numero(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  let s = texto(v).replace(/[^\d,.-]/g, '')
  if (!s) return null
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** Mesma infração entre uma consulta e outra: série + data + hora + código + órgão. */
export function chaveDaInfracao(i: InfracaoInfosimples): string {
  return [i.serie, i.data, i.hora, i.codigo_infracao, i.codigo_orgao]
    .map((p) => texto(p).toUpperCase().replace(/\s+/g, ''))
    .join('|')
}

/** Todas as infrações da resposta, sem repetir a mesma chave. */
export function lerInfracoes(r: RespostaInfosimples): MultaLida[] {
  const vistas = new Map<string, MultaLida>()
  for (const bloco of r.data ?? []) {
    for (const i of bloco?.infracoes ?? []) {
      const chave = chaveDaInfracao(i)
      if (vistas.has(chave)) continue
      const pontos = numero(i.pontuacao)
      vistas.set(chave, {
        chave,
        serie: texto(i.serie),
        codigo_infracao: texto(i.codigo_infracao),
        codigo_orgao: texto(i.codigo_orgao),
        uf: texto(i.uf),
        descricao: texto(i.descricao),
        data_infracao: dataIso(i.data),
        hora: texto(i.hora),
        local: texto(i.local),
        pontuacao: pontos === null ? null : Math.round(pontos),
        // R$ 0,00 = o Detran ainda não definiu o valor (multa em andamento).
        valor: (numero(i.valor_normalizado) ?? numero(i.valor)) || null,
        situacao: texto(i.situacao),
        limite_condutor: dataIso(i.data_limite_apresentacao_condutor),
        dados: i,
      })
    }
  }
  return [...vistas.values()]
}

/**
 * O que fazer com o código da resposta:
 *   ok       consulta feita (200), ou "nada consta" (612: sem multas)
 *   repetir  falha passageira do Detran ou da Infosimples (não é cobrada)
 *   erro     problema com os dados (placa/Renavam) ou com a conta
 */
export function tipoDoCodigo(code: number): 'ok' | 'repetir' | 'erro' {
  if (code === 200 || code === 612) return 'ok'
  if ([600, 605, 609, 610, 613, 614, 615, 617, 618].includes(code)) return 'repetir'
  return 'erro'
}

/** "Paga" no Detran: não entra nas abertas nem gera aviso. */
export const multaPaga = (situacao: string | null | undefined) => /^\s*paga/i.test(situacao ?? '')

/** Mensagem curta para a tela (o campo "errors" é só para quem integra). */
export function mensagemDoCodigo(code: number, detalhe = ''): string {
  if (code === 603 && /saldo|pagamento/i.test(detalhe))
    return 'Acabou o saldo da conta na Infosimples. Adicione saldo em api.infosimples.com (Finanças > Saldo).'
  switch (code) {
    case 200:
      return 'Consulta feita.'
    case 612:
      return 'Nenhuma multa no Detran.'
    case 601:
    case 603:
      return 'O token da Infosimples não foi aceito (ou passou do limite de uso).'
    case 606:
      return 'Falta o login no GOV.BR (certificado da empresa) para consultar no Detran.'
    case 607:
      return 'Dados recusados (certificado, placa ou Renavam). Veja o detalhe no log das consultas.'
    case 608:
    case 619:
    case 620:
      return 'O Detran recusou a placa ou o Renavam. Confira os dados do veículo.'
    case 611:
      return 'O Detran devolveu dados incompletos. Tente de novo mais tarde.'
    case 622:
      return 'Consulta repetida em pouco tempo. Espere alguns minutos.'
    default:
      return 'O Detran ou a Infosimples não respondeu agora. Tente de novo mais tarde.'
  }
}
