export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.18'
  }
  public: {
    Tables: {
      agenda_atestados: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          fim: string | null
          id: string
          inicio: string
          observacao: string
          tecnico: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          fim?: string | null
          id?: string
          inicio: string
          observacao?: string
          tecnico: number
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          fim?: string | null
          id?: string
          inicio?: string
          observacao?: string
          tecnico?: number
        }
        Relationships: [
          {
            foreignKeyName: 'agenda_atestados_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_atestados_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_atestados_tecnico_fkey'
            columns: ['tecnico']
            isOneToOne: false
            referencedRelation: 'agenda_tecnicos'
            referencedColumns: ['numero']
          },
        ]
      }
      agenda_dias: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          data: string
          escalas: NonNullable<Json>
          faltas: number[]
          folgas: number[]
          folgas_horas: number[]
          folgas_simples: number[]
          mensagem: string
          nota_escala: string
          observacoes: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          escalas?: NonNullable<Json>
          faltas?: number[]
          folgas?: number[]
          folgas_horas?: number[]
          folgas_simples?: number[]
          mensagem?: string
          nota_escala?: string
          observacoes?: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          escalas?: NonNullable<Json>
          faltas?: number[]
          folgas?: number[]
          folgas_horas?: number[]
          folgas_simples?: number[]
          mensagem?: string
          nota_escala?: string
          observacoes?: string
        }
        Relationships: [
          {
            foreignKeyName: 'agenda_dias_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_dias_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      agenda_itens: {
        Row: {
          almoco: string
          atualizado_em: string
          atualizado_por: string | null
          avulso: boolean
          avulso_partes: number[]
          chegada: string
          chegada_parte: number
          criado_em: string
          criado_por: string | null
          data: string
          descricao: string
          faturado: boolean
          faturado_partes: number[]
          hora: string
          horario_cliente: boolean
          horarios: string[]
          id: string
          motivos_parcial: string[]
          nota: string
          nota_parte: number | null
          notas: string[]
          ordem: number
          parcial_partes: number[]
          periodo: string
          realizado: boolean
          realizado_partes: number[]
          taxa: string
          taxa_motivo: string
          taxa_parte: number | null
          tecnicos: number[]
          veiculo: string
          viagem: string | null
        }
        ComputedFields: never
        Insert: {
          almoco?: string
          atualizado_em?: string
          atualizado_por?: string | null
          avulso?: boolean
          avulso_partes?: number[]
          chegada?: string
          chegada_parte?: number
          criado_em?: string
          criado_por?: string | null
          data: string
          descricao?: string
          faturado?: boolean
          faturado_partes?: number[]
          hora?: string
          horario_cliente?: boolean
          horarios?: string[]
          id?: string
          motivos_parcial?: string[]
          nota?: string
          nota_parte?: number | null
          notas?: string[]
          ordem?: number
          parcial_partes?: number[]
          periodo?: string
          realizado?: boolean
          realizado_partes?: number[]
          taxa?: string
          taxa_motivo?: string
          taxa_parte?: number | null
          tecnicos?: number[]
          veiculo?: string
          viagem?: string | null
        }
        Update: {
          almoco?: string
          atualizado_em?: string
          atualizado_por?: string | null
          avulso?: boolean
          avulso_partes?: number[]
          chegada?: string
          chegada_parte?: number
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string
          faturado?: boolean
          faturado_partes?: number[]
          hora?: string
          horario_cliente?: boolean
          horarios?: string[]
          id?: string
          motivos_parcial?: string[]
          nota?: string
          nota_parte?: number | null
          notas?: string[]
          ordem?: number
          parcial_partes?: number[]
          periodo?: string
          realizado?: boolean
          realizado_partes?: number[]
          taxa?: string
          taxa_motivo?: string
          taxa_parte?: number | null
          tecnicos?: number[]
          veiculo?: string
          viagem?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'agenda_itens_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_itens_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_itens_data_fkey'
            columns: ['data']
            isOneToOne: false
            referencedRelation: 'agenda_dias'
            referencedColumns: ['data']
          },
        ]
      }
      agenda_lembretes_conferidos: {
        Row: {
          data: string
          em: string
          etapa: number
          hora: string | null
          por: string | null
          proposta_id: string
        }
        ComputedFields: never
        Insert: {
          data: string
          em?: string
          etapa?: number
          hora?: string | null
          por?: string | null
          proposta_id: string
        }
        Update: {
          data?: string
          em?: string
          etapa?: number
          hora?: string | null
          por?: string | null
          proposta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'agenda_lembretes_conferidos_por_fkey'
            columns: ['por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_lembretes_conferidos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_lembretes_conferidos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
        ]
      }
      agenda_tecnicos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          cnh: string
          criado_em: string
          criado_por: string | null
          nome: string
          numero: number
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cnh?: string
          criado_em?: string
          criado_por?: string | null
          nome: string
          numero: number
          usuario_id?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cnh?: string
          criado_em?: string
          criado_por?: string | null
          nome?: string
          numero?: number
          usuario_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'agenda_tecnicos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_tecnicos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_tecnicos_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: true
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      agenda_veiculos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          codigo: string
          criado_em: string
          criado_por: string | null
          placa: string
          tem_sem_parar: boolean
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          codigo: string
          criado_em?: string
          criado_por?: string | null
          placa?: string
          tem_sem_parar?: boolean
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          codigo?: string
          criado_em?: string
          criado_por?: string | null
          placa?: string
          tem_sem_parar?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'agenda_veiculos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'agenda_veiculos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      antecipacoes: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          conta_bancaria_id: string
          criado_em: string
          criado_por: string | null
          data: string
          desconto: number
          desfeita: boolean
          id: string
          instituicao: string
          observacoes: string | null
          valor_bruto: number
          valor_liquido: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          conta_bancaria_id: string
          criado_em?: string
          criado_por?: string | null
          data: string
          desconto: number
          desfeita?: boolean
          id?: string
          instituicao: string
          observacoes?: string | null
          valor_bruto: number
          valor_liquido?: never
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          conta_bancaria_id?: string
          criado_em?: string
          criado_por?: string | null
          data?: string
          desconto?: number
          desfeita?: boolean
          id?: string
          instituicao?: string
          observacoes?: string | null
          valor_bruto?: number
          valor_liquido?: never
        }
        Relationships: [
          {
            foreignKeyName: 'antecipacoes_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'antecipacoes_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'contas_bancarias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'antecipacoes_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_contas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'antecipacoes_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      apr_participantes: {
        Row: {
          apr_id: string
          assinada_em: string | null
          assinatura_caminho: string | null
          cpf: string | null
          funcao: string
          nome: string
          ordem: number
          perfil_id: string
        }
        ComputedFields: never
        Insert: {
          apr_id: string
          assinada_em?: string | null
          assinatura_caminho?: string | null
          cpf?: string | null
          funcao?: string
          nome: string
          ordem?: number
          perfil_id: string
        }
        Update: {
          apr_id?: string
          assinada_em?: string | null
          assinatura_caminho?: string | null
          cpf?: string | null
          funcao?: string
          nome?: string
          ordem?: number
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'apr_participantes_apr_id_fkey'
            columns: ['apr_id']
            isOneToOne: false
            referencedRelation: 'aprs'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'apr_participantes_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      aprs: {
        Row: {
          ano: number
          atualizado_em: string
          atualizado_por: string | null
          cancelada_em: string | null
          cliente_documento: string | null
          cliente_id: string
          cliente_nome: string
          concluida_em: string | null
          criado_em: string
          criado_por: string | null
          data: string
          descricao_atividade: string | null
          endereco_id: string | null
          endereco_texto: string | null
          epis: NonNullable<Json>
          etapas: NonNullable<Json>
          id: string
          local: string | null
          modelo: string
          motivo_cancelamento: string | null
          numero: number
          observacoes: string | null
          status: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          ano: number
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cliente_documento?: string | null
          cliente_id: string
          cliente_nome: string
          concluida_em?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          descricao_atividade?: string | null
          endereco_id?: string | null
          endereco_texto?: string | null
          epis?: NonNullable<Json>
          etapas: NonNullable<Json>
          id?: string
          local?: string | null
          modelo: string
          motivo_cancelamento?: string | null
          numero: number
          observacoes?: string | null
          status?: string
          titulo: string
        }
        Update: {
          ano?: number
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cliente_documento?: string | null
          cliente_id?: string
          cliente_nome?: string
          concluida_em?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao_atividade?: string | null
          endereco_id?: string | null
          endereco_texto?: string | null
          epis?: NonNullable<Json>
          etapas?: NonNullable<Json>
          id?: string
          local?: string | null
          modelo?: string
          motivo_cancelamento?: string | null
          numero?: number
          observacoes?: string | null
          status?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: 'aprs_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'aprs_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'aprs_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'aprs_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
        ]
      }
      arquivos: {
        Row: {
          caminho_storage: string
          categoria: Database['public']['Enums']['categoria_arquivo']
          cliente_id: string
          criado_em: string
          descricao: string | null
          enviado_por: string
          id: string
          lancamento_id: string | null
          nome_original: string
          os_id: string | null
          proposta_id: string | null
          servico_id: string | null
          tamanho_bytes: number | null
          tipo_mime: string | null
        }
        ComputedFields: never
        Insert: {
          caminho_storage: string
          categoria?: Database['public']['Enums']['categoria_arquivo']
          cliente_id: string
          criado_em?: string
          descricao?: string | null
          enviado_por?: string
          id?: string
          lancamento_id?: string | null
          nome_original: string
          os_id?: string | null
          proposta_id?: string | null
          servico_id?: string | null
          tamanho_bytes?: number | null
          tipo_mime?: string | null
        }
        Update: {
          caminho_storage?: string
          categoria?: Database['public']['Enums']['categoria_arquivo']
          cliente_id?: string
          criado_em?: string
          descricao?: string | null
          enviado_por?: string
          id?: string
          lancamento_id?: string | null
          nome_original?: string
          os_id?: string | null
          proposta_id?: string | null
          servico_id?: string | null
          tamanho_bytes?: number | null
          tipo_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'arquivos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'arquivos_enviado_por_fkey'
            columns: ['enviado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'arquivos_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'arquivos_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'v_lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'arquivos_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'arquivos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'arquivos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'arquivos_servico_id_fkey'
            columns: ['servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
        ]
      }
      atendimentos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          canal: Database['public']['Enums']['canal_atendimento']
          cliente_id: string
          criado_em: string
          criado_por: string | null
          data_hora: string
          id: string
          resumo: string
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          canal: Database['public']['Enums']['canal_atendimento']
          cliente_id: string
          criado_em?: string
          criado_por?: string | null
          data_hora?: string
          id?: string
          resumo: string
          usuario_id?: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          canal?: Database['public']['Enums']['canal_atendimento']
          cliente_id?: string
          criado_em?: string
          criado_por?: string | null
          data_hora?: string
          id?: string
          resumo?: string
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'atendimentos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'atendimentos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'atendimentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'atendimentos_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      auditoria: {
        Row: {
          acao: string
          cliente_id: string | null
          dados_antes: Json | null
          dados_depois: Json | null
          em: string
          id: number
          registro_id: string | null
          tabela: string
          usuario_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          cliente_id?: string | null
          dados_antes?: Json | null
          dados_depois?: Json | null
          em?: string
          id?: never
          registro_id?: string | null
          tabela: string
          usuario_id?: string | null
        }
        Update: {
          acao?: string
          cliente_id?: string | null
          dados_antes?: Json | null
          dados_depois?: Json | null
          em?: string
          id?: never
          registro_id?: string | null
          tabela?: string
          usuario_id?: string | null
        }
        Relationships: []
      }
      avaliacao_tecnicos: {
        Row: {
          avaliacao_id: string
          nome: string
          ordem: number
          perfil_id: string
        }
        ComputedFields: never
        Insert: {
          avaliacao_id: string
          nome: string
          ordem?: number
          perfil_id: string
        }
        Update: {
          avaliacao_id?: string
          nome?: string
          ordem?: number
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'avaliacao_tecnicos_avaliacao_id_fkey'
            columns: ['avaliacao_id']
            isOneToOne: false
            referencedRelation: 'avaliacoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacao_tecnicos_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      avaliacoes: {
        Row: {
          ano: number
          atualizado_em: string
          atualizado_por: string | null
          cancelada_em: string | null
          cliente_documento: string | null
          cliente_id: string
          cliente_nome: string
          concluida_em: string | null
          concluida_por: string | null
          criado_em: string
          criado_por: string | null
          data: string
          endereco_id: string | null
          endereco_texto: string | null
          hora: string | null
          id: string
          local: string | null
          modelos: string[]
          motivo_cancelamento: string | null
          numero: number
          observacoes: string | null
          proposta_id: string | null
          respostas: NonNullable<Json>
          solicitacao: NonNullable<Json>
          status: string
        }
        ComputedFields: never
        Insert: {
          ano: number
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cliente_documento?: string | null
          cliente_id: string
          cliente_nome: string
          concluida_em?: string | null
          concluida_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          endereco_id?: string | null
          endereco_texto?: string | null
          hora?: string | null
          id?: string
          local?: string | null
          modelos: string[]
          motivo_cancelamento?: string | null
          numero: number
          observacoes?: string | null
          proposta_id?: string | null
          respostas?: NonNullable<Json>
          solicitacao?: NonNullable<Json>
          status?: string
        }
        Update: {
          ano?: number
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cliente_documento?: string | null
          cliente_id?: string
          cliente_nome?: string
          concluida_em?: string | null
          concluida_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          endereco_id?: string | null
          endereco_texto?: string | null
          hora?: string | null
          id?: string
          local?: string | null
          modelos?: string[]
          motivo_cancelamento?: string | null
          numero?: number
          observacoes?: string | null
          proposta_id?: string | null
          respostas?: NonNullable<Json>
          solicitacao?: NonNullable<Json>
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'avaliacoes_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_concluida_por_fkey'
            columns: ['concluida_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avaliacoes_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
        ]
      }
      avisos: {
        Row: {
          certificado_anterior_id: string | null
          certificado_id: string | null
          chave_unica: string
          criado_em: string
          destinatario_id: string | null
          documentacao_id: string | null
          id: string
          lancamento_id: string | null
          lido_em: string | null
          link: string | null
          mensagem: string | null
          papel_destino: Database['public']['Enums']['papel'] | null
          proposta_id: string | null
          resolvido_em: string | null
          servico_id: string | null
          tipo: string
          titulo: string
          vencimento_id: string | null
        }
        ComputedFields: never
        Insert: {
          certificado_anterior_id?: string | null
          certificado_id?: string | null
          chave_unica: string
          criado_em?: string
          destinatario_id?: string | null
          documentacao_id?: string | null
          id?: string
          lancamento_id?: string | null
          lido_em?: string | null
          link?: string | null
          mensagem?: string | null
          papel_destino?: Database['public']['Enums']['papel'] | null
          proposta_id?: string | null
          resolvido_em?: string | null
          servico_id?: string | null
          tipo: string
          titulo: string
          vencimento_id?: string | null
        }
        Update: {
          certificado_anterior_id?: string | null
          certificado_id?: string | null
          chave_unica?: string
          criado_em?: string
          destinatario_id?: string | null
          documentacao_id?: string | null
          id?: string
          lancamento_id?: string | null
          lido_em?: string | null
          link?: string | null
          mensagem?: string | null
          papel_destino?: Database['public']['Enums']['papel'] | null
          proposta_id?: string | null
          resolvido_em?: string | null
          servico_id?: string | null
          tipo?: string
          titulo?: string
          vencimento_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'avisos_certificado_anterior_id_fkey'
            columns: ['certificado_anterior_id']
            isOneToOne: false
            referencedRelation: 'certificados_anteriores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_certificado_id_fkey'
            columns: ['certificado_id']
            isOneToOne: false
            referencedRelation: 'certificados'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_destinatario_id_fkey'
            columns: ['destinatario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_documentacao_id_fkey'
            columns: ['documentacao_id']
            isOneToOne: false
            referencedRelation: 'documentacao'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'v_lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_servico_id_fkey'
            columns: ['servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_vencimento_id_fkey'
            columns: ['vencimento_id']
            isOneToOne: false
            referencedRelation: 'v_vencimentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'avisos_vencimento_id_fkey'
            columns: ['vencimento_id']
            isOneToOne: false
            referencedRelation: 'vencimentos_servico'
            referencedColumns: ['id']
          },
        ]
      }
      cartoes_credito: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          conta_bancaria_id: string | null
          criado_em: string
          criado_por: string | null
          dia_fechamento: number
          dia_vencimento: number
          id: string
          limite: number | null
          nome: string
          pagamento_automatico: boolean
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          dia_fechamento: number
          dia_vencimento: number
          id?: string
          limite?: number | null
          nome: string
          pagamento_automatico?: boolean
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          dia_fechamento?: number
          dia_vencimento?: number
          id?: string
          limite?: number | null
          nome?: string
          pagamento_automatico?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'cartoes_credito_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cartoes_credito_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'contas_bancarias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cartoes_credito_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_contas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cartoes_credito_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      categorias_financeiras: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          id: string
          nome: string
          tipo: Database['public']['Enums']['tipo_categoria']
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome: string
          tipo: Database['public']['Enums']['tipo_categoria']
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string
          tipo?: Database['public']['Enums']['tipo_categoria']
        }
        Relationships: [
          {
            foreignKeyName: 'categorias_financeiras_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'categorias_financeiras_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      certificados: {
        Row: {
          areas: string | null
          assinatura_digital: boolean
          atualizado_em: string
          atualizado_por: string | null
          bebedouros: NonNullable<Json>
          cancelado_em: string | null
          cancelado_por: string | null
          cliente_id: string
          complemento: string | null
          criado_em: string
          criado_por: string | null
          data_execucao: string
          descricao: string | null
          endereco_id: string | null
          enviado_com_os: string | null
          enviado_em: string | null
          enviado_para: string | null
          enviado_por: string | null
          erro_envio: string | null
          ficha_cliente: NonNullable<Json>
          id: string
          modelo: string
          motivo_cancelamento: string | null
          mtr: string | null
          mtrs: NonNullable<Json>
          numero: string
          observacao_final: string | null
          os_id: string | null
          outras_datas: string[]
          pragas_alvo: string | null
          produtos: NonNullable<Json>
          reservatorios: NonNullable<Json>
          responsavel_nome: string | null
          responsavel_registro: string | null
          servico_descrito: string
          servico_id: string | null
          tipo_servico_id: string
          tipo_validade: string
          titulo: string
          validade: string | null
          validade_meses: number | null
          volume: string | null
        }
        ComputedFields: never
        Insert: {
          areas?: string | null
          assinatura_digital?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          bebedouros?: NonNullable<Json>
          cancelado_em?: string | null
          cancelado_por?: string | null
          cliente_id: string
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          data_execucao: string
          descricao?: string | null
          endereco_id?: string | null
          enviado_com_os?: string | null
          enviado_em?: string | null
          enviado_para?: string | null
          enviado_por?: string | null
          erro_envio?: string | null
          ficha_cliente?: NonNullable<Json>
          id?: string
          modelo?: string
          motivo_cancelamento?: string | null
          mtr?: string | null
          mtrs?: NonNullable<Json>
          numero: string
          observacao_final?: string | null
          os_id?: string | null
          outras_datas?: string[]
          pragas_alvo?: string | null
          produtos?: NonNullable<Json>
          reservatorios?: NonNullable<Json>
          responsavel_nome?: string | null
          responsavel_registro?: string | null
          servico_descrito: string
          servico_id?: string | null
          tipo_servico_id: string
          tipo_validade?: string
          titulo: string
          validade?: string | null
          validade_meses?: number | null
          volume?: string | null
        }
        Update: {
          areas?: string | null
          assinatura_digital?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          bebedouros?: NonNullable<Json>
          cancelado_em?: string | null
          cancelado_por?: string | null
          cliente_id?: string
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          data_execucao?: string
          descricao?: string | null
          endereco_id?: string | null
          enviado_com_os?: string | null
          enviado_em?: string | null
          enviado_para?: string | null
          enviado_por?: string | null
          erro_envio?: string | null
          ficha_cliente?: NonNullable<Json>
          id?: string
          modelo?: string
          motivo_cancelamento?: string | null
          mtr?: string | null
          mtrs?: NonNullable<Json>
          numero?: string
          observacao_final?: string | null
          os_id?: string | null
          outras_datas?: string[]
          pragas_alvo?: string | null
          produtos?: NonNullable<Json>
          reservatorios?: NonNullable<Json>
          responsavel_nome?: string | null
          responsavel_registro?: string | null
          servico_descrito?: string
          servico_id?: string | null
          tipo_servico_id?: string
          tipo_validade?: string
          titulo?: string
          validade?: string | null
          validade_meses?: number | null
          volume?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'certificados_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_cancelado_por_fkey'
            columns: ['cancelado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_enviado_por_fkey'
            columns: ['enviado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_servico_id_fkey'
            columns: ['servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
        ]
      }
      certificados_anteriores: {
        Row: {
          cliente_id: string | null
          criado_em: string
          emitido_em: string | null
          endereco_id: string | null
          id: string
          nome: string
          origem: string | null
          periodicidade: string | null
          servico: string | null
          tipo_servico_id: string | null
          validade: string
        }
        ComputedFields: never
        Insert: {
          cliente_id?: string | null
          criado_em?: string
          emitido_em?: string | null
          endereco_id?: string | null
          id?: string
          nome: string
          origem?: string | null
          periodicidade?: string | null
          servico?: string | null
          tipo_servico_id?: string | null
          validade: string
        }
        Update: {
          cliente_id?: string | null
          criado_em?: string
          emitido_em?: string | null
          endereco_id?: string | null
          id?: string
          nome?: string
          origem?: string | null
          periodicidade?: string | null
          servico?: string | null
          tipo_servico_id?: string | null
          validade?: string
        }
        Relationships: [
          {
            foreignKeyName: 'certificados_anteriores_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_anteriores_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'certificados_anteriores_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
        ]
      }
      clientes: {
        Row: {
          anonimizado_em: string | null
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          busca_texto: string
          condicao_pagamento_fixa: string | null
          cpf_cnpj: string | null
          criado_em: string
          criado_por: string | null
          email: string | null
          email_cronograma: string | null
          emails_extras: string[]
          emails_financeiro: string[]
          id: string
          inscricao_estadual: string | null
          nome: string
          nome_fantasia: string | null
          observacoes: string | null
          origem: string | null
          prazos_pagamento_fixo: number[] | null
          telefone: string | null
          telefones_extras: string[]
          tipo_pessoa: Database['public']['Enums']['tipo_pessoa']
          vendedor_responsavel_id: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          anonimizado_em?: string | null
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          busca_texto?: string
          condicao_pagamento_fixa?: string | null
          cpf_cnpj?: string | null
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          email_cronograma?: string | null
          emails_extras?: string[]
          emails_financeiro?: string[]
          id?: string
          inscricao_estadual?: string | null
          nome: string
          nome_fantasia?: string | null
          observacoes?: string | null
          origem?: string | null
          prazos_pagamento_fixo?: number[] | null
          telefone?: string | null
          telefones_extras?: string[]
          tipo_pessoa: Database['public']['Enums']['tipo_pessoa']
          vendedor_responsavel_id?: string | null
          whatsapp?: string | null
        }
        Update: {
          anonimizado_em?: string | null
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          busca_texto?: string
          condicao_pagamento_fixa?: string | null
          cpf_cnpj?: string | null
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          email_cronograma?: string | null
          emails_extras?: string[]
          emails_financeiro?: string[]
          id?: string
          inscricao_estadual?: string | null
          nome?: string
          nome_fantasia?: string | null
          observacoes?: string | null
          origem?: string | null
          prazos_pagamento_fixo?: number[] | null
          telefone?: string | null
          telefones_extras?: string[]
          tipo_pessoa?: Database['public']['Enums']['tipo_pessoa']
          vendedor_responsavel_id?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'clientes_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'clientes_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'clientes_vendedor_responsavel_id_fkey'
            columns: ['vendedor_responsavel_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      comissoes: {
        Row: {
          atualizado_em: string
          base: number
          cliente_id: string | null
          competencia: string
          criado_em: string
          descricao: string | null
          fechamento_id: string | null
          id: string
          lancamento_origem_id: string
          percentual: number
          status: Database['public']['Enums']['status_comissao']
          valor: number
          vendedor_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          base: number
          cliente_id?: string | null
          competencia: string
          criado_em?: string
          descricao?: string | null
          fechamento_id?: string | null
          id?: string
          lancamento_origem_id: string
          percentual: number
          status?: Database['public']['Enums']['status_comissao']
          valor: number
          vendedor_id: string
        }
        Update: {
          atualizado_em?: string
          base?: number
          cliente_id?: string | null
          competencia?: string
          criado_em?: string
          descricao?: string | null
          fechamento_id?: string | null
          id?: string
          lancamento_origem_id?: string
          percentual?: number
          status?: Database['public']['Enums']['status_comissao']
          valor?: number
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'comissoes_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comissoes_fechamento_id_fkey'
            columns: ['fechamento_id']
            isOneToOne: false
            referencedRelation: 'fechamentos_comissao'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comissoes_lancamento_origem_id_fkey'
            columns: ['lancamento_origem_id']
            isOneToOne: true
            referencedRelation: 'lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comissoes_lancamento_origem_id_fkey'
            columns: ['lancamento_origem_id']
            isOneToOne: true
            referencedRelation: 'v_lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comissoes_vendedor_id_fkey'
            columns: ['vendedor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      compartilhamentos: {
        Row: {
          alvo_id: string
          codigo: string
          criado_em: string
          criado_por: string | null
          desativado_em: string | null
          desativado_por: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          alvo_id: string
          codigo: string
          criado_em?: string
          criado_por?: string | null
          desativado_em?: string | null
          desativado_por?: string | null
          tipo: string
        }
        Update: {
          alvo_id?: string
          codigo?: string
          criado_em?: string
          criado_por?: string | null
          desativado_em?: string | null
          desativado_por?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: 'compartilhamentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'compartilhamentos_desativado_por_fkey'
            columns: ['desativado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      comunicacoes_servico: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cliente_id: string
          cliente_nome: string
          conteudo: NonNullable<Json>
          criado_em: string
          criado_por: string | null
          data: string
          endereco_id: string | null
          id: string
          modelo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id: string
          cliente_nome: string
          conteudo: NonNullable<Json>
          criado_em?: string
          criado_por?: string | null
          data: string
          endereco_id?: string | null
          id?: string
          modelo: string
          titulo: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string
          cliente_nome?: string
          conteudo?: NonNullable<Json>
          criado_em?: string
          criado_por?: string | null
          data?: string
          endereco_id?: string | null
          id?: string
          modelo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: 'comunicacoes_servico_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comunicacoes_servico_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comunicacoes_servico_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'comunicacoes_servico_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
        ]
      }
      configuracoes: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          chave: string
          descricao: string | null
          valor: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave: string
          descricao?: string | null
          valor: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave?: string
          descricao?: string | null
          valor?: string
        }
        Relationships: [
          {
            foreignKeyName: 'configuracoes_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      contas_bancarias: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          banco: string | null
          criado_em: string
          criado_por: string | null
          data_saldo_inicial: string
          id: string
          nome: string
          saldo_inicial: number
          tipo: Database['public']['Enums']['tipo_conta']
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          banco?: string | null
          criado_em?: string
          criado_por?: string | null
          data_saldo_inicial?: string
          id?: string
          nome: string
          saldo_inicial?: number
          tipo?: Database['public']['Enums']['tipo_conta']
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          banco?: string | null
          criado_em?: string
          criado_por?: string | null
          data_saldo_inicial?: string
          id?: string
          nome?: string
          saldo_inicial?: number
          tipo?: Database['public']['Enums']['tipo_conta']
        }
        Relationships: [
          {
            foreignKeyName: 'contas_bancarias_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contas_bancarias_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      contatos_cliente: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cargo: string | null
          cliente_id: string
          criado_em: string
          criado_por: string | null
          email: string | null
          endereco_id: string | null
          id: string
          nome: string
          observacoes: string | null
          principal: boolean
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cargo?: string | null
          cliente_id: string
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          endereco_id?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          principal?: boolean
          telefone?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cargo?: string | null
          cliente_id?: string
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          endereco_id?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          principal?: boolean
          telefone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'contatos_cliente_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contatos_cliente_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contatos_cliente_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contatos_cliente_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
        ]
      }
      contratos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          categoria_id: string
          cliente_id: string
          conta_bancaria_id: string | null
          criado_em: string
          criado_por: string | null
          data_fim: string | null
          data_inicio: string
          descricao: string
          dia_util_cobranca: number | null
          dia_vencimento: number | null
          endereco_id: string | null
          forma_pagamento: Database['public']['Enums']['forma_pagamento'] | null
          id: string
          observacoes: string | null
          proposta_id: string | null
          status: Database['public']['Enums']['status_contrato']
          valor_mensal: number
          vence_mes_seguinte: boolean
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          categoria_id: string
          cliente_id: string
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_fim?: string | null
          data_inicio: string
          descricao: string
          dia_util_cobranca?: number | null
          dia_vencimento?: number | null
          endereco_id?: string | null
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          id?: string
          observacoes?: string | null
          proposta_id?: string | null
          status?: Database['public']['Enums']['status_contrato']
          valor_mensal: number
          vence_mes_seguinte?: boolean
          vendedor_id?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          categoria_id?: string
          cliente_id?: string
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_fim?: string | null
          data_inicio?: string
          descricao?: string
          dia_util_cobranca?: number | null
          dia_vencimento?: number | null
          endereco_id?: string | null
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          id?: string
          observacoes?: string | null
          proposta_id?: string | null
          status?: Database['public']['Enums']['status_contrato']
          valor_mensal?: number
          vence_mes_seguinte?: boolean
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'contratos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_categoria_id_fkey'
            columns: ['categoria_id']
            isOneToOne: false
            referencedRelation: 'categorias_financeiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'contas_bancarias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_contas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_vendedor_id_fkey'
            columns: ['vendedor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      contratos_aditivos: {
        Row: {
          contrato_id: string
          criado_em: string
          criado_por: string | null
          proposta_id: string
          valor_mensal: number
        }
        ComputedFields: never
        Insert: {
          contrato_id: string
          criado_em?: string
          criado_por?: string | null
          proposta_id: string
          valor_mensal: number
        }
        Update: {
          contrato_id?: string
          criado_em?: string
          criado_por?: string | null
          proposta_id?: string
          valor_mensal?: number
        }
        Relationships: [
          {
            foreignKeyName: 'contratos_aditivos_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: false
            referencedRelation: 'contratos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_aditivos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_aditivos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: true
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contratos_aditivos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: true
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
        ]
      }
      controle_contratos: {
        Row: {
          aditivos: string
          atualizado_em: string
          atualizado_por: string | null
          contrato_id: string
          criado_em: string
          criado_por: string | null
          nome_fantasia: string
          observacoes: string
          servicos: string
        }
        ComputedFields: never
        Insert: {
          aditivos?: string
          atualizado_em?: string
          atualizado_por?: string | null
          contrato_id: string
          criado_em?: string
          criado_por?: string | null
          nome_fantasia?: string
          observacoes?: string
          servicos?: string
        }
        Update: {
          aditivos?: string
          atualizado_em?: string
          atualizado_por?: string | null
          contrato_id?: string
          criado_em?: string
          criado_por?: string | null
          nome_fantasia?: string
          observacoes?: string
          servicos?: string
        }
        Relationships: [
          {
            foreignKeyName: 'controle_contratos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'controle_contratos_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: true
            referencedRelation: 'contratos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'controle_contratos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      controle_contratos_mes: {
        Row: {
          anotacao: string
          atualizado_em: string
          atualizado_por: string | null
          competencia: string
          conferido: boolean
          contrato_id: string
          criado_em: string
          criado_por: string | null
        }
        ComputedFields: never
        Insert: {
          anotacao?: string
          atualizado_em?: string
          atualizado_por?: string | null
          competencia: string
          conferido?: boolean
          contrato_id: string
          criado_em?: string
          criado_por?: string | null
        }
        Update: {
          anotacao?: string
          atualizado_em?: string
          atualizado_por?: string | null
          competencia?: string
          conferido?: boolean
          contrato_id?: string
          criado_em?: string
          criado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'controle_contratos_mes_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'controle_contratos_mes_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: false
            referencedRelation: 'contratos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'controle_contratos_mes_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      cronograma_itens: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          aviso_manual_em: string | null
          aviso_manual_obs: string | null
          aviso_manual_por: string | null
          cliente_id: string
          conferir: string | null
          criado_em: string
          criado_por: string | null
          cronograma_id: string
          datas: string[] | null
          datas_enviadas: string[] | null
          email_id: string | null
          endereco_id: string | null
          enviado_em: string | null
          enviado_para: string | null
          horario: string | null
          horario_enviado: string | null
          id: string
          inativo_em: string | null
          inativo_obs: string | null
          inativo_por: string | null
          incluido: boolean
          observacoes: string | null
          ordem: number
          pede_confirmacao: boolean
          resposta: string | null
          resposta_em: string | null
          resposta_obs: string | null
          sem_email_em: string | null
          servicos: string[]
          so_visita: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          aviso_manual_em?: string | null
          aviso_manual_obs?: string | null
          aviso_manual_por?: string | null
          cliente_id: string
          conferir?: string | null
          criado_em?: string
          criado_por?: string | null
          cronograma_id: string
          datas?: string[] | null
          datas_enviadas?: string[] | null
          email_id?: string | null
          endereco_id?: string | null
          enviado_em?: string | null
          enviado_para?: string | null
          horario?: string | null
          horario_enviado?: string | null
          id?: string
          inativo_em?: string | null
          inativo_obs?: string | null
          inativo_por?: string | null
          incluido?: boolean
          observacoes?: string | null
          ordem?: number
          pede_confirmacao?: boolean
          resposta?: string | null
          resposta_em?: string | null
          resposta_obs?: string | null
          sem_email_em?: string | null
          servicos?: string[]
          so_visita?: number | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          aviso_manual_em?: string | null
          aviso_manual_obs?: string | null
          aviso_manual_por?: string | null
          cliente_id?: string
          conferir?: string | null
          criado_em?: string
          criado_por?: string | null
          cronograma_id?: string
          datas?: string[] | null
          datas_enviadas?: string[] | null
          email_id?: string | null
          endereco_id?: string | null
          enviado_em?: string | null
          enviado_para?: string | null
          horario?: string | null
          horario_enviado?: string | null
          id?: string
          inativo_em?: string | null
          inativo_obs?: string | null
          inativo_por?: string | null
          incluido?: boolean
          observacoes?: string | null
          ordem?: number
          pede_confirmacao?: boolean
          resposta?: string | null
          resposta_em?: string | null
          resposta_obs?: string | null
          sem_email_em?: string | null
          servicos?: string[]
          so_visita?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'cronograma_itens_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_itens_aviso_manual_por_fkey'
            columns: ['aviso_manual_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_itens_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_itens_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_itens_cronograma_id_fkey'
            columns: ['cronograma_id']
            isOneToOne: false
            referencedRelation: 'cronograma_rotas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_itens_email_id_fkey'
            columns: ['email_id']
            isOneToOne: false
            referencedRelation: 'emails_enviados'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_itens_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_itens_inativo_por_fkey'
            columns: ['inativo_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      cronograma_lembretes: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cliente_id: string | null
          criado_em: string
          criado_por: string | null
          id: string
          ordem: number
          rota_id: string | null
          texto: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          ordem?: number
          rota_id?: string | null
          texto: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          ordem?: number
          rota_id?: string | null
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: 'cronograma_lembretes_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_lembretes_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_lembretes_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_lembretes_rota_id_fkey'
            columns: ['rota_id']
            isOneToOne: false
            referencedRelation: 'os_rotas'
            referencedColumns: ['id']
          },
        ]
      }
      cronograma_rotas: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          datas: string[]
          horario: string | null
          id: string
          mes: string
          observacoes: string | null
          rota_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          datas?: string[]
          horario?: string | null
          id?: string
          mes: string
          observacoes?: string | null
          rota_id?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          datas?: string[]
          horario?: string | null
          id?: string
          mes?: string
          observacoes?: string | null
          rota_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'cronograma_rotas_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_rotas_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_rotas_rota_id_fkey'
            columns: ['rota_id']
            isOneToOne: false
            referencedRelation: 'os_rotas'
            referencedColumns: ['id']
          },
        ]
      }
      cronograma_servicos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          capacidades: number[] | null
          categoria: string
          cliente_id: string | null
          criado_em: string
          criado_por: string | null
          endereco_id: string | null
          filtro: string | null
          id: string
          itens: string | null
          nome: string
          observacoes: string | null
          origem: string | null
          periodicidade_meses: number
          quantidade: number | null
          tipo: Database['public']['Enums']['categoria_os']
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          capacidades?: number[] | null
          categoria: string
          cliente_id?: string | null
          criado_em?: string
          criado_por?: string | null
          endereco_id?: string | null
          filtro?: string | null
          id?: string
          itens?: string | null
          nome: string
          observacoes?: string | null
          origem?: string | null
          periodicidade_meses?: number
          quantidade?: number | null
          tipo?: Database['public']['Enums']['categoria_os']
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          capacidades?: number[] | null
          categoria?: string
          cliente_id?: string | null
          criado_em?: string
          criado_por?: string | null
          endereco_id?: string | null
          filtro?: string | null
          id?: string
          itens?: string | null
          nome?: string
          observacoes?: string | null
          origem?: string | null
          periodicidade_meses?: number
          quantidade?: number | null
          tipo?: Database['public']['Enums']['categoria_os']
        }
        Relationships: [
          {
            foreignKeyName: 'cronograma_servicos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
        ]
      }
      cronograma_servicos_conferir: {
        Row: {
          categoria: string
          criado_em: string
          os_id: string
          pontos: string[]
          resolvido_em: string | null
          resolvido_por: string | null
        }
        ComputedFields: never
        Insert: {
          categoria: string
          criado_em?: string
          os_id: string
          pontos?: string[]
          resolvido_em?: string | null
          resolvido_por?: string | null
        }
        Update: {
          categoria?: string
          criado_em?: string
          os_id?: string
          pontos?: string[]
          resolvido_em?: string | null
          resolvido_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'cronograma_servicos_conferir_os_id_fkey'
            columns: ['os_id']
            isOneToOne: true
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_conferir_resolvido_por_fkey'
            columns: ['resolvido_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      cronograma_servicos_feitos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          data: string
          hora_inicio: string | null
          hora_termino: string | null
          id: string
          linha_id: string
          observacao: string | null
          operadores: string | null
          os_id: string | null
          pontos: string[] | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          hora_inicio?: string | null
          hora_termino?: string | null
          id?: string
          linha_id: string
          observacao?: string | null
          operadores?: string | null
          os_id?: string | null
          pontos?: string[] | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          hora_inicio?: string | null
          hora_termino?: string | null
          id?: string
          linha_id?: string
          observacao?: string | null
          operadores?: string | null
          os_id?: string | null
          pontos?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: 'cronograma_servicos_feitos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_feitos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_feitos_linha_id_fkey'
            columns: ['linha_id']
            isOneToOne: false
            referencedRelation: 'cronograma_servicos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_feitos_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
        ]
      }
      cronograma_servicos_pontos: {
        Row: {
          linha_id: string
          ponto_id: string
        }
        ComputedFields: never
        Insert: {
          linha_id: string
          ponto_id: string
        }
        Update: {
          linha_id?: string
          ponto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'cronograma_servicos_pontos_linha_id_fkey'
            columns: ['linha_id']
            isOneToOne: false
            referencedRelation: 'cronograma_servicos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'cronograma_servicos_pontos_ponto_id_fkey'
            columns: ['ponto_id']
            isOneToOne: true
            referencedRelation: 'pontos_controle'
            referencedColumns: ['id']
          },
        ]
      }
      custos_orcamento: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          chave: string
          valor: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave: string
          valor?: number | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          chave?: string
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'custos_orcamento_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      descricoes_contrato: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cliente_id: string
          condicoes: string | null
          conferido_em: string | null
          criado_em: string
          criado_por: string | null
          data_assinatura: string | null
          documentos: string[]
          horario_atendimento: string | null
          id: string
          itens: NonNullable<Json>
          numero_contrato: string | null
          pendencias: string | null
          reajuste: string | null
          renovacao: string | null
          servicos_extras: string | null
          taxa_fora_horario: string | null
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id: string
          condicoes?: string | null
          conferido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          data_assinatura?: string | null
          documentos?: string[]
          horario_atendimento?: string | null
          id?: string
          itens?: NonNullable<Json>
          numero_contrato?: string | null
          pendencias?: string | null
          reajuste?: string | null
          renovacao?: string | null
          servicos_extras?: string | null
          taxa_fora_horario?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string
          condicoes?: string | null
          conferido_em?: string | null
          criado_em?: string
          criado_por?: string | null
          data_assinatura?: string | null
          documentos?: string[]
          horario_atendimento?: string | null
          id?: string
          itens?: NonNullable<Json>
          numero_contrato?: string | null
          pendencias?: string | null
          reajuste?: string | null
          renovacao?: string | null
          servicos_extras?: string | null
          taxa_fora_horario?: string | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'descricoes_contrato_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'descricoes_contrato_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: true
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'descricoes_contrato_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      documentacao: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          caminho: string
          criado_em: string
          criado_por: string | null
          envia_cliente: boolean
          id: string
          nome_arquivo: string
          observacao: string
          pasta: string
          substituido_em: string | null
          substituido_por: string | null
          tamanho: number | null
          tecnico_numero: number | null
          tipo: string
          validade: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          caminho: string
          criado_em?: string
          criado_por?: string | null
          envia_cliente?: boolean
          id?: string
          nome_arquivo: string
          observacao?: string
          pasta?: string
          substituido_em?: string | null
          substituido_por?: string | null
          tamanho?: number | null
          tecnico_numero?: number | null
          tipo: string
          validade?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          caminho?: string
          criado_em?: string
          criado_por?: string | null
          envia_cliente?: boolean
          id?: string
          nome_arquivo?: string
          observacao?: string
          pasta?: string
          substituido_em?: string | null
          substituido_por?: string | null
          tamanho?: number | null
          tecnico_numero?: number | null
          tipo?: string
          validade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'documentacao_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'documentacao_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'documentacao_substituido_por_fkey'
            columns: ['substituido_por']
            isOneToOne: false
            referencedRelation: 'documentacao'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'documentacao_tecnico_numero_fkey'
            columns: ['tecnico_numero']
            isOneToOne: false
            referencedRelation: 'agenda_tecnicos'
            referencedColumns: ['numero']
          },
        ]
      }
      drive_fila: {
        Row: {
          arquivo_id: string
          criado_em: string
          drive_arquivo_id: string | null
          enviado_em: string | null
          proxima_tentativa: string
          tentativas: number
          travado_ate: string | null
          ultimo_erro: string | null
        }
        ComputedFields: never
        Insert: {
          arquivo_id: string
          criado_em?: string
          drive_arquivo_id?: string | null
          enviado_em?: string | null
          proxima_tentativa?: string
          tentativas?: number
          travado_ate?: string | null
          ultimo_erro?: string | null
        }
        Update: {
          arquivo_id?: string
          criado_em?: string
          drive_arquivo_id?: string | null
          enviado_em?: string | null
          proxima_tentativa?: string
          tentativas?: number
          travado_ate?: string | null
          ultimo_erro?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'drive_fila_arquivo_id_fkey'
            columns: ['arquivo_id']
            isOneToOne: true
            referencedRelation: 'arquivos'
            referencedColumns: ['id']
          },
        ]
      }
      drive_pastas: {
        Row: {
          chave: string
          criado_em: string
          pasta_id: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          criado_em?: string
          pasta_id: string
        }
        Update: {
          chave?: string
          criado_em?: string
          pasta_id?: string
        }
        Relationships: []
      }
      emails_enviados: {
        Row: {
          anexos: string[]
          assunto: string
          automatico: boolean
          busca: string | null
          certificado_id: string | null
          cliente_id: string | null
          cliente_nome: string
          copia_oculta: string | null
          descricao: string
          enviado_em: string
          enviado_por: string | null
          id: string
          nota_id: string | null
          os_ids: string[]
          para: string
          proposta_id: string | null
          remetente: string | null
          resend_id: string | null
          setor: string
          tipo: string
          valor: number | null
        }
        ComputedFields: never
        Insert: {
          anexos?: string[]
          assunto: string
          automatico?: boolean
          busca?: never
          certificado_id?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          copia_oculta?: string | null
          descricao?: string
          enviado_em?: string
          enviado_por?: string | null
          id?: string
          nota_id?: string | null
          os_ids?: string[]
          para: string
          proposta_id?: string | null
          remetente?: string | null
          resend_id?: string | null
          setor: string
          tipo: string
          valor?: number | null
        }
        Update: {
          anexos?: string[]
          assunto?: string
          automatico?: boolean
          busca?: never
          certificado_id?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          copia_oculta?: string | null
          descricao?: string
          enviado_em?: string
          enviado_por?: string | null
          id?: string
          nota_id?: string | null
          os_ids?: string[]
          para?: string
          proposta_id?: string | null
          remetente?: string | null
          resend_id?: string | null
          setor?: string
          tipo?: string
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'emails_enviados_certificado_id_fkey'
            columns: ['certificado_id']
            isOneToOne: false
            referencedRelation: 'certificados'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'emails_enviados_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'emails_enviados_enviado_por_fkey'
            columns: ['enviado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'emails_enviados_nota_id_fkey'
            columns: ['nota_id']
            isOneToOne: false
            referencedRelation: 'notas_fiscais'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'emails_enviados_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'emails_enviados_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
        ]
      }
      enderecos: {
        Row: {
          apelido: string | null
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          bairro: string | null
          cep: string | null
          cidade: string
          cliente_id: string
          cnpj: string | null
          codigo_ibge: string | null
          complemento: string | null
          criado_em: string
          criado_por: string | null
          email_cronograma: string | null
          id: string
          inscricao_estadual: string | null
          logradouro: string
          numero: string | null
          principal: boolean
          razao_social: string | null
          uf: string
        }
        ComputedFields: never
        Insert: {
          apelido?: string | null
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          bairro?: string | null
          cep?: string | null
          cidade: string
          cliente_id: string
          cnpj?: string | null
          codigo_ibge?: string | null
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          email_cronograma?: string | null
          id?: string
          inscricao_estadual?: string | null
          logradouro: string
          numero?: string | null
          principal?: boolean
          razao_social?: string | null
          uf: string
        }
        Update: {
          apelido?: string | null
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          bairro?: string | null
          cep?: string | null
          cidade?: string
          cliente_id?: string
          cnpj?: string | null
          codigo_ibge?: string | null
          complemento?: string | null
          criado_em?: string
          criado_por?: string | null
          email_cronograma?: string | null
          id?: string
          inscricao_estadual?: string | null
          logradouro?: string
          numero?: string | null
          principal?: boolean
          razao_social?: string | null
          uf?: string
        }
        Relationships: [
          {
            foreignKeyName: 'enderecos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'enderecos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'enderecos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      estoque_movimentos: {
        Row: {
          contado: number | null
          criado_em: string
          criado_por: string | null
          id: string
          lote: string | null
          observacao: string | null
          pedido_id: string | null
          produto_id: string
          quantidade: number
          saldo_antes: number | null
          tipo: string
          validade: string | null
        }
        ComputedFields: never
        Insert: {
          contado?: number | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          lote?: string | null
          observacao?: string | null
          pedido_id?: string | null
          produto_id: string
          quantidade: number
          saldo_antes?: number | null
          tipo: string
          validade?: string | null
        }
        Update: {
          contado?: number | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          lote?: string | null
          observacao?: string | null
          pedido_id?: string | null
          produto_id?: string
          quantidade?: number
          saldo_antes?: number | null
          tipo?: string
          validade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'estoque_movimentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_movimentos_pedido_id_fkey'
            columns: ['pedido_id']
            isOneToOne: false
            referencedRelation: 'estoque_pedidos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_movimentos_produto_id_fkey'
            columns: ['produto_id']
            isOneToOne: false
            referencedRelation: 'produtos_certificado'
            referencedColumns: ['id']
          },
        ]
      }
      estoque_pedido_itens: {
        Row: {
          devolvido: number | null
          id: string
          pedido: number
          pedido_id: string
          produto_id: string
          reservado: number
          retirado: number | null
        }
        ComputedFields: never
        Insert: {
          devolvido?: number | null
          id?: string
          pedido: number
          pedido_id: string
          produto_id: string
          reservado?: number
          retirado?: number | null
        }
        Update: {
          devolvido?: number | null
          id?: string
          pedido?: number
          pedido_id?: string
          produto_id?: string
          reservado?: number
          retirado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'estoque_pedido_itens_pedido_id_fkey'
            columns: ['pedido_id']
            isOneToOne: false
            referencedRelation: 'estoque_pedidos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_pedido_itens_produto_id_fkey'
            columns: ['produto_id']
            isOneToOne: false
            referencedRelation: 'produtos_certificado'
            referencedColumns: ['id']
          },
        ]
      }
      estoque_pedidos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cancelado_em: string | null
          cancelado_por: string | null
          criado_em: string
          criado_por: string | null
          data: string
          devolucao_foto: string | null
          devolucao_lat: number | null
          devolucao_lng: number | null
          devolucao_precisao: number | null
          devolvido_em: string | null
          fora_do_prazo: boolean
          id: string
          observacao: string | null
          retirada_foto: string | null
          retirada_lat: number | null
          retirada_lng: number | null
          retirada_precisao: number | null
          retirado_em: string | null
          status: string
          tecnico_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelado_em?: string | null
          cancelado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          devolucao_foto?: string | null
          devolucao_lat?: number | null
          devolucao_lng?: number | null
          devolucao_precisao?: number | null
          devolvido_em?: string | null
          fora_do_prazo?: boolean
          id?: string
          observacao?: string | null
          retirada_foto?: string | null
          retirada_lat?: number | null
          retirada_lng?: number | null
          retirada_precisao?: number | null
          retirado_em?: string | null
          status?: string
          tecnico_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelado_em?: string | null
          cancelado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          devolucao_foto?: string | null
          devolucao_lat?: number | null
          devolucao_lng?: number | null
          devolucao_precisao?: number | null
          devolvido_em?: string | null
          fora_do_prazo?: boolean
          id?: string
          observacao?: string | null
          retirada_foto?: string | null
          retirada_lat?: number | null
          retirada_lng?: number | null
          retirada_precisao?: number | null
          retirado_em?: string | null
          status?: string
          tecnico_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'estoque_pedidos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_pedidos_cancelado_por_fkey'
            columns: ['cancelado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_pedidos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'estoque_pedidos_tecnico_id_fkey'
            columns: ['tecnico_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      fechamentos_comissao: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          competencia: string
          criado_em: string
          criado_por: string | null
          id: string
          lancamento_pagamento_id: string | null
          status: Database['public']['Enums']['status_fechamento']
          valor_total: number
          vendedor_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          competencia: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          lancamento_pagamento_id?: string | null
          status?: Database['public']['Enums']['status_fechamento']
          valor_total?: number
          vendedor_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          competencia?: string
          criado_em?: string
          criado_por?: string | null
          id?: string
          lancamento_pagamento_id?: string | null
          status?: Database['public']['Enums']['status_fechamento']
          valor_total?: number
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'fechamentos_comissao_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fechamentos_comissao_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fechamentos_comissao_lancamento_pagamento_id_fkey'
            columns: ['lancamento_pagamento_id']
            isOneToOne: false
            referencedRelation: 'lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fechamentos_comissao_lancamento_pagamento_id_fkey'
            columns: ['lancamento_pagamento_id']
            isOneToOne: false
            referencedRelation: 'v_lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fechamentos_comissao_vendedor_id_fkey'
            columns: ['vendedor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      feriados: {
        Row: {
          abrangencia: Database['public']['Enums']['abrangencia_feriado']
          criado_em: string
          criado_por: string | null
          data: string
          descricao: string
          id: string
        }
        ComputedFields: never
        Insert: {
          abrangencia?: Database['public']['Enums']['abrangencia_feriado']
          criado_em?: string
          criado_por?: string | null
          data: string
          descricao: string
          id?: string
        }
        Update: {
          abrangencia?: Database['public']['Enums']['abrangencia_feriado']
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'feriados_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      fornecedores: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          cpf_cnpj: string | null
          criado_em: string
          criado_por: string | null
          email: string | null
          id: string
          nome: string
          observacoes: string | null
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cpf_cnpj?: string | null
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          telefone?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cpf_cnpj?: string | null
          criado_em?: string
          criado_por?: string | null
          email?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          telefone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'fornecedores_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'fornecedores_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      funcionarios_documentos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cpf: string | null
          criado_em: string
          criado_por: string | null
          nome_completo: string
          perfil_id: string
          rg: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cpf?: string | null
          criado_em?: string
          criado_por?: string | null
          nome_completo?: string
          perfil_id: string
          rg?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cpf?: string | null
          criado_em?: string
          criado_por?: string | null
          nome_completo?: string
          perfil_id?: string
          rg?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'funcionarios_documentos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'funcionarios_documentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'funcionarios_documentos_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: true
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      investimentos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          data_saldo_inicial: string
          id: string
          instituicao: string | null
          nome: string
          saldo_inicial: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data_saldo_inicial?: string
          id?: string
          instituicao?: string | null
          nome: string
          saldo_inicial?: number
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data_saldo_inicial?: string
          id?: string
          instituicao?: string | null
          nome?: string
          saldo_inicial?: number
        }
        Relationships: [
          {
            foreignKeyName: 'investimentos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'investimentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      lancamentos: {
        Row: {
          antecipacao_id: string | null
          atualizado_em: string
          atualizado_por: string | null
          cartao_credito_id: string | null
          categoria_id: string
          cliente_id: string | null
          competencia: string
          confirmado_em: string | null
          confirmado_por: string | null
          conta_bancaria_id: string | null
          contrato_id: string | null
          criado_em: string
          criado_por: string | null
          data_compra: string | null
          data_pagamento: string | null
          descricao: string
          forma_pagamento: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id: string | null
          grupo_parcelamento_id: string | null
          id: string
          numero_nota_fiscal: string | null
          observacoes: string | null
          parcela_numero: number | null
          parcela_total: number | null
          recorrente_id: string | null
          servico_id: string | null
          status: Database['public']['Enums']['status_lancamento']
          tipo: Database['public']['Enums']['tipo_lancamento']
          valor: number
          valor_pago: number | null
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          antecipacao_id?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          cartao_credito_id?: string | null
          categoria_id: string
          cliente_id?: string | null
          competencia: string
          confirmado_em?: string | null
          confirmado_por?: string | null
          conta_bancaria_id?: string | null
          contrato_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_compra?: string | null
          data_pagamento?: string | null
          descricao: string
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id?: string | null
          grupo_parcelamento_id?: string | null
          id?: string
          numero_nota_fiscal?: string | null
          observacoes?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          recorrente_id?: string | null
          servico_id?: string | null
          status?: Database['public']['Enums']['status_lancamento']
          tipo: Database['public']['Enums']['tipo_lancamento']
          valor: number
          valor_pago?: number | null
          vencimento: string
        }
        Update: {
          antecipacao_id?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          cartao_credito_id?: string | null
          categoria_id?: string
          cliente_id?: string | null
          competencia?: string
          confirmado_em?: string | null
          confirmado_por?: string | null
          conta_bancaria_id?: string | null
          contrato_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_compra?: string | null
          data_pagamento?: string | null
          descricao?: string
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id?: string | null
          grupo_parcelamento_id?: string | null
          id?: string
          numero_nota_fiscal?: string | null
          observacoes?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          recorrente_id?: string | null
          servico_id?: string | null
          status?: Database['public']['Enums']['status_lancamento']
          tipo?: Database['public']['Enums']['tipo_lancamento']
          valor?: number
          valor_pago?: number | null
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: 'lancamentos_antecipacao_id_fkey'
            columns: ['antecipacao_id']
            isOneToOne: false
            referencedRelation: 'antecipacoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_cartao_credito_id_fkey'
            columns: ['cartao_credito_id']
            isOneToOne: false
            referencedRelation: 'cartoes_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_categoria_id_fkey'
            columns: ['categoria_id']
            isOneToOne: false
            referencedRelation: 'categorias_financeiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_confirmado_por_fkey'
            columns: ['confirmado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'contas_bancarias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_contas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: false
            referencedRelation: 'contratos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_fornecedor_id_fkey'
            columns: ['fornecedor_id']
            isOneToOne: false
            referencedRelation: 'fornecedores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrente_id_fkey'
            columns: ['recorrente_id']
            isOneToOne: false
            referencedRelation: 'lancamentos_recorrentes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_servico_id_fkey'
            columns: ['servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
        ]
      }
      lancamentos_recorrentes: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          cartao_credito_id: string | null
          categoria_id: string
          cliente_id: string | null
          conta_bancaria_id: string | null
          criado_em: string
          criado_por: string | null
          data_inicio: string
          descricao: string
          dia_vencimento: number
          forma_pagamento: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id: string | null
          id: string
          observacoes: string | null
          tipo: Database['public']['Enums']['tipo_lancamento']
          valor: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cartao_credito_id?: string | null
          categoria_id: string
          cliente_id?: string | null
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_inicio: string
          descricao: string
          dia_vencimento: number
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id?: string | null
          id?: string
          observacoes?: string | null
          tipo: Database['public']['Enums']['tipo_lancamento']
          valor: number
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cartao_credito_id?: string | null
          categoria_id?: string
          cliente_id?: string | null
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_inicio?: string
          descricao?: string
          dia_vencimento?: number
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id?: string | null
          id?: string
          observacoes?: string | null
          tipo?: Database['public']['Enums']['tipo_lancamento']
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: 'lancamentos_recorrentes_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrentes_cartao_credito_id_fkey'
            columns: ['cartao_credito_id']
            isOneToOne: false
            referencedRelation: 'cartoes_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrentes_categoria_id_fkey'
            columns: ['categoria_id']
            isOneToOne: false
            referencedRelation: 'categorias_financeiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrentes_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrentes_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'contas_bancarias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrentes_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_contas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrentes_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrentes_fornecedor_id_fkey'
            columns: ['fornecedor_id']
            isOneToOne: false
            referencedRelation: 'fornecedores'
            referencedColumns: ['id']
          },
        ]
      }
      layouts: {
        Row: {
          caminho_storage: string
          cliente_id: string
          criado_em: string
          descricao: string | null
          endereco_id: string | null
          enviado_por: string | null
          id: string
          nome_original: string
          referencia: string | null
          tamanho_bytes: number | null
          tipo_mime: string | null
        }
        ComputedFields: never
        Insert: {
          caminho_storage: string
          cliente_id: string
          criado_em?: string
          descricao?: string | null
          endereco_id?: string | null
          enviado_por?: string | null
          id?: string
          nome_original: string
          referencia?: string | null
          tamanho_bytes?: number | null
          tipo_mime?: string | null
        }
        Update: {
          caminho_storage?: string
          cliente_id?: string
          criado_em?: string
          descricao?: string | null
          endereco_id?: string | null
          enviado_por?: string | null
          id?: string
          nome_original?: string
          referencia?: string | null
          tamanho_bytes?: number | null
          tipo_mime?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'layouts_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'layouts_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'layouts_enviado_por_fkey'
            columns: ['enviado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      licitacoes: {
        Row: {
          abertura_proposta: string | null
          atualizada_em: string
          dados: NonNullable<Json>
          encerramento_proposta: string | null
          encontrada_em: string
          id: string
          informacao: string
          link_origem: string
          link_pncp: string
          modalidade: string
          municipio: string
          numero: string
          numero_controle_pncp: string
          objeto: string
          observacao: string
          orgao: string
          orgao_cnpj: string
          palavras: string[]
          processo: string
          publicada_em: string | null
          registro_precos: boolean
          resumo: NonNullable<Json>
          resumo_em: string | null
          situacao: string
          situacao_em: string | null
          situacao_pncp: string
          situacao_por: string | null
          uf: string
          unidade: string
          valor_estimado: number | null
        }
        ComputedFields: never
        Insert: {
          abertura_proposta?: string | null
          atualizada_em?: string
          dados?: NonNullable<Json>
          encerramento_proposta?: string | null
          encontrada_em?: string
          id?: string
          informacao?: string
          link_origem?: string
          link_pncp?: string
          modalidade?: string
          municipio?: string
          numero?: string
          numero_controle_pncp: string
          objeto?: string
          observacao?: string
          orgao?: string
          orgao_cnpj?: string
          palavras?: string[]
          processo?: string
          publicada_em?: string | null
          registro_precos?: boolean
          resumo?: NonNullable<Json>
          resumo_em?: string | null
          situacao?: string
          situacao_em?: string | null
          situacao_pncp?: string
          situacao_por?: string | null
          uf?: string
          unidade?: string
          valor_estimado?: number | null
        }
        Update: {
          abertura_proposta?: string | null
          atualizada_em?: string
          dados?: NonNullable<Json>
          encerramento_proposta?: string | null
          encontrada_em?: string
          id?: string
          informacao?: string
          link_origem?: string
          link_pncp?: string
          modalidade?: string
          municipio?: string
          numero?: string
          numero_controle_pncp?: string
          objeto?: string
          observacao?: string
          orgao?: string
          orgao_cnpj?: string
          palavras?: string[]
          processo?: string
          publicada_em?: string | null
          registro_precos?: boolean
          resumo?: NonNullable<Json>
          resumo_em?: string | null
          situacao?: string
          situacao_em?: string | null
          situacao_pncp?: string
          situacao_por?: string | null
          uf?: string
          unidade?: string
          valor_estimado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'licitacoes_situacao_por_fkey'
            columns: ['situacao_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      licitacoes_busca: {
        Row: {
          atualizado_em: string
          ciclo_concluido_em: string | null
          ciclo_iniciado_em: string | null
          erro_em: string | null
          id: number
          lidas: number
          proxima_pagina: number | null
          rodando_desde: string | null
          total_paginas: number | null
          ultimo_erro: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          ciclo_concluido_em?: string | null
          ciclo_iniciado_em?: string | null
          erro_em?: string | null
          id?: number
          lidas?: number
          proxima_pagina?: number | null
          rodando_desde?: string | null
          total_paginas?: number | null
          ultimo_erro?: string | null
        }
        Update: {
          atualizado_em?: string
          ciclo_concluido_em?: string | null
          ciclo_iniciado_em?: string | null
          erro_em?: string | null
          id?: number
          lidas?: number
          proxima_pagina?: number | null
          rodando_desde?: string | null
          total_paginas?: number | null
          ultimo_erro?: string | null
        }
        Relationships: []
      }
      licitacoes_documentos: {
        Row: {
          caminho: string
          criado_em: string
          criado_por: string | null
          descricao: string
          id: string
          licitacao_id: string
          nome_arquivo: string
          tamanho: number | null
        }
        ComputedFields: never
        Insert: {
          caminho: string
          criado_em?: string
          criado_por?: string | null
          descricao?: string
          id?: string
          licitacao_id: string
          nome_arquivo: string
          tamanho?: number | null
        }
        Update: {
          caminho?: string
          criado_em?: string
          criado_por?: string | null
          descricao?: string
          id?: string
          licitacao_id?: string
          nome_arquivo?: string
          tamanho?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'licitacoes_documentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'licitacoes_documentos_licitacao_id_fkey'
            columns: ['licitacao_id']
            isOneToOne: false
            referencedRelation: 'licitacoes'
            referencedColumns: ['id']
          },
        ]
      }
      licitacoes_palavras: {
        Row: {
          criado_em: string
          criado_por: string | null
          id: string
          palavra: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          palavra: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          id?: string
          palavra?: string
        }
        Relationships: [
          {
            foreignKeyName: 'licitacoes_palavras_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      links_cadastro: {
        Row: {
          codigo: string
          criado_em: string
          criado_por: string | null
          expira_em: string
          id: string
          papel: Database['public']['Enums']['papel']
          revogado: boolean
        }
        ComputedFields: never
        Insert: {
          codigo?: string
          criado_em?: string
          criado_por?: string | null
          expira_em: string
          id?: string
          papel: Database['public']['Enums']['papel']
          revogado?: boolean
        }
        Update: {
          codigo?: string
          criado_em?: string
          criado_por?: string | null
          expira_em?: string
          id?: string
          papel?: Database['public']['Enums']['papel']
          revogado?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'links_cadastro_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      movimentos_investimento: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cancelado: boolean
          conta_bancaria_id: string | null
          criado_em: string
          criado_por: string | null
          data: string
          id: string
          investimento_id: string
          observacoes: string | null
          tipo: Database['public']['Enums']['tipo_movimento_investimento']
          valor: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelado?: boolean
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data: string
          id?: string
          investimento_id: string
          observacoes?: string | null
          tipo: Database['public']['Enums']['tipo_movimento_investimento']
          valor: number
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelado?: boolean
          conta_bancaria_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          id?: string
          investimento_id?: string
          observacoes?: string | null
          tipo?: Database['public']['Enums']['tipo_movimento_investimento']
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: 'movimentos_investimento_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimentos_investimento_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'contas_bancarias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimentos_investimento_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_contas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimentos_investimento_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimentos_investimento_investimento_id_fkey'
            columns: ['investimento_id']
            isOneToOne: false
            referencedRelation: 'investimentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'movimentos_investimento_investimento_id_fkey'
            columns: ['investimento_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_investimentos'
            referencedColumns: ['id']
          },
        ]
      }
      multas: {
        Row: {
          atualizada_em: string
          avisado_em: string | null
          avisado_para: string | null
          chave: string
          codigo_infracao: string
          codigo_orgao: string
          condutor: string
          dados: NonNullable<Json>
          data_infracao: string | null
          descricao: string
          encontrada_em: string
          hora: string
          id: string
          indicado_em: string | null
          limite_condutor: string | null
          local: string
          motorista: string
          motorista_usuario: string | null
          nao_indicavel_em: string | null
          observacao: string
          pdf_emitido_em: string | null
          pontuacao: number | null
          responsavel: string
          saiu_em: string | null
          serie: string
          situacao: string
          tecnicos_provaveis: string
          uf: string
          valor: number | null
          veiculo_id: string
          vista_em: string | null
        }
        ComputedFields: never
        Insert: {
          atualizada_em?: string
          avisado_em?: string | null
          avisado_para?: string | null
          chave: string
          codigo_infracao?: string
          codigo_orgao?: string
          condutor?: string
          dados?: NonNullable<Json>
          data_infracao?: string | null
          descricao?: string
          encontrada_em?: string
          hora?: string
          id?: string
          indicado_em?: string | null
          limite_condutor?: string | null
          local?: string
          motorista?: string
          motorista_usuario?: string | null
          nao_indicavel_em?: string | null
          observacao?: string
          pdf_emitido_em?: string | null
          pontuacao?: number | null
          responsavel?: string
          saiu_em?: string | null
          serie?: string
          situacao?: string
          tecnicos_provaveis?: string
          uf?: string
          valor?: number | null
          veiculo_id: string
          vista_em?: string | null
        }
        Update: {
          atualizada_em?: string
          avisado_em?: string | null
          avisado_para?: string | null
          chave?: string
          codigo_infracao?: string
          codigo_orgao?: string
          condutor?: string
          dados?: NonNullable<Json>
          data_infracao?: string | null
          descricao?: string
          encontrada_em?: string
          hora?: string
          id?: string
          indicado_em?: string | null
          limite_condutor?: string | null
          local?: string
          motorista?: string
          motorista_usuario?: string | null
          nao_indicavel_em?: string | null
          observacao?: string
          pdf_emitido_em?: string | null
          pontuacao?: number | null
          responsavel?: string
          saiu_em?: string | null
          serie?: string
          situacao?: string
          tecnicos_provaveis?: string
          uf?: string
          valor?: number | null
          veiculo_id?: string
          vista_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'multas_avisado_para_fkey'
            columns: ['avisado_para']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'multas_motorista_usuario_fkey'
            columns: ['motorista_usuario']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'multas_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      multas_consultas: {
        Row: {
          automatica: boolean
          codigo: number | null
          encontradas: number
          feita_em: string
          feita_por: string | null
          id: string
          mensagem: string
          novas: number
          placa: string
          preco: number | null
          veiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          automatica?: boolean
          codigo?: number | null
          encontradas?: number
          feita_em?: string
          feita_por?: string | null
          id?: string
          mensagem?: string
          novas?: number
          placa: string
          preco?: number | null
          veiculo_id?: string | null
        }
        Update: {
          automatica?: boolean
          codigo?: number | null
          encontradas?: number
          feita_em?: string
          feita_por?: string | null
          id?: string
          mensagem?: string
          novas?: number
          placa?: string
          preco?: number | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'multas_consultas_feita_por_fkey'
            columns: ['feita_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'multas_consultas_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      multas_veiculos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          consultado_em: string | null
          criado_em: string
          criado_por: string | null
          erro: string | null
          renavam: string
          veiculo_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          consultado_em?: string | null
          criado_em?: string
          criado_por?: string | null
          erro?: string | null
          renavam: string
          veiculo_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          consultado_em?: string | null
          criado_em?: string
          criado_por?: string | null
          erro?: string | null
          renavam?: string
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'multas_veiculos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'multas_veiculos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'multas_veiculos_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: true
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      nfse_adn_leitura: {
        Row: {
          atualizado_em: string
          id: number
          ultimo_nsu: number
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          id?: number
          ultimo_nsu?: number
        }
        Update: {
          atualizado_em?: string
          id?: number
          ultimo_nsu?: number
        }
        Relationships: []
      }
      nfse_adn_notas: {
        Row: {
          aliquota_cofins: number | null
          aliquota_iss: number | null
          aliquota_pis: number | null
          cancelada: boolean
          chave: string
          codigo_municipal: string | null
          codigo_nbs: string | null
          codigo_tributacao: string | null
          criado_em: string
          descricao: string | null
          emitida_em: string | null
          iss_retido: boolean
          municipio_prestacao: string | null
          nsu: number
          numero: string | null
          tomador_doc: string | null
          tomador_nome: string | null
          tp_ret_piscofins: number | null
          valor: number | null
          valor_cofins: number | null
          valor_inss: number | null
          valor_irrf: number | null
          valor_pis: number | null
          valor_ret_csll: number | null
        }
        ComputedFields: never
        Insert: {
          aliquota_cofins?: number | null
          aliquota_iss?: number | null
          aliquota_pis?: number | null
          cancelada?: boolean
          chave: string
          codigo_municipal?: string | null
          codigo_nbs?: string | null
          codigo_tributacao?: string | null
          criado_em?: string
          descricao?: string | null
          emitida_em?: string | null
          iss_retido?: boolean
          municipio_prestacao?: string | null
          nsu: number
          numero?: string | null
          tomador_doc?: string | null
          tomador_nome?: string | null
          tp_ret_piscofins?: number | null
          valor?: number | null
          valor_cofins?: number | null
          valor_inss?: number | null
          valor_irrf?: number | null
          valor_pis?: number | null
          valor_ret_csll?: number | null
        }
        Update: {
          aliquota_cofins?: number | null
          aliquota_iss?: number | null
          aliquota_pis?: number | null
          cancelada?: boolean
          chave?: string
          codigo_municipal?: string | null
          codigo_nbs?: string | null
          codigo_tributacao?: string | null
          criado_em?: string
          descricao?: string | null
          emitida_em?: string | null
          iss_retido?: boolean
          municipio_prestacao?: string | null
          nsu?: number
          numero?: string | null
          tomador_doc?: string | null
          tomador_nome?: string | null
          tp_ret_piscofins?: number | null
          valor?: number | null
          valor_cofins?: number | null
          valor_inss?: number | null
          valor_irrf?: number | null
          valor_pis?: number | null
          valor_ret_csll?: number | null
        }
        Relationships: []
      }
      nfse_numeracao: {
        Row: {
          ambiente: string
          serie: string
          ultimo: number
        }
        ComputedFields: never
        Insert: {
          ambiente: string
          serie: string
          ultimo?: number
        }
        Update: {
          ambiente?: string
          serie?: string
          ultimo?: number
        }
        Relationships: []
      }
      notas_fiscais: {
        Row: {
          aliquota_cofins: number | null
          aliquota_csll: number | null
          aliquota_inss: number | null
          aliquota_irrf: number | null
          aliquota_iss: number | null
          aliquota_pis: number | null
          ambiente_nfse: string | null
          arquivo_boleto_id: string | null
          arquivo_cancelamento_id: string | null
          arquivo_pdf_id: string | null
          arquivo_xml_id: string | null
          atualizado_em: string
          atualizado_por: string | null
          boleto_banco: string | null
          boleto_cobranca_id: string | null
          boleto_codigo_barras: string | null
          boleto_consultado_em: string | null
          boleto_gerado_em: string | null
          boleto_linha_digitavel: string | null
          boleto_na_emissao: boolean
          boleto_nosso_numero: string | null
          boleto_pix: string | null
          boleto_situacao: string | null
          boleto_valor: number | null
          boleto_vencimento: string | null
          boletos_extras: string[]
          cancelada_em: string | null
          chave_acesso: string | null
          cliente_id: string
          codigo_nbs: string | null
          codigo_tributacao: string | null
          competencia: string
          contrato_id: string | null
          criado_em: string
          criado_por: string | null
          cst_piscofins: string | null
          data_emissao: string
          descricao: string
          emitida_sistema: boolean
          emitindo_em: string | null
          enviada_em: string | null
          enviada_para: string | null
          erro_boleto: string | null
          erro_emissao: string | null
          erro_envio: string | null
          forma_pagamento: Database['public']['Enums']['forma_pagamento'] | null
          gerando_boleto_em: string | null
          id: string
          importada_de: string | null
          iss_retido: boolean
          justificativa_substituicao: string | null
          lancamento_id: string | null
          motivo_cancelamento: string | null
          motivo_substituicao: string | null
          municipio_prestacao: string | null
          numero: string | null
          numero_dps: string | null
          observacoes: string | null
          pis_cofins_retidos: boolean
          serie_dps: string | null
          status: Database['public']['Enums']['status_nota_fiscal']
          substitui_nota_id: string | null
          tipo: Database['public']['Enums']['tipo_nota_fiscal']
          tp_imunidade: number | null
          tp_ret_piscofins: number | null
          trib_issqn: number | null
          valor_cofins: number | null
          valor_csll: number | null
          valor_inss: number | null
          valor_irrf: number | null
          valor_pis: number | null
          valor_servico: number
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          aliquota_cofins?: number | null
          aliquota_csll?: number | null
          aliquota_inss?: number | null
          aliquota_irrf?: number | null
          aliquota_iss?: number | null
          aliquota_pis?: number | null
          ambiente_nfse?: string | null
          arquivo_boleto_id?: string | null
          arquivo_cancelamento_id?: string | null
          arquivo_pdf_id?: string | null
          arquivo_xml_id?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          boleto_banco?: string | null
          boleto_cobranca_id?: string | null
          boleto_codigo_barras?: string | null
          boleto_consultado_em?: string | null
          boleto_gerado_em?: string | null
          boleto_linha_digitavel?: string | null
          boleto_na_emissao?: boolean
          boleto_nosso_numero?: string | null
          boleto_pix?: string | null
          boleto_situacao?: string | null
          boleto_valor?: number | null
          boleto_vencimento?: string | null
          boletos_extras?: string[]
          cancelada_em?: string | null
          chave_acesso?: string | null
          cliente_id: string
          codigo_nbs?: string | null
          codigo_tributacao?: string | null
          competencia: string
          contrato_id?: string | null
          criado_em?: string
          criado_por?: string | null
          cst_piscofins?: string | null
          data_emissao: string
          descricao: string
          emitida_sistema?: boolean
          emitindo_em?: string | null
          enviada_em?: string | null
          enviada_para?: string | null
          erro_boleto?: string | null
          erro_emissao?: string | null
          erro_envio?: string | null
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          gerando_boleto_em?: string | null
          id?: string
          importada_de?: string | null
          iss_retido?: boolean
          justificativa_substituicao?: string | null
          lancamento_id?: string | null
          motivo_cancelamento?: string | null
          motivo_substituicao?: string | null
          municipio_prestacao?: string | null
          numero?: string | null
          numero_dps?: string | null
          observacoes?: string | null
          pis_cofins_retidos?: boolean
          serie_dps?: string | null
          status?: Database['public']['Enums']['status_nota_fiscal']
          substitui_nota_id?: string | null
          tipo: Database['public']['Enums']['tipo_nota_fiscal']
          tp_imunidade?: number | null
          tp_ret_piscofins?: number | null
          trib_issqn?: number | null
          valor_cofins?: number | null
          valor_csll?: number | null
          valor_inss?: number | null
          valor_irrf?: number | null
          valor_pis?: number | null
          valor_servico: number
          vencimento?: string | null
        }
        Update: {
          aliquota_cofins?: number | null
          aliquota_csll?: number | null
          aliquota_inss?: number | null
          aliquota_irrf?: number | null
          aliquota_iss?: number | null
          aliquota_pis?: number | null
          ambiente_nfse?: string | null
          arquivo_boleto_id?: string | null
          arquivo_cancelamento_id?: string | null
          arquivo_pdf_id?: string | null
          arquivo_xml_id?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          boleto_banco?: string | null
          boleto_cobranca_id?: string | null
          boleto_codigo_barras?: string | null
          boleto_consultado_em?: string | null
          boleto_gerado_em?: string | null
          boleto_linha_digitavel?: string | null
          boleto_na_emissao?: boolean
          boleto_nosso_numero?: string | null
          boleto_pix?: string | null
          boleto_situacao?: string | null
          boleto_valor?: number | null
          boleto_vencimento?: string | null
          boletos_extras?: string[]
          cancelada_em?: string | null
          chave_acesso?: string | null
          cliente_id?: string
          codigo_nbs?: string | null
          codigo_tributacao?: string | null
          competencia?: string
          contrato_id?: string | null
          criado_em?: string
          criado_por?: string | null
          cst_piscofins?: string | null
          data_emissao?: string
          descricao?: string
          emitida_sistema?: boolean
          emitindo_em?: string | null
          enviada_em?: string | null
          enviada_para?: string | null
          erro_boleto?: string | null
          erro_emissao?: string | null
          erro_envio?: string | null
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          gerando_boleto_em?: string | null
          id?: string
          importada_de?: string | null
          iss_retido?: boolean
          justificativa_substituicao?: string | null
          lancamento_id?: string | null
          motivo_cancelamento?: string | null
          motivo_substituicao?: string | null
          municipio_prestacao?: string | null
          numero?: string | null
          numero_dps?: string | null
          observacoes?: string | null
          pis_cofins_retidos?: boolean
          serie_dps?: string | null
          status?: Database['public']['Enums']['status_nota_fiscal']
          substitui_nota_id?: string | null
          tipo?: Database['public']['Enums']['tipo_nota_fiscal']
          tp_imunidade?: number | null
          tp_ret_piscofins?: number | null
          trib_issqn?: number | null
          valor_cofins?: number | null
          valor_csll?: number | null
          valor_inss?: number | null
          valor_irrf?: number | null
          valor_pis?: number | null
          valor_servico?: number
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'notas_fiscais_arquivo_boleto_id_fkey'
            columns: ['arquivo_boleto_id']
            isOneToOne: false
            referencedRelation: 'arquivos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_arquivo_cancelamento_id_fkey'
            columns: ['arquivo_cancelamento_id']
            isOneToOne: false
            referencedRelation: 'arquivos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_arquivo_pdf_id_fkey'
            columns: ['arquivo_pdf_id']
            isOneToOne: false
            referencedRelation: 'arquivos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_arquivo_xml_id_fkey'
            columns: ['arquivo_xml_id']
            isOneToOne: false
            referencedRelation: 'arquivos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: false
            referencedRelation: 'contratos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'v_lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_substitui_nota_id_fkey'
            columns: ['substitui_nota_id']
            isOneToOne: false
            referencedRelation: 'notas_fiscais'
            referencedColumns: ['id']
          },
        ]
      }
      notas_fiscais_os: {
        Row: {
          criado_em: string
          nota_id: string
          os_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          nota_id: string
          os_id: string
        }
        Update: {
          criado_em?: string
          nota_id?: string
          os_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notas_fiscais_os_nota_id_fkey'
            columns: ['nota_id']
            isOneToOne: false
            referencedRelation: 'notas_fiscais'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'notas_fiscais_os_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
        ]
      }
      ocorrencias: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          categoria: Database['public']['Enums']['categoria_os']
          cliente_id: string
          criado_em: string
          criado_por: string | null
          endereco_id: string | null
          foto_caminho: string | null
          id: string
          os_origem_id: string | null
          sanada_em: string | null
          sanada_na_os_id: string | null
          texto: string
          tipo_servico_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          categoria?: Database['public']['Enums']['categoria_os']
          cliente_id: string
          criado_em?: string
          criado_por?: string | null
          endereco_id?: string | null
          foto_caminho?: string | null
          id?: string
          os_origem_id?: string | null
          sanada_em?: string | null
          sanada_na_os_id?: string | null
          texto: string
          tipo_servico_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          categoria?: Database['public']['Enums']['categoria_os']
          cliente_id?: string
          criado_em?: string
          criado_por?: string | null
          endereco_id?: string | null
          foto_caminho?: string | null
          id?: string
          os_origem_id?: string | null
          sanada_em?: string | null
          sanada_na_os_id?: string | null
          texto?: string
          tipo_servico_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ocorrencias_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ocorrencias_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ocorrencias_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ocorrencias_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ocorrencias_os_origem_id_fkey'
            columns: ['os_origem_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ocorrencias_sanada_na_os_id_fkey'
            columns: ['sanada_na_os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ocorrencias_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
        ]
      }
      ordens_servico: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cancelada_em: string | null
          cancelada_por: string | null
          cliente_id: string
          concluida_em: string | null
          concluida_por: string | null
          criado_em: string
          criado_por: string | null
          data_agendada: string
          descricao: string | null
          endereco_id: string | null
          escopo: NonNullable<Json>
          etapa: number | null
          etapas_total: number | null
          ficha_cliente: NonNullable<Json>
          hora_agendada: string | null
          id: string
          implantacao: boolean
          modelo_id: string | null
          motivo_cancelamento: string | null
          motivo_reabertura: string | null
          numero: string
          observacoes_adm: string | null
          ocorrencia: string | null
          proposta_id: string | null
          reaberta_em: string | null
          reaberta_por: string | null
          servico_id: string | null
          status: Database['public']['Enums']['status_os']
          tipo_servico_id: string
          treinamento: boolean
          veiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cancelada_por?: string | null
          cliente_id: string
          concluida_em?: string | null
          concluida_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data_agendada: string
          descricao?: string | null
          endereco_id?: string | null
          escopo?: NonNullable<Json>
          etapa?: number | null
          etapas_total?: number | null
          ficha_cliente?: NonNullable<Json>
          hora_agendada?: string | null
          id?: string
          implantacao?: boolean
          modelo_id?: string | null
          motivo_cancelamento?: string | null
          motivo_reabertura?: string | null
          numero: string
          observacoes_adm?: string | null
          ocorrencia?: string | null
          proposta_id?: string | null
          reaberta_em?: string | null
          reaberta_por?: string | null
          servico_id?: string | null
          status?: Database['public']['Enums']['status_os']
          tipo_servico_id: string
          treinamento?: boolean
          veiculo_id?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cancelada_por?: string | null
          cliente_id?: string
          concluida_em?: string | null
          concluida_por?: string | null
          criado_em?: string
          criado_por?: string | null
          data_agendada?: string
          descricao?: string | null
          endereco_id?: string | null
          escopo?: NonNullable<Json>
          etapa?: number | null
          etapas_total?: number | null
          ficha_cliente?: NonNullable<Json>
          hora_agendada?: string | null
          id?: string
          implantacao?: boolean
          modelo_id?: string | null
          motivo_cancelamento?: string | null
          motivo_reabertura?: string | null
          numero?: string
          observacoes_adm?: string | null
          ocorrencia?: string | null
          proposta_id?: string | null
          reaberta_em?: string | null
          reaberta_por?: string | null
          servico_id?: string | null
          status?: Database['public']['Enums']['status_os']
          tipo_servico_id?: string
          treinamento?: boolean
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ordens_servico_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_cancelada_por_fkey'
            columns: ['cancelada_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_concluida_por_fkey'
            columns: ['concluida_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_modelo_id_fkey'
            columns: ['modelo_id']
            isOneToOne: false
            referencedRelation: 'os_modelos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_reaberta_por_fkey'
            columns: ['reaberta_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_servico_id_fkey'
            columns: ['servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ordens_servico_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      os_conferencia: {
        Row: {
          adicional_descricao: string | null
          adicional_valor: number | null
          aguardando_pedido_compra: boolean
          alteracoes: string | null
          atualizado_em: string
          atualizado_por: string | null
          certificado: boolean | null
          criado_em: string
          criado_por: string | null
          cronograma: boolean | null
          destinacao: string | null
          envio_arquivo: boolean
          envio_email: boolean
          envio_relatorios: boolean
          envio_scanner: boolean
          faturado_em: string | null
          lancamento_id: string | null
          liberada_financeiro_em: string | null
          liberada_financeiro_por: string | null
          logistica: string | null
          numero_nf: string | null
          observacoes: string | null
          os_id: string
          pedido_compra: string | null
          solicitacao: boolean | null
          taxa_faturada: boolean | null
          tem_pedido_compra: boolean | null
          valor: number | null
          valor_faturado: number | null
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          adicional_descricao?: string | null
          adicional_valor?: number | null
          aguardando_pedido_compra?: boolean
          alteracoes?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          certificado?: boolean | null
          criado_em?: string
          criado_por?: string | null
          cronograma?: boolean | null
          destinacao?: string | null
          envio_arquivo?: boolean
          envio_email?: boolean
          envio_relatorios?: boolean
          envio_scanner?: boolean
          faturado_em?: string | null
          lancamento_id?: string | null
          liberada_financeiro_em?: string | null
          liberada_financeiro_por?: string | null
          logistica?: string | null
          numero_nf?: string | null
          observacoes?: string | null
          os_id: string
          pedido_compra?: string | null
          solicitacao?: boolean | null
          taxa_faturada?: boolean | null
          tem_pedido_compra?: boolean | null
          valor?: number | null
          valor_faturado?: number | null
          vencimento?: string | null
        }
        Update: {
          adicional_descricao?: string | null
          adicional_valor?: number | null
          aguardando_pedido_compra?: boolean
          alteracoes?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          certificado?: boolean | null
          criado_em?: string
          criado_por?: string | null
          cronograma?: boolean | null
          destinacao?: string | null
          envio_arquivo?: boolean
          envio_email?: boolean
          envio_relatorios?: boolean
          envio_scanner?: boolean
          faturado_em?: string | null
          lancamento_id?: string | null
          liberada_financeiro_em?: string | null
          liberada_financeiro_por?: string | null
          logistica?: string | null
          numero_nf?: string | null
          observacoes?: string | null
          os_id?: string
          pedido_compra?: string | null
          solicitacao?: boolean | null
          taxa_faturada?: boolean | null
          tem_pedido_compra?: boolean | null
          valor?: number | null
          valor_faturado?: number | null
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'os_conferencia_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_conferencia_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_conferencia_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_conferencia_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'v_lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_conferencia_liberada_financeiro_por_fkey'
            columns: ['liberada_financeiro_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_conferencia_os_id_fkey'
            columns: ['os_id']
            isOneToOne: true
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
        ]
      }
      os_execucao: {
        Row: {
          assinatura_cliente_id: string | null
          assinatura_operador_id: string | null
          atualizado_em: string
          atualizado_por: string | null
          checklist: NonNullable<Json>
          criado_em: string
          criado_por: string | null
          data: string | null
          hora_chegada: string | null
          hora_inicio: string | null
          hora_saida: string | null
          hora_termino: string | null
          km_chegada: number | null
          motivo_nao_realizado: string | null
          nao_realizado: boolean
          ninguem_para_assinar: boolean
          observacoes: string | null
          ocorrencia_resolvida: boolean
          ocorrencias_resultado: NonNullable<Json>
          operador_nome: string | null
          os_id: string
          responsavel_nome: string | null
          responsavel_setor: string | null
          resultado: string | null
          sem_acompanhamento: boolean
          veiculo_id: string | null
        }
        ComputedFields: never
        Insert: {
          assinatura_cliente_id?: string | null
          assinatura_operador_id?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          checklist?: NonNullable<Json>
          criado_em?: string
          criado_por?: string | null
          data?: string | null
          hora_chegada?: string | null
          hora_inicio?: string | null
          hora_saida?: string | null
          hora_termino?: string | null
          km_chegada?: number | null
          motivo_nao_realizado?: string | null
          nao_realizado?: boolean
          ninguem_para_assinar?: boolean
          observacoes?: string | null
          ocorrencia_resolvida?: boolean
          ocorrencias_resultado?: NonNullable<Json>
          operador_nome?: string | null
          os_id: string
          responsavel_nome?: string | null
          responsavel_setor?: string | null
          resultado?: string | null
          sem_acompanhamento?: boolean
          veiculo_id?: string | null
        }
        Update: {
          assinatura_cliente_id?: string | null
          assinatura_operador_id?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          checklist?: NonNullable<Json>
          criado_em?: string
          criado_por?: string | null
          data?: string | null
          hora_chegada?: string | null
          hora_inicio?: string | null
          hora_saida?: string | null
          hora_termino?: string | null
          km_chegada?: number | null
          motivo_nao_realizado?: string | null
          nao_realizado?: boolean
          ninguem_para_assinar?: boolean
          observacoes?: string | null
          ocorrencia_resolvida?: boolean
          ocorrencias_resultado?: NonNullable<Json>
          operador_nome?: string | null
          os_id?: string
          responsavel_nome?: string | null
          responsavel_setor?: string | null
          resultado?: string | null
          sem_acompanhamento?: boolean
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'assinatura_cliente_fk'
            columns: ['assinatura_cliente_id']
            isOneToOne: false
            referencedRelation: 'arquivos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'assinatura_operador_fk'
            columns: ['assinatura_operador_id']
            isOneToOne: false
            referencedRelation: 'arquivos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_execucao_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_execucao_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_execucao_os_id_fkey'
            columns: ['os_id']
            isOneToOne: true
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_execucao_veiculo_id_fkey'
            columns: ['veiculo_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      os_insetos: {
        Row: {
          area: string
          atualizado_em: string
          atualizado_por: string | null
          calda: string | null
          condicoes: string | null
          criado_em: string
          criado_por: string | null
          diluente: string | null
          id: string
          nivel: string | null
          os_id: string
          praga: string
          principio_ativo: string | null
          procedimento: string | null
          pronto_uso: boolean | null
          quantidade: string | null
        }
        ComputedFields: never
        Insert: {
          area: string
          atualizado_em?: string
          atualizado_por?: string | null
          calda?: string | null
          condicoes?: string | null
          criado_em?: string
          criado_por?: string | null
          diluente?: string | null
          id?: string
          nivel?: string | null
          os_id: string
          praga: string
          principio_ativo?: string | null
          procedimento?: string | null
          pronto_uso?: boolean | null
          quantidade?: string | null
        }
        Update: {
          area?: string
          atualizado_em?: string
          atualizado_por?: string | null
          calda?: string | null
          condicoes?: string | null
          criado_em?: string
          criado_por?: string | null
          diluente?: string | null
          id?: string
          nivel?: string | null
          os_id?: string
          praga?: string
          principio_ativo?: string | null
          procedimento?: string | null
          pronto_uso?: boolean | null
          quantidade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'os_insetos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_insetos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_insetos_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
        ]
      }
      os_modelos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          categoria: Database['public']['Enums']['categoria_os']
          cliente_id: string
          criado_em: string
          criado_por: string | null
          descricao: string | null
          endereco_id: string | null
          escopo: NonNullable<Json>
          id: string
          observacoes_adm_padrao: string | null
          operadores_padrao: string[]
          tipo_servico_id: string
          ultima_emissao_informada: string | null
          veiculo_padrao_id: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          categoria?: Database['public']['Enums']['categoria_os']
          cliente_id: string
          criado_em?: string
          criado_por?: string | null
          descricao?: string | null
          endereco_id?: string | null
          escopo?: NonNullable<Json>
          id?: string
          observacoes_adm_padrao?: string | null
          operadores_padrao?: string[]
          tipo_servico_id: string
          ultima_emissao_informada?: string | null
          veiculo_padrao_id?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          categoria?: Database['public']['Enums']['categoria_os']
          cliente_id?: string
          criado_em?: string
          criado_por?: string | null
          descricao?: string | null
          endereco_id?: string | null
          escopo?: NonNullable<Json>
          id?: string
          observacoes_adm_padrao?: string | null
          operadores_padrao?: string[]
          tipo_servico_id?: string
          ultima_emissao_informada?: string | null
          veiculo_padrao_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'os_modelos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_modelos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_modelos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_modelos_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_modelos_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_modelos_veiculo_padrao_id_fkey'
            columns: ['veiculo_padrao_id']
            isOneToOne: false
            referencedRelation: 'veiculos'
            referencedColumns: ['id']
          },
        ]
      }
      os_ocorrencias: {
        Row: {
          incluida_em: string
          ocorrencia_id: string
          os_id: string
        }
        ComputedFields: never
        Insert: {
          incluida_em?: string
          ocorrencia_id: string
          os_id: string
        }
        Update: {
          incluida_em?: string
          ocorrencia_id?: string
          os_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'os_ocorrencias_ocorrencia_id_fkey'
            columns: ['ocorrencia_id']
            isOneToOne: false
            referencedRelation: 'ocorrencias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_ocorrencias_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
        ]
      }
      os_operadores: {
        Row: {
          operador_id: string
          os_id: string
        }
        ComputedFields: never
        Insert: {
          operador_id: string
          os_id: string
        }
        Update: {
          operador_id?: string
          os_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'os_operadores_operador_id_fkey'
            columns: ['operador_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_operadores_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
        ]
      }
      os_ordem_operador: {
        Row: {
          atualizado_em: string
          operador_id: string
          os_ids: string[]
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          operador_id: string
          os_ids?: string[]
        }
        Update: {
          atualizado_em?: string
          operador_id?: string
          os_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: 'os_ordem_operador_operador_id_fkey'
            columns: ['operador_id']
            isOneToOne: true
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      os_pontos: {
        Row: {
          area: string
          atualizado_em: string
          atualizado_por: string | null
          btu: number | null
          capacidade_litros: number | null
          capturas: NonNullable<Json>
          codigo_filtro: string | null
          coletado: boolean | null
          com_chuva: boolean | null
          criado_em: string
          criado_por: string | null
          filtro_trocado: boolean | null
          forma_iscagem: string | null
          foto_antes: boolean | null
          foto_etiqueta: boolean | null
          fotos_limpeza: boolean | null
          higiene: string | null
          hora_coleta: string | null
          id: string
          incluido_na_execucao: boolean
          lampadas_trocadas: boolean | null
          limpeza_dreno: string | null
          limpeza_gabinete: string | null
          limpeza_serpentina: string | null
          limpo: boolean | null
          marca: string | null
          material: string | null
          medicao_poco: Json | null
          modelo_armadilha: string | null
          nao_realizado: string | null
          nivel: string | null
          numero: number
          numero_serie: string | null
          observacao: string | null
          observacao_fixa: string | null
          os_id: string
          ponto_id: string | null
          quantidade: number | null
          quantidade_telas: number | null
          refil: string | null
          situacao: string | null
          situacao_armadilha: string | null
          sujidade: string | null
          tipo: Database['public']['Enums']['tipo_ponto']
          tipo_isca: string | null
          ultima_limpeza: string | null
          ultima_troca_lampada: string | null
        }
        ComputedFields: never
        Insert: {
          area: string
          atualizado_em?: string
          atualizado_por?: string | null
          btu?: number | null
          capacidade_litros?: number | null
          capturas?: NonNullable<Json>
          codigo_filtro?: string | null
          coletado?: boolean | null
          com_chuva?: boolean | null
          criado_em?: string
          criado_por?: string | null
          filtro_trocado?: boolean | null
          forma_iscagem?: string | null
          foto_antes?: boolean | null
          foto_etiqueta?: boolean | null
          fotos_limpeza?: boolean | null
          higiene?: string | null
          hora_coleta?: string | null
          id?: string
          incluido_na_execucao?: boolean
          lampadas_trocadas?: boolean | null
          limpeza_dreno?: string | null
          limpeza_gabinete?: string | null
          limpeza_serpentina?: string | null
          limpo?: boolean | null
          marca?: string | null
          material?: string | null
          medicao_poco?: Json | null
          modelo_armadilha?: string | null
          nao_realizado?: string | null
          nivel?: string | null
          numero: number
          numero_serie?: string | null
          observacao?: string | null
          observacao_fixa?: string | null
          os_id: string
          ponto_id?: string | null
          quantidade?: number | null
          quantidade_telas?: number | null
          refil?: string | null
          situacao?: string | null
          situacao_armadilha?: string | null
          sujidade?: string | null
          tipo: Database['public']['Enums']['tipo_ponto']
          tipo_isca?: string | null
          ultima_limpeza?: string | null
          ultima_troca_lampada?: string | null
        }
        Update: {
          area?: string
          atualizado_em?: string
          atualizado_por?: string | null
          btu?: number | null
          capacidade_litros?: number | null
          capturas?: NonNullable<Json>
          codigo_filtro?: string | null
          coletado?: boolean | null
          com_chuva?: boolean | null
          criado_em?: string
          criado_por?: string | null
          filtro_trocado?: boolean | null
          forma_iscagem?: string | null
          foto_antes?: boolean | null
          foto_etiqueta?: boolean | null
          fotos_limpeza?: boolean | null
          higiene?: string | null
          hora_coleta?: string | null
          id?: string
          incluido_na_execucao?: boolean
          lampadas_trocadas?: boolean | null
          limpeza_dreno?: string | null
          limpeza_gabinete?: string | null
          limpeza_serpentina?: string | null
          limpo?: boolean | null
          marca?: string | null
          material?: string | null
          medicao_poco?: Json | null
          modelo_armadilha?: string | null
          nao_realizado?: string | null
          nivel?: string | null
          numero?: number
          numero_serie?: string | null
          observacao?: string | null
          observacao_fixa?: string | null
          os_id?: string
          ponto_id?: string | null
          quantidade?: number | null
          quantidade_telas?: number | null
          refil?: string | null
          situacao?: string | null
          situacao_armadilha?: string | null
          sujidade?: string | null
          tipo?: Database['public']['Enums']['tipo_ponto']
          tipo_isca?: string | null
          ultima_limpeza?: string | null
          ultima_troca_lampada?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'os_pontos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_pontos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_pontos_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_pontos_ponto_id_fkey'
            columns: ['ponto_id']
            isOneToOne: false
            referencedRelation: 'pontos_controle'
            referencedColumns: ['id']
          },
        ]
      }
      os_produtos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          controle: string | null
          criado_em: string
          criado_por: string | null
          forma: string
          gramas: number | null
          id: string
          ml: number | null
          nome_comercial: string | null
          os_id: string
          principio_ativo: string
          produto_id: string | null
          unidades: number | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          controle?: string | null
          criado_em?: string
          criado_por?: string | null
          forma: string
          gramas?: number | null
          id?: string
          ml?: number | null
          nome_comercial?: string | null
          os_id: string
          principio_ativo: string
          produto_id?: string | null
          unidades?: number | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          controle?: string | null
          criado_em?: string
          criado_por?: string | null
          forma?: string
          gramas?: number | null
          id?: string
          ml?: number | null
          nome_comercial?: string | null
          os_id?: string
          principio_ativo?: string
          produto_id?: string | null
          unidades?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'os_produtos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_produtos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_produtos_os_id_fkey'
            columns: ['os_id']
            isOneToOne: false
            referencedRelation: 'ordens_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_produtos_produto_id_fkey'
            columns: ['produto_id']
            isOneToOne: false
            referencedRelation: 'produtos_certificado'
            referencedColumns: ['id']
          },
        ]
      }
      os_rota_modelos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          id: string
          modelo_id: string
          ordem: number
          rota_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          modelo_id: string
          ordem?: number
          rota_id: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          modelo_id?: string
          ordem?: number
          rota_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'os_rota_modelos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_rota_modelos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_rota_modelos_modelo_id_fkey'
            columns: ['modelo_id']
            isOneToOne: false
            referencedRelation: 'os_modelos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_rota_modelos_rota_id_fkey'
            columns: ['rota_id']
            isOneToOne: false
            referencedRelation: 'os_rotas'
            referencedColumns: ['id']
          },
        ]
      }
      os_rotas: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          id: string
          nome: string
          observacoes: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome: string
          observacoes?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'os_rotas_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'os_rotas_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      pedidos_avaliacao: {
        Row: {
          atendido_em: string | null
          atendido_por: string | null
          atualizado_em: string
          atualizado_por: string | null
          avaliacao_data: string | null
          avaliacao_id: string | null
          avaliacao_nome: string | null
          cliente_id: string
          contato_nome: string | null
          contato_telefone: string | null
          criado_em: string
          criado_por: string | null
          data_sugerida: string | null
          descricao: string
          endereco_id: string | null
          id: string
          modelos: string[]
          motivo_cancelamento: string | null
          solicitado_por: string
          status: string
          tipo_proposta: string | null
        }
        ComputedFields: never
        Insert: {
          atendido_em?: string | null
          atendido_por?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          avaliacao_data?: string | null
          avaliacao_id?: string | null
          avaliacao_nome?: string | null
          cliente_id: string
          contato_nome?: string | null
          contato_telefone?: string | null
          criado_em?: string
          criado_por?: string | null
          data_sugerida?: string | null
          descricao: string
          endereco_id?: string | null
          id?: string
          modelos: string[]
          motivo_cancelamento?: string | null
          solicitado_por?: string
          status?: string
          tipo_proposta?: string | null
        }
        Update: {
          atendido_em?: string | null
          atendido_por?: string | null
          atualizado_em?: string
          atualizado_por?: string | null
          avaliacao_data?: string | null
          avaliacao_id?: string | null
          avaliacao_nome?: string | null
          cliente_id?: string
          contato_nome?: string | null
          contato_telefone?: string | null
          criado_em?: string
          criado_por?: string | null
          data_sugerida?: string | null
          descricao?: string
          endereco_id?: string | null
          id?: string
          modelos?: string[]
          motivo_cancelamento?: string | null
          solicitado_por?: string
          status?: string
          tipo_proposta?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'pedidos_avaliacao_atendido_por_fkey'
            columns: ['atendido_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pedidos_avaliacao_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pedidos_avaliacao_avaliacao_id_fkey'
            columns: ['avaliacao_id']
            isOneToOne: false
            referencedRelation: 'avaliacoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pedidos_avaliacao_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pedidos_avaliacao_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pedidos_avaliacao_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pedidos_avaliacao_solicitado_por_fkey'
            columns: ['solicitado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      perfis: {
        Row: {
          adm_principal: boolean
          aguardando_aprovacao: boolean
          atende_whatsapp: boolean
          atestado: boolean
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          comissao_percentual: number | null
          criado_em: string
          email: string
          id: string
          link_cadastro_id: string | null
          nome: string
          papel: Database['public']['Enums']['papel']
          pode_atribuir_vendedor: boolean
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          adm_principal?: boolean
          aguardando_aprovacao?: boolean
          atende_whatsapp?: boolean
          atestado?: boolean
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          comissao_percentual?: number | null
          criado_em?: string
          email: string
          id: string
          link_cadastro_id?: string | null
          nome: string
          papel?: Database['public']['Enums']['papel']
          pode_atribuir_vendedor?: boolean
          telefone?: string | null
        }
        Update: {
          adm_principal?: boolean
          aguardando_aprovacao?: boolean
          atende_whatsapp?: boolean
          atestado?: boolean
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          comissao_percentual?: number | null
          criado_em?: string
          email?: string
          id?: string
          link_cadastro_id?: string | null
          nome?: string
          papel?: Database['public']['Enums']['papel']
          pode_atribuir_vendedor?: boolean
          telefone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'perfis_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'perfis_link_cadastro_id_fkey'
            columns: ['link_cadastro_id']
            isOneToOne: false
            referencedRelation: 'links_cadastro'
            referencedColumns: ['id']
          },
        ]
      }
      permissao_participantes: {
        Row: {
          assinada_em: string | null
          assinatura_caminho: string | null
          cpf: string | null
          funcao: string
          nome: string
          ordem: number
          perfil_id: string
          permissao_id: string
        }
        ComputedFields: never
        Insert: {
          assinada_em?: string | null
          assinatura_caminho?: string | null
          cpf?: string | null
          funcao?: string
          nome: string
          ordem?: number
          perfil_id: string
          permissao_id: string
        }
        Update: {
          assinada_em?: string | null
          assinatura_caminho?: string | null
          cpf?: string | null
          funcao?: string
          nome?: string
          ordem?: number
          perfil_id?: string
          permissao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'permissao_participantes_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'permissao_participantes_permissao_id_fkey'
            columns: ['permissao_id']
            isOneToOne: false
            referencedRelation: 'permissoes_trabalho'
            referencedColumns: ['id']
          },
        ]
      }
      permissoes_trabalho: {
        Row: {
          ano: number
          atualizado_em: string
          atualizado_por: string | null
          cancelada_em: string | null
          cliente_documento: string | null
          cliente_id: string
          cliente_nome: string
          concluida_em: string | null
          criado_em: string
          criado_por: string | null
          dados: NonNullable<Json>
          data: string
          data_termino: string | null
          descricao: string | null
          endereco_id: string | null
          endereco_texto: string | null
          hora_inicio: string | null
          hora_termino: string | null
          id: string
          local: string | null
          medicoes: NonNullable<Json>
          motivo_cancelamento: string | null
          numero: number
          observacoes: string | null
          status: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          ano: number
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cliente_documento?: string | null
          cliente_id: string
          cliente_nome: string
          concluida_em?: string | null
          criado_em?: string
          criado_por?: string | null
          dados?: NonNullable<Json>
          data: string
          data_termino?: string | null
          descricao?: string | null
          endereco_id?: string | null
          endereco_texto?: string | null
          hora_inicio?: string | null
          hora_termino?: string | null
          id?: string
          local?: string | null
          medicoes?: NonNullable<Json>
          motivo_cancelamento?: string | null
          numero: number
          observacoes?: string | null
          status?: string
          tipo: string
        }
        Update: {
          ano?: number
          atualizado_em?: string
          atualizado_por?: string | null
          cancelada_em?: string | null
          cliente_documento?: string | null
          cliente_id?: string
          cliente_nome?: string
          concluida_em?: string | null
          criado_em?: string
          criado_por?: string | null
          dados?: NonNullable<Json>
          data?: string
          data_termino?: string | null
          descricao?: string | null
          endereco_id?: string | null
          endereco_texto?: string | null
          hora_inicio?: string | null
          hora_termino?: string | null
          id?: string
          local?: string | null
          medicoes?: NonNullable<Json>
          motivo_cancelamento?: string | null
          numero?: number
          observacoes?: string | null
          status?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: 'permissoes_trabalho_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'permissoes_trabalho_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'permissoes_trabalho_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'permissoes_trabalho_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_ajustes: {
        Row: {
          data: string
          decidido_em: string | null
          decidido_por: string | null
          hora: string | null
          id: string
          marcacao_id: string | null
          motivo: string
          perfil_id: string
          resposta: string
          solicitado_em: string
          solicitado_por: string | null
          status: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          data: string
          decidido_em?: string | null
          decidido_por?: string | null
          hora?: string | null
          id?: string
          marcacao_id?: string | null
          motivo: string
          perfil_id: string
          resposta?: string
          solicitado_em?: string
          solicitado_por?: string | null
          status?: string
          tipo: string
        }
        Update: {
          data?: string
          decidido_em?: string | null
          decidido_por?: string | null
          hora?: string | null
          id?: string
          marcacao_id?: string | null
          motivo?: string
          perfil_id?: string
          resposta?: string
          solicitado_em?: string
          solicitado_por?: string | null
          status?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_ajustes_decidido_por_fkey'
            columns: ['decidido_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_ajustes_marcacao_id_fkey'
            columns: ['marcacao_id']
            isOneToOne: false
            referencedRelation: 'ponto_marcacoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_ajustes_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_ajustes_solicitado_por_fkey'
            columns: ['solicitado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_aparelhos: {
        Row: {
          criado_em: string
          criado_por: string | null
          nome: string
          perfil_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          nome?: string
          perfil_id: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          nome?: string
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_aparelhos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_aparelhos_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: true
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_conferencias: {
        Row: {
          conferido_em: string
          conferido_por: string | null
          data: string
          observacao: string
          perfil_id: string
        }
        ComputedFields: never
        Insert: {
          conferido_em?: string
          conferido_por?: string | null
          data: string
          observacao?: string
          perfil_id: string
        }
        Update: {
          conferido_em?: string
          conferido_por?: string | null
          data?: string
          observacao?: string
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_conferencias_conferido_por_fkey'
            columns: ['conferido_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_conferencias_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_extras_almoco: {
        Row: {
          criado_em: string
          criado_por: string | null
          data: string
          decidido_em: string | null
          decidido_por: string | null
          id: string
          minutos: number
          motivo: string
          perfil_id: string
          resposta: string
          status: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          data: string
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          minutos: number
          motivo: string
          perfil_id: string
          resposta?: string
          status?: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          data?: string
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          minutos?: number
          motivo?: string
          perfil_id?: string
          resposta?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_extras_almoco_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_extras_almoco_decidido_por_fkey'
            columns: ['decidido_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_extras_almoco_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_funcionarios: {
        Row: {
          admissao: string | null
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          cpf: string | null
          criado_em: string
          criado_por: string | null
          empregador_cnpj: string | null
          empregador_nome: string
          entrada: string
          intervalo_min: number
          jornada: NonNullable<Json>
          limite_extra_min: number
          perfil_id: string
          saida: string
          saida_intervalo: string
          tolerancia_min: number
          volta_intervalo: string
        }
        ComputedFields: never
        Insert: {
          admissao?: string | null
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cpf?: string | null
          criado_em?: string
          criado_por?: string | null
          empregador_cnpj?: string | null
          empregador_nome?: string
          entrada?: string
          intervalo_min?: number
          jornada?: NonNullable<Json>
          limite_extra_min?: number
          perfil_id: string
          saida?: string
          saida_intervalo?: string
          tolerancia_min?: number
          volta_intervalo?: string
        }
        Update: {
          admissao?: string | null
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cpf?: string | null
          criado_em?: string
          criado_por?: string | null
          empregador_cnpj?: string | null
          empregador_nome?: string
          entrada?: string
          intervalo_min?: number
          jornada?: NonNullable<Json>
          limite_extra_min?: number
          perfil_id?: string
          saida?: string
          saida_intervalo?: string
          tolerancia_min?: number
          volta_intervalo?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_funcionarios_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_funcionarios_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_funcionarios_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: true
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_liberacoes: {
        Row: {
          criado_em: string
          criado_por: string | null
          fim: string
          id: string
          inicio: string
          motivo: string
          perfil_id: string
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          criado_por?: string | null
          fim: string
          id?: string
          inicio: string
          motivo: string
          perfil_id: string
        }
        Update: {
          criado_em?: string
          criado_por?: string | null
          fim?: string
          id?: string
          inicio?: string
          motivo?: string
          perfil_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_liberacoes_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_liberacoes_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_locais: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          id: string
          ips: string[]
          latitude: number
          longitude: number
          nome: string
          raio_m: number
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          ips?: string[]
          latitude: number
          longitude: number
          nome: string
          raio_m?: number
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          id?: string
          ips?: string[]
          latitude?: number
          longitude?: number
          nome?: string
          raio_m?: number
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_locais_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_locais_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_marcacoes: {
        Row: {
          criado_em: string
          data: string
          distancia_m: number | null
          face_confere: boolean | null
          face_distancia: number | null
          hash: string
          hash_anterior: string
          id: string
          ip: string | null
          latitude: number | null
          liberado_por: string
          local_id: string | null
          longitude: number | null
          momento: string
          nsr: number
          origem: string
          perfil_id: string
          precisao_m: number | null
          registrado_por: string | null
          selfie_path: string | null
        }
        ComputedFields: never
        Insert: {
          criado_em?: string
          data: string
          distancia_m?: number | null
          face_confere?: boolean | null
          face_distancia?: number | null
          hash: string
          hash_anterior: string
          id?: string
          ip?: string | null
          latitude?: number | null
          liberado_por: string
          local_id?: string | null
          longitude?: number | null
          momento?: string
          nsr: number
          origem: string
          perfil_id: string
          precisao_m?: number | null
          registrado_por?: string | null
          selfie_path?: string | null
        }
        Update: {
          criado_em?: string
          data?: string
          distancia_m?: number | null
          face_confere?: boolean | null
          face_distancia?: number | null
          hash?: string
          hash_anterior?: string
          id?: string
          ip?: string | null
          latitude?: number | null
          liberado_por?: string
          local_id?: string | null
          longitude?: number | null
          momento?: string
          nsr?: number
          origem?: string
          perfil_id?: string
          precisao_m?: number | null
          registrado_por?: string | null
          selfie_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_marcacoes_local_id_fkey'
            columns: ['local_id']
            isOneToOne: false
            referencedRelation: 'ponto_locais'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_marcacoes_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_marcacoes_registrado_por_fkey'
            columns: ['registrado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      ponto_rostos: {
        Row: {
          cadastrado_em: string
          cadastrado_por: string | null
          descritor: number[]
          foto_path: string | null
          perfil_id: string
          termo_aceito_em: string
        }
        ComputedFields: never
        Insert: {
          cadastrado_em?: string
          cadastrado_por?: string | null
          descritor: number[]
          foto_path?: string | null
          perfil_id: string
          termo_aceito_em: string
        }
        Update: {
          cadastrado_em?: string
          cadastrado_por?: string | null
          descritor?: number[]
          foto_path?: string | null
          perfil_id?: string
          termo_aceito_em?: string
        }
        Relationships: [
          {
            foreignKeyName: 'ponto_rostos_cadastrado_por_fkey'
            columns: ['cadastrado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ponto_rostos_perfil_id_fkey'
            columns: ['perfil_id']
            isOneToOne: true
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      pontos_controle: {
        Row: {
          area: string
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          btu: number | null
          capacidade_litros: number | null
          codigo_filtro: string | null
          com_chuva: boolean | null
          criado_em: string
          criado_por: string | null
          forma_iscagem: string | null
          id: string
          limpeza_informada: string | null
          marca: string | null
          material: string | null
          modelo_armadilha: string | null
          modelo_id: string
          numero: number
          numero_serie: string | null
          observacao_fixa: string | null
          quantidade: number | null
          quantidade_telas: number | null
          situacao_fixa: string | null
          tipo: Database['public']['Enums']['tipo_ponto']
          tipo_isca: string | null
          ultima_troca_lampada: string | null
        }
        ComputedFields: never
        Insert: {
          area: string
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          btu?: number | null
          capacidade_litros?: number | null
          codigo_filtro?: string | null
          com_chuva?: boolean | null
          criado_em?: string
          criado_por?: string | null
          forma_iscagem?: string | null
          id?: string
          limpeza_informada?: string | null
          marca?: string | null
          material?: string | null
          modelo_armadilha?: string | null
          modelo_id: string
          numero: number
          numero_serie?: string | null
          observacao_fixa?: string | null
          quantidade?: number | null
          quantidade_telas?: number | null
          situacao_fixa?: string | null
          tipo: Database['public']['Enums']['tipo_ponto']
          tipo_isca?: string | null
          ultima_troca_lampada?: string | null
        }
        Update: {
          area?: string
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          btu?: number | null
          capacidade_litros?: number | null
          codigo_filtro?: string | null
          com_chuva?: boolean | null
          criado_em?: string
          criado_por?: string | null
          forma_iscagem?: string | null
          id?: string
          limpeza_informada?: string | null
          marca?: string | null
          material?: string | null
          modelo_armadilha?: string | null
          modelo_id?: string
          numero?: number
          numero_serie?: string | null
          observacao_fixa?: string | null
          quantidade?: number | null
          quantidade_telas?: number | null
          situacao_fixa?: string | null
          tipo?: Database['public']['Enums']['tipo_ponto']
          tipo_isca?: string | null
          ultima_troca_lampada?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'pontos_controle_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pontos_controle_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'pontos_controle_modelo_id_fkey'
            columns: ['modelo_id']
            isOneToOne: false
            referencedRelation: 'os_modelos'
            referencedColumns: ['id']
          },
        ]
      }
      preferencias_notificacao: {
        Row: {
          apenas_minhas: boolean
          ativo: boolean
          atualizado_em: string
          mostrar_previa: boolean
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          apenas_minhas?: boolean
          ativo?: boolean
          atualizado_em?: string
          mostrar_previa?: boolean
          usuario_id?: string
        }
        Update: {
          apenas_minhas?: boolean
          ativo?: boolean
          atualizado_em?: string
          mostrar_previa?: boolean
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'preferencias_notificacao_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: true
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      produtos_certificado: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          estoque_controla: boolean
          estoque_minimo: number | null
          estoque_unidade: string
          fabricacao: string | null
          id: string
          lote: string | null
          nome_comercial: string | null
          principio_ativo: string
          quantidade_padrao: string | null
          registro: string | null
          uso: string
          validade: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          estoque_controla?: boolean
          estoque_minimo?: number | null
          estoque_unidade?: string
          fabricacao?: string | null
          id?: string
          lote?: string | null
          nome_comercial?: string | null
          principio_ativo: string
          quantidade_padrao?: string | null
          registro?: string | null
          uso?: string
          validade?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          estoque_controla?: boolean
          estoque_minimo?: number | null
          estoque_unidade?: string
          fabricacao?: string | null
          id?: string
          lote?: string | null
          nome_comercial?: string | null
          principio_ativo?: string
          quantidade_padrao?: string | null
          registro?: string | null
          uso?: string
          validade?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'produtos_certificado_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'produtos_certificado_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      proposta_etapas: {
        Row: {
          data: string
          etapa: number
          hora: string | null
          proposta_id: string
        }
        ComputedFields: never
        Insert: {
          data: string
          etapa: number
          hora?: string | null
          proposta_id: string
        }
        Update: {
          data?: string
          etapa?: number
          hora?: string | null
          proposta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'proposta_etapas_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposta_etapas_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
        ]
      }
      proposta_financeiro: {
        Row: {
          data_servico: string | null
          enviada_em: string
          enviada_por: string | null
          faturada_em: string | null
          lancamento_id: string | null
          observacoes: string | null
          proposta_id: string
          situacao: string
          taxa_descricao: string | null
          taxa_tipo: string | null
          taxa_valor: number | null
          valor_faturado: number | null
        }
        ComputedFields: never
        Insert: {
          data_servico?: string | null
          enviada_em?: string
          enviada_por?: string | null
          faturada_em?: string | null
          lancamento_id?: string | null
          observacoes?: string | null
          proposta_id: string
          situacao: string
          taxa_descricao?: string | null
          taxa_tipo?: string | null
          taxa_valor?: number | null
          valor_faturado?: number | null
        }
        Update: {
          data_servico?: string | null
          enviada_em?: string
          enviada_por?: string | null
          faturada_em?: string | null
          lancamento_id?: string | null
          observacoes?: string | null
          proposta_id?: string
          situacao?: string
          taxa_descricao?: string | null
          taxa_tipo?: string | null
          taxa_valor?: number | null
          valor_faturado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'proposta_financeiro_enviada_por_fkey'
            columns: ['enviada_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposta_financeiro_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposta_financeiro_lancamento_id_fkey'
            columns: ['lancamento_id']
            isOneToOne: false
            referencedRelation: 'v_lancamentos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposta_financeiro_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: true
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposta_financeiro_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: true
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
        ]
      }
      proposta_itens: {
        Row: {
          cobranca: string
          descricao: string
          escopo: string | null
          frequencia: string | null
          id: string
          metodologia: string | null
          modelo: string | null
          ordem: number
          periodicidade_meses: number | null
          proposta_id: string
          quantidade: number
          recursos: string | null
          taxas_adicionais: NonNullable<Json>
          texto_contrato: string | null
          tipo_servico_id: string | null
          titulo: string | null
          valor_unitario: number
        }
        ComputedFields: never
        Insert: {
          cobranca?: string
          descricao: string
          escopo?: string | null
          frequencia?: string | null
          id?: string
          metodologia?: string | null
          modelo?: string | null
          ordem?: number
          periodicidade_meses?: number | null
          proposta_id: string
          quantidade?: number
          recursos?: string | null
          taxas_adicionais?: NonNullable<Json>
          texto_contrato?: string | null
          tipo_servico_id?: string | null
          titulo?: string | null
          valor_unitario: number
        }
        Update: {
          cobranca?: string
          descricao?: string
          escopo?: string | null
          frequencia?: string | null
          id?: string
          metodologia?: string | null
          modelo?: string | null
          ordem?: number
          periodicidade_meses?: number | null
          proposta_id?: string
          quantidade?: number
          recursos?: string | null
          taxas_adicionais?: NonNullable<Json>
          texto_contrato?: string | null
          tipo_servico_id?: string | null
          titulo?: string | null
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: 'proposta_itens_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposta_itens_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'proposta_itens_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
        ]
      }
      propostas: {
        Row: {
          acrescimo_fora_horario: number | null
          aguardando_pedido_compra: boolean
          atualizado_em: string
          atualizado_por: string | null
          cartao_juros: boolean | null
          cartao_parcelas: number | null
          cliente_id: string
          condicao_pagamento: string | null
          contato_email: string | null
          contato_nome: string | null
          contato_telefone: string | null
          contrato_modelo: string | null
          contrato_parcelas: number | null
          contrato_valor_anual: number | null
          criado_em: string
          criado_por: string | null
          custos_detalhados: boolean
          data_envio: string
          data_resposta: string | null
          endereco_id: string | null
          execucao_data: string | null
          execucao_hora: string | null
          id: string
          introducao: string | null
          motivo_recusa: string | null
          numero: string
          observacao_destaque: string | null
          observacoes: string | null
          pagamento_fixo: boolean
          pedido_compra: string | null
          prazo_pagamento_dias: number | null
          prazos_pagamento: number[] | null
          status: Database['public']['Enums']['status_proposta']
          tem_pedido_compra: boolean | null
          texto_atendimento: string | null
          tipo: string
          validade: string | null
          valor_total: number
          vendedor_id: string
        }
        ComputedFields: never
        Insert: {
          acrescimo_fora_horario?: number | null
          aguardando_pedido_compra?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cartao_juros?: boolean | null
          cartao_parcelas?: number | null
          cliente_id: string
          condicao_pagamento?: string | null
          contato_email?: string | null
          contato_nome?: string | null
          contato_telefone?: string | null
          contrato_modelo?: string | null
          contrato_parcelas?: number | null
          contrato_valor_anual?: number | null
          criado_em?: string
          criado_por?: string | null
          custos_detalhados?: boolean
          data_envio?: string
          data_resposta?: string | null
          endereco_id?: string | null
          execucao_data?: string | null
          execucao_hora?: string | null
          id?: string
          introducao?: string | null
          motivo_recusa?: string | null
          numero?: string
          observacao_destaque?: string | null
          observacoes?: string | null
          pagamento_fixo?: boolean
          pedido_compra?: string | null
          prazo_pagamento_dias?: number | null
          prazos_pagamento?: number[] | null
          status?: Database['public']['Enums']['status_proposta']
          tem_pedido_compra?: boolean | null
          texto_atendimento?: string | null
          tipo?: string
          validade?: string | null
          valor_total?: number
          vendedor_id?: string
        }
        Update: {
          acrescimo_fora_horario?: number | null
          aguardando_pedido_compra?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cartao_juros?: boolean | null
          cartao_parcelas?: number | null
          cliente_id?: string
          condicao_pagamento?: string | null
          contato_email?: string | null
          contato_nome?: string | null
          contato_telefone?: string | null
          contrato_modelo?: string | null
          contrato_parcelas?: number | null
          contrato_valor_anual?: number | null
          criado_em?: string
          criado_por?: string | null
          custos_detalhados?: boolean
          data_envio?: string
          data_resposta?: string | null
          endereco_id?: string | null
          execucao_data?: string | null
          execucao_hora?: string | null
          id?: string
          introducao?: string | null
          motivo_recusa?: string | null
          numero?: string
          observacao_destaque?: string | null
          observacoes?: string | null
          pagamento_fixo?: boolean
          pedido_compra?: string | null
          prazo_pagamento_dias?: number | null
          prazos_pagamento?: number[] | null
          status?: Database['public']['Enums']['status_proposta']
          tem_pedido_compra?: boolean | null
          texto_atendimento?: string | null
          tipo?: string
          validade?: string | null
          valor_total?: number
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'propostas_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_vendedor_id_fkey'
            columns: ['vendedor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      push_enviados: {
        Row: {
          enviado_em: string
          inscricao_id: string
          mensagem_id: string
        }
        ComputedFields: never
        Insert: {
          enviado_em?: string
          inscricao_id: string
          mensagem_id: string
        }
        Update: {
          enviado_em?: string
          inscricao_id?: string
          mensagem_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'push_enviados_inscricao_id_fkey'
            columns: ['inscricao_id']
            isOneToOne: false
            referencedRelation: 'push_inscricoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'push_enviados_mensagem_id_fkey'
            columns: ['mensagem_id']
            isOneToOne: false
            referencedRelation: 'wa_mensagens'
            referencedColumns: ['id']
          },
        ]
      }
      push_inscricoes: {
        Row: {
          auth: string
          criado_em: string
          dispositivo: string | null
          endpoint: string
          id: string
          p256dh: string
          ultimo_acesso_em: string
          ultimo_envio_em: string | null
          ultimo_erro: string | null
          usuario_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          criado_em?: string
          dispositivo?: string | null
          endpoint: string
          id?: string
          p256dh: string
          ultimo_acesso_em?: string
          ultimo_envio_em?: string | null
          ultimo_erro?: string | null
          usuario_id?: string
        }
        Update: {
          auth?: string
          criado_em?: string
          dispositivo?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          ultimo_acesso_em?: string
          ultimo_envio_em?: string | null
          ultimo_erro?: string | null
          usuario_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'push_inscricoes_usuario_id_fkey'
            columns: ['usuario_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      recibos: {
        Row: {
          assinatura_digital: boolean
          atualizado_em: string
          atualizado_por: string | null
          cancelado: boolean
          cliente_id: string | null
          criado_em: string
          criado_por: string | null
          data: string
          descricao: string
          forma_pagamento: string | null
          id: string
          numero: number
          observacoes: string | null
          pagador_documento: string | null
          pagador_nome: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          assinatura_digital?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cancelado?: boolean
          cliente_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao: string
          forma_pagamento?: string | null
          id?: string
          numero?: never
          observacoes?: string | null
          pagador_documento?: string | null
          pagador_nome: string
          valor: number
        }
        Update: {
          assinatura_digital?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cancelado?: boolean
          cliente_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data?: string
          descricao?: string
          forma_pagamento?: string | null
          id?: string
          numero?: never
          observacoes?: string | null
          pagador_documento?: string | null
          pagador_nome?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: 'recibos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'recibos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'recibos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      relatorios_emitidos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cliente_id: string | null
          cliente_nome: string
          criado_em: string
          criado_por: string | null
          dados: NonNullable<Json>
          id: string
          mes: string
          os_ids: string[]
          periodo_ate: string | null
          periodo_de: string | null
          titulo: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          criado_em?: string
          criado_por?: string | null
          dados: NonNullable<Json>
          id?: string
          mes: string
          os_ids?: string[]
          periodo_ate?: string | null
          periodo_de?: string | null
          titulo?: string
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string | null
          cliente_nome?: string
          criado_em?: string
          criado_por?: string | null
          dados?: NonNullable<Json>
          id?: string
          mes?: string
          os_ids?: string[]
          periodo_ate?: string | null
          periodo_de?: string | null
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: 'relatorios_emitidos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'relatorios_emitidos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'relatorios_emitidos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      retencoes_contrato: {
        Row: {
          aliquota_csll: number
          aliquota_inss: number
          aliquota_irrf: number
          aliquota_iss: number | null
          atualizado_em: string
          atualizado_por: string | null
          contrato_id: string
          criado_em: string
          criado_por: string | null
          desde: string
          iss_retido: boolean
          observacao: string
        }
        ComputedFields: never
        Insert: {
          aliquota_csll?: number
          aliquota_inss?: number
          aliquota_irrf?: number
          aliquota_iss?: number | null
          atualizado_em?: string
          atualizado_por?: string | null
          contrato_id: string
          criado_em?: string
          criado_por?: string | null
          desde: string
          iss_retido?: boolean
          observacao?: string
        }
        Update: {
          aliquota_csll?: number
          aliquota_inss?: number
          aliquota_irrf?: number
          aliquota_iss?: number | null
          atualizado_em?: string
          atualizado_por?: string | null
          contrato_id?: string
          criado_em?: string
          criado_por?: string | null
          desde?: string
          iss_retido?: boolean
          observacao?: string
        }
        Relationships: [
          {
            foreignKeyName: 'retencoes_contrato_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'retencoes_contrato_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: true
            referencedRelation: 'contratos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'retencoes_contrato_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      servicos: {
        Row: {
          atualizado_em: string
          atualizado_por: string | null
          cliente_id: string
          criado_em: string
          criado_por: string | null
          data_execucao: string
          endereco_id: string | null
          id: string
          numero_certificado: string | null
          observacoes: string | null
          periodicidade_meses: number | null
          proposta_id: string | null
          status: Database['public']['Enums']['status_servico']
          tecnicos: string | null
          tipo_servico_id: string
          valor: number | null
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id: string
          criado_em?: string
          criado_por?: string | null
          data_execucao: string
          endereco_id?: string | null
          id?: string
          numero_certificado?: string | null
          observacoes?: string | null
          periodicidade_meses?: number | null
          proposta_id?: string | null
          status?: Database['public']['Enums']['status_servico']
          tecnicos?: string | null
          tipo_servico_id: string
          valor?: number | null
          vendedor_id?: string | null
        }
        Update: {
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string
          criado_em?: string
          criado_por?: string | null
          data_execucao?: string
          endereco_id?: string | null
          id?: string
          numero_certificado?: string | null
          observacoes?: string | null
          periodicidade_meses?: number | null
          proposta_id?: string | null
          status?: Database['public']['Enums']['status_servico']
          tecnicos?: string | null
          tipo_servico_id?: string
          valor?: number | null
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'servicos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicos_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicos_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicos_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'servicos_vendedor_id_fkey'
            columns: ['vendedor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      tipos_servico: {
        Row: {
          antecedencia_aviso_dias_padrao: number
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          formulario_os: Database['public']['Enums']['formulario_os']
          fotos_antes_depois: boolean
          id: string
          nome: string
          periodicidade_meses_padrao: number | null
          registra_residuo: boolean
          tipo_vencimento: Database['public']['Enums']['tipo_vencimento'] | null
        }
        ComputedFields: never
        Insert: {
          antecedencia_aviso_dias_padrao?: number
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          formulario_os?: Database['public']['Enums']['formulario_os']
          fotos_antes_depois?: boolean
          id?: string
          nome: string
          periodicidade_meses_padrao?: number | null
          registra_residuo?: boolean
          tipo_vencimento?: Database['public']['Enums']['tipo_vencimento'] | null
        }
        Update: {
          antecedencia_aviso_dias_padrao?: number
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          formulario_os?: Database['public']['Enums']['formulario_os']
          fotos_antes_depois?: boolean
          id?: string
          nome?: string
          periodicidade_meses_padrao?: number | null
          registra_residuo?: boolean
          tipo_vencimento?: Database['public']['Enums']['tipo_vencimento'] | null
        }
        Relationships: [
          {
            foreignKeyName: 'tipos_servico_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tipos_servico_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      transferencias_cliente: {
        Row: {
          cliente_id: string
          em: string
          feito_por: string | null
          id: string
          motivo: string | null
          vendedor_anterior_id: string | null
          vendedor_novo_id: string | null
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          em?: string
          feito_por?: string | null
          id?: string
          motivo?: string | null
          vendedor_anterior_id?: string | null
          vendedor_novo_id?: string | null
        }
        Update: {
          cliente_id?: string
          em?: string
          feito_por?: string | null
          id?: string
          motivo?: string | null
          vendedor_anterior_id?: string | null
          vendedor_novo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'transferencias_cliente_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transferencias_cliente_feito_por_fkey'
            columns: ['feito_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transferencias_cliente_vendedor_anterior_id_fkey'
            columns: ['vendedor_anterior_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'transferencias_cliente_vendedor_novo_id_fkey'
            columns: ['vendedor_novo_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      veiculos: {
        Row: {
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          criado_em: string
          criado_por: string | null
          descricao: string
          id: string
          placa: string
          sigla: string | null
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          descricao: string
          id?: string
          placa: string
          sigla?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          criado_em?: string
          criado_por?: string | null
          descricao?: string
          id?: string
          placa?: string
          sigla?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'veiculos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'veiculos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      vencimentos_servico: {
        Row: {
          antecedencia_aviso_dias: number
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          cliente_id: string
          criado_em: string
          criado_por: string | null
          data_ultimo_servico: string | null
          endereco_id: string | null
          id: string
          inativado_em: string | null
          inativado_por: string | null
          motivo_inativo: string | null
          periodicidade_meses: number
          proposta_id: string | null
          proxima_data: string | null
          tipo_servico_id: string
          ultimo_servico_id: string | null
        }
        ComputedFields: never
        Insert: {
          antecedencia_aviso_dias?: number
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id: string
          criado_em?: string
          criado_por?: string | null
          data_ultimo_servico?: string | null
          endereco_id?: string | null
          id?: string
          inativado_em?: string | null
          inativado_por?: string | null
          motivo_inativo?: string | null
          periodicidade_meses: number
          proposta_id?: string | null
          proxima_data?: never
          tipo_servico_id: string
          ultimo_servico_id?: string | null
        }
        Update: {
          antecedencia_aviso_dias?: number
          ativo?: boolean
          atualizado_em?: string
          atualizado_por?: string | null
          cliente_id?: string
          criado_em?: string
          criado_por?: string | null
          data_ultimo_servico?: string | null
          endereco_id?: string | null
          id?: string
          inativado_em?: string | null
          inativado_por?: string | null
          motivo_inativo?: string | null
          periodicidade_meses?: number
          proposta_id?: string | null
          proxima_data?: never
          tipo_servico_id?: string
          ultimo_servico_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'vencimentos_servico_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_inativado_por_fkey'
            columns: ['inativado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_proposta_id_fkey'
            columns: ['proposta_id']
            isOneToOne: false
            referencedRelation: 'v_propostas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_ultimo_servico_id_fkey'
            columns: ['ultimo_servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
        ]
      }
      wa_contatos: {
        Row: {
          atualizado_em: string
          cliente_id: string | null
          criado_em: string
          id: string
          nome_perfil: string | null
          wa_id: string
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          cliente_id?: string | null
          criado_em?: string
          id?: string
          nome_perfil?: string | null
          wa_id: string
        }
        Update: {
          atualizado_em?: string
          cliente_id?: string | null
          criado_em?: string
          id?: string
          nome_perfil?: string | null
          wa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wa_contatos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
        ]
      }
      wa_conversa_etiquetas: {
        Row: {
          conversa_id: string
          etiqueta_id: string
        }
        ComputedFields: never
        Insert: {
          conversa_id: string
          etiqueta_id: string
        }
        Update: {
          conversa_id?: string
          etiqueta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wa_conversa_etiquetas_conversa_id_fkey'
            columns: ['conversa_id']
            isOneToOne: false
            referencedRelation: 'wa_conversas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_conversa_etiquetas_etiqueta_id_fkey'
            columns: ['etiqueta_id']
            isOneToOne: false
            referencedRelation: 'wa_etiquetas'
            referencedColumns: ['id']
          },
        ]
      }
      wa_conversas: {
        Row: {
          contato_id: string
          criado_em: string
          finalizada_em: string | null
          id: string
          nao_lidas: number
          numero_id: string
          responsavel_id: string | null
          setor: Database['public']['Enums']['setor_atendimento'] | null
          status: Database['public']['Enums']['status_conversa']
          ultima_entrada_em: string | null
          ultima_mensagem_em: string | null
          ultima_mensagem_previa: string | null
          ultimo_responsavel_id: string | null
        }
        ComputedFields: never
        Insert: {
          contato_id: string
          criado_em?: string
          finalizada_em?: string | null
          id?: string
          nao_lidas?: number
          numero_id: string
          responsavel_id?: string | null
          setor?: Database['public']['Enums']['setor_atendimento'] | null
          status?: Database['public']['Enums']['status_conversa']
          ultima_entrada_em?: string | null
          ultima_mensagem_em?: string | null
          ultima_mensagem_previa?: string | null
          ultimo_responsavel_id?: string | null
        }
        Update: {
          contato_id?: string
          criado_em?: string
          finalizada_em?: string | null
          id?: string
          nao_lidas?: number
          numero_id?: string
          responsavel_id?: string | null
          setor?: Database['public']['Enums']['setor_atendimento'] | null
          status?: Database['public']['Enums']['status_conversa']
          ultima_entrada_em?: string | null
          ultima_mensagem_em?: string | null
          ultima_mensagem_previa?: string | null
          ultimo_responsavel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'wa_conversas_contato_id_fkey'
            columns: ['contato_id']
            isOneToOne: false
            referencedRelation: 'wa_contatos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_conversas_numero_id_fkey'
            columns: ['numero_id']
            isOneToOne: false
            referencedRelation: 'wa_numeros'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_conversas_responsavel_id_fkey'
            columns: ['responsavel_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_conversas_ultimo_responsavel_id_fkey'
            columns: ['ultimo_responsavel_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      wa_etiquetas: {
        Row: {
          cor: string
          criado_em: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          cor?: string
          criado_em?: string
          id?: string
          nome: string
        }
        Update: {
          cor?: string
          criado_em?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      wa_eventos: {
        Row: {
          corpo: NonNullable<Json>
          erro: string | null
          hash: string
          id: string
          processado_em: string | null
          recebido_em: string
          tentativas: number
        }
        ComputedFields: never
        Insert: {
          corpo: NonNullable<Json>
          erro?: string | null
          hash: string
          id?: string
          processado_em?: string | null
          recebido_em?: string
          tentativas?: number
        }
        Update: {
          corpo?: NonNullable<Json>
          erro?: string | null
          hash?: string
          id?: string
          processado_em?: string | null
          recebido_em?: string
          tentativas?: number
        }
        Relationships: []
      }
      wa_mensagens: {
        Row: {
          conversa_id: string
          criado_em: string
          direcao: string
          enviada_em: string
          enviada_por: string | null
          erro: string | null
          id: string
          midia_caminho: string | null
          midia_id: string | null
          midia_mime: string | null
          midia_nome: string | null
          midia_tamanho: number | null
          responde_wamid: string | null
          status: Database['public']['Enums']['status_mensagem']
          status_em: string | null
          texto: string | null
          tipo: string
          wamid: string | null
        }
        ComputedFields: never
        Insert: {
          conversa_id: string
          criado_em?: string
          direcao: string
          enviada_em?: string
          enviada_por?: string | null
          erro?: string | null
          id?: string
          midia_caminho?: string | null
          midia_id?: string | null
          midia_mime?: string | null
          midia_nome?: string | null
          midia_tamanho?: number | null
          responde_wamid?: string | null
          status: Database['public']['Enums']['status_mensagem']
          status_em?: string | null
          texto?: string | null
          tipo: string
          wamid?: string | null
        }
        Update: {
          conversa_id?: string
          criado_em?: string
          direcao?: string
          enviada_em?: string
          enviada_por?: string | null
          erro?: string | null
          id?: string
          midia_caminho?: string | null
          midia_id?: string | null
          midia_mime?: string | null
          midia_nome?: string | null
          midia_tamanho?: number | null
          responde_wamid?: string | null
          status?: Database['public']['Enums']['status_mensagem']
          status_em?: string | null
          texto?: string | null
          tipo?: string
          wamid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'wa_mensagens_conversa_id_fkey'
            columns: ['conversa_id']
            isOneToOne: false
            referencedRelation: 'wa_conversas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_mensagens_enviada_por_fkey'
            columns: ['enviada_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      wa_notas: {
        Row: {
          autor_id: string
          conversa_id: string
          criado_em: string
          id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string
          conversa_id: string
          criado_em?: string
          id?: string
          texto: string
        }
        Update: {
          autor_id?: string
          conversa_id?: string
          criado_em?: string
          id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wa_notas_autor_id_fkey'
            columns: ['autor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_notas_conversa_id_fkey'
            columns: ['conversa_id']
            isOneToOne: false
            referencedRelation: 'wa_conversas'
            referencedColumns: ['id']
          },
        ]
      }
      wa_numeros: {
        Row: {
          ativo: boolean
          criado_em: string
          id: string
          nome: string
          numero_exibicao: string
          phone_number_id: string
          waba_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: string
          nome: string
          numero_exibicao: string
          phone_number_id: string
          waba_id: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: string
          nome?: string
          numero_exibicao?: string
          phone_number_id?: string
          waba_id?: string
        }
        Relationships: []
      }
      wa_transferencias: {
        Row: {
          conversa_id: string
          em: string
          feita_por: string | null
          id: string
          motivo: string | null
          responsavel_anterior: string | null
          responsavel_novo: string | null
          setor: Database['public']['Enums']['setor_atendimento'] | null
        }
        ComputedFields: never
        Insert: {
          conversa_id: string
          em?: string
          feita_por?: string | null
          id?: string
          motivo?: string | null
          responsavel_anterior?: string | null
          responsavel_novo?: string | null
          setor?: Database['public']['Enums']['setor_atendimento'] | null
        }
        Update: {
          conversa_id?: string
          em?: string
          feita_por?: string | null
          id?: string
          motivo?: string | null
          responsavel_anterior?: string | null
          responsavel_novo?: string | null
          setor?: Database['public']['Enums']['setor_atendimento'] | null
        }
        Relationships: [
          {
            foreignKeyName: 'wa_transferencias_conversa_id_fkey'
            columns: ['conversa_id']
            isOneToOne: false
            referencedRelation: 'wa_conversas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_transferencias_feita_por_fkey'
            columns: ['feita_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_transferencias_responsavel_anterior_fkey'
            columns: ['responsavel_anterior']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'wa_transferencias_responsavel_novo_fkey'
            columns: ['responsavel_novo']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      v_lancamentos: {
        Row: {
          antecipacao_id: string | null
          atrasado: boolean | null
          atualizado_em: string | null
          atualizado_por: string | null
          cartao_credito_id: string | null
          categoria_id: string | null
          cliente_id: string | null
          competencia: string | null
          confirmado_em: string | null
          confirmado_por: string | null
          conta_bancaria_id: string | null
          contrato_id: string | null
          criado_em: string | null
          criado_por: string | null
          data_compra: string | null
          data_pagamento: string | null
          descricao: string | null
          forma_pagamento: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id: string | null
          grupo_parcelamento_id: string | null
          id: string | null
          numero_nota_fiscal: string | null
          observacoes: string | null
          parcela_numero: number | null
          parcela_total: number | null
          recorrente_id: string | null
          servico_id: string | null
          situacao: string | null
          status: Database['public']['Enums']['status_lancamento'] | null
          tipo: Database['public']['Enums']['tipo_lancamento'] | null
          valor: number | null
          valor_pago: number | null
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          antecipacao_id?: string | null
          atrasado?: never
          atualizado_em?: string | null
          atualizado_por?: string | null
          cartao_credito_id?: string | null
          categoria_id?: string | null
          cliente_id?: string | null
          competencia?: string | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          conta_bancaria_id?: string | null
          contrato_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          data_compra?: string | null
          data_pagamento?: string | null
          descricao?: string | null
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id?: string | null
          grupo_parcelamento_id?: string | null
          id?: string | null
          numero_nota_fiscal?: string | null
          observacoes?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          recorrente_id?: string | null
          servico_id?: string | null
          situacao?: never
          status?: Database['public']['Enums']['status_lancamento'] | null
          tipo?: Database['public']['Enums']['tipo_lancamento'] | null
          valor?: number | null
          valor_pago?: number | null
          vencimento?: string | null
        }
        Update: {
          antecipacao_id?: string | null
          atrasado?: never
          atualizado_em?: string | null
          atualizado_por?: string | null
          cartao_credito_id?: string | null
          categoria_id?: string | null
          cliente_id?: string | null
          competencia?: string | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          conta_bancaria_id?: string | null
          contrato_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          data_compra?: string | null
          data_pagamento?: string | null
          descricao?: string | null
          forma_pagamento?: Database['public']['Enums']['forma_pagamento'] | null
          fornecedor_id?: string | null
          grupo_parcelamento_id?: string | null
          id?: string | null
          numero_nota_fiscal?: string | null
          observacoes?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          recorrente_id?: string | null
          servico_id?: string | null
          situacao?: never
          status?: Database['public']['Enums']['status_lancamento'] | null
          tipo?: Database['public']['Enums']['tipo_lancamento'] | null
          valor?: number | null
          valor_pago?: number | null
          vencimento?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'lancamentos_antecipacao_id_fkey'
            columns: ['antecipacao_id']
            isOneToOne: false
            referencedRelation: 'antecipacoes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_cartao_credito_id_fkey'
            columns: ['cartao_credito_id']
            isOneToOne: false
            referencedRelation: 'cartoes_credito'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_categoria_id_fkey'
            columns: ['categoria_id']
            isOneToOne: false
            referencedRelation: 'categorias_financeiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_confirmado_por_fkey'
            columns: ['confirmado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'contas_bancarias'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_conta_bancaria_id_fkey'
            columns: ['conta_bancaria_id']
            isOneToOne: false
            referencedRelation: 'v_saldos_contas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_contrato_id_fkey'
            columns: ['contrato_id']
            isOneToOne: false
            referencedRelation: 'contratos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_fornecedor_id_fkey'
            columns: ['fornecedor_id']
            isOneToOne: false
            referencedRelation: 'fornecedores'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_recorrente_id_fkey'
            columns: ['recorrente_id']
            isOneToOne: false
            referencedRelation: 'lancamentos_recorrentes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'lancamentos_servico_id_fkey'
            columns: ['servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
        ]
      }
      v_movimentos: {
        Row: {
          conta_bancaria_id: string | null
          data_pagamento: string | null
          id: string | null
          origem: string | null
          valor_com_sinal: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_propostas: {
        Row: {
          acrescimo_fora_horario: number | null
          aguardando_pedido_compra: boolean | null
          atualizado_em: string | null
          atualizado_por: string | null
          cartao_juros: boolean | null
          cartao_parcelas: number | null
          cliente_id: string | null
          condicao_pagamento: string | null
          contato_email: string | null
          contato_nome: string | null
          contato_telefone: string | null
          contrato_modelo: string | null
          contrato_parcelas: number | null
          contrato_valor_anual: number | null
          criado_em: string | null
          criado_por: string | null
          custos_detalhados: boolean | null
          data_envio: string | null
          data_resposta: string | null
          dias_sem_resposta: number | null
          endereco_id: string | null
          execucao_data: string | null
          execucao_hora: string | null
          id: string | null
          introducao: string | null
          motivo_recusa: string | null
          numero: string | null
          observacao_destaque: string | null
          observacoes: string | null
          pagamento_fixo: boolean | null
          pedido_compra: string | null
          prazo_pagamento_dias: number | null
          prazos_pagamento: number[] | null
          situacao: string | null
          status: Database['public']['Enums']['status_proposta'] | null
          tem_pedido_compra: boolean | null
          texto_atendimento: string | null
          tipo: string | null
          validade: string | null
          valor_total: number | null
          vendedor_id: string | null
        }
        ComputedFields: never
        Insert: {
          acrescimo_fora_horario?: number | null
          aguardando_pedido_compra?: boolean | null
          atualizado_em?: string | null
          atualizado_por?: string | null
          cartao_juros?: boolean | null
          cartao_parcelas?: number | null
          cliente_id?: string | null
          condicao_pagamento?: string | null
          contato_email?: string | null
          contato_nome?: string | null
          contato_telefone?: string | null
          contrato_modelo?: string | null
          contrato_parcelas?: number | null
          contrato_valor_anual?: number | null
          criado_em?: string | null
          criado_por?: string | null
          custos_detalhados?: boolean | null
          data_envio?: string | null
          data_resposta?: string | null
          dias_sem_resposta?: never
          endereco_id?: string | null
          execucao_data?: string | null
          execucao_hora?: string | null
          id?: string | null
          introducao?: string | null
          motivo_recusa?: string | null
          numero?: string | null
          observacao_destaque?: string | null
          observacoes?: string | null
          pagamento_fixo?: boolean | null
          pedido_compra?: string | null
          prazo_pagamento_dias?: number | null
          prazos_pagamento?: number[] | null
          situacao?: never
          status?: Database['public']['Enums']['status_proposta'] | null
          tem_pedido_compra?: boolean | null
          texto_atendimento?: string | null
          tipo?: string | null
          validade?: string | null
          valor_total?: number | null
          vendedor_id?: string | null
        }
        Update: {
          acrescimo_fora_horario?: number | null
          aguardando_pedido_compra?: boolean | null
          atualizado_em?: string | null
          atualizado_por?: string | null
          cartao_juros?: boolean | null
          cartao_parcelas?: number | null
          cliente_id?: string | null
          condicao_pagamento?: string | null
          contato_email?: string | null
          contato_nome?: string | null
          contato_telefone?: string | null
          contrato_modelo?: string | null
          contrato_parcelas?: number | null
          contrato_valor_anual?: number | null
          criado_em?: string | null
          criado_por?: string | null
          custos_detalhados?: boolean | null
          data_envio?: string | null
          data_resposta?: string | null
          dias_sem_resposta?: never
          endereco_id?: string | null
          execucao_data?: string | null
          execucao_hora?: string | null
          id?: string | null
          introducao?: string | null
          motivo_recusa?: string | null
          numero?: string | null
          observacao_destaque?: string | null
          observacoes?: string | null
          pagamento_fixo?: boolean | null
          pedido_compra?: string | null
          prazo_pagamento_dias?: number | null
          prazos_pagamento?: number[] | null
          situacao?: never
          status?: Database['public']['Enums']['status_proposta'] | null
          tem_pedido_compra?: boolean | null
          texto_atendimento?: string | null
          tipo?: string | null
          validade?: string | null
          valor_total?: number | null
          vendedor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'propostas_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'propostas_vendedor_id_fkey'
            columns: ['vendedor_id']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      v_saldos_contas: {
        Row: {
          ativo: boolean | null
          atualizado_em: string | null
          atualizado_por: string | null
          banco: string | null
          criado_em: string | null
          criado_por: string | null
          data_saldo_inicial: string | null
          id: string | null
          nome: string | null
          saldo_atual: number | null
          saldo_inicial: number | null
          tipo: Database['public']['Enums']['tipo_conta'] | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'contas_bancarias_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'contas_bancarias_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      v_saldos_investimentos: {
        Row: {
          ativo: boolean | null
          atualizado_em: string | null
          atualizado_por: string | null
          criado_em: string | null
          criado_por: string | null
          data_saldo_inicial: string | null
          id: string | null
          instituicao: string | null
          nome: string | null
          saldo_atual: number | null
          saldo_inicial: number | null
          total_aportado: number | null
          total_rendimento: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: 'investimentos_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'investimentos_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
        ]
      }
      v_vencimentos: {
        Row: {
          antecedencia_aviso_dias: number | null
          ativo: boolean | null
          atualizado_em: string | null
          atualizado_por: string | null
          cliente_id: string | null
          criado_em: string | null
          criado_por: string | null
          data_ultimo_servico: string | null
          dias_para_vencer: number | null
          endereco_id: string | null
          id: string | null
          periodicidade_meses: number | null
          proxima_data: string | null
          situacao: string | null
          tipo_servico_id: string | null
          ultimo_servico_id: string | null
        }
        ComputedFields: never
        Insert: {
          antecedencia_aviso_dias?: number | null
          ativo?: boolean | null
          atualizado_em?: string | null
          atualizado_por?: string | null
          cliente_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          data_ultimo_servico?: string | null
          dias_para_vencer?: never
          endereco_id?: string | null
          id?: string | null
          periodicidade_meses?: number | null
          proxima_data?: string | null
          situacao?: never
          tipo_servico_id?: string | null
          ultimo_servico_id?: string | null
        }
        Update: {
          antecedencia_aviso_dias?: number | null
          ativo?: boolean | null
          atualizado_em?: string | null
          atualizado_por?: string | null
          cliente_id?: string | null
          criado_em?: string | null
          criado_por?: string | null
          data_ultimo_servico?: string | null
          dias_para_vencer?: never
          endereco_id?: string | null
          id?: string | null
          periodicidade_meses?: number | null
          proxima_data?: string | null
          situacao?: never
          tipo_servico_id?: string | null
          ultimo_servico_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'vencimentos_servico_atualizado_por_fkey'
            columns: ['atualizado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_cliente_id_fkey'
            columns: ['cliente_id']
            isOneToOne: false
            referencedRelation: 'clientes'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_criado_por_fkey'
            columns: ['criado_por']
            isOneToOne: false
            referencedRelation: 'perfis'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_endereco_id_fkey'
            columns: ['endereco_id']
            isOneToOne: false
            referencedRelation: 'enderecos'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_tipo_servico_id_fkey'
            columns: ['tipo_servico_id']
            isOneToOne: false
            referencedRelation: 'tipos_servico'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'vencimentos_servico_ultimo_servico_id_fkey'
            columns: ['ultimo_servico_id']
            isOneToOne: false
            referencedRelation: 'servicos'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Functions: {
      anonimizar_cliente: { Args: { cliente: string }; Returns: undefined }
      antecipar_recebiveis: {
        Args: {
          p_conta: string
          p_data: string
          p_desconto: number
          p_instituicao: string
          p_lancamentos: string[]
          p_observacoes?: string
        }
        Returns: string
      }
      apagar_treinamentos_os: { Args: { os?: string }; Returns: string[] }
      apr_definir_tecnicos: {
        Args: { apr: string; tecnicos: string[] }
        Returns: undefined
      }
      assinar_apr: {
        Args: { apr: string; caminho: string }
        Returns: undefined
      }
      assinar_permissao: {
        Args: { caminho: string; permissao: string }
        Returns: undefined
      }
      atualizar_avisos: { Args: Record<PropertyKey, never>; Returns: number }
      atualizar_pontos_os: { Args: { os: string }; Returns: undefined }
      avaliacao_definir_tecnicos: {
        Args: { avaliacao: string; tecnicos: string[] }
        Returns: undefined
      }
      avaliacao_reabrir: { Args: { avaliacao: string }; Returns: undefined }
      avaliacao_salvar: {
        Args: { avaliacao: string; concluir: boolean; respostas: Json }
        Returns: undefined
      }
      buscar_clientes: {
        Args: { incluir_inativos?: boolean; termo?: string }
        Returns: {
          anonimizado_em: string | null
          ativo: boolean
          atualizado_em: string
          atualizado_por: string | null
          busca_texto: string
          condicao_pagamento_fixa: string | null
          cpf_cnpj: string | null
          criado_em: string
          criado_por: string | null
          email: string | null
          email_cronograma: string | null
          emails_extras: string[]
          emails_financeiro: string[]
          id: string
          inscricao_estadual: string | null
          nome: string
          nome_fantasia: string | null
          observacoes: string | null
          origem: string | null
          prazos_pagamento_fixo: number[] | null
          telefone: string | null
          telefones_extras: string[]
          tipo_pessoa: Database['public']['Enums']['tipo_pessoa']
          vendedor_responsavel_id: string | null
          whatsapp: string | null
        }[]
        SetofOptions: {
          from: '*'
          to: 'clientes'
          isOneToOne: false
          isSetofReturn: true
        }
      }
      buscar_modelos_os: {
        Args: {
          p_busca?: string
          p_categoria: Database['public']['Enums']['categoria_os']
          p_limite?: number
          p_pular?: number
        }
        Returns: {
          armadilhas: number
          bebedouros: number
          coifas: number
          modelo_id: string
          porta_iscas: number
        }[]
      }
      cancelar_apr: {
        Args: { apr: string; motivo: string }
        Returns: undefined
      }
      cancelar_avaliacao: {
        Args: { avaliacao: string; motivo: string }
        Returns: undefined
      }
      cancelar_os: { Args: { motivo: string; os: string }; Returns: undefined }
      cancelar_permissao: {
        Args: { motivo: string; permissao: string }
        Returns: undefined
      }
      coleta_adicionar_ponto: {
        Args: { area: string; os: string }
        Returns: string
      }
      coleta_remover_ponto: {
        Args: { os: string; ponto: string }
        Returns: undefined
      }
      coleta_renomear_ponto: {
        Args: { area: string; os: string; ponto: string }
        Returns: undefined
      }
      compartilhar: { Args: { alvo: string; tipo: string }; Returns: string }
      concluir_os: { Args: { os: string }; Returns: undefined }
      concluir_os_com_pendencias: { Args: { os: string }; Returns: undefined }
      conferir_lembrete_agenda: {
        Args: { etapa?: number; proposta: string }
        Returns: undefined
      }
      conferir_os: { Args: { os: string }; Returns: undefined }
      contas_das_notas: { Args: { p_notas: string[] }; Returns: string[] }
      contrato_da_proposta: {
        Args: {
          p_aditivo: boolean
          p_descricao: string
          p_inicio: string
          p_meses: number
          p_proposta: string
          p_valor_mensal: number
        }
        Returns: Json
      }
      criar_treinamento_os: {
        Args: { operadores: string[]; origem: string }
        Returns: number
      }
      crm_assumir: { Args: { conversa: string }; Returns: undefined }
      crm_atualizar_status: {
        Args: {
          p_em: string
          p_erro: string
          p_status: Database['public']['Enums']['status_mensagem']
          p_wamid: string
        }
        Returns: undefined
      }
      crm_destinatarios_push: {
        Args: { p_conversa: string }
        Returns: {
          auth: string
          endpoint: string
          inscricao_id: string
          mostrar_previa: boolean
          nao_lidas_total: number
          p256dh: string
          usuario_id: string
        }[]
      }
      crm_marcar_lida: { Args: { conversa: string }; Returns: undefined }
      crm_receber_mensagem: {
        Args: {
          p_enviada_em: string
          p_midia_id: string
          p_midia_mime: string
          p_midia_nome: string
          p_nome_perfil: string
          p_phone_number_id: string
          p_responde_wamid: string
          p_texto: string
          p_tipo: string
          p_wa_id: string
          p_wamid: string
        }
        Returns: {
          conversa_id: string
          mensagem_id: string
          nova: boolean
        }[]
      }
      crm_registrar_aparelho: {
        Args: {
          p_auth: string
          p_dispositivo: string
          p_endpoint: string
          p_p256dh: string
        }
        Returns: string
      }
      crm_registrar_envio: {
        Args: {
          p_conversa: string
          p_midia_caminho: string
          p_midia_mime: string
          p_midia_nome: string
          p_midia_tamanho: number
          p_texto: string
          p_tipo: string
          p_usuario: string
        }
        Returns: string
      }
      crm_remover_aparelho: { Args: { p_endpoint: string }; Returns: undefined }
      crm_status: {
        Args: {
          conversa: string
          novo_status: Database['public']['Enums']['status_conversa']
        }
        Returns: undefined
      }
      crm_transferir: {
        Args: {
          conversa: string
          motivo?: string
          novo_setor?: Database['public']['Enums']['setor_atendimento']
          responsavel: string
        }
        Returns: undefined
      }
      crm_vincular_cliente: {
        Args: { cliente: string; conversa: string }
        Returns: undefined
      }
      cronograma_servicos_lista: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      cronograma_servicos_resolver: {
        Args: { escolhas: Json; nova?: boolean; p_os: string }
        Returns: undefined
      }
      desativar_compartilhamento: {
        Args: { alvo: string; tipo: string }
        Returns: undefined
      }
      desfazer_antecipacao: {
        Args: { p_antecipacao: string }
        Returns: undefined
      }
      dia_util: {
        Args: { ano: number; mes: number; n?: number }
        Returns: string
      }
      documentacao_servicos_agendados: {
        Args: { p_cliente: string; p_os?: string }
        Returns: {
          cliente_id: string
          cliente_nome: string
          data_agendada: string
          hora_agendada: string
          id: string
          local: string
          numero: string
          operadores: string[]
          servico: string
        }[]
      }
      documentacao_tecnicos: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          nome: string
          numero: number
          usuario_id: string
        }[]
      }
      documentos_ligar_tecnico: {
        Args: { p_numero: number; p_usuario: string }
        Returns: undefined
      }
      documentos_tecnicos_agenda: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          nome: string
          numero: number
          usuario_id: string
        }[]
      }
      drive_enviar_antigos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      drive_pegar_fila: {
        Args: { p_limite?: number }
        Returns: {
          arquivo_id: string
          tentativas: number
        }[]
      }
      encerrar_permissao: { Args: { permissao: string }; Returns: undefined }
      enviar_proposta_financeiro: {
        Args: {
          p_data?: string
          p_observacoes?: string
          p_proposta: string
          p_situacao: string
          p_taxa_descricao?: string
          p_taxa_tipo?: string
          p_taxa_valor?: number
        }
        Returns: undefined
      }
      estoque_ativo: { Args: Record<PropertyKey, never>; Returns: boolean }
      estoque_cancelar_pedido: {
        Args: { p_pedido: string }
        Returns: undefined
      }
      estoque_conferencia: {
        Args: { p_fim: string; p_inicio: string }
        Returns: {
          data: string
          devolvido: number
          diferenca: number
          diferenca_pct: number
          gasto: number
          lancado: number
          os_compartilhada: boolean
          pedido_id: string
          produto: string
          produto_id: string
          retirado: number
          status: string
          tecnico: string
          tecnico_id: string
          unidade: string
        }[]
      }
      estoque_contagem: {
        Args: { p_itens: Json; p_observacao?: string }
        Returns: number
      }
      estoque_definir_ativo: { Args: { p_ativo: boolean }; Returns: boolean }
      estoque_definir_regras: {
        Args: { p_margem: number; p_prazo: string; p_reserva: string }
        Returns: undefined
      }
      estoque_devolver: {
        Args: {
          p_foto: string
          p_itens: Json
          p_lat?: number
          p_lng?: number
          p_pedido: string
          p_precisao?: number
        }
        Returns: undefined
      }
      estoque_entrada: {
        Args: {
          p_lote?: string
          p_observacao?: string
          p_produto: string
          p_quantidade: number
          p_validade?: string
        }
        Returns: undefined
      }
      estoque_fazer_pedido: {
        Args: {
          p_data: string
          p_itens: Json
          p_observacao?: string
          p_tecnico?: string
        }
        Returns: string
      }
      estoque_passar_pedido: {
        Args: { p_pedido: string; p_tecnico: string }
        Returns: undefined
      }
      estoque_regras: { Args: Record<PropertyKey, never>; Returns: Json }
      estoque_retirar: {
        Args: {
          p_foto: string
          p_itens: Json
          p_lat?: number
          p_lng?: number
          p_pedido: string
          p_precisao?: number
        }
        Returns: undefined
      }
      estoque_saldos: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          controla: boolean
          disponivel: number
          minimo: number
          na_sala: number
          nome_comercial: string
          principio_ativo: string
          produto_id: string
          reservado: number
          unidade: string
          uso: string
        }[]
      }
      estoque_sugestao: {
        Args: { p_data: string }
        Returns: {
          os: number
          produto_id: string
          quantidade: number
        }[]
      }
      faturar_os: {
        Args: {
          numero_nf?: string
          os: string
          valor: number
          vencimento: string
        }
        Returns: string
      }
      faturar_proposta: {
        Args: {
          p_numero_nf?: string
          p_proposta: string
          p_valor: number
          p_vencimento: string
        }
        Returns: string
      }
      fechar_comissoes: {
        Args: {
          conta?: string
          mes: string
          vencimento: string
          vendedor: string
        }
        Returns: string
      }
      feriados_nacionais: {
        Args: { ano: number }
        Returns: {
          data: string
          descricao: string
        }[]
      }
      foto_compartilhada: { Args: { caminho: string }; Returns: boolean }
      gerar_cobrancas_contratos: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      gerar_os_do_modelo: {
        Args: {
          data: string
          hora?: string
          modelo: string
          observacoes_adm?: string
          operadores?: string[]
          veiculo?: string
        }
        Returns: string
      }
      implantacao_adicionar_pontos: {
        Args: { os: string; pontos: Json }
        Returns: number
      }
      implantacao_remover_ponto: {
        Args: { os: string; ponto: string }
        Returns: undefined
      }
      iniciar_os: { Args: { os: string }; Returns: undefined }
      lembretes_agenda: {
        Args: { dia: string }
        Returns: {
          cliente: string
          endereco: string
          etapa: number
          etapas: number
          hora: string
          numero: string
          proposta_id: string
          servicos: string
          vendedor: string
        }[]
      }
      licitacoes_avisar: {
        Args: { p_chave: string; p_novas: number }
        Returns: undefined
      }
      licitacoes_segredo_confere: {
        Args: { p_segredo: string }
        Returns: boolean
      }
      marcar_proposta_faturada: {
        Args: { p_proposta: string }
        Returns: undefined
      }
      multas_avisar_motorista: {
        Args: { p_multa: string; p_usuario: string }
        Returns: undefined
      }
      multas_ligar_tecnico: {
        Args: { p_numero: number; p_usuario: string }
        Returns: undefined
      }
      multas_segredo_confere: { Args: { p_segredo: string }; Returns: boolean }
      multas_tecnicos: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          nome: string
          numero: number
          usuario_id: string
        }[]
      }
      os_corrigir_descricao: {
        Args: {
          descricao: string
          observacoes: string
          os: string
          para_proximas?: boolean
        }
        Returns: undefined
      }
      os_corrigir_ponto: {
        Args: {
          area: string
          capacidade_litros: number
          material?: string
          os: string
          ponto: string
          quantidade: number
        }
        Returns: undefined
      }
      os_corrigir_textos: {
        Args: { checklist?: Json; execucao?: Json; os: string; pontos?: Json }
        Returns: number
      }
      painel_financeiro: { Args: Record<PropertyKey, never>; Returns: Json }
      pendencias_os: { Args: { os: string }; Returns: string[] }
      permissao_definir_tecnicos: {
        Args: { permissao: string; tecnicos: string[] }
        Returns: undefined
      }
      permissao_preencher: {
        Args: { dados: Json; permissao: string }
        Returns: undefined
      }
      permissao_registrar_medicao: {
        Args: { permissao: string; qual: string; valores: Json }
        Returns: undefined
      }
      ponto_apagar_rosto: { Args: { p_perfil: string }; Returns: undefined }
      ponto_aparelho_cadastrar: {
        Args: {
          p_descritor: number[]
          p_foto: string
          p_modelo: string
          p_perfil: string
        }
        Returns: undefined
      }
      ponto_aparelho_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: {
          no_ponto: boolean
          nome: string
          papel: string
          perfil_id: string
        }[]
      }
      ponto_ativo: { Args: Record<PropertyKey, never>; Returns: boolean }
      ponto_bater: {
        Args: {
          p_descritor?: number[]
          p_latitude: number
          p_longitude: number
          p_perfil?: string
          p_precisao: number
          p_selfie: string
        }
        Returns: {
          criado_em: string
          data: string
          distancia_m: number | null
          face_confere: boolean | null
          face_distancia: number | null
          hash: string
          hash_anterior: string
          id: string
          ip: string | null
          latitude: number | null
          liberado_por: string
          local_id: string | null
          longitude: number | null
          momento: string
          nsr: number
          origem: string
          perfil_id: string
          precisao_m: number | null
          registrado_por: string | null
          selfie_path: string | null
        }
        SetofOptions: {
          from: '*'
          to: 'ponto_marcacoes'
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ponto_cadastrar_rosto: {
        Args: { p_descritor: number[]; p_foto: string; p_perfil: string }
        Returns: undefined
      }
      ponto_definir_ativo: { Args: { p_ativo: boolean }; Returns: boolean }
      ponto_em_viagem_hoje: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      ponto_escalas: {
        Args: { p_fim: string; p_inicio: string; p_perfil?: string }
        Returns: {
          data: string
          fim_min: number
          inicio_min: number
          perfil_id: string
        }[]
      }
      ponto_identificar: {
        Args: { p_descritor: number[] }
        Returns: {
          distancia: number
          nome: string
          perfil_id: string
        }[]
      }
      ponto_pessoas: {
        Args: Record<PropertyKey, never>
        Returns: {
          nome: string
          perfil_id: string
          tem_rosto: boolean
        }[]
      }
      ponto_quantas_hoje: { Args: { p_perfil?: string }; Returns: number }
      ponto_rostos_situacao: {
        Args: Record<PropertyKey, never>
        Returns: {
          cadastrado_em: string
          foto_path: string
          perfil_id: string
          termo_aceito_em: string
        }[]
      }
      ponto_ultima_hoje: {
        Args: { p_perfil?: string }
        Returns: {
          data: string
          momento: string
          quantas: number
        }[]
      }
      reabrir_os: { Args: { motivo: string; os: string }; Returns: undefined }
      reservar_numero_dps: {
        Args: { p_ambiente: string; p_nota_id: string; p_serie: string }
        Returns: {
          numero: string
          serie: string
        }[]
      }
      resumo_mensal: {
        Args: { meses_antes?: number; meses_depois?: number }
        Returns: {
          despesas: number
          faturamento: number
          fluxo: number
          investido: number
          mes: string
          pago: number
          recebido: number
          resultado: number
          saldo_acumulado: number
        }[]
      }
      retirar_proposta_financeiro: {
        Args: { p_proposta: string }
        Returns: undefined
      }
      salvar_etapas_proposta: {
        Args: { etapas: Json; proposta: string }
        Returns: undefined
      }
      salvar_itens_proposta: {
        Args: { itens: Json; proposta: string }
        Returns: undefined
      }
      salvar_ocorrencias_local: {
        Args: { itens: Json; modelo: string }
        Returns: undefined
      }
      salvar_ocorrencias_os: {
        Args: { itens: Json; os: string }
        Returns: undefined
      }
      servicos_do_cliente_sem_valor: {
        Args: { cliente: string }
        Returns: {
          data_execucao: string
          endereco: string
          id: string
          numero_certificado: string
          status: Database['public']['Enums']['status_servico']
          tipo_servico: string
          vendedor: string
        }[]
      }
      transferir_carteira: {
        Args: { motivo?: string; novo_vendedor: string; vendedor_atual: string }
        Returns: number
      }
      transferir_cliente: {
        Args: { cliente: string; motivo?: string; novo_vendedor: string }
        Returns: undefined
      }
      travar_boleto_nota: { Args: { p_nota_id: string }; Returns: boolean }
      travar_emissao_nota: { Args: { p_nota_id: string }; Returns: boolean }
      ultimas_limpezas_modelo: {
        Args: { modelo: string }
        Returns: {
          data: string
          os_id: string
          os_numero: string
          ponto_id: string
        }[]
      }
      ultimo_envio_documentos: {
        Args: { p_cliente_id: string; p_endereco_id?: string }
        Returns: string
      }
      valores_a_antecipar: {
        Args: { p_lancamentos: string[] }
        Returns: {
          id: string
          valor: number
        }[]
      }
      vencimento_ligar_proposta: {
        Args: { p_proposta: string; p_vencimento: string }
        Returns: undefined
      }
      vencimento_nao_renovar: {
        Args: { p_motivo: string; p_nao_renovar: boolean; p_vencimento: string }
        Returns: undefined
      }
      vencimentos_avulsos: {
        Args: Record<PropertyKey, never>
        Returns: {
          ativo: boolean
          certificado_id: string
          certificado_numero: string
          cliente_id: string
          cliente_nome: string
          data_ultimo_servico: string
          dias: number
          endereco_id: string
          id: string
          motivo_inativo: string
          os_numero: string
          proposta_id: string
          proposta_numero: string
          proposta_situacao: string
          servico: string
          tipo_servico_id: string
          unidade: string
          vence_em: string
          vendedor_id: string
          vendedor_nome: string
        }[]
      }
      vendas_a_conferir: {
        Args: Record<PropertyKey, never>
        Returns: {
          cliente_nome: string
          competencia: string
          data_agendada: string
          motivo: string
          os_id: string
          os_numero: string
          proposta_numero: string
          tipo_servico: string
          valor_proposta: number
          vendedor_id: string
          vendedor_nome: string
        }[]
      }
      ver_compartilhado: { Args: { codigo: string }; Returns: Json }
    }
    Enums: {
      abrangencia_feriado: 'estadual' | 'municipal' | 'outro'
      canal_atendimento: 'telefone' | 'whatsapp' | 'presencial' | 'email' | 'outro'
      categoria_arquivo:
        | 'proposta'
        | 'certificado'
        | 'relatorio'
        | 'foto_antes'
        | 'foto_depois'
        | 'comprovante'
        | 'nota_fiscal'
        | 'contrato'
        | 'outro'
        | 'foto_os'
        | 'assinatura'
        | 'boleto'
        | 'pedido_compra'
      categoria_os: 'contrato' | 'avulsa'
      forma_pagamento:
        'pix' | 'boleto' | 'transferencia' | 'cartao' | 'dinheiro' | 'debito_automatico' | 'outro'
      formulario_os:
        | 'generico'
        | 'pragas'
        | 'coifa'
        | 'bebedouro'
        | 'telas'
        | 'agua'
        | 'ar_condicionado'
        | 'pragas_simples'
        | 'reservatorio'
        | 'poco'
      papel: 'admin' | 'financeiro' | 'vendedor' | 'recepcao' | 'operador' | 'administrativo'
      setor_atendimento: 'administrativo' | 'comercial' | 'financeiro' | 'operacional'
      status_comissao: 'prevista' | 'paga' | 'cancelada'
      status_contrato: 'ativo' | 'suspenso' | 'encerrado'
      status_conversa: 'aberta' | 'pendente' | 'finalizada'
      status_fechamento: 'aberto' | 'pago'
      status_lancamento: 'pendente' | 'agendado' | 'realizado' | 'cancelado'
      status_mensagem: 'recebida' | 'pendente' | 'enviada' | 'entregue' | 'lida' | 'falhou'
      status_nota_fiscal: 'rascunho' | 'emitida' | 'cancelada'
      status_os: 'rascunho' | 'agendada' | 'em_execucao' | 'concluida' | 'conferida' | 'cancelada'
      status_proposta: 'enviada' | 'aprovada' | 'recusada'
      status_servico: 'agendado' | 'realizado' | 'cancelado'
      tipo_categoria: 'receita' | 'despesa'
      tipo_conta: 'corrente' | 'poupanca' | 'caixa' | 'outro'
      tipo_lancamento: 'entrada' | 'saida'
      tipo_movimento_investimento: 'aporte' | 'resgate' | 'rendimento'
      tipo_nota_fiscal: 'contrato' | 'avulsa'
      tipo_pessoa: 'PF' | 'PJ'
      tipo_ponto:
        | 'porta_isca'
        | 'armadilha_luminosa'
        | 'coifa'
        | 'bebedouro'
        | 'bebedouro_garrafao'
        | 'ponto_coleta'
        | 'ar_condicionado'
        | 'reservatorio'
        | 'feromonio'
        | 'armadilha_moscas'
      tipo_vencimento: 'certificado' | 'recomendacao'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      abrangencia_feriado: ['estadual', 'municipal', 'outro'],
      canal_atendimento: ['telefone', 'whatsapp', 'presencial', 'email', 'outro'],
      categoria_arquivo: [
        'proposta',
        'certificado',
        'relatorio',
        'foto_antes',
        'foto_depois',
        'comprovante',
        'nota_fiscal',
        'contrato',
        'outro',
        'foto_os',
        'assinatura',
        'boleto',
        'pedido_compra',
      ],
      categoria_os: ['contrato', 'avulsa'],
      forma_pagamento: [
        'pix',
        'boleto',
        'transferencia',
        'cartao',
        'dinheiro',
        'debito_automatico',
        'outro',
      ],
      formulario_os: [
        'generico',
        'pragas',
        'coifa',
        'bebedouro',
        'telas',
        'agua',
        'ar_condicionado',
        'pragas_simples',
        'reservatorio',
        'poco',
      ],
      papel: ['admin', 'financeiro', 'vendedor', 'recepcao', 'operador', 'administrativo'],
      setor_atendimento: ['administrativo', 'comercial', 'financeiro', 'operacional'],
      status_comissao: ['prevista', 'paga', 'cancelada'],
      status_contrato: ['ativo', 'suspenso', 'encerrado'],
      status_conversa: ['aberta', 'pendente', 'finalizada'],
      status_fechamento: ['aberto', 'pago'],
      status_lancamento: ['pendente', 'agendado', 'realizado', 'cancelado'],
      status_mensagem: ['recebida', 'pendente', 'enviada', 'entregue', 'lida', 'falhou'],
      status_nota_fiscal: ['rascunho', 'emitida', 'cancelada'],
      status_os: ['rascunho', 'agendada', 'em_execucao', 'concluida', 'conferida', 'cancelada'],
      status_proposta: ['enviada', 'aprovada', 'recusada'],
      status_servico: ['agendado', 'realizado', 'cancelado'],
      tipo_categoria: ['receita', 'despesa'],
      tipo_conta: ['corrente', 'poupanca', 'caixa', 'outro'],
      tipo_lancamento: ['entrada', 'saida'],
      tipo_movimento_investimento: ['aporte', 'resgate', 'rendimento'],
      tipo_nota_fiscal: ['contrato', 'avulsa'],
      tipo_pessoa: ['PF', 'PJ'],
      tipo_ponto: [
        'porta_isca',
        'armadilha_luminosa',
        'coifa',
        'bebedouro',
        'bebedouro_garrafao',
        'ponto_coleta',
        'ar_condicionado',
        'reservatorio',
        'feromonio',
        'armadilha_moscas',
      ],
      tipo_vencimento: ['certificado', 'recomendacao'],
    },
  },
} as const
