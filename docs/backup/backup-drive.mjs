// Backup dos arquivos do sistema (fotos, PDFs, documentos, selfies do ponto…) no Google Drive.
//
// Por que no Drive: o GitHub grátis guarda só 0,5 GB e os arquivos do RS já passam de 2 GB;
// além disso, baixar tudo toda semana passava de 60 min e o backup era cancelado.
//
// Como funciona (incremental):
//   1. lista.tsv (gerado pelo workflow com psql) tem bucket, caminho e tamanho de cada
//      objeto do Supabase Storage;
//   2. lê o que já está no Drive em "BACKUP ECO GESTAO (nao mexer)/<UNIDADE>/<bucket>";
//   3. envia só o que falta (ou mudou de tamanho). Nada é apagado do Drive: arquivo que
//      saiu do sistema continua no backup.
// Para antes de TEMPO_MAX_MIN e continua no dia seguinte (o primeiro envio é grande).
//
// Variáveis de ambiente (segredos do GitHub):
//   SUPABASE_URL, SUPABASE_SECRET_KEY  projeto da unidade
//   GOOGLE_DRIVE_CONTA                 JSON {client_id, client_secret, refresh_token}
//   UNIDADE                            SC ou RS
//   LISTA                              arquivo .tsv (bucket \t caminho \t tamanho)

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const url = process.env.SUPABASE_URL?.replace(/\/$/, '')
const chave = process.env.SUPABASE_SECRET_KEY
const unidade = process.env.UNIDADE
const conta = JSON.parse(process.env.GOOGLE_DRIVE_CONTA || 'null')
const lista = process.env.LISTA || 'lista.tsv'
if (!url || !chave || !unidade || !conta?.refresh_token) {
  console.error('Defina SUPABASE_URL, SUPABASE_SECRET_KEY, UNIDADE e GOOGLE_DRIVE_CONTA.')
  process.exit(1)
}

const PASTA_RAIZ = 'BACKUP ECO GESTAO (nao mexer)'
const PASTA_MIME = 'application/vnd.google-apps.folder'
const TEMPO_MAX_MIN = Number(process.env.TEMPO_MAX_MIN || 80)
const AO_MESMO_TEMPO = 6
const inicio = Date.now()

// ---------------------------------------------------------------------------
// Google: token (renova a cada 45 min) e chamadas com nova tentativa
// ---------------------------------------------------------------------------
let token = null
let tokenEm = 0
async function acesso() {
  if (token && Date.now() - tokenEm < 45 * 60 * 1000) return token
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: conta.client_id,
      client_secret: conta.client_secret,
      refresh_token: conta.refresh_token,
      grant_type: 'refresh_token',
    }),
  })
  if (!r.ok) throw new Error(`Google recusou o acesso: ${r.status} ${await r.text()}`)
  token = (await r.json()).access_token
  tokenEm = Date.now()
  return token
}

async function google(endereco, opcoes = {}, tentativa = 1) {
  const r = await fetch(endereco, {
    ...opcoes,
    headers: { ...opcoes.headers, Authorization: `Bearer ${await acesso()}` },
  })
  if ((r.status === 429 || r.status >= 500 || r.status === 403) && tentativa < 5) {
    const corpo = await r.text()
    if (r.status === 403 && !/rate|quota|limit/i.test(corpo)) {
      throw new Error(`Drive ${r.status}: ${corpo}`)
    }
    await new Promise((ok) => setTimeout(ok, 2 ** tentativa * 1000))
    return google(endereco, opcoes, tentativa + 1)
  }
  if (!r.ok) throw new Error(`Drive ${r.status}: ${await r.text()}`)
  return r
}

const API = 'https://www.googleapis.com/drive/v3/files'
const aspas = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

