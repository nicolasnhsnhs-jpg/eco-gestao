/*
 * Prévia do PDF enquanto preenche: monta, a partir do formulário, um registro igual
 * ao que vai para o banco e passa para o mesmo gerador do PDF de verdade.
 */

type Pessoa = {
  id: string
  nome: string
  papel: string
  nomeDocumento?: string
  cpf?: string | null
}
type Participante = {
  perfil_id: string
  nome: string
  cpf: string | null
  funcao: string
  ordem: number
  assinatura_caminho: string | null
  assinada_em: string | null
}

/**
 * Quem assina, na ordem escolhida. Quem já está no documento salvo mantém a
 * assinatura; os novos aparecem "Aguardando assinatura" (a função é a que o banco põe).
 */
export function participantesDaPrevia(
  escolhidos: string[],
  equipe: Pessoa[] | undefined,
  salvos: Participante[] = [],
): Participante[] {
  return escolhidos.flatMap((id, i) => {
    const salvo = salvos.find((p) => p.perfil_id === id)
    if (salvo) return [{ ...salvo, ordem: i + 1 }]
    const pessoa = equipe?.find((p) => p.id === id)
    if (!pessoa) return []
    return [
      {
        perfil_id: id,
        nome: pessoa.nomeDocumento || pessoa.nome,
        cpf: pessoa.cpf ?? null,
        funcao: pessoa.papel === 'operador' ? 'Operador Técnico' : 'Supervisor',
        ordem: i + 1,
        assinatura_caminho: null,
        assinada_em: null,
      },
    ]
  })
}

/** Campos de controle de um documento ainda não salvo (o número o banco dá ao emitir). */
export const camposNovos = () => {
  // Só o dia: a hora mudando a cada letra digitada refaria a prévia sem parar.
  const agora = `${new Date().toISOString().slice(0, 10)}T12:00:00Z`
  return {
    id: 'previa',
    numero: 0,
    ano: Number(agora.slice(0, 4)),
    status: 'pendente',
    criado_em: agora,
    criado_por: null,
    atualizado_em: agora,
    atualizado_por: null,
    cancelada_em: null,
    concluida_em: null,
    motivo_cancelamento: null,
  }
}
