import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { supabase } from '@/lib/supabase'

/*
 * Nome completo, CPF e RG de cada operador para a APR, PET, PT e comunicação de serviço
 * (migration 20270309120000_dados_operadores_documentos.sql). Preenche uma vez na aba
 * Documentos > Operadores; ao escolher os técnicos do documento os dados já vêm.
 */

export type DadosOperador = {
  id: string
  /** Nome do usuário no sistema (o curto). */
  nome: string
  papel: string
  nome_completo: string
  cpf: string
  rg: string
  /** Número do técnico na agenda (o mesmo da agenda do dia, presenças e multas). */
  numero: number | null
}

export type TecnicoAgenda = {
  numero: number
  nome: string
  ativo: boolean
  usuario_id: string | null
}

export function useTecnicosAgenda() {
  return useQuery({
    queryKey: ['operadores', 'agenda'],
    staleTime: 60_000,
    queryFn: async (): Promise<TecnicoAgenda[]> => {
      const { data, error } = await supabase.rpc('documentos_tecnicos_agenda')
      if (error) throw error
      return data
    },
  })
}

export function useDadosOperadores() {
  return useQuery({
    queryKey: ['operadores', 'documentos'],
    staleTime: 60_000,
    queryFn: async (): Promise<DadosOperador[]> => {
      const [pessoas, dados, agenda] = await Promise.all([
        supabase
          .from('perfis')
          .select('id, nome, papel')
          .eq('ativo', true)
          .in('papel', ['operador', 'admin', 'administrativo'])
          .order('nome'),
        supabase.from('funcionarios_documentos').select('perfil_id, nome_completo, cpf, rg'),
        supabase.rpc('documentos_tecnicos_agenda'),
      ])
      if (pessoas.error) throw pessoas.error
      if (dados.error) throw dados.error
      if (agenda.error) throw agenda.error
      const porPerfil = new Map(dados.data.map((d) => [d.perfil_id, d]))
      const numeroDe = new Map(
        agenda.data.filter((t) => t.usuario_id).map((t) => [t.usuario_id!, t.numero]),
      )
      return pessoas.data.map((p) => {
        const d = porPerfil.get(p.id)
        return {
          id: p.id,
          nome: p.nome,
          papel: p.papel,
          nome_completo: d?.nome_completo ?? '',
          cpf: d?.cpf ?? '',
          rg: d?.rg ?? '',
          numero: numeroDe.get(p.id) ?? null,
        }
      })
    },
  })
}

export function useSalvarDadosOperador() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (d: {
      id: string
      nome_completo: string
      cpf: string
      rg: string
      numero: number | null
      numeroMudou: boolean
    }) => {
      if (d.numeroMudou) {
        const r = await supabase.rpc('documentos_ligar_tecnico', {
          p_usuario: d.id,
          p_numero: d.numero as number,
        })
        if (r.error) throw r.error
      }
      const valores = {
        nome_completo: d.nome_completo.replace(/\s+/g, ' ').trim(),
        cpf: d.cpf.replace(/\D/g, '') || null,
        rg: d.rg.trim() || null,
      }
      // Atualiza; se ainda não tem cadastro, cria (o upsert esbarraria na permissão
      // de alterar o perfil_id).
      const alterado = await supabase
        .from('funcionarios_documentos')
        .update(valores)
        .eq('perfil_id', d.id)
        .select('perfil_id')
      if (alterado.error) throw alterado.error
      if (alterado.data.length > 0) return
      const { error } = await supabase
        .from('funcionarios_documentos')
        .insert({ perfil_id: d.id, ...valores })
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['operadores'] })
      void qc.invalidateQueries({ queryKey: ['equipe', 'apr'] })
      void qc.invalidateQueries({ queryKey: ['agenda'] })
      void qc.invalidateQueries({ queryKey: ['multas'] })
      void qc.invalidateQueries({ queryKey: ['comunicacoes', 'tecnicos'] })
      // Os documentos em aberto daquela pessoa são atualizados no banco.
      void qc.invalidateQueries({ queryKey: ['aprs'] })
      void qc.invalidateQueries({ queryKey: ['permissoes'] })
    },
  })
}
