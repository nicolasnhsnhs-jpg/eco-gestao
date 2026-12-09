/*
 * Monta a lista do que sobe da pasta "documentosgerais" para a Documentação (RS).
 *
 *   node scripts/documentacao-plano.ts
 *
 * Saída (em importacao/, fora do git):
 *   documentacao-rs.json               o que importar (lido por documentacao-importar.ts)
 *   conferencia-documentacao-rs.csv    para conferir no Excel: o que entra, o que fica de
 *                                      fora e por quê, e o que precisa de olho
 *
 * Regras:
 *   - Funcionários: ECO AMBIENTAL/<nº NOME>/ — só os arquivos soltos na pasta (DIVERSOS é
 *     o histórico). O nº é o da agenda.
 *   - Mesmo funcionário + mesmo tipo: entra só o de validade maior (empate: o PDF); os
 *     outros ficam de fora ("versão mais nova na pasta").
 *   - Empresa: Alvarás e licenças, caminhões, LO FEPAM, contrato social, seguro (apólice).
 *     A raiz da pasta repete os alvarás: não entra de novo.
 */
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'

import {
  classificarEmpresa,
  classificarFuncionario,
  type Classificacao,
} from '../src/features/documentacao/classificar.ts'

const RAIZ = 'documentosgerais'
const HOJE = new Date().toISOString().slice(0, 10)
const ACEITOS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp'])

export type Item = Classificacao & {
  origem: string
  tamanho: number
  tecnicoNumero: number | null
  tecnicoPasta: string
  pasta: string
  importar: boolean
  motivo: string
}

const itens: Item[] = []

