import { describe, expect, it } from 'vitest'

import {
  dataPncp,
  licitacoesDoRamo,
  linkPncp,
  normalizar,
  palavrasEncontradas,
} from '../../../supabase/functions/_shared/licitacoesPncp'
import { nomeDoPortal, objetoLimpo, prazoDaProposta } from './api'

const PALAVRAS = [
  'dedetiza',
  'desratiza',
  "caixa d'água",
  'caixas de gordura',
  'limpeza de ralo',
  'limpeza de ar condicionado',
  'fossa',
]

describe('palavras do ramo', () => {
  it('ignora acento, maiúscula e apóstrofo', () => {
    expect(normalizar("Caixas D'Água")).toBe('caixas dagua')
    expect(normalizar('CAIXA D’ÁGUA')).toBe('caixa dagua')
    expect(normalizar('caixa d agua')).toBe('caixa dagua')
    expect(normalizar('Ar-condicionado')).toBe('ar condicionado')
  })

  it('acha pelo começo da palavra', () => {
    expect(palavrasEncontradas('SERVIÇO DE DEDETIZAÇÃO E DESRATIZAÇÃO', PALAVRAS)).toEqual([
      'dedetiza',
      'desratiza',
    ])
    expect(palavrasEncontradas("limpeza de caixa d'água", PALAVRAS)).toEqual(["caixa d'água"])
    expect(palavrasEncontradas('sucção de fossas sépticas', PALAVRAS)).toEqual(['fossa'])
    expect(palavrasEncontradas('Limpeza de ar-condicionado split', PALAVRAS)).toEqual([
      'limpeza de ar condicionado',
    ])
  })

  it('não acha no meio de outra palavra', () => {
    expect(palavrasEncontradas('limpeza de intervalo', ['ralo'])).toEqual([])
    expect(palavrasEncontradas('aquisição de material de escritório', PALAVRAS)).toEqual([])
  })
})

describe('contratação do PNCP', () => {
  const c = {
    numeroControlePNCP: '87612826000190-1-000123/2026',
    objetoCompra: '[Portal de Compras Públicas] - Contratação de dedetização',
    modalidadeNome: 'Pregão - Eletrônico',
    dataEncerramentoProposta: '2026-12-15T10:30:00',
    linkSistemaOrigem: 'https://www.portaldecompraspublicas.com.br/processos/RS/x',
    orgaoEntidade: { cnpj: '87612826000190', razaoSocial: 'MUNICIPIO X' },
    unidadeOrgao: { municipioNome: 'Canoas', ufSigla: 'RS', nomeUnidade: 'PREFEITURA' },
    valorTotalEstimado: 12000,
  }

  it('monta o link do edital e a data com fuso de Brasília', () => {
    expect(linkPncp(c)).toBe('https://pncp.gov.br/app/editais/87612826000190/2026/123')
    expect(dataPncp('2026-12-15T10:30:00')).toBe('2026-12-15T10:30:00-03:00')
    expect(dataPncp('2026-12-15T08:00')).toBe('2026-12-15T08:00:00-03:00')
    expect(dataPncp(null)).toBeNull()
  })

  it('só guarda as do ramo', () => {
    const outra = { ...c, numeroControlePNCP: 'b', objetoCompra: 'Aquisição de pneus' }
    const linhas = licitacoesDoRamo({ data: [c, outra] }, PALAVRAS)
    expect(linhas).toHaveLength(1)
    expect(linhas[0]).toMatchObject({
      municipio: 'Canoas',
      uf: 'RS',
      valor_estimado: 12000,
      palavras: ['dedetiza'],
      encerramento_proposta: '2026-12-15T10:30:00-03:00',
    })
  })
})

