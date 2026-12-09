/*
 * Sobe para a Documentação o que o documentacao-plano.ts separou
 * (importacao/documentacao-rs.json).
 *
 *   DOC_URL=https://xxxx.supabase.co DOC_CHAVE=<chave secreta> \
 *     node scripts/documentacao-importar.ts [--tecnicos=2,3] [--sem-empresa] [--simular]
 *
 * - Pode rodar de novo: o arquivo que já subiu (mesmo caminho) é pulado.
 * - Sobe do mais antigo para o mais novo, então a versão nova empurra a velha para
 *   Vencidos sozinha (gatilho do banco).
 * - Técnico que não está na agenda do banco: pulado e avisado.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { extname, join } from 'node:path'

import { createClient } from '@supabase/supabase-js'

type Item = {
  origem: string
  tamanho: number
  tecnicoNumero: number | null
  pasta: string
  tipo: string
  validade: string | null
  enviaCliente: boolean
  observacao: string
}

const args = process.argv.slice(2)
const arg = (n: string) => args.find((a) => a.startsWith(`--${n}`))
const simular = !!arg('simular')
const soTecnicos = arg('tecnicos=')?.split('=')[1].split(',').map(Number) ?? null
const semEmpresa = !!arg('sem-empresa')

const url = process.env.DOC_URL
const chave = process.env.DOC_CHAVE
if (!url || !chave) throw new Error('Faltam DOC_URL e DOC_CHAVE.')
const db = createClient(url, chave, { auth: { persistSession: false } })

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')
function caminhoDe(i: Item) {
  const ext = extname(i.origem).toLowerCase()
  const base = semAcento(
    i.origem
      .split('/')
      .pop()!
      .replace(/\.[^.]+$/, ''),
  )
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
  const hash = createHash('sha1').update(i.origem).digest('hex').slice(0, 12)
  const pasta =
    i.tecnicoNumero === null
      ? 'empresa'
      : `funcionarios/${String(i.tecnicoNumero).padStart(2, '0')}`
  return `${pasta}/importado-${hash}-${base}${ext}`
}

let itens: Item[] = JSON.parse(readFileSync('importacao/documentacao-rs.json', 'utf8'))
if (soTecnicos)
  itens = itens.filter((i) => i.tecnicoNumero === null || soTecnicos.includes(i.tecnicoNumero))
if (semEmpresa) itens = itens.filter((i) => i.tecnicoNumero !== null)
itens.sort(
  (a, b) =>
    (a.tecnicoNumero ?? 999) - (b.tecnicoNumero ?? 999) ||
    a.tipo.localeCompare(b.tipo) ||
    (a.validade ?? '').localeCompare(b.validade ?? ''),
)

const { data: agenda, error: erroAgenda } = await db.from('agenda_tecnicos').select('numero, nome')
if (erroAgenda) throw erroAgenda
const naAgenda = new Map(agenda.map((t) => [t.numero, t.nome]))
const { data: existentes, error: erroExist } = await db.from('documentacao').select('caminho')
if (erroExist) throw erroExist
const jaSubiu = new Set(existentes.map((e) => e.caminho))

let subidos = 0
let pulados = 0
const faltaNaAgenda = new Set<number>()
for (const i of itens) {
  if (i.tecnicoNumero !== null && !naAgenda.has(i.tecnicoNumero)) {
    faltaNaAgenda.add(i.tecnicoNumero)
    continue
  }
  const caminho = caminhoDe(i)
  if (jaSubiu.has(caminho)) {
    pulados++
    continue
  }
  if (simular) {
    subidos++
    continue
  }
  const bytes = readFileSync(join('documentosgerais', i.origem))
  const tipoMime = MIME[extname(i.origem).toLowerCase()]
  const up = await db.storage.from('documentacao').upload(caminho, bytes, { contentType: tipoMime })
  if (up.error) {
    console.error('Falhou o arquivo', i.origem, up.error.message)
    continue
  }
  const { error } = await db.from('documentacao').insert({
    tecnico_numero: i.tecnicoNumero,
    pasta: i.pasta,
    tipo: i.tipo,
    validade: i.validade,
    envia_cliente: i.enviaCliente,
    caminho,
    nome_arquivo: i.origem.split('/').pop()!,
    tamanho: i.tamanho,
    observacao: i.observacao,
  })
  if (error) {
    console.error('Falhou o registro', i.origem, error.message)
    await db.storage.from('documentacao').remove([caminho])
    continue
  }
  subidos++
}

console.log(`${simular ? 'Subiriam' : 'Subiram'} ${subidos}; já estavam ${pulados}.`)
if (faltaNaAgenda.size)
  console.log(`Técnicos fora da agenda deste banco (pulados): ${[...faltaNaAgenda].join(', ')}`)