const arquivosSoltos = (dir: string) =>
  readdirSync(join(RAIZ, dir), { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .filter((n) => !/^(Thumbs\.db|\.DS_Store)$/i.test(n))

function pular(origem: string, motivo: string, extra: Partial<Item> = {}) {
  itens.push({
    origem,
    tamanho: 0,
    tecnicoNumero: null,
    tecnicoPasta: '',
    pasta: '',
    tipo: '',
    validade: null,
    enviaCliente: false,
    observacao: '',
    conferir: null,
    importar: false,
    motivo,
    ...extra,
  })
}

function adicionar(dir: string, nome: string, c: Classificacao, extra: Partial<Item>) {
  const origem = join(dir, nome).replace(/\\/g, '/')
  if (nome.startsWith('~$')) return pular(origem, 'Arquivo temporário do Office')
  const ext = extname(nome).toLowerCase()
  if (!ACEITOS.has(ext))
    return pular(origem, `Formato ${ext || 'sem extensão'} não entra (só PDF e imagem)`, extra)
  const tamanho = statSync(join(RAIZ, origem)).size
  if (tamanho > 20 * 1024 * 1024) return pular(origem, 'Maior que 20 MB', extra)
  itens.push({
    ...c,
    origem,
    tamanho,
    tecnicoNumero: null,
    tecnicoPasta: '',
    pasta: '',
    importar: true,
    motivo: '',
    ...extra,
  })
}

// ---- Funcionários ----
const EQUIPE = 'ECO AMBIENTAL'
for (const pasta of readdirSync(join(RAIZ, EQUIPE), { withFileTypes: true })) {
  if (!pasta.isDirectory()) continue
  const m = pasta.name.match(/^(\d+)\s+(.+)$/)
  const dir = `${EQUIPE}/${pasta.name}`
  if (!m) {
    for (const n of arquivosSoltos(dir))
      pular(`${dir}/${n}`, 'Pasta sem número da agenda (fica de fora)')
    continue
  }
  const numero = Number(m[1])
  const nomes = m[2].split(/\s+/)
  for (const n of arquivosSoltos(dir))
    adicionar(dir, n, classificarFuncionario(n, nomes), {
      tecnicoNumero: numero,
      tecnicoPasta: pasta.name,
    })
}

// ---- Empresa ----
const ALVARAS = 'ALVARÁS E LICENÇAS'
const EMPRESA: { dir: string; pasta: string; filtro?: (n: string) => boolean; interno?: RegExp }[] =
  [
    { dir: ALVARAS, pasta: 'Alvarás e licenças' },
    { dir: `${ALVARAS}/CAMINHÃO FORD CARGO IWA9709`, pasta: 'Caminhão Ford Cargo IWA9709' },
    {
      dir: `${ALVARAS}/CAMINHÃO VOLKSWAGEN CRM JBW4G38`,
      pasta: 'Caminhão VW JBW4G38',
      interno: /\bNF\b/i,
    },
    { dir: 'LO FEPAM', pasta: 'LO FEPAM' },
    {
      dir: 'CONTRATO SOCIAL ECO',
      pasta: 'Contrato social',
      filtro: (n) => /ÚLTIMA ALTERAÇÃO/i.test(n),
    },
    { dir: 'CONTRATO SOCIAL ASH', pasta: 'Contrato social' },
    { dir: 'SEGURO DE VIDA', pasta: 'Seguro de vida', filtro: (n) => /APÓLICE/i.test(n) },
  ]
for (const e of EMPRESA)
  for (const n of arquivosSoltos(e.dir)) {
    if (e.filtro && !e.filtro(n)) {
      pular(`${e.dir}/${n}`, 'Versão antiga / não é o documento atual', { pasta: e.pasta })
      continue
    }
    const c = classificarEmpresa(n)
    if (e.interno?.test(n)) c.enviaCliente = false
    adicionar(e.dir, n, c, { pasta: e.pasta })
  }
for (const n of arquivosSoltos('.')) pular(n, 'Cópia do que está em ALVARÁS E LICENÇAS')

// ---- Uma versão por documento ----
const chave = (i: Item) =>
  `${i.tecnicoNumero ?? 'empresa'}|${i.tipo.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()}`
const grupos = new Map<string, Item[]>()
for (const i of itens.filter((x) => x.importar)) {
  const k = chave(i)
  grupos.set(k, [...(grupos.get(k) ?? []), i])
}
for (const lista of grupos.values()) {
  if (lista.length < 2) continue
  lista.sort(
    (a, b) =>
      (b.validade ?? '').localeCompare(a.validade ?? '') ||
      Number(b.origem.toLowerCase().endsWith('.pdf')) -
        Number(a.origem.toLowerCase().endsWith('.pdf')),
  )
  for (const velho of lista.slice(1)) {
    velho.importar = false
    velho.motivo = `Versão mais nova na pasta: ${lista[0].origem.split('/').pop()}`
  }
}

// ---- Saída ----
const entram = itens.filter((i) => i.importar)
writeFileSync('importacao/documentacao-rs.json', JSON.stringify(entram, null, 2))

const csv = (s: string | number | null | boolean) => `"${String(s ?? '').replace(/"/g, '""')}"`
const dataBr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : '')
const situacao = (i: Item) =>
  !i.importar ? 'Fica de fora' : i.validade && i.validade < HOJE ? 'Entra JÁ VENCIDO' : 'Entra'
const linhas = [
  [
    'Situação',
    'Funcionário/Pasta',
    'Tipo',
    'Validade',
    'Vai ao cliente',
    'Conferir',
    'Motivo',
    'Arquivo',
  ],
  ...itens
    .sort(
      (a, b) =>
        (a.tecnicoPasta || 'zz' + a.pasta).localeCompare(b.tecnicoPasta || 'zz' + b.pasta) ||
        a.tipo.localeCompare(b.tipo),
    )
    .map((i) => [
      situacao(i),
      i.tecnicoPasta || i.pasta || '(raiz)',
      i.tipo,
      dataBr(i.validade),
      i.importar ? (i.enviaCliente ? 'Sim' : 'Não (pessoal)') : '',
      i.conferir ?? '',
      i.motivo,
      i.origem,
    ]),
]
writeFileSync(
  'importacao/conferencia-documentacao-rs.csv',
  '﻿' + linhas.map((l) => l.map(csv).join(';')).join('\r\n'),
)

const vencidos = entram.filter((i) => i.validade && i.validade < HOJE)
console.log(
  `Entram ${entram.length} (vencidos: ${vencidos.length}); ficam de fora ${itens.length - entram.length}`,
)
console.log(`Para conferir: ${entram.filter((i) => i.conferir).length}`)
