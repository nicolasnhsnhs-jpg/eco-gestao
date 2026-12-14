import { UNIDADE } from '@/lib/unidade'

/**
 * Perfis de acesso do sistema.
 * Os mesmos valores existem no banco de dados (tipo "papel"). A tela usa esta lista só
 * para decidir o que mostrar; quem garante a segurança de verdade é o banco (RLS).
 */
export const PAPEIS = [
  'admin',
  'financeiro',
  'administrativo',
  'vendedor',
  'recepcao',
  'operador',
] as const

export type Papel = (typeof PAPEIS)[number]

export const NOME_DO_PAPEL: Record<Papel, string> = {
  admin: 'Administrador',
  financeiro: 'Financeiro',
  // Setor administrativo / agendamentos. Não confundir com "admin" (Administrador).
  administrativo: 'ADM',
  vendedor: 'Vendedor',
  recepcao: 'Recepção',
  operador: 'Operador',
}

/** Admin e Financeiro enxergam tudo, inclusive o financeiro. */
export const PAPEIS_ACESSO_TOTAL: readonly Papel[] = ['admin', 'financeiro']

/**
 * Quem cuida de todos os cadastros e da operação (clientes, propostas, contratos,
 * serviços, OS). O ADM entra aqui, mas não no financeiro nem na gestão de usuários.
 */
export const PAPEIS_GESTAO: readonly Papel[] = ['admin', 'financeiro', 'administrativo']

/** Quem agenda e acompanha as ordens de serviço no escritório. */
export const PAPEIS_ESCRITORIO_OS: readonly Papel[] = [
  'admin',
  'financeiro',
  'administrativo',
  'recepcao',
]

/**
 * Quem monta a Agenda do dia: só o administrador. Os outros só consultam (veem ao
 * vivo): o ADM marca o R (realizado), o financeiro marca o F (faturado), o vendedor
 * e o operador só olham.
 */
export const PAPEIS_EDITAR_AGENDA: readonly Papel[] = ['admin']
/** Quem gera a imagem da agenda (e a guarda no Drive): o ADM manda nos grupos dos operadores. */
export const PAPEIS_IMAGEM_AGENDA: readonly Papel[] = ['admin', 'administrativo']
export const PAPEIS_CONFERIR_REALIZADO: readonly Papel[] = ['admin', 'administrativo']
export const PAPEIS_CONFERIR_FATURADO: readonly Papel[] = ['admin', 'financeiro']
/** Quem vê a Agenda do dia (o operador, até 30 dias para a frente). */
export const PAPEIS_VER_AGENDA: readonly Papel[] = [
  'admin',
  'financeiro',
  'administrativo',
  'vendedor',
  'operador',
]

/** Quem emite certificados de serviço. */
export const PAPEIS_CERTIFICADOS: readonly Papel[] = ['admin', 'administrativo']

/**
 * Quem monta o relatório técnico mensal para o cliente (Administrativo > Relatórios).
 * Os mesmos de quem emite certificado: usa a assinatura escaneada da responsável técnica.
 */
export const PAPEIS_RELATORIOS: readonly Papel[] = PAPEIS_CERTIFICADOS

/** Quem vê a lista de certificados e baixa o PDF. O vendedor só consulta (os da carteira dele). */
export const PAPEIS_VER_CERTIFICADOS: readonly Papel[] = [...PAPEIS_CERTIFICADOS, 'vendedor']

/** Perfis que não são da equipe comercial: não podem ser o vendedor de um cliente. */
export const PAPEIS_FORA_DO_COMERCIAL: readonly Papel[] = ['recepcao', 'operador', 'administrativo']

/**
 * Operadores entram com um login curto (ex.: "joao"), que vira joao@<este domínio>.
 * Ninguém recebe e-mail nesse endereço: ele só identifica a conta. Cada unidade tem o seu.
 */
export const DOMINIO_OPERADOR = UNIDADE.dominioOperador

/**
 * Logins do celular fixo do ponto ("ponto.xxx@<domínio dos operadores>"): são
 * usuários "operador", mas não são técnicos e ficam fora das listas de técnicos.
 */
export const LOGIN_CELULAR_PONTO = `ponto.%@${DOMINIO_OPERADOR}`

/** O ADM cuida dos contratos, mas não vê quanto cada cliente paga. */
export function veValorDeContrato(papel: Papel): boolean {
  return papel !== 'administrativo'
}

/** O que o perfil precisa ter para as regras de ADM principal x ADM normal. */
type PerfilAdm = { papel: Papel; adm_principal?: boolean | null }

/**
 * ADM normal (administrativo que não é o ADM principal): trabalha normalmente, mas
 * não apaga, cancela, reabre nem desativa nada, e não vê valores. O banco também
 * barra (perfis.adm_principal, migração 20270128120300).
 */
export const admNormal = (p: PerfilAdm) => p.papel === 'administrativo' && !p.adm_principal

/** Pode apagar, cancelar, reabrir e desativar (todos, menos o ADM normal). */
export const podeApagar = (p: PerfilAdm) => !admNormal(p)

/** Vê valores (propostas, contratos, serviços, conferência): todos, menos o ADM normal. */
export const veValores = (p: PerfilAdm) => !admNormal(p)

/**
 * Gestão do ponto (vê os horários de todos, ajusta, fecha o mês): só o
 * Administrador. O funcionário só bate (o banco também barra: privado.gere_ponto).
 */
export const gerePonto = (p: PerfilAdm) => p.papel === 'admin'

/**
 * Conclui a OS faltando algo obrigatório (ex.: cliente não deixou tirar foto),
 * depois de confirmar: só o Administrador e o ADM principal (o banco também barra).
 */
export const concluiComPendencias = (p: PerfilAdm) =>
  p.papel === 'admin' || (p.papel === 'administrativo' && !!p.adm_principal)

/** Aba Multas (veículos): só o Administrador e o ADM principal (o banco também barra). */
export const veMultas = (p: PerfilAdm) =>
  p.papel === 'admin' || (p.papel === 'administrativo' && !!p.adm_principal)
