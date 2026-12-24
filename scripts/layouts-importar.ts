/*
 * Sobe os layouts escolhidos (carga.json, montado pelo cruzamento da pasta
 * "01 - LAYOUTS TODOS" com os clientes/endereços do banco) para a tabela layouts.
 *
 *   LAYOUT_URL=https://xxxx.supabase.co LAYOUT_CHAVE=<chave secreta> \
 *     node scripts/layouts-importar.ts <carga.json> <pasta dos layouts> <pasta dos PDFs convertidos> [--simular]
 *
 * - PowerPoint vai como o PDF convertido (<pasta convertidos>/<índice>.pdf).
 * - Pode rodar de novo: o cliente/endereço que já tem layout com o mesmo nome é pulado.
 */
import { readFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'

import { createClient } from '@supabase/supabase-js'

type Item = {
  arquivo: string
  data: [number, number]
  cliente_id: string
  endereco_id: string | null
}

const [cargaArq, raiz, convertidos] = process.argv.slice(2)
const simular = process.argv.includes('--simular')
const url = process.env.LAYOUT_URL
const chave = process.env.LAYOUT_CHAVE
if (!url || !chave || !cargaArq) throw new Error('Faltam LAYOUT_URL, LAYOUT_CHAVE ou a carga.')
const db = createClient(url, chave, { auth: { persistSession: false } })

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
}
const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '')

const carga = JSON.parse(readFileSync(cargaArq, 'utf8')) as Item[]
let subiu = 0
let pulou = 0
for (const [i, item] of carga.entries()) {
  const ext = extname(item.arquivo).toLowerCase()
  const ppt = ext === '.ppt' || ext === '.pptx'
  const origem = ppt ? join(convertidos, `${i}.pdf`) : join(raiz, item.arquivo)
  const nome = ppt
    ? basename(item.arquivo).replace(/\.pptx?$/i, '.pdf')
    : basename(item.arquivo.replaceAll('\\', '/'))
  const tipo = MIME[ppt ? '.pdf' : ext] ?? 'application/octet-stream'
  const [ano, mes] = item.data
  const referencia =
    ano >= 2000 && ano <= 2027 ? `${ano}-${String(mes || 1).padStart(2, '0')}-01` : null

  let ja = db
    .from('layouts')
    .select('id')
    .eq('cliente_id', item.cliente_id)
    .eq('nome_original', nome)
  ja = item.endereco_id ? ja.eq('endereco_id', item.endereco_id) : ja.is('endereco_id', null)
  const { data: existentes, error: e1 } = await ja
  if (e1) throw e1
  if (existentes.length) {
    pulou++
    continue
  }
  if (simular) {
    subiu++
    continue
  }
  const corpo = readFileSync(origem)
  const seguro = semAcento(nome)
    .replace(/[^A-Za-z0-9.]+/g, '-')
    .slice(-90)
  const caminho = `${item.cliente_id}/${crypto.randomUUID()}-${seguro}`
  const envio = await db.storage.from('layouts').upload(caminho, corpo, { contentType: tipo })
  if (envio.error) throw new Error(`${item.arquivo}: ${envio.error.message}`)
  const { error } = await db.from('layouts').insert({
    cliente_id: item.cliente_id,
    endereco_id: item.endereco_id,
    caminho_storage: caminho,
    nome_original: nome,
    tipo_mime: tipo,
    tamanho_bytes: corpo.length,
    referencia,
    enviado_por: null,
    descricao: `Pasta: ${item.arquivo}`,
  })
  if (error) {
    await db.storage.from('layouts').remove([caminho])
    throw new Error(`${item.arquivo}: ${error.message}`)
  }
  subiu++
  if (subiu % 25 === 0) console.log(`${subiu} enviados…`)
}
console.log(`${simular ? '(simulação) ' : ''}enviados: ${subiu} · já existiam: ${pulou}`)
