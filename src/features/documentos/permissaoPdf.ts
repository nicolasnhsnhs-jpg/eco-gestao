import fontkit from '@pdf-lib/fontkit'
import { degrees, PDFDocument, type PDFImage, type PDFPage, type RGB } from 'pdf-lib'

import { quebrarLinhas } from '@/features/os/pdf/gerarPdfOs'
import { formatarData } from '@/lib/datas'
import { UNIDADE } from '@/lib/unidade'

import { baixarAssinaturasApr } from './api'
import { carregar, cartao, COR, rotulo, texto, type Fontes } from './aprPdf'
import { EMERGENCIA } from './aprModelos'
import { participantesDaPermissao, type Permissao } from './permissaoApi'
import {
  ACOES_PT,
  CAMPOS_MEDICAO,
  DECLARACAO_PET,
  DECLARACAO_PT,
  EPIS_PT,
  EQUIPAMENTOS_PET,
  EQUIPAMENTOS_PT,
  foraDoLimite,
  lerDadosPet,
  lerDadosPt,
  lerMedicoes,
  NOME_AREA,
  nomePermissao,
  numeroPermissao,
  PROCEDIMENTOS_PET,
  RISCOS_PT,
  SERVICOS_PT,
  SUBTITULO_TIPO,
  TIPOS_SERVICO_PT,
  tiposServicoTexto,
  TITULO_TIPO,
  type Medicao,
  type Resposta,
  type TipoPermissao,
} from './permissaoModelos'

/*
 * PDF da PET e da PT, no mesmo visual da APR e do certificado (Plus Jakarta Sans,
 * verde-escuro e lima), em A4 em pé, seguindo a ordem dos formulários em papel:
 *
 *   PET: dados · procedimentos 1-11 (com os testes de gás 2 e 6) · equipamentos 12-13
 *        · relação dos trabalhadores autorizados com as assinaturas
 *   PT:  dados · tipo / descrição / equipamentos · riscos / ações / EPIs
 *        · parecer · equipe de trabalho com as assinaturas · responsável pela liberação
 */

const A4 = { largura: 595.28, altura: 841.89 }
const M = 30
const LARGURA = A4.largura - M * 2
const MOLDURA = 14
const BASE = 74