describe('tela', () => {
  it('tira o nome do portal do começo do objeto', () => {
    expect(objetoLimpo('[Portal de Compras Públicas] - REGISTRO DE PREÇOS')).toBe(
      'REGISTRO DE PREÇOS',
    )
    expect(objetoLimpo('Contratação de dedetização')).toBe('Contratação de dedetização')
  })

  it('reconhece o portal pelo endereço', () => {
    expect(nomeDoPortal('https://www.portaldecompraspublicas.com.br/processos/RS/1')).toBe(
      'Portal de Compras Públicas',
    )
    expect(nomeDoPortal('https://pregaobanrisul.com.br/editais/0042_2026/358549')).toBe(
      'Pregão Banrisul',
    )
    expect(nomeDoPortal('')).toBe('')
  })

  it('conta os dias da proposta no horário de Brasília', () => {
    const agora = new Date('2026-12-09T21:00:00-03:00')
    expect(prazoDaProposta('2026-12-09T23:00:00-03:00', agora)).toEqual({ tipo: 'hoje', dias: 0 })
    expect(prazoDaProposta('2026-12-10T08:00:00-03:00', agora)).toEqual({
      tipo: 'urgente',
      dias: 1,
    })
    expect(prazoDaProposta('2026-12-20T08:00:00-03:00', agora)).toEqual({
      tipo: 'aberta',
      dias: 11,
    })
    expect(prazoDaProposta('2026-12-09T08:00:00-03:00', agora)).toEqual({ tipo: 'encerrada' })
    expect(prazoDaProposta(null, agora)).toEqual({ tipo: 'sem-data' })
  })
})

describe('resumo do pregão', () => {
  it('separa a resposta da IA pelos títulos', async () => {
    const { separarResposta } = await import('./resumo')
    const r = separarResposta(
      [
        'Segue a análise do edital:',
        '## Objeto e itens',
        'Dedetização de 12 prédios.',
        '',
        '**2. Valores:** R$ 48.000,00 no total',
        '- Lote 1: R$ 20.000,00',
        '### Pagamento',
        'Em até 30 dias após a nota (cláusula 9.1).',
        'PRAZO DE ENTREGA: início em 5 dias',
        'Habilitação',
        'CND federal, FGTS, CNDT.',
        'O pagamento será feito por medição mensal, conforme o termo de referência e a nota.',
      ].join('\n'),
    )
    expect(r.anotacoes).toBe('Segue a análise do edital:')
    expect(r.objeto).toBe('Dedetização de 12 prédios.')
    expect(r.valores).toBe('R$ 48.000,00 no total\n- Lote 1: R$ 20.000,00')
    expect(r.pagamento).toBe('Em até 30 dias após a nota (cláusula 9.1).')
    expect(r.execucao).toBe('início em 5 dias')
    // Frase comprida com "pagamento" no meio continua no assunto de antes.
    expect(r.habilitacao).toContain('O pagamento será feito por medição mensal')
  })

  it('o colado substitui o assunto e soma nas anotações', async () => {
    const { juntarResumo } = await import('./resumo')
    expect(
      juntarResumo(
        { valores: 'velho', anotacoes: 'minha nota' },
        { valores: 'novo', anotacoes: 'da IA' },
      ),
    ).toEqual({ valores: 'novo', anotacoes: 'minha nota\n\nda IA' })
  })

  it('o pedido para a IA traz todos os títulos', async () => {
    const { pedidoParaIa, SECOES } = await import('./resumo')
    const texto = pedidoParaIa({ objeto: 'Dedetização', orgao: 'Prefeitura', municipio: 'Canoas' })
    for (const s of SECOES.filter((s) => s.pedido)) expect(texto).toContain(`## ${s.titulo}`)
  })
})

describe('busca no PNCP', () => {
  it('pede só as propostas que encerram em até 30 dias', async () => {
    const { urlPagina } = await import('../../../supabase/functions/_shared/licitacoesPncp')
    const url = new URL(urlPagina('RS', 2, new Date('2026-12-09T12:00:00Z')))
    expect(url.searchParams.get('dataFinal')).toBe('20270108')
    expect(url.searchParams.get('uf')).toBe('RS')
    expect(url.searchParams.get('pagina')).toBe('2')
  })
})
