// E-mail que leva a documentação dos técnicos (e da empresa) ao cliente, no mesmo visual
// dos outros e-mails (cartão branco, logo, verde da Eco Ambiental). O texto é o que quem
// envia escreveu na tela ("Serviço agendado para o dia..., segue a documentação...").

export type DadosEmailDocumentacao = {
  site: string
  empresa: string
  cliente: string
  /** Texto escrito na tela. */
  mensagem: string
  /** "Wendel da Silva", "Empresa"... com os documentos de cada um. */
  grupos: { nome: string; documentos: string[] }[]
  /** Nome do .zip, quando foi compactado. */
  zip: string | null
  /** Quem assina: "SAC - Eco Ambiental RS" / "Luciano - Eco Ambiental RS". */
  assinatura: string
}

const escapar = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const FONTE = "font-family: 'Segoe UI', Arial, sans-serif;"

export function htmlDocumentacao(d: DadosEmailDocumentacao): string {
  const paragrafos = d.mensagem
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="margin: 0 0 16px; font-size: 16px; line-height: 1.6">${escapar(p.trim()).replace(/\n/g, '<br />')}</p>`,
    )
    .join('')
  const lista = d.grupos
    .map(
      (g, i) => `
                    <tr>
                      <td style="padding: 10px 16px; ${i ? 'border-top: 1px solid #e3e9dd;' : ''} font-size: 14px; color: #1f4d1a; font-weight: 600; vertical-align: top; white-space: nowrap">${escapar(g.nome)}</td>
                      <td style="padding: 10px 16px; ${i ? 'border-top: 1px solid #e3e9dd;' : ''} font-size: 14px; color: #1e2a1c;">${g.documentos.map(escapar).join(', ')}</td>
                    </tr>`,
    )
    .join('')

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Documentação - ${escapar(d.empresa)}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #f5f8f1">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f5f8f1">
      <tr>
        <td align="center" style="padding: 32px 16px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
            style="max-width: 560px; background-color: #ffffff; border: 1px solid #e3e9dd; border-radius: 12px">
            <tr>
              <td align="center" style="padding: 32px 32px 8px">
                <img src="${escapar(d.site)}/logo-pdf.jpg" width="180" height="79" alt="Eco Ambiental"
                  style="display: block; border: 0" />
              </td>
            </tr>
            <tr>
              <td style="padding: 16px 32px 0; ${FONTE} color: #1e2a1c">
                <h1 style="margin: 0 0 16px; font-size: 22px; line-height: 1.3; color: #1f4d1a">
                  Documentação dos técnicos
                </h1>
                <p style="margin: 0 0 16px; font-size: 16px; line-height: 1.6">
                  Olá${d.cliente ? `, <strong>${escapar(d.cliente)}</strong>` : ''}!
                </p>
                ${paragrafos}
              </td>
            </tr>
            <tr>
              <td style="padding: 0 32px 24px">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                  style="${FONTE} background-color: #f5f8f1; border: 1px solid #e3e9dd; border-radius: 8px">${lista}
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding: 0 32px 24px; ${FONTE} color: #55624f">
                <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.6">
                  📎 ${d.zip ? `Os documentos estão juntos no arquivo <strong>${escapar(d.zip)}</strong>, anexado a este e-mail.` : 'O documento está anexado a este e-mail.'}
                </p>
                <p style="margin: 0; font-size: 14px; line-height: 1.6">
                  Alguma dúvida? É só responder este e-mail.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding: 16px 32px 32px; border-top: 1px solid #e3e9dd; ${FONTE} font-size: 12px; line-height: 1.6; color: #55624f">
                ${escapar(d.assinatura)}
              </td>
            </tr>
          </table>
          <p style="margin: 16px 0 0; ${FONTE} font-size: 12px; color: #55624f">
            ${escapar(d.empresa)} · Soluções ambientais
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`
}

export function textoDocumentacao(d: DadosEmailDocumentacao): string {
  return [
    `Olá${d.cliente ? `, ${d.cliente}` : ''}!`,
    '',
    d.mensagem.trim(),
    '',
    ...d.grupos.map((g) => `${g.nome}: ${g.documentos.join(', ')}`),
    '',
    d.zip
      ? `Os documentos estão juntos no arquivo ${d.zip}, em anexo.`
      : 'O documento está em anexo.',
    '',
    d.assinatura,
  ].join('\n')
}