function quando(iso: string) {
  const d = new Date(iso)
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

const dataHora = (data: string | null, hora: string | null) =>
  [data ? formatarData(data) : '', hora ? hora.slice(0, 5) : ''].filter(Boolean).join(' às ')

export async function gerarPdfPermissao(a: Permissao): Promise<Blob> {
  const tipo = a.tipo as TipoPermissao
  const pessoas = participantesDaPermissao(a)
  const assinaturas = await baixarAssinaturasApr(
    pessoas.flatMap((p) => (p.assinatura_caminho ? [p.assinatura_caminho] : [])),
  )

  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  pdf.setTitle(`${nomePermissao(a)} - ${a.cliente_nome}`)
  pdf.setAuthor(UNIDADE.nome)
  const pasta = '/certificados/fontes/PlusJakartaSans_'
  const [normal, medio, negrito, extra, logoBytes] = await Promise.all([
    carregar(`${pasta}400Regular.ttf`),
    carregar(`${pasta}600SemiBold.ttf`),
    carregar(`${pasta}700Bold.ttf`),
    carregar(`${pasta}800ExtraBold.ttf`),
    carregar('/certificados/logo.png'),
  ])
  const f: Fontes = {
    normal: await pdf.embedFont(normal, { subset: true }),
    medio: await pdf.embedFont(medio, { subset: true }),
    negrito: await pdf.embedFont(negrito, { subset: true }),
    extra: await pdf.embedFont(extra, { subset: true }),
  }
  const logo = await pdf.embedPng(logoBytes)

  const paginas: PDFPage[] = []
  let p!: PDFPage
  let y = 0
  const sigla = tipo === 'pt' ? 'PT' : 'PET'

  function novaPagina() {
    p = pdf.addPage([A4.largura, A4.altura])
    paginas.push(p)
    cartao(p, MOLDURA, MOLDURA, A4.largura - MOLDURA * 2, A4.altura - MOLDURA * 2, 14, {
      borda: COR.borda,
      espessura: 1,
    })
    cartao(p, A4.largura / 2 - 45, A4.altura - MOLDURA - 1.5, 90, 3, 1.5, { cor: COR.lima })
    y = A4.altura - 32
    if (paginas.length > 1) {
      const h = 22
      p.drawImage(logo, { x: M, y: y - h, width: (logo.width / logo.height) * h, height: h })
      texto(p, nomePermissao(a), A4.largura - M, y - 9, 9, f.extra, COR.noite, 'direita')
      texto(p, a.cliente_nome, A4.largura - M, y - 20, 7.2, f.normal, COR.suave, 'direita')
      y -= h + 12
    }
  }

  function espaco(altura: number) {
    if (y - altura >= BASE) return false
    novaPagina()
    return true
  }

  novaPagina()

  // ---- Cabeçalho ----
  const alturaLogo = 42
  p.drawImage(logo, {
    x: M,
    y: y - alturaLogo,
    width: (logo.width / logo.height) * alturaLogo,
    height: alturaLogo,
  })
  texto(p, `Nº DA ${sigla}`, A4.largura - M, y - 11, 7, f.negrito, COR.suave, 'direita', 1.1)
  texto(p, numeroPermissao(a), A4.largura - M, y - 27, 14, f.extra, COR.noite, 'direita')
  texto(
    p,
    `Emissão: ${formatarData(a.data)}`,
    A4.largura - M,
    y - 40,
    8,
    f.medio,
    COR.suave,
    'direita',
  )
  y -= alturaLogo + 10

  const alturaFaixa = 52
  cartao(p, M, y - alturaFaixa, LARGURA, alturaFaixa, 12, { cor: COR.escuro })
  rotulo(p, f, SUBTITULO_TIPO[tipo], M + 18, y - 18, COR.lima)
  texto(
    p,
    `${TITULO_TIPO[tipo].toUpperCase()}${tipo === 'pt' ? ' – PT' : ' – PET'}`,
    M + 18,
    y - 38,
    14,
    f.extra,
    COR.branco,
  )
  y -= alturaFaixa + 10

  // ---- Blocos de desenho ----
  const T = 7.8
  const LH = 10.2

  /** Faixa de seção, como as do formulário em papel. */
  function secao(titulo: string, minimo = 60) {
    espaco(18 + minimo)
    y -= 4
    cartao(p, M, y - 18, LARGURA, 18, 6, { cor: COR.verde })
    texto(
      p,
      titulo.toUpperCase(),
      A4.largura / 2,
      y - 12.5,
      7.2,
      f.negrito,
      COR.branco,
      'centro',
      0.7,
    )
    y -= 18
  }

  function linhaBaixo() {
    p.drawLine({ start: { x: M, y }, end: { x: M + LARGURA, y }, thickness: 0.5, color: COR.borda })
  }

  /** Linha de campos: [rótulo, valor, peso]. */
  function campos(lista: [string, string, number][]) {
    const total = lista.reduce((s, c) => s + c[2], 0)
    const cel = lista.map(([r, v, peso]) => {
      const w = (peso / total) * LARGURA
      return { r, w, linhas: quebrarLinhas(v || '-', f.medio, 8.5, w - 14) }
    })
    const h = Math.max(...cel.map((c) => c.linhas.length)) * 11 + 22
    espaco(h)
    let x = M
    cel.forEach((c, i) => {
      texto(p, c.r.toUpperCase(), x + 7, y - 10, 6.2, f.negrito, COR.suave, 'esquerda', 0.5)
      c.linhas.forEach((l, j) => texto(p, l, x + 7, y - 21 - j * 11, 8.5, f.medio, COR.texto))
      if (i > 0)
        p.drawLine({ start: { x, y }, end: { x, y: y - h }, thickness: 0.5, color: COR.borda })
      x += c.w
    })
    y -= h
    linhaBaixo()
  }

  /** Quadradinho marcado ou não. */
  function caixa(x: number, yb: number, marcado: boolean, cor: RGB = COR.verde) {
    p.drawRectangle({
      x,
      y: yb,
      width: 8,
      height: 8,
      borderColor: marcado ? cor : COR.suave,
      borderWidth: 0.8,
      color: marcado ? cor : COR.branco,
    })
    if (marcado) texto(p, 'X', x + 4, yb + 1.6, 6.5, f.extra, COR.branco, 'centro')
  }

  const COL_RESP = 150
  /** Linha "texto ........ N/A( ) S( ) N( )". */
  function linhaResposta(rotuloLinha: string, resposta: Resposta | undefined, numero?: string) {
    const linhas = quebrarLinhas(
      rotuloLinha,
      f.normal,
      T,
      LARGURA - COL_RESP - 16 - (numero ? 14 : 0),
    )
    const h = linhas.length * LH + 9
    espaco(h)
    if (numero) texto(p, numero, M + 6, y - 4 - T, T, f.negrito, COR.verde)
    linhas.forEach((l, i) =>
      texto(p, l, M + 6 + (numero ? 14 : 0), y - 4 - T - i * LH, T, f.normal, COR.texto),
    )
    const yb = y - h / 2 - 4
    const opcoes: [Resposta, string][] = [
      ['na', 'N/A'],
      ['s', 'S'],
      ['n', 'N'],
    ]
    opcoes.forEach(([v, nome], i) => {
      const x = M + LARGURA - COL_RESP + i * 50
      texto(p, nome, x + 20, yb + 1.5, 7.2, f.medio, COR.suave, 'direita')
      caixa(x + 24, yb, resposta === v, v === 'n' ? COR.vermelho : COR.verde)
    })
    y -= h
    linhaBaixo()
  }

  /** Teste de gases (itens 2 e 6). */
  function blocoMedicao(numero: string, titulo: string, m: Medicao | undefined, inicial: boolean) {
    const itens = CAMPOS_MEDICAO.filter((c) => inicial || !c.soInicial)
    const h = 16 + itens.length * 13 + 16
    espaco(h)
    texto(p, numero, M + 6, y - 11, T, f.negrito, COR.verde)
    texto(p, `${titulo}`, M + 20, y - 11, T, f.medio, COR.texto)
    texto(
      p,
      `Horário: ${m?.hora ?? '____:____'}`,
      M + LARGURA - 8,
      y - 11,
      T,
      f.medio,
      COR.texto,
      'direita',
    )
    let yl = y - 25
    for (const c of itens) {
      texto(p, c.nome, M + 20, yl, T, f.normal, COR.texto)
      const valor = m?.[c.chave]
      texto(
        p,
        valor ? `${valor} ${c.unidade}` : `______ ${c.unidade}`,
        M + LARGURA - COL_RESP + 6,
        yl,
        8,
        valor ? f.negrito : f.normal,
        valor ? COR.noite : COR.suave,
      )
      if (c.limite) texto(p, c.limite, M + LARGURA - 8, yl, 6.8, f.normal, COR.suave, 'direita')
      yl -= 13
    }
    texto(
      p,
      `Supervisor dos testes: ${m?.supervisor ?? '______________________________'}`,
      M + 20,
      yl - 1,
      7.4,
      f.medio,
      COR.suave,
    )
    const fora = foraDoLimite(m)
    if (fora.length)
      texto(p, fora.join(' · '), M + LARGURA - 8, yl - 1, 7.2, f.negrito, COR.vermelho, 'direita')
    y -= h
    linhaBaixo()
  }

  /** Lista de opções com quadradinhos, em colunas (PT). */
  function grade(
    secaoTitulo: string,
    titulos: string[],
    grupos: { opcoes: string[]; marcados: string[] }[],
  ) {
    const w = LARGURA / grupos.length
    const linhasPor = grupos.map((g) =>
      g.opcoes.map((o) => quebrarLinhas(o.toUpperCase(), f.normal, 7, w - 26)),
    )
    const alturaGrupo = (i: number) => linhasPor[i].reduce((s, l) => s + l.length * 9 + 3, 0)
    const h = Math.max(...grupos.map((_, i) => alturaGrupo(i))) + 26
    // A faixa da seção vai junto com a grade (não fica sozinha no fim da página).
    secao(secaoTitulo, h)
    grupos.forEach((g, i) => {
      const x = M + i * w
      texto(p, titulos[i].toUpperCase(), x + w / 2, y - 12, 7, f.negrito, COR.escuro, 'centro', 0.5)
      if (i > 0)
        p.drawLine({ start: { x, y }, end: { x, y: y - h }, thickness: 0.5, color: COR.borda })
      let yl = y - 26
      g.opcoes.forEach((o, j) => {
        const marcado = g.marcados.includes(o)
        caixa(x + 8, yl - 1, marcado)
        linhasPor[i][j].forEach((l, k) =>
          texto(
            p,
            l,
            x + 21,
            yl - k * 9,
            7,
            marcado ? f.negrito : f.normal,
            marcado ? COR.noite : COR.suave,
          ),
        )
        yl -= linhasPor[i][j].length * 9 + 3
      })
    })
    y -= h
    linhaBaixo()
  }

  function observacoes(titulo: string) {
    const t = a.observacoes?.trim()
    const linhas = t ? quebrarLinhas(t, f.normal, 8.3, LARGURA - 20) : ['']
    const h = Math.max(1, linhas.length) * 11 + 26
    espaco(h)
    cartao(p, M, y - h, LARGURA, h, 8, { cor: COR.fundoSuave, borda: COR.borda })
    rotulo(p, f, titulo, M + 10, y - 13, COR.verde)
    linhas.forEach((l, i) => texto(p, l, M + 10, y - 27 - i * 11, 8.3, f.normal, COR.texto))
    y -= h + 6
  }

  /** Tabela de assinaturas. */
  async function tabelaAssinaturas(
    colunas: { titulo: string; peso: number; valor: (i: number) => string | null }[],
  ) {
    const LINHA = 36
    const total = colunas.reduce((s, c) => s + c.peso, 0)
    const ws = colunas.map((c) => (c.peso / total) * LARGURA)
    const xs = ws.map((_, i) => M + ws.slice(0, i).reduce((s, v) => s + v, 0))
    const cabecalho = () => {
      cartao(p, M, y - 18, LARGURA, 18, 6, { cor: COR.escuro })
      colunas.forEach((c, i) =>
        texto(
          p,
          c.titulo.toUpperCase(),
          xs[i] + 6,
          y - 12,
          6.2,
          f.negrito,
          COR.branco,
          'esquerda',
          0.5,
        ),
      )
      y -= 18
    }
    espaco(18 + LINHA)
    cabecalho()
    for (let i = 0; i < pessoas.length; i++) {
      if (espaco(LINHA)) cabecalho()
      const meio = y - LINHA / 2 - 3
      for (let c = 0; c < colunas.length; c++) {
        const valor = colunas[c].valor(i)
        if (valor === null) {
          // Coluna da assinatura.
          const caminho = pessoas[i].assinatura_caminho
          const bytes = caminho ? assinaturas[caminho] : undefined
          if (bytes) {
            const img: PDFImage = await pdf.embedPng(bytes)
            const escala = Math.min((LINHA - 6) / img.height, (ws[c] - 12) / img.width)
            p.drawImage(img, {
              x: xs[c] + 6,
              y: y - LINHA + 3,
              width: img.width * escala,
              height: img.height * escala,
            })
          } else {
            texto(p, 'Aguardando assinatura', xs[c] + 6, meio, 7.4, f.medio, COR.alerta)
          }
        } else {
          const linhas = quebrarLinhas(valor, c === 0 ? f.medio : f.normal, 7.8, ws[c] - 12).slice(
            0,
            2,
          )
          linhas.forEach((l, k) =>
            texto(
              p,
              l,
              xs[c] + 6,
              meio + (linhas.length - 1) * 4.5 - k * 9,
              7.8,
              c === 0 ? f.medio : f.normal,
              COR.texto,
            ),
          )
        }
      }
      y -= LINHA
      linhaBaixo()
    }
  }

  const empresa = UNIDADE.apr.empresa
  const nomes = pessoas.map((x) => x.nome).join(', ')

  if (tipo === 'pet') {
    const d = lerDadosPet(a.dados)
    const m = lerMedicoes(a.medicoes)
    campos([
      ['Nome da empresa', a.cliente_nome, 3],
      ['CNPJ/CPF', a.cliente_documento ?? '', 1.3],
    ])
    campos([
      ['Local do espaço confinado', [a.local, a.endereco_texto].filter(Boolean).join(' - '), 3],
      ['Espaço confinado nº', d.espaco_numero, 1.3],
    ])
    campos([
      ['Data e horário da emissão', dataHora(a.data, a.hora_inicio), 1],
      ['Data e horário do término', dataHora(a.data_termino, a.hora_termino), 1],
    ])
    campos([['Trabalho a ser realizado', a.descricao ?? '', 1]])
    campos([['Trabalhadores autorizados', nomes, 1]])
    campos([
      ['Vigia', d.vigia, 1],
      ['Equipe de resgate', d.equipe_resgate, 1],
      ['Supervisor de entrada', d.supervisor, 1],
    ])

    secao('Procedimentos que devem ser completados antes da entrada')
    const resp = d.procedimentos
    const proc = (chave: string) => PROCEDIMENTOS_PET.find((x) => x.chave === chave)!
    linhaResposta(proc('isolamento').nome, resp.isolamento, '1)')
    blocoMedicao('2)', 'Teste inicial da atmosfera', m.inicial, true)
    for (const chave of ['bloqueios', 'purga', 'ventilacao'])
      linhaResposta(proc(chave).nome, resp[chave], `${proc(chave).n})`)
    blocoMedicao('6)', 'Teste após ventilação e isolamento', m.apos, false)
    for (const chave of ['iluminacao', 'comunicacao', 'resgate', 'mov_vertical', 'treinamento'])
      linhaResposta(proc(chave).nome, resp[chave], `${proc(chave).n})`)
    campos([['12) Equipamentos', d.equipamentos, 1]])
    secao('13) Equipamentos de segurança')
    for (const e of EQUIPAMENTOS_PET) linhaResposta(e.nome, d.itens[e.chave])
    y -= 8
    if (a.observacoes?.trim()) observacoes('Observações')

    secao('Relação dos trabalhadores autorizados', 90)
    const decl = quebrarLinhas(DECLARACAO_PET, f.medio, 7.8, LARGURA - 20)
    const hd = decl.length * 10 + 22
    espaco(hd)
    p.drawRectangle({ x: M, y: y - hd, width: LARGURA, height: hd, color: COR.limaClaro })
    decl.forEach((l, i) =>
      texto(p, l, A4.largura / 2, y - 12 - i * 10, 7.8, f.medio, COR.escuro, 'centro'),
    )
    const todos = pessoas.length > 0 && pessoas.every((x) => x.assinada_em)
    const ySim = y - 12 - decl.length * 10
    caixa(A4.largura / 2 - 14, ySim - 1, todos)
    texto(p, 'Sim', A4.largura / 2 - 2, ySim, 7.8, f.negrito, COR.escuro)
    y -= hd
    await tabelaAssinaturas([
      { titulo: 'Nome', peso: 2.6, valor: (i) => pessoas[i].nome },
      { titulo: 'CPF', peso: 1.3, valor: (i) => pessoas[i].cpf ?? '' },
      { titulo: 'Função', peso: 1.5, valor: (i) => pessoas[i].funcao },
      { titulo: 'Empresa', peso: 2, valor: () => empresa },
      { titulo: 'Assinatura', peso: 2, valor: () => null },
      {
        titulo: 'Assinado em',
        peso: 1.4,
        valor: (i) => (pessoas[i].assinada_em ? quando(pessoas[i].assinada_em!) : ''),
      },
    ])
  } else {
    const d = lerDadosPt(a.dados)
    campos([
      ['Solicitante', d.solicitante, 1.4],
      ['Cliente', a.cliente_nome, 2.2],
      ['CNPJ/CPF', a.cliente_documento ?? '', 1.2],
    ])
    campos([
      ['Local do serviço', [a.local, a.endereco_texto].filter(Boolean).join(' - '), 3],
      ['Área', NOME_AREA[d.area], 1.2],
    ])
    campos([
      ['Data da emissão', a.data ? formatarData(a.data) : '', 1],
      ['Horário de início', a.hora_inicio?.slice(0, 5) ?? '', 1],
      ['Data do término', a.data_termino ? formatarData(a.data_termino) : '', 1],
      ['Horário de término', a.hora_termino?.slice(0, 5) ?? '', 1],
    ])
    campos([['Serviço a ser realizado', a.descricao ?? '', 1]])

    grade(
      'Tipo, descrição e equipamentos',
      ['Tipo de serviço', 'Descrição do serviço', 'Equipamentos/aparelhos'],
      [
        {
          opcoes: TIPOS_SERVICO_PT.map((t) => `${t.valor} ${t.nome}`),
          marcados: TIPOS_SERVICO_PT.filter((t) => d.tipos_servico.includes(t.valor)).map(
            (t) => `${t.valor} ${t.nome}`,
          ),
        },
        { opcoes: SERVICOS_PT, marcados: d.servicos },
        { opcoes: EQUIPAMENTOS_PT, marcados: d.equipamentos },
      ],
    )
    grade(
      'Riscos, ações preventivas e proteção',
      ['Riscos', 'Ações preventivas obrigatórias', 'Equipamentos de proteção obrigatórios'],
      [
        { opcoes: RISCOS_PT, marcados: d.riscos },
        { opcoes: ACOES_PT, marcados: d.acoes },
        { opcoes: EPIS_PT, marcados: d.epis },
      ],
    )
    y -= 8
    observacoes('Parecer/observações')

    secao('Equipe de trabalho', 70)
    const decl = quebrarLinhas(DECLARACAO_PT, f.medio, 7.8, LARGURA - 20)
    const hd = decl.length * 10 + 10
    espaco(hd)
    p.drawRectangle({ x: M, y: y - hd, width: LARGURA, height: hd, color: COR.limaClaro })
    decl.forEach((l, i) =>
      texto(p, l, A4.largura / 2, y - 12 - i * 10, 7.8, f.medio, COR.escuro, 'centro'),
    )
    y -= hd
    const tipos = d.tipos_servico.join(', ')
    await tabelaAssinaturas([
      { titulo: 'Nome', peso: 2.6, valor: (i) => pessoas[i].nome },
      { titulo: 'CPF', peso: 1.3, valor: (i) => pessoas[i].cpf ?? '' },
      { titulo: 'Tipo de serviço', peso: 1.2, valor: () => tipos },
      { titulo: 'Função', peso: 1.5, valor: (i) => pessoas[i].funcao },
      { titulo: 'Assinatura', peso: 2, valor: () => null },
      {
        titulo: 'Assinado em',
        peso: 1.4,
        valor: (i) => (pessoas[i].assinada_em ? quando(pessoas[i].assinada_em!) : ''),
      },
    ])
    y -= 6
    espaco(50)
    texto(
      p,
      'Tipos de serviço: 1 quente · 2 frio · 3 confinado · 4 altura',
      M,
      y - 8,
      6.8,
      f.normal,
      COR.suave,
    )
    if (d.tipos_servico.length)
      texto(
        p,
        `Nesta PT: ${tiposServicoTexto(d.tipos_servico)}`,
        A4.largura - M,
        y - 8,
        6.8,
        f.medio,
        COR.suave,
        'direita',
      )
    y -= 22
    // Responsável pela liberação (cliente): assina à mão.
    const wl = 240
    p.drawLine({
      start: { x: A4.largura - M - wl, y: y - 16 },
      end: { x: A4.largura - M, y: y - 16 },
      thickness: 0.7,
      color: COR.suave,
    })
    texto(
      p,
      `Responsável pela liberação${d.responsavel_liberacao ? `: ${d.responsavel_liberacao}` : ''}`,
      A4.largura - M - wl / 2,
      y - 26,
      7.4,
      f.medio,
      COR.texto,
      'centro',
    )
    y -= 32
  }

  // Emergência
  y -= 6
  espaco(26)
  cartao(p, M, y - 22, LARGURA, 22, 8, { cor: COR.alertaClaro })
  texto(
    p,
    `EMERGÊNCIA: ${EMERGENCIA.join(' · ')}`,
    A4.largura / 2,
    y - 14,
    7.6,
    f.negrito,
    COR.alerta,
    'centro',
  )
  y -= 26

  // ---- Rodapé e cancelada ----
  const rodape = UNIDADE.certificado.rodape
  paginas.forEach((pg, i) => {
    pg.drawLine({
      start: { x: M, y: BASE - 12 },
      end: { x: A4.largura - M, y: BASE - 12 },
      thickness: 0.6,
      color: COR.borda,
    })
    let yr = BASE - 23
    texto(pg, rodape[0], A4.largura / 2, yr, 7, f.negrito, COR.escuro, 'centro')
    for (const l of rodape.slice(1)) {
      yr -= 8.2
      texto(pg, l, A4.largura / 2, yr, 6, f.normal, COR.suave, 'centro')
    }
    texto(
      pg,
      `Página ${i + 1} de ${paginas.length}`,
      A4.largura - M,
      BASE - 4,
      6.4,
      f.normal,
      COR.suave,
      'direita',
    )
    if (a.status === 'cancelada')
      pg.drawText('CANCELADA', {
        x: 110,
        y: 260,
        size: 90,
        font: f.extra,
        color: COR.vermelho,
        opacity: 0.2,
        rotate: degrees(40),
      })
  })

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

/** Baixa o PDF: "PET 001-2026 - Cliente.pdf". */
export async function baixarPdfPermissao(a: Permissao) {
  const blob = await gerarPdfPermissao(a)
  const nome =
    `${a.tipo === 'pt' ? 'PT' : 'PET'} ${numeroPermissao(a).replace('/', '-')} - ${a.cliente_nome}`
      .replace(/[\\/:*?"<>|]+/g, '-')
      .slice(0, 120)
  const link = URL.createObjectURL(blob)
  const el = document.createElement('a')
  el.href = link
  el.download = `${nome}.pdf`
  document.body.appendChild(el)
  el.click()
  el.remove()
  setTimeout(() => URL.revokeObjectURL(link), 60_000)
}
