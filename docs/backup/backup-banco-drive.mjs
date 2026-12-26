// Guarda o backup do banco (já criptografado) no Google Drive, na pasta
// "BACKUP ECO GESTAO (nao mexer)/<UNIDADE>/BANCO DE DADOS", por DIAS dias.
//
// Depois de enviar, confere o tamanho e o md5 que o Drive informa. Só então apaga os
// vencidos, e apenas os que este script criou (appProperties tipo=banco).
//
// Variáveis de ambiente:
//   GOOGLE_DRIVE_CONTA  JSON {client_id, client_secret, refresh_token}
//   UNIDADE             SC ou RS
//   ARQUIVO_GPG         arquivo criptografado a enviar
//   DIAS                quantos dias guardar (padrão 30)

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

const conta = JSON.parse(process.env.GOOGLE_DRIVE_CONTA || 'null')
const unidade = process.env.UNIDADE
const arquivo = process.env.ARQUIVO_GPG
const dias = Number(process.env.DIAS || 30)
if (!conta?.refresh_token || !unidade || !arquivo || !(dias >= 1)) {
  console.error('Defina GOOGLE_DRIVE_CONTA, UNIDADE, ARQUIVO_GPG e DIAS (1 ou mais).')
  process.exit(1)
}

const API = 'https://www.googleapis.com/drive/v3/files'
const PASTA_MIME = 'application/vnd.google-apps.folder'
const espera = (s) => new Promise((ok) => setTimeout(ok, s * 1000))

/** fetch com nova tentativa em erro de rede, limite de uso e erro do servidor. */
async function chamar(endereco, opcoes = {}) {
  for (let tentativa = 1; ; tentativa++) {
    let erro
    let definitivo = false
    try {
      const r = await fetch(endereco, opcoes)
      if (r.ok) return r
      const corpo = await r.text()
      erro = new Error(`Google ${r.status}: ${corpo}`)
      definitivo = !(
        r.status === 429 ||
        r.status >= 500 ||
        (r.status === 403 && /rateLimit/i.test(corpo))
      )
    } catch (e) {
      erro = e
    }
    if (definitivo || tentativa >= 5) throw erro
    await espera(2 ** tentativa)
  }
}

const rToken = await chamar('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: conta.client_id,
    client_secret: conta.client_secret,
    refresh_token: conta.refresh_token,
    grant_type: 'refresh_token',
  }),
})
const token = (await rToken.json()).access_token
const google = (endereco, opcoes = {}) =>
  chamar(endereco, { ...opcoes, headers: { ...opcoes.headers, Authorization: `Bearer ${token}` } })

async function listar(q, campos) {
  const todos = []
  let pagina = ''
  do {
    const r = await google(
      `${API}?q=${encodeURIComponent(q)}&pageSize=1000&orderBy=createdTime&fields=nextPageToken,files(${campos})` +
        (pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''),
    )
    const j = await r.json()
    todos.push(...(j.files ?? []))
    pagina = j.nextPageToken
  } while (pagina)
  return todos
}

async function pasta(nome, pai) {
  const q = `name='${nome}' and mimeType='${PASTA_MIME}' and '${pai}' in parents and trashed=false`
  const [achou] = await listar(q, 'id')
  if (achou) return achou.id
  const r = await google(`${API}?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome, mimeType: PASTA_MIME, parents: [pai] }),
  })
  return (await r.json()).id
}

const raiz = await pasta('BACKUP ECO GESTAO (nao mexer)', 'root')
const destino = await pasta('BANCO DE DADOS', await pasta(unidade, raiz))

const corpo = readFileSync(arquivo)
if (!corpo.length) throw new Error('O arquivo do backup está vazio.')
const inicio = await google(
  'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,md5Checksum',
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': 'application/octet-stream',
    },
    body: JSON.stringify({
      name: basename(arquivo),
      parents: [destino],
      appProperties: { tipo: 'banco', unidade },
    }),
  },
)
const enviado = await (
  await google(inicio.headers.get('location'), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: corpo,
  })
).json()
const md5 = createHash('md5').update(corpo).digest('hex')
if (enviado.md5Checksum !== md5 || Number(enviado.size) !== corpo.length) {
  throw new Error(`O arquivo no Drive não confere com o original: ${JSON.stringify(enviado)}`)
}
console.log(
  `Conferido no Drive: ${enviado.name} (${(corpo.length / 1048576).toFixed(1)} MB, md5 ${md5}).`,
)

const limite = Date.now() - dias * 24 * 60 * 60 * 1000
const guardados = await listar(
  `'${destino}' in parents and trashed=false and appProperties has { key='tipo' and value='banco' }`,
  'id,name,createdTime',
)
const vencidos = guardados.filter((f) => f.id !== enviado.id && Date.parse(f.createdTime) < limite)
for (const f of vencidos) {
  await google(`${API}/${f.id}`, { method: 'DELETE' })
  console.log(`Vencido, apagado: ${f.name}`)
}
console.log(`${unidade}: ${guardados.length - vencidos.length} backup(s) do banco no Drive.`)