async function pasta(nome, pai) {
  const q = `name='${aspas(nome)}' and mimeType='${PASTA_MIME}' and '${pai}' in parents and trashed=false`
  const r = await google(`${API}?q=${encodeURIComponent(q)}&fields=files(id)`)
  const achou = (await r.json()).files?.[0]
  if (achou) return achou.id
  const criada = await google(`${API}?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome, mimeType: PASTA_MIME, parents: [pai] }),
  })
  return (await criada.json()).id
}

/** O que já está no Drive: chave (hash do caminho) → { id, tam }. */
async function jaNoDrive(pastaId) {
  const mapa = new Map()
  let pagina = ''
  do {
    const q = `'${pastaId}' in parents and trashed=false`
    const r = await google(
      `${API}?q=${encodeURIComponent(q)}&pageSize=1000&fields=nextPageToken,files(id,appProperties)` +
        (pagina ? `&pageToken=${pagina}` : ''),
    )
    const j = await r.json()
    for (const f of j.files ?? []) {
      if (f.appProperties?.chave)
        mapa.set(f.appProperties.chave, { id: f.id, tam: f.appProperties.tam })
    }
    pagina = j.nextPageToken
  } while (pagina)
  return mapa
}

/** Envio resumível (serve para qualquer tamanho). id = atualizar um que já existe. */
async function enviar({ pastaId, nome, chaveArq, caminho, tam, tipo, corpo, id }) {
  const meta = {
    name: nome,
    description: caminho,
    appProperties: { chave: chaveArq, tam: String(tam) },
    ...(id ? {} : { parents: [pastaId] }),
  }
  const inicioEnvio = await google(
    `https://www.googleapis.com/upload/drive/v3/files${id ? `/${id}` : ''}?uploadType=resumable`,
    {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': tipo },
      body: JSON.stringify(meta),
    },
  )
  const local = inicioEnvio.headers.get('location')
  await google(local, { method: 'PUT', headers: { 'Content-Type': tipo }, body: corpo })
}

// ---------------------------------------------------------------------------
// Supabase Storage
// ---------------------------------------------------------------------------
async function baixar(bucket, caminho, tentativa = 1) {
  const endereco = `${url}/storage/v1/object/${bucket}/${caminho.split('/').map(encodeURIComponent).join('/')}`
  const r = await fetch(endereco, { headers: { apikey: chave, Authorization: `Bearer ${chave}` } })
  if (r.status >= 500 && tentativa < 4) {
    await new Promise((ok) => setTimeout(ok, 2 ** tentativa * 1000))
    return baixar(bucket, caminho, tentativa + 1)
  }
  if (!r.ok) throw new Error(`Storage ${r.status} em ${bucket}/${caminho}`)
  return {
    tipo: r.headers.get('content-type') || 'application/octet-stream',
    corpo: Buffer.from(await r.arrayBuffer()),
  }
}

// ---------------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------------
const objetos = readFileSync(lista, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((linha) => {
    const [bucket, caminho, tam] = linha.split('\t')
    return { bucket, caminho, tam: Number(tam) || 0 }
  })
  .filter((o) => o.caminho && !o.caminho.endsWith('.emptyFolderPlaceholder'))
console.log(`${unidade}: ${objetos.length} arquivo(s) no sistema.`)

const raiz = await pasta(PASTA_RAIZ, 'root')
const pastaUnidade = await pasta(unidade, raiz)
const pastas = new Map()
const existentes = new Map()
for (const bucket of new Set(objetos.map((o) => o.bucket))) {
  const id = await pasta(bucket, pastaUnidade)
  pastas.set(bucket, id)
  existentes.set(bucket, await jaNoDrive(id))
}

const fila = []
for (const o of objetos) {
  const chaveArq = createHash('sha1').update(`${o.bucket}/${o.caminho}`).digest('hex')
  const ja = existentes.get(o.bucket).get(chaveArq)
  if (ja && ja.tam === String(o.tam)) continue
  fila.push({ ...o, chaveArq, id: ja?.id })
}
const totalMb = fila.reduce((s, o) => s + o.tam, 0) / 1048576
console.log(
  `Faltam ${fila.length} arquivo(s) (${totalMb.toFixed(0)} MB). O resto já está no Drive.`,
)

let enviados = 0
let falhas = 0
let parouPorTempo = false
async function trabalhador() {
  while (fila.length) {
    if (Date.now() - inicio > TEMPO_MAX_MIN * 60 * 1000) {
      parouPorTempo = true
      return
    }
    const o = fila.shift()
    try {
      const { tipo, corpo } = await baixar(o.bucket, o.caminho)
      await enviar({
        pastaId: pastas.get(o.bucket),
        nome: o.caminho.replaceAll('/', '__'),
        chaveArq: o.chaveArq,
        caminho: `${o.bucket}/${o.caminho}`,
        tam: o.tam,
        tipo,
        corpo,
        id: o.id,
      })
      enviados++
      if (enviados % 200 === 0) console.log(`  ${enviados} enviados…`)
    } catch (e) {
      falhas++
      console.error(`Falhou: ${o.bucket}/${o.caminho}: ${e.message}`)
    }
  }
}
await Promise.all(Array.from({ length: AO_MESMO_TEMPO }, trabalhador))

console.log(
  `Enviados: ${enviados}. Falhas: ${falhas}.` +
    (parouPorTempo ? ` Parou pelo tempo: faltam ${fila.length}, continua no próximo dia.` : ''),
)
// Falha deixa a execução vermelha no GitHub, para chamar atenção. Parar pelo tempo não.
if (falhas > 0) process.exit(1)
