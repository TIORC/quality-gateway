export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      academy_banners: {
        Row: {
          alt: string
          altura: number
          criado_em: string
          criado_por: string | null
          id: string
          largura: number
          src: string
        }
        ComputedFields: never
        Insert: {
          alt?: string
          altura: number
          criado_em?: string
          criado_por?: string | null
          id?: string
          largura: number
          src: string
        }
        Update: {
          alt?: string
          altura?: number
          criado_em?: string
          criado_por?: string | null
          id?: string
          largura?: number
          src?: string
        }
        Relationships: []
      }
      acervo_atas: {
        Row: {
          arquivo: string
          created_at: string
          data_ata: string
          enviado_por: string
          id: string
          nome: string
          nome_original: string
          pasta_id: string | null
          tamanho: number
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          created_at?: string
          data_ata: string
          enviado_por?: string
          id?: string
          nome: string
          nome_original?: string
          pasta_id?: string | null
          tamanho?: number
        }
        Update: {
          arquivo?: string
          created_at?: string
          data_ata?: string
          enviado_por?: string
          id?: string
          nome?: string
          nome_original?: string
          pasta_id?: string | null
          tamanho?: number
        }
        Relationships: [
          {
            foreignKeyName: "acervo_atas_pasta_id_fkey"
            columns: ["pasta_id"]
            isOneToOne: false
            referencedRelation: "acervo_pastas"
            referencedColumns: ["id"]
          },
        ]
      }
      acervo_pastas: {
        Row: {
          created_at: string
          criado_por: string
          id: string
          nome: string
          pai_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string
          id?: string
          nome: string
          pai_id?: string | null
        }
        Update: {
          created_at?: string
          criado_por?: string
          id?: string
          nome?: string
          pai_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "acervo_pastas_pai_id_fkey"
            columns: ["pai_id"]
            isOneToOne: false
            referencedRelation: "acervo_pastas"
            referencedColumns: ["id"]
          },
        ]
      }
      agenda_eventos: {
        Row: {
          convidados: NonNullable<Json>
          created_at: string
          criado_por: string
          data_evento: string
          descricao: string
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          realizada: boolean
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          convidados?: NonNullable<Json>
          created_at?: string
          criado_por: string
          data_evento: string
          descricao?: string
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          realizada?: boolean
          titulo: string
          updated_at?: string
        }
        Update: {
          convidados?: NonNullable<Json>
          created_at?: string
          criado_por?: string
          data_evento?: string
          descricao?: string
          hora_fim?: string | null
          hora_inicio?: string | null
          id?: string
          realizada?: boolean
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      apuracoes: {
        Row: {
          created_at: string
          fechado: boolean
          id: string
          indicador_id: string
          lancado_em: string | null
          lancado_por: string
          mes_referencia: string
          meta_no_mes: number | null
          plano_acao_id: string | null
          status: string
          updated_at: string
          valor_realizado: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fechado?: boolean
          id?: string
          indicador_id: string
          lancado_em?: string | null
          lancado_por?: string
          mes_referencia: string
          meta_no_mes?: number | null
          plano_acao_id?: string | null
          status?: string
          updated_at?: string
          valor_realizado?: number | null
        }
        Update: {
          created_at?: string
          fechado?: boolean
          id?: string
          indicador_id?: string
          lancado_em?: string | null
          lancado_por?: string
          mes_referencia?: string
          meta_no_mes?: number | null
          plano_acao_id?: string | null
          status?: string
          updated_at?: string
          valor_realizado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "apuracoes_indicador_id_fkey"
            columns: ["indicador_id"]
            isOneToOne: false
            referencedRelation: "indicadores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "apuracoes_plano_acao_id_fkey"
            columns: ["plano_acao_id"]
            isOneToOne: false
            referencedRelation: "planos_de_acao"
            referencedColumns: ["id"]
          },
        ]
      }
      ata_acoes: {
        Row: {
          ata: string
          descricao: string
          id: string
          plano_acao: string | null
          prazo: string | null
          responsavel: string | null
          setor_destino: string
          status_sugestao: string
          trecho_origem: string
        }
        ComputedFields: never
        Insert: {
          ata: string
          descricao?: string
          id?: string
          plano_acao?: string | null
          prazo?: string | null
          responsavel?: string | null
          setor_destino: string
          status_sugestao?: string
          trecho_origem?: string
        }
        Update: {
          ata?: string
          descricao?: string
          id?: string
          plano_acao?: string | null
          prazo?: string | null
          responsavel?: string | null
          setor_destino?: string
          status_sugestao?: string
          trecho_origem?: string
        }
        Relationships: [
          {
            foreignKeyName: "ata_acoes_ata_fkey"
            columns: ["ata"]
            isOneToOne: false
            referencedRelation: "atas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ata_acoes_plano_acao_fkey"
            columns: ["plano_acao"]
            isOneToOne: false
            referencedRelation: "planos_de_acao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ata_acoes_responsavel_fkey"
            columns: ["responsavel"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ata_acoes_setor_destino_fkey"
            columns: ["setor_destino"]
            isOneToOne: false
            referencedRelation: "setores"
            referencedColumns: ["id"]
          },
        ]
      }
      ata_arquivos: {
        Row: {
          arquivo: string
          ata: string
          enviado_em: string
          enviado_por: string
          id: string
          nome_original: string
          tamanho: number
        }
        ComputedFields: never
        Insert: {
          arquivo?: string
          ata: string
          enviado_em?: string
          enviado_por: string
          id?: string
          nome_original?: string
          tamanho?: number
        }
        Update: {
          arquivo?: string
          ata?: string
          enviado_em?: string
          enviado_por?: string
          id?: string
          nome_original?: string
          tamanho?: number
        }
        Relationships: [
          {
            foreignKeyName: "ata_arquivos_ata_fkey"
            columns: ["ata"]
            isOneToOne: false
            referencedRelation: "atas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ata_arquivos_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ata_assinaturas: {
        Row: {
          assinado_em: string
          ata: string
          decisao: string
          hash_conteudo: string
          id: string
          motivo: string
          usuario: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          assinado_em?: string
          ata: string
          decisao?: string
          hash_conteudo?: string
          id?: string
          motivo?: string
          usuario: string
          versao?: number
        }
        Update: {
          assinado_em?: string
          ata?: string
          decisao?: string
          hash_conteudo?: string
          id?: string
          motivo?: string
          usuario?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "ata_assinaturas_ata_fkey"
            columns: ["ata"]
            isOneToOne: false
            referencedRelation: "atas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ata_assinaturas_usuario_fkey"
            columns: ["usuario"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
        ]
      }
      ata_setores_citados: {
        Row: {
          ata: string
          id: string
          setor: string
          trecho: string
        }
        ComputedFields: never
        Insert: {
          ata: string
          id?: string
          setor: string
          trecho?: string
        }
        Update: {
          ata?: string
          id?: string
          setor?: string
          trecho?: string
        }
        Relationships: [
          {
            foreignKeyName: "ata_setores_citados_ata_fkey"
            columns: ["ata"]
            isOneToOne: false
            referencedRelation: "atas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ata_setores_citados_setor_fkey"
            columns: ["setor"]
            isOneToOne: false
            referencedRelation: "setores"
            referencedColumns: ["id"]
          },
        ]
      }
      atas: {
        Row: {
          created_at: string
          criado_por: string
          data_reuniao: string
          documento: NonNullable<Json>
          id: string
          origem: string
          status: string
          texto: string
          tipo_reuniao: string | null
          titulo: string
          updated_at: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por: string
          data_reuniao: string
          documento?: NonNullable<Json>
          id?: string
          origem?: string
          status?: string
          texto?: string
          tipo_reuniao?: string | null
          titulo: string
          updated_at?: string
          versao?: number
        }
        Update: {
          created_at?: string
          criado_por?: string
          data_reuniao?: string
          documento?: NonNullable<Json>
          id?: string
          origem?: string
          status?: string
          texto?: string
          tipo_reuniao?: string | null
          titulo?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "atas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "usuarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "atas_tipo_reuniao_fkey"
            columns: ["tipo_reuniao"]
            isOneToOne: false
            referencedRelation: "tipos_reuniao"
            referencedColumns: ["id"]
          },
        ]
      }
      atendimentos_colaborador: {
        Row: {
          colaborador: string
          departamento: string
          importado_em: string
          mes: string
          total: number
        }
        ComputedFields: never
        Insert: {
          colaborador: string
          departamento?: string
          importado_em?: string
          mes: string
          total?: number
        }
        Update: {
          colaborador?: string
          departamento?: string
          importado_em?: string
          mes?: string
          total?: number
        }
        Relationships: []
      }
      atendimentos_departamento: {
        Row: {
          departamento: string
          importado_em: string
          mes: string
          total: number
        }
        ComputedFields: never
        Insert: {
          departamento: string
          importado_em?: string
          mes: string
          total?: number
        }
        Update: {
          departamento?: string
          importado_em?: string
          mes?: string
          total?: number
        }
        Relationships: []
      }
      auditorias: {
        Row: {
          auditados: NonNullable<Json>
          auditores: NonNullable<Json>
          codigo: string
          created_at: string
          criada_por_email: string
          criada_por_nome: string
          data_planejada: string | null
          evidencias: string
          id: string
          norma: string
          relatorio: string
          resultado: string
          resultado_ref: string
          setores_auditados: NonNullable<Json>
          status: string
          tipo: string
          titulo: string
          unidade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auditados?: NonNullable<Json>
          auditores?: NonNullable<Json>
          codigo?: string
          created_at?: string
          criada_por_email?: string
          criada_por_nome?: string
          data_planejada?: string | null
          evidencias?: string
          id?: string
          norma?: string
          relatorio?: string
          resultado?: string
          resultado_ref?: string
          setores_auditados?: NonNullable<Json>
          status?: string
          tipo?: string
          titulo?: string
          unidade?: string
          updated_at?: string
        }
        Update: {
          auditados?: NonNullable<Json>
          auditores?: NonNullable<Json>
          codigo?: string
          created_at?: string
          criada_por_email?: string
          criada_por_nome?: string
          data_planejada?: string | null
          evidencias?: string
          id?: string
          norma?: string
          relatorio?: string
          resultado?: string
          resultado_ref?: string
          setores_auditados?: NonNullable<Json>
          status?: string
          tipo?: string
          titulo?: string
          unidade?: string
          updated_at?: string
        }
        Relationships: []
      }
      cargos: {
        Row: {
          created_at: string
          id: string
          nome: string
          ordem: number
          setor_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          nome: string
          ordem?: number
          setor_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          setor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cargos_setor_id_fkey"
            columns: ["setor_id"]
            isOneToOne: false
            referencedRelation: "setores"
            referencedColumns: ["id"]
          },
        ]
      }
      celula_colaboradores: {
        Row: {
          celula_id: string
          colaborador_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          celula_id: string
          colaborador_id: string
          created_at?: string
        }
        Update: {
          celula_id?: string
          colaborador_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "celula_colaboradores_celula_id_fkey"
            columns: ["celula_id"]
            isOneToOne: false
            referencedRelation: "celulas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "celula_colaboradores_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
      celulas: {
        Row: {
          created_at: string
          id: string
          nome: string
          setor_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
          setor_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          setor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "celulas_setor_id_fkey"
            columns: ["setor_id"]
            isOneToOne: false
            referencedRelation: "setores"
            referencedColumns: ["id"]
          },
        ]
      }
      colaboradores: {
        Row: {
          cargo: string
          cidade: string
          created_at: string
          email: string
          exclusao: string
          grupos: string
          id: string
          nivel_acesso: string
          nome: string
          perm_adicionar_documentos: boolean
          perm_excluir_documentos: boolean
          perm_excluir_planos: boolean
          perm_modificar_documentos: boolean
          permissoes_extras: NonNullable<Json>
          processos_lidos: number
          processos_visualizados: number
          setor: string
          setores_adicionais: string[]
          setores_liderados: string[]
          status: string
          ultimo_acesso: string | null
          unidade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cargo?: string
          cidade?: string
          created_at?: string
          email?: string
          exclusao?: string
          grupos?: string
          id: string
          nivel_acesso?: string
          nome: string
          perm_adicionar_documentos?: boolean
          perm_excluir_documentos?: boolean
          perm_excluir_planos?: boolean
          perm_modificar_documentos?: boolean
          permissoes_extras?: NonNullable<Json>
          processos_lidos?: number
          processos_visualizados?: number
          setor?: string
          setores_adicionais?: string[]
          setores_liderados?: string[]
          status?: string
          ultimo_acesso?: string | null
          unidade?: string
          updated_at?: string
        }
        Update: {
          cargo?: string
          cidade?: string
          created_at?: string
          email?: string
          exclusao?: string
          grupos?: string
          id?: string
          nivel_acesso?: string
          nome?: string
          perm_adicionar_documentos?: boolean
          perm_excluir_documentos?: boolean
          perm_excluir_planos?: boolean
          perm_modificar_documentos?: boolean
          permissoes_extras?: NonNullable<Json>
          processos_lidos?: number
          processos_visualizados?: number
          setor?: string
          setores_adicionais?: string[]
          setores_liderados?: string[]
          status?: string
          ultimo_acesso?: string | null
          unidade?: string
          updated_at?: string
        }
        Relationships: []
      }
      convites_acesso: {
        Row: {
          colaborador_id: string
          criado_em: string
          expira_em: string
          id: string
          token_hash: string
          usado_em: string | null
        }
        ComputedFields: never
        Insert: {
          colaborador_id: string
          criado_em?: string
          expira_em: string
          id?: string
          token_hash: string
          usado_em?: string | null
        }
        Update: {
          colaborador_id?: string
          criado_em?: string
          expira_em?: string
          id?: string
          token_hash?: string
          usado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "convites_acesso_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
      documentos_liberados: {
        Row: {
          colaborador_id: string
          created_at: string
          criado_por: string
          documento_id: string
          documento_tipo: string
          id: string
        }
        ComputedFields: never
        Insert: {
          colaborador_id: string
          created_at?: string
          criado_por?: string
          documento_id: string
          documento_tipo?: string
          id?: string
        }
        Update: {
          colaborador_id?: string
          created_at?: string
          criado_por?: string
          documento_id?: string
          documento_tipo?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documentos_liberados_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          created_at: string
          filial: string
          id: string
          nome: string
          ordem: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filial?: string
          id: string
          nome: string
          ordem?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          filial?: string
          id?: string
          nome?: string
          ordem?: number
          updated_at?: string
        }
        Relationships: []
      }
      grupo_membros: {
        Row: {
          colaborador_id: string
          created_at: string
          grupo_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          colaborador_id: string
          created_at?: string
          grupo_id: string
          id?: string
        }
        Update: {
          colaborador_id?: string
          created_at?: string
          grupo_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "grupo_membros_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos_acessos"
            referencedColumns: ["id"]
          },
        ]
      }
      grupos_acessos: {
        Row: {
          created_at: string
          descricao: string
          id: string
          modulos_perm: NonNullable<Json>
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string
          id?: string
          modulos_perm?: NonNullable<Json>
          nome: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          id?: string
          modulos_perm?: NonNullable<Json>
          nome?: string
          updated_at?: string
        }
        Relationships: []
      }
      hippocampus_vault_config: {
        Row: {
          id: boolean
          key_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          key_hash: string
          updated_at?: string
        }
        Update: {
          id?: boolean
          key_hash?: string
          updated_at?: string
        }
        Relationships: []
      }
      hippocampus_vault_items: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          id: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      indicadores: {
        Row: {
          ativo: boolean
          automatico: boolean
          created_at: string
          criado_de_modelo: boolean
          descricao: string
          fonte: string
          formula_descricao: string
          id: string
          meta: number | null
          nome: string
          periodicidade: string
          regra_automatica: string
          responsavel_id: string
          responsavel_nome: string
          sentido: string
          setor: string
          unidade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          automatico?: boolean
          created_at?: string
          criado_de_modelo?: boolean
          descricao?: string
          fonte?: string
          formula_descricao?: string
          id?: string
          meta?: number | null
          nome: string
          periodicidade?: string
          regra_automatica?: string
          responsavel_id?: string
          responsavel_nome?: string
          sentido?: string
          setor?: string
          unidade?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          automatico?: boolean
          created_at?: string
          criado_de_modelo?: boolean
          descricao?: string
          fonte?: string
          formula_descricao?: string
          id?: string
          meta?: number | null
          nome?: string
          periodicidade?: string
          regra_automatica?: string
          responsavel_id?: string
          responsavel_nome?: string
          sentido?: string
          setor?: string
          unidade?: string
          updated_at?: string
        }
        Relationships: []
      }
      inventory_container: {
        Row: {
          counts: NonNullable<Json>
          created_at: string
          id: string
          performed_by: string | null
          performed_by_email: string | null
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          counts?: NonNullable<Json>
          created_at?: string
          id?: string
          performed_by?: string | null
          performed_by_email?: string | null
          snapshot?: NonNullable<Json>
        }
        Update: {
          counts?: NonNullable<Json>
          created_at?: string
          id?: string
          performed_by?: string | null
          performed_by_email?: string | null
          snapshot?: NonNullable<Json>
        }
        Relationships: []
      }
      logs_atividade: {
        Row: {
          acao: string
          ator_email: string
          ator_id: string
          ator_nome: string
          codigo: string
          created_at: string
          dados: NonNullable<Json>
          detalhe: string
          entidade: string
          entidade_id: string
          id: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          ator_email?: string
          ator_id?: string
          ator_nome?: string
          codigo?: string
          created_at?: string
          dados?: NonNullable<Json>
          detalhe?: string
          entidade: string
          entidade_id?: string
          id?: string
          titulo?: string
        }
        Update: {
          acao?: string
          ator_email?: string
          ator_id?: string
          ator_nome?: string
          codigo?: string
          created_at?: string
          dados?: NonNullable<Json>
          detalhe?: string
          entidade?: string
          entidade_id?: string
          id?: string
          titulo?: string
        }
        Relationships: []
      }
      notificacoes: {
        Row: {
          autor_email: string
          autor_nome: string
          created_at: string
          destinatario_email: string
          destinatario_nome: string
          id: string
          lida: boolean
          mensagem: string
          ocorrencia_id: string | null
          plano_id: string | null
          politica_id: string | null
          pop_id: string | null
          revisao: number | null
          tipo: string
          titulo: string
        }
        ComputedFields: never
        Insert: {
          autor_email?: string
          autor_nome?: string
          created_at?: string
          destinatario_email: string
          destinatario_nome?: string
          id?: string
          lida?: boolean
          mensagem?: string
          ocorrencia_id?: string | null
          plano_id?: string | null
          politica_id?: string | null
          pop_id?: string | null
          revisao?: number | null
          tipo?: string
          titulo: string
        }
        Update: {
          autor_email?: string
          autor_nome?: string
          created_at?: string
          destinatario_email?: string
          destinatario_nome?: string
          id?: string
          lida?: boolean
          mensagem?: string
          ocorrencia_id?: string | null
          plano_id?: string | null
          politica_id?: string | null
          pop_id?: string | null
          revisao?: number | null
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_de_acao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_politica_id_fkey"
            columns: ["politica_id"]
            isOneToOne: false
            referencedRelation: "politicas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      nps_respostas: {
        Row: {
          created_at: string
          empresa: string
          grupo: string
          id: string
          modelo_id: string | null
          nota: number
          pergunta_id: string
          pergunta_texto: string
          pessoa: string
          resposta_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa?: string
          grupo: string
          id?: string
          modelo_id?: string | null
          nota: number
          pergunta_id: string
          pergunta_texto?: string
          pessoa?: string
          resposta_id?: string | null
        }
        Update: {
          created_at?: string
          empresa?: string
          grupo?: string
          id?: string
          modelo_id?: string | null
          nota?: number
          pergunta_id?: string
          pergunta_texto?: string
          pessoa?: string
          resposta_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nps_respostas_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "pesquisas_modelos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nps_respostas_resposta_id_fkey"
            columns: ["resposta_id"]
            isOneToOne: false
            referencedRelation: "pesquisas_respostas"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_fluxos: {
        Row: {
          created_at: string
          criado_por_email: string
          criado_por_nome: string
          etapas: NonNullable<Json>
          id: string
          publicada: boolean
          tipo_id: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por_email?: string
          criado_por_nome?: string
          etapas?: NonNullable<Json>
          id?: string
          publicada?: boolean
          tipo_id: string
          versao?: number
        }
        Update: {
          created_at?: string
          criado_por_email?: string
          criado_por_nome?: string
          etapas?: NonNullable<Json>
          id?: string
          publicada?: boolean
          tipo_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencia_fluxos_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "ocorrencia_tipos"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_formularios: {
        Row: {
          campos: NonNullable<Json>
          created_at: string
          criado_por_email: string
          criado_por_nome: string
          id: string
          publicada: boolean
          telas: NonNullable<Json>
          tipo_id: string
          versao: number
        }
        ComputedFields: never
        Insert: {
          campos?: NonNullable<Json>
          created_at?: string
          criado_por_email?: string
          criado_por_nome?: string
          id?: string
          publicada?: boolean
          telas?: NonNullable<Json>
          tipo_id: string
          versao?: number
        }
        Update: {
          campos?: NonNullable<Json>
          created_at?: string
          criado_por_email?: string
          criado_por_nome?: string
          id?: string
          publicada?: boolean
          telas?: NonNullable<Json>
          tipo_id?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencia_formularios_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "ocorrencia_tipos"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_historico: {
        Row: {
          acao: string
          anexos: NonNullable<Json>
          autor_email: string
          autor_id: string
          autor_nome: string
          comentario: string
          created_at: string
          de: string
          id: string
          macro: string
          ocorrencia_id: string
          para: string
          subetapa: string
        }
        ComputedFields: never
        Insert: {
          acao?: string
          anexos?: NonNullable<Json>
          autor_email?: string
          autor_id?: string
          autor_nome?: string
          comentario?: string
          created_at?: string
          de?: string
          id?: string
          macro?: string
          ocorrencia_id: string
          para?: string
          subetapa?: string
        }
        Update: {
          acao?: string
          anexos?: NonNullable<Json>
          autor_email?: string
          autor_id?: string
          autor_nome?: string
          comentario?: string
          created_at?: string
          de?: string
          id?: string
          macro?: string
          ocorrencia_id?: string
          para?: string
          subetapa?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencia_historico_ocorrencia_id_fkey"
            columns: ["ocorrencia_id"]
            isOneToOne: false
            referencedRelation: "ocorrencias"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_pareceres_qualidade: {
        Row: {
          autor_email: string
          autor_nome: string
          created_at: string
          id: string
          ocorrencia_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          autor_email?: string
          autor_nome?: string
          created_at?: string
          id?: string
          ocorrencia_id: string
          texto: string
        }
        Update: {
          autor_email?: string
          autor_nome?: string
          created_at?: string
          id?: string
          ocorrencia_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "ocorrencia_pareceres_qualidade_ocorrencia_id_fkey"
            columns: ["ocorrencia_id"]
            isOneToOne: false
            referencedRelation: "ocorrencias"
            referencedColumns: ["id"]
          },
        ]
      }
      ocorrencia_tipos: {
        Row: {
          ativo: boolean
          cor: string
          created_at: string
          descricao: string
          dono_padrao_email: string
          dono_padrao_id: string
          dono_padrao_nome: string
          eficacia_dias: number
          etapas: NonNullable<Json>
          exige_parecer_apuracao: boolean
          exige_retorno_cliente: boolean
          icone: string
          id: string
          link_externo: string
          nome: string
          ordem: number
          permite_anexos: boolean
          setor_padrao: string
          sigla: string
          sla_dias: NonNullable<Json>
          tem_julgamento: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cor?: string
          created_at?: string
          descricao?: string
          dono_padrao_email?: string
          dono_padrao_id?: string
          dono_padrao_nome?: string
          eficacia_dias?: number
          etapas?: NonNullable<Json>
          exige_parecer_apuracao?: boolean
          exige_retorno_cliente?: boolean
          icone?: string
          id?: string
          link_externo?: string
          nome: string
          ordem?: number
          permite_anexos?: boolean
          setor_padrao?: string
          sigla?: string
          sla_dias?: NonNullable<Json>
          tem_julgamento?: boolean | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cor?: string
          created_at?: string
          descricao?: string
          dono_padrao_email?: string
          dono_padrao_id?: string
          dono_padrao_nome?: string
          eficacia_dias?: number
          etapas?: NonNullable<Json>
          exige_parecer_apuracao?: boolean
          exige_retorno_cliente?: boolean
          icone?: string
          id?: string
          link_externo?: string
          nome?: string
          ordem?: number
          permite_anexos?: boolean
          setor_padrao?: string
          sigla?: string
          sla_dias?: NonNullable<Json>
          tem_julgamento?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      ocorrencias: {
        Row: {
          aberta_por_email: string
          aberta_por_id: string
          aberta_por_nome: string
          aberta_por_setor: string
          avaliacao: Json | null
          created_at: string
          dono_qualidade_em: string | null
          dono_qualidade_email: string
          dono_qualidade_id: string
          dono_qualidade_nome: string
          eficacia_dias: number
          eficacia_prevista_em: string | null
          encerrada_em: string | null
          etapa_entrou_em: string
          fluxo_versao: number
          formulario_versao: number
          id: string
          impedida_em: string | null
          impedida_motivo: string
          macro_atual: string
          numero: string
          parecer_em: string | null
          parecer_final: string
          prazo_etapa: string | null
          prioridade: string
          procedencia: string
          reaberturas: number
          responsavel_email: string
          responsavel_id: string
          responsavel_nome: string
          respostas: NonNullable<Json>
          status: string
          subetapa_atual_id: string
          subetapa_atual_nome: string
          tipo_cor: string
          tipo_id: string
          tipo_nome: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aberta_por_email?: string
          aberta_por_id?: string
          aberta_por_nome?: string
          aberta_por_setor?: string
          avaliacao?: Json | null
          created_at?: string
          dono_qualidade_em?: string | null
          dono_qualidade_email?: string
          dono_qualidade_id?: string
          dono_qualidade_nome?: string
          eficacia_dias?: number
          eficacia_prevista_em?: string | null
          encerrada_em?: string | null
          etapa_entrou_em?: string
          fluxo_versao?: number
          formulario_versao?: number
          id?: string
          impedida_em?: string | null
          impedida_motivo?: string
          macro_atual?: string
          numero?: string
          parecer_em?: string | null
          parecer_final?: string
          prazo_etapa?: string | null
          prioridade?: string
          procedencia?: string
          reaberturas?: number
          responsavel_email?: string
          responsavel_id?: string
          responsavel_nome?: string
          respostas?: NonNullable<Json>
          status?: string
          subetapa_atual_id?: string
          subetapa_atual_nome?: string
          tipo_cor?: string
          tipo_id: string
          tipo_nome?: string
          titulo: string
          updated_at?: string
        }
        Update: {
          aberta_por_email?: string
          aberta_por_id?: string
          aberta_por_nome?: string
          aberta_por_setor?: string
          avaliacao?: Json | null
          created_at?: string
          dono_qualidade_em?: string | null
          dono_qualidade_email?: string
          dono_qualidade_id?: string
          dono_qualidade_nome?: string
          eficacia_dias?: number
          eficacia_prevista_em?: string | null
          encerrada_em?: string | null
          etapa_entrou_em?: string
          fluxo_versao?: number
          formulario_versao?: number
          id?: string
          impedida_em?: string | null
          impedida_motivo?: string
          macro_atual?: string
          numero?: string
          parecer_em?: string | null
          parecer_final?: string
          prazo_etapa?: string | null
          prioridade?: string
          procedencia?: string
          reaberturas?: number
          responsavel_email?: string
          responsavel_id?: string
          responsavel_nome?: string
          respostas?: NonNullable<Json>
          status?: string
          subetapa_atual_id?: string
          subetapa_atual_nome?: string
          tipo_cor?: string
          tipo_id?: string
          tipo_nome?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      orcoins_config: {
        Row: {
          ativo: boolean
          id: boolean
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          id?: boolean
        }
        Update: {
          ativo?: boolean
          id?: boolean
        }
        Relationships: []
      }
      orcoins_lancamentos: {
        Row: {
          acao: string
          chave: string
          colaborador_email: string
          criado_em: string
          id: string
          pontos: number
        }
        ComputedFields: never
        Insert: {
          acao: string
          chave: string
          colaborador_email: string
          criado_em?: string
          id?: string
          pontos: number
        }
        Update: {
          acao?: string
          chave?: string
          colaborador_email?: string
          criado_em?: string
          id?: string
          pontos?: number
        }
        Relationships: []
      }
      pdi_objetivos: {
        Row: {
          concluido: boolean
          concluido_em: string | null
          criado_em: string
          descricao: string
          id: string
          plano_id: string
          prazo: string | null
        }
        ComputedFields: never
        Insert: {
          concluido?: boolean
          concluido_em?: string | null
          criado_em?: string
          descricao: string
          id?: string
          plano_id: string
          prazo?: string | null
        }
        Update: {
          concluido?: boolean
          concluido_em?: string | null
          criado_em?: string
          descricao?: string
          id?: string
          plano_id?: string
          prazo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pdi_objetivos_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_desenvolvimento"
            referencedColumns: ["id"]
          },
        ]
      }
      pesquisas_modelos: {
        Row: {
          created_at: string
          criado_por: string
          descricao: string
          id: string
          perguntas: NonNullable<Json>
          prazo_respostas: string | null
          titulo: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string
          descricao?: string
          id?: string
          perguntas?: NonNullable<Json>
          prazo_respostas?: string | null
          titulo?: string
        }
        Update: {
          created_at?: string
          criado_por?: string
          descricao?: string
          id?: string
          perguntas?: NonNullable<Json>
          prazo_respostas?: string | null
          titulo?: string
        }
        Relationships: []
      }
      pesquisas_respostas: {
        Row: {
          created_at: string
          id: string
          modelo_id: string
          respostas: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          modelo_id: string
          respostas?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          modelo_id?: string
          respostas?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "pesquisas_respostas_modelo_id_fkey"
            columns: ["modelo_id"]
            isOneToOne: false
            referencedRelation: "pesquisas_modelos"
            referencedColumns: ["id"]
          },
        ]
      }
      pesquisas_satisfacao: {
        Row: {
          created_at: string
          email: string
          empresa: string
          id: string
          nome_pessoa: string
          nota_atendimento: number
          nota_orientacoes: number | null
          nota_prazos: number | null
          nota_qualidade: number | null
          nota_recomendacao: number | null
          sugestao: string
          unidade: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string
          empresa?: string
          id?: string
          nome_pessoa?: string
          nota_atendimento: number
          nota_orientacoes?: number | null
          nota_prazos?: number | null
          nota_qualidade?: number | null
          nota_recomendacao?: number | null
          sugestao?: string
          unidade?: string
        }
        Update: {
          created_at?: string
          email?: string
          empresa?: string
          id?: string
          nome_pessoa?: string
          nota_atendimento?: number
          nota_orientacoes?: number | null
          nota_prazos?: number | null
          nota_qualidade?: number | null
          nota_recomendacao?: number | null
          sugestao?: string
          unidade?: string
        }
        Relationships: []
      }
      plano_comentarios: {
        Row: {
          autor_email: string
          autor_id: string
          autor_nome: string
          created_at: string
          id: string
          mensagem: string
          plano_id: string
        }
        ComputedFields: never
        Insert: {
          autor_email?: string
          autor_id?: string
          autor_nome?: string
          created_at?: string
          id?: string
          mensagem?: string
          plano_id: string
        }
        Update: {
          autor_email?: string
          autor_id?: string
          autor_nome?: string
          created_at?: string
          id?: string
          mensagem?: string
          plano_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plano_comentarios_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_de_acao"
            referencedColumns: ["id"]
          },
        ]
      }
      plano_historico: {
        Row: {
          autor_email: string
          autor_id: string
          autor_nome: string
          campo: string
          created_at: string
          de: string
          id: string
          para: string
          plano_id: string
        }
        ComputedFields: never
        Insert: {
          autor_email?: string
          autor_id?: string
          autor_nome?: string
          campo?: string
          created_at?: string
          de?: string
          id?: string
          para?: string
          plano_id: string
        }
        Update: {
          autor_email?: string
          autor_id?: string
          autor_nome?: string
          campo?: string
          created_at?: string
          de?: string
          id?: string
          para?: string
          plano_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plano_historico_plano_id_fkey"
            columns: ["plano_id"]
            isOneToOne: false
            referencedRelation: "planos_de_acao"
            referencedColumns: ["id"]
          },
        ]
      }
      plano_origens: {
        Row: {
          ativa: boolean
          created_at: string
          id: string
          nome: string
          ordem: number
        }
        ComputedFields: never
        Insert: {
          ativa?: boolean
          created_at?: string
          id: string
          nome: string
          ordem?: number
        }
        Update: {
          ativa?: boolean
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
        }
        Relationships: []
      }
      planos_de_acao: {
        Row: {
          anexos: NonNullable<Json>
          checklist: NonNullable<Json>
          codigo: string | null
          concluida_em: string | null
          created_at: string
          descricao: string
          detalhamento: string
          id: string
          justificativa: string
          origem: string
          origem_outros: string
          prazo: string | null
          prioridade: string
          progresso: number
          responsavel_email: string
          responsavel_id: string
          responsavel_nome: string
          seguidores: string[]
          seguidores_ids: string[]
          setor: string
          status: string
          suporte: string[]
          suporte_ids: string[]
          tempo_segundos: number
          timer_inicio: string | null
          titulo: string
          updated_at: string
          vinculo_id: string
          vinculo_tipo: string
        }
        ComputedFields: never
        Insert: {
          anexos?: NonNullable<Json>
          checklist?: NonNullable<Json>
          codigo?: string | null
          concluida_em?: string | null
          created_at?: string
          descricao?: string
          detalhamento?: string
          id?: string
          justificativa?: string
          origem?: string
          origem_outros?: string
          prazo?: string | null
          prioridade?: string
          progresso?: number
          responsavel_email?: string
          responsavel_id?: string
          responsavel_nome?: string
          seguidores?: string[]
          seguidores_ids?: string[]
          setor?: string
          status?: string
          suporte?: string[]
          suporte_ids?: string[]
          tempo_segundos?: number
          timer_inicio?: string | null
          titulo: string
          updated_at?: string
          vinculo_id?: string
          vinculo_tipo?: string
        }
        Update: {
          anexos?: NonNullable<Json>
          checklist?: NonNullable<Json>
          codigo?: string | null
          concluida_em?: string | null
          created_at?: string
          descricao?: string
          detalhamento?: string
          id?: string
          justificativa?: string
          origem?: string
          origem_outros?: string
          prazo?: string | null
          prioridade?: string
          progresso?: number
          responsavel_email?: string
          responsavel_id?: string
          responsavel_nome?: string
          seguidores?: string[]
          seguidores_ids?: string[]
          setor?: string
          status?: string
          suporte?: string[]
          suporte_ids?: string[]
          tempo_segundos?: number
          timer_inicio?: string | null
          titulo?: string
          updated_at?: string
          vinculo_id?: string
          vinculo_tipo?: string
        }
        Relationships: []
      }
      planos_desenvolvimento: {
        Row: {
          colaborador_email: string
          criado_em: string
          finalizado_em: string | null
          id: string
          prazo: string | null
          titulo: string
        }
        ComputedFields: never
        Insert: {
          colaborador_email: string
          criado_em?: string
          finalizado_em?: string | null
          id?: string
          prazo?: string | null
          titulo: string
        }
        Update: {
          colaborador_email?: string
          criado_em?: string
          finalizado_em?: string | null
          id?: string
          prazo?: string | null
          titulo?: string
        }
        Relationships: []
      }
      politica_documentos: {
        Row: {
          caminho: string
          created_at: string
          enviado_por_email: string
          enviado_por_nome: string
          id: string
          nome: string
          politica_id: string
          tamanho: number | null
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          caminho: string
          created_at?: string
          enviado_por_email?: string
          enviado_por_nome?: string
          id?: string
          nome: string
          politica_id: string
          tamanho?: number | null
          tipo?: string | null
        }
        Update: {
          caminho?: string
          created_at?: string
          enviado_por_email?: string
          enviado_por_nome?: string
          id?: string
          nome?: string
          politica_id?: string
          tamanho?: number | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "politica_documentos_politica_id_fkey"
            columns: ["politica_id"]
            isOneToOne: false
            referencedRelation: "politicas"
            referencedColumns: ["id"]
          },
        ]
      }
      politica_leituras: {
        Row: {
          created_at: string
          decisao: string
          id: string
          politica_id: string
          revisao_lida: number
          updated_at: string
          usuario_email: string
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decisao?: string
          id?: string
          politica_id: string
          revisao_lida?: number
          updated_at?: string
          usuario_email: string
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          decisao?: string
          id?: string
          politica_id?: string
          revisao_lida?: number
          updated_at?: string
          usuario_email?: string
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "politica_leituras_politica_id_fkey"
            columns: ["politica_id"]
            isOneToOne: false
            referencedRelation: "politicas"
            referencedColumns: ["id"]
          },
        ]
      }
      politica_sugestoes: {
        Row: {
          created_at: string
          id: string
          politica_id: string
          status: string
          sugestao: string
          updated_at: string
          usuario_email: string
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          politica_id: string
          status?: string
          sugestao: string
          updated_at?: string
          usuario_email: string
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          id?: string
          politica_id?: string
          status?: string
          sugestao?: string
          updated_at?: string
          usuario_email?: string
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "politica_sugestoes_politica_id_fkey"
            columns: ["politica_id"]
            isOneToOne: false
            referencedRelation: "politicas"
            referencedColumns: ["id"]
          },
        ]
      }
      politicas: {
        Row: {
          anexo: Json | null
          aplicabilidade: string
          aprovado_em: string | null
          aprovado_por_nome: string
          codigo: string
          created_at: string
          criado_por: string
          criado_por_nome: string
          data_postagem: string
          data_revisao: string
          data_vencimento: string
          divulgado_em: string | null
          divulgado_por_nome: string
          historico: NonNullable<Json>
          id: string
          links: string[]
          objetivo: string
          observacao_revisao: string
          parecer: Json | null
          revisao: number
          setores: string[]
          status: string
          sugestoes: NonNullable<Json>
          titulo: string
          unidades: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anexo?: Json | null
          aplicabilidade?: string
          aprovado_em?: string | null
          aprovado_por_nome?: string
          codigo: string
          created_at?: string
          criado_por?: string
          criado_por_nome?: string
          data_postagem?: string
          data_revisao?: string
          data_vencimento?: string
          divulgado_em?: string | null
          divulgado_por_nome?: string
          historico?: NonNullable<Json>
          id?: string
          links?: string[]
          objetivo?: string
          observacao_revisao?: string
          parecer?: Json | null
          revisao?: number
          setores?: string[]
          status?: string
          sugestoes?: NonNullable<Json>
          titulo: string
          unidades?: string[]
          updated_at?: string
        }
        Update: {
          anexo?: Json | null
          aplicabilidade?: string
          aprovado_em?: string | null
          aprovado_por_nome?: string
          codigo?: string
          created_at?: string
          criado_por?: string
          criado_por_nome?: string
          data_postagem?: string
          data_revisao?: string
          data_vencimento?: string
          divulgado_em?: string | null
          divulgado_por_nome?: string
          historico?: NonNullable<Json>
          id?: string
          links?: string[]
          objetivo?: string
          observacao_revisao?: string
          parecer?: Json | null
          revisao?: number
          setores?: string[]
          status?: string
          sugestoes?: NonNullable<Json>
          titulo?: string
          unidades?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      pop_anotacoes: {
        Row: {
          autor_email: string
          autor_nome: string
          created_at: string
          destinatario_email: string
          id: string
          mensagem: string
          pop_id: string
        }
        ComputedFields: never
        Insert: {
          autor_email?: string
          autor_nome?: string
          created_at?: string
          destinatario_email?: string
          id?: string
          mensagem?: string
          pop_id: string
        }
        Update: {
          autor_email?: string
          autor_nome?: string
          created_at?: string
          destinatario_email?: string
          id?: string
          mensagem?: string
          pop_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pop_anotacoes_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      pop_documentos: {
        Row: {
          caminho: string
          created_at: string
          enviado_por_email: string
          enviado_por_nome: string
          id: string
          nome: string
          pop_id: string
          tamanho: number | null
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          caminho: string
          created_at?: string
          enviado_por_email?: string
          enviado_por_nome?: string
          id?: string
          nome: string
          pop_id: string
          tamanho?: number | null
          tipo?: string | null
        }
        Update: {
          caminho?: string
          created_at?: string
          enviado_por_email?: string
          enviado_por_nome?: string
          id?: string
          nome?: string
          pop_id?: string
          tamanho?: number | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pop_documentos_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      pop_favoritos: {
        Row: {
          colaborador_id: string | null
          created_at: string
          pop_id: string
          usuario_email: string
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          colaborador_id?: string | null
          created_at?: string
          pop_id: string
          usuario_email: string
          usuario_nome?: string
        }
        Update: {
          colaborador_id?: string | null
          created_at?: string
          pop_id?: string
          usuario_email?: string
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "pop_favoritos_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pop_favoritos_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      pop_leituras: {
        Row: {
          created_at: string
          decisao: string
          id: string
          justificativa: string
          pop_id: string
          revisao_lida: number
          updated_at: string
          usuario_email: string
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decisao: string
          id?: string
          justificativa?: string
          pop_id: string
          revisao_lida?: number
          updated_at?: string
          usuario_email: string
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          decisao?: string
          id?: string
          justificativa?: string
          pop_id?: string
          revisao_lida?: number
          updated_at?: string
          usuario_email?: string
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "pop_leituras_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      pop_revisoes: {
        Row: {
          codigo: string
          conteudo: NonNullable<Json>
          created_at: string
          criado_por: string
          criado_por_nome: string
          data_revisao: string
          id: string
          observacao: string
          pop_id: string
          revisao: number
        }
        ComputedFields: never
        Insert: {
          codigo?: string
          conteudo?: NonNullable<Json>
          created_at?: string
          criado_por?: string
          criado_por_nome?: string
          data_revisao?: string
          id?: string
          observacao?: string
          pop_id: string
          revisao: number
        }
        Update: {
          codigo?: string
          conteudo?: NonNullable<Json>
          created_at?: string
          criado_por?: string
          criado_por_nome?: string
          data_revisao?: string
          id?: string
          observacao?: string
          pop_id?: string
          revisao?: number
        }
        Relationships: [
          {
            foreignKeyName: "pop_revisoes_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      pop_setores: {
        Row: {
          categoria: string
          created_at: string
          icone: string
          id: string
          nome: string
          ordem: number
          prefixo: string
        }
        ComputedFields: never
        Insert: {
          categoria: string
          created_at?: string
          icone?: string
          id: string
          nome: string
          ordem?: number
          prefixo: string
        }
        Update: {
          categoria?: string
          created_at?: string
          icone?: string
          id?: string
          nome?: string
          ordem?: number
          prefixo?: string
        }
        Relationships: []
      }
      pop_sugestoes: {
        Row: {
          created_at: string
          id: string
          pop_id: string
          status: string
          sugestao: string
          updated_at: string
          usuario_email: string
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pop_id: string
          status?: string
          sugestao: string
          updated_at?: string
          usuario_email: string
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          id?: string
          pop_id?: string
          status?: string
          sugestao?: string
          updated_at?: string
          usuario_email?: string
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "pop_sugestoes_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      pop_visualizacoes: {
        Row: {
          created_at: string
          pop_id: string
          updated_at: string
          usuario_email: string
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          pop_id: string
          updated_at?: string
          usuario_email: string
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          pop_id?: string
          updated_at?: string
          usuario_email?: string
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "pop_visualizacoes_pop_id_fkey"
            columns: ["pop_id"]
            isOneToOne: false
            referencedRelation: "pops"
            referencedColumns: ["id"]
          },
        ]
      }
      pops: {
        Row: {
          anotacoes: number
          aprovado_processo_em: string | null
          aprovado_processo_nome: string
          aprovado_processo_por: string
          aprovado_qualidade_em: string | null
          aprovado_qualidade_nome: string
          aprovado_qualidade_por: string
          arquivo: string | null
          arquivo_nome: string | null
          arquivo_path: string | null
          arquivo_tamanho: number | null
          arquivo_tipo: string | null
          cargo_responsavel: string
          categoria: string
          codigo: string
          created_at: string
          criado_por: string
          criado_por_nome: string
          data_publicacao: string | null
          data_revisao: string
          data_vencimento: string | null
          departamento: string
          descricao: string
          dia_inicio: number | null
          dificuldade: string
          documentos_gerados: string
          etapas: NonNullable<Json>
          favoritos: number
          frequencia: string
          id: string
          links_relacionados: string[]
          materiais_sistemas: string
          meta_dia: number | null
          objetivo: string
          observacao_revisao: string
          observacoes: string
          prazo_legal: string | null
          prazo_referencia: string
          regime: string
          revisao: number
          setor_id: string
          setores_responsaveis: string[]
          status: string
          titulo: string
          updated_at: string
          visualizadores: string[]
        }
        ComputedFields: never
        Insert: {
          anotacoes?: number
          aprovado_processo_em?: string | null
          aprovado_processo_nome?: string
          aprovado_processo_por?: string
          aprovado_qualidade_em?: string | null
          aprovado_qualidade_nome?: string
          aprovado_qualidade_por?: string
          arquivo?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          arquivo_tamanho?: number | null
          arquivo_tipo?: string | null
          cargo_responsavel?: string
          categoria?: string
          codigo: string
          created_at?: string
          criado_por?: string
          criado_por_nome?: string
          data_publicacao?: string | null
          data_revisao?: string
          data_vencimento?: string | null
          departamento?: string
          descricao?: string
          dia_inicio?: number | null
          dificuldade?: string
          documentos_gerados?: string
          etapas?: NonNullable<Json>
          favoritos?: number
          frequencia?: string
          id?: string
          links_relacionados?: string[]
          materiais_sistemas?: string
          meta_dia?: number | null
          objetivo?: string
          observacao_revisao?: string
          observacoes?: string
          prazo_legal?: string | null
          prazo_referencia?: string
          regime?: string
          revisao?: number
          setor_id: string
          setores_responsaveis?: string[]
          status?: string
          titulo: string
          updated_at?: string
          visualizadores?: string[]
        }
        Update: {
          anotacoes?: number
          aprovado_processo_em?: string | null
          aprovado_processo_nome?: string
          aprovado_processo_por?: string
          aprovado_qualidade_em?: string | null
          aprovado_qualidade_nome?: string
          aprovado_qualidade_por?: string
          arquivo?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          arquivo_tamanho?: number | null
          arquivo_tipo?: string | null
          cargo_responsavel?: string
          categoria?: string
          codigo?: string
          created_at?: string
          criado_por?: string
          criado_por_nome?: string
          data_publicacao?: string | null
          data_revisao?: string
          data_vencimento?: string | null
          departamento?: string
          descricao?: string
          dia_inicio?: number | null
          dificuldade?: string
          documentos_gerados?: string
          etapas?: NonNullable<Json>
          favoritos?: number
          frequencia?: string
          id?: string
          links_relacionados?: string[]
          materiais_sistemas?: string
          meta_dia?: number | null
          objetivo?: string
          observacao_revisao?: string
          observacoes?: string
          prazo_legal?: string | null
          prazo_referencia?: string
          regime?: string
          revisao?: number
          setor_id?: string
          setores_responsaveis?: string[]
          status?: string
          titulo?: string
          updated_at?: string
          visualizadores?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "pops_setor_id_fkey"
            columns: ["setor_id"]
            isOneToOne: false
            referencedRelation: "pop_setores"
            referencedColumns: ["id"]
          },
        ]
      }
      projeto_grupos: {
        Row: {
          created_at: string
          grupo_id: string
          id: string
          pode_editar: boolean
          pode_ver: boolean
          projeto_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grupo_id: string
          id?: string
          pode_editar?: boolean
          pode_ver?: boolean
          projeto_id: string
        }
        Update: {
          created_at?: string
          grupo_id?: string
          id?: string
          pode_editar?: boolean
          pode_ver?: boolean
          projeto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projeto_grupos_grupo_id_fkey"
            columns: ["grupo_id"]
            isOneToOne: false
            referencedRelation: "grupos_acessos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projeto_grupos_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos_estrategicos"
            referencedColumns: ["id"]
          },
        ]
      }
      projetos_estrategicos: {
        Row: {
          codigo: string
          created_at: string
          fim_previsto: string | null
          fim_real: string | null
          frentes: NonNullable<Json>
          grupo_alvo: string
          id: string
          inicio: string | null
          kanban_colunas: NonNullable<Json>
          nome: string
          objetivo: string
          prioridade: string
          responsavel_email: string
          responsavel_id: string
          responsavel_nome: string
          setor: string
          status: string
          swot: NonNullable<Json>
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          codigo: string
          created_at?: string
          fim_previsto?: string | null
          fim_real?: string | null
          frentes?: NonNullable<Json>
          grupo_alvo?: string
          id?: string
          inicio?: string | null
          kanban_colunas?: NonNullable<Json>
          nome: string
          objetivo?: string
          prioridade?: string
          responsavel_email?: string
          responsavel_id?: string
          responsavel_nome?: string
          setor?: string
          status?: string
          swot?: NonNullable<Json>
          tipo?: string
          updated_at?: string
        }
        Update: {
          codigo?: string
          created_at?: string
          fim_previsto?: string | null
          fim_real?: string | null
          frentes?: NonNullable<Json>
          grupo_alvo?: string
          id?: string
          inicio?: string | null
          kanban_colunas?: NonNullable<Json>
          nome?: string
          objetivo?: string
          prioridade?: string
          responsavel_email?: string
          responsavel_id?: string
          responsavel_nome?: string
          setor?: string
          status?: string
          swot?: NonNullable<Json>
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      reconhecimento_comentarios: {
        Row: {
          autor_email: string
          autor_nome: string
          criado_em: string
          id: string
          reconhecimento_id: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          autor_email: string
          autor_nome?: string
          criado_em?: string
          id?: string
          reconhecimento_id: string
          texto: string
        }
        Update: {
          autor_email?: string
          autor_nome?: string
          criado_em?: string
          id?: string
          reconhecimento_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconhecimento_comentarios_reconhecimento_id_fkey"
            columns: ["reconhecimento_id"]
            isOneToOne: false
            referencedRelation: "reconhecimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      reconhecimento_curtidas: {
        Row: {
          colaborador_email: string
          criado_em: string
          reconhecimento_id: string
        }
        ComputedFields: never
        Insert: {
          colaborador_email: string
          criado_em?: string
          reconhecimento_id: string
        }
        Update: {
          colaborador_email?: string
          criado_em?: string
          reconhecimento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reconhecimento_curtidas_reconhecimento_id_fkey"
            columns: ["reconhecimento_id"]
            isOneToOne: false
            referencedRelation: "reconhecimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      reconhecimentos: {
        Row: {
          alvo: string | null
          autor_email: string
          autor_foto: string | null
          autor_nome: string
          criado_em: string
          id: string
          mensagem: string
        }
        ComputedFields: never
        Insert: {
          alvo?: string | null
          autor_email: string
          autor_foto?: string | null
          autor_nome?: string
          criado_em?: string
          id?: string
          mensagem: string
        }
        Update: {
          alvo?: string | null
          autor_email?: string
          autor_foto?: string | null
          autor_nome?: string
          criado_em?: string
          id?: string
          mensagem?: string
        }
        Relationships: []
      }
      setores: {
        Row: {
          created_at: string
          id: string
          nome: string
          ordem: number
          permissoes: Json
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          nome: string
          ordem?: number
          permissoes?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          permissoes?: Json
          updated_at?: string
        }
        Relationships: []
      }
      sigilo_cofre: {
        Row: {
          atualizado_em: string
          dek_envolvida: string
          id: number
          iteracoes: number
          salt: string
          titulares: string[]
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          dek_envolvida: string
          id?: number
          iteracoes: number
          salt: string
          titulares: string[]
        }
        Update: {
          atualizado_em?: string
          dek_envolvida?: string
          id?: number
          iteracoes?: number
          salt?: string
          titulares?: string[]
        }
        Relationships: []
      }
      system_backups: {
        Row: {
          auth_user_count: number
          created_at: string
          created_by: string | null
          created_by_email: string | null
          error_message: string | null
          file_name: string | null
          file_path: string | null
          file_size_bytes: number | null
          id: string
          label: string | null
          row_count: number
          status: string
          table_count: number
          table_summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          auth_user_count?: number
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          error_message?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          id?: string
          label?: string | null
          row_count?: number
          status?: string
          table_count?: number
          table_summary?: NonNullable<Json>
        }
        Update: {
          auth_user_count?: number
          created_at?: string
          created_by?: string | null
          created_by_email?: string | null
          error_message?: string | null
          file_name?: string | null
          file_path?: string | null
          file_size_bytes?: number | null
          id?: string
          label?: string | null
          row_count?: number
          status?: string
          table_count?: number
          table_summary?: NonNullable<Json>
        }
        Relationships: []
      }
      tarefas_gestta: {
        Row: {
          baixado: string
          cliente: string
          cnpj_cpf: string
          competencia: string
          data_conclusao: string | null
          data_legal: string | null
          departamento: string
          feito_atrasado: string
          feito_com_multa: string
          id: string
          importado_em: string
          nome: string
          origem: string
          responsavel: string
          status: string
          tipo: string
          vencimento: string | null
        }
        ComputedFields: never
        Insert: {
          baixado?: string
          cliente?: string
          cnpj_cpf?: string
          competencia?: string
          data_conclusao?: string | null
          data_legal?: string | null
          departamento?: string
          feito_atrasado?: string
          feito_com_multa?: string
          id: string
          importado_em?: string
          nome?: string
          origem?: string
          responsavel?: string
          status?: string
          tipo?: string
          vencimento?: string | null
        }
        Update: {
          baixado?: string
          cliente?: string
          cnpj_cpf?: string
          competencia?: string
          data_conclusao?: string | null
          data_legal?: string | null
          departamento?: string
          feito_atrasado?: string
          feito_com_multa?: string
          id?: string
          importado_em?: string
          nome?: string
          origem?: string
          responsavel?: string
          status?: string
          tipo?: string
          vencimento?: string | null
        }
        Relationships: []
      }
      tipos_reuniao: {
        Row: {
          ativo: boolean
          created_at: string
          dia_previsto: number | null
          id: string
          nome: string
          participantes: NonNullable<Json>
          periodicidade: string
          signatarios: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          dia_previsto?: number | null
          id?: string
          nome: string
          participantes?: NonNullable<Json>
          periodicidade?: string
          signatarios?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          dia_previsto?: number | null
          id?: string
          nome?: string
          participantes?: NonNullable<Json>
          periodicidade?: string
          signatarios?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      unidades: {
        Row: {
          acesso: NonNullable<Json>
          cidade: string
          created_at: string
          id: string
          nome: string
          ordem: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acesso?: NonNullable<Json>
          cidade?: string
          created_at?: string
          id: string
          nome: string
          ordem?: number
          updated_at?: string
        }
        Update: {
          acesso?: NonNullable<Json>
          cidade?: string
          created_at?: string
          id?: string
          nome?: string
          ordem?: number
          updated_at?: string
        }
        Relationships: []
      }
      usuarios: {
        Row: {
          ativo: boolean
          cargo: string
          colaborador_id: string | null
          created_at: string
          email: string
          id: string
          nome: string
          role: string
          senha_alterada_em: string | null
          senha_hash: string
          senha_salt: string
          setor: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          cargo?: string
          colaborador_id?: string | null
          created_at?: string
          email: string
          id: string
          nome: string
          role?: string
          senha_alterada_em?: string | null
          senha_hash: string
          senha_salt: string
          setor?: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          cargo?: string
          colaborador_id?: string | null
          created_at?: string
          email?: string
          id?: string
          nome?: string
          role?: string
          senha_alterada_em?: string | null
          senha_hash?: string
          senha_salt?: string
          setor?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuarios_colaborador_id_fkey"
            columns: ["colaborador_id"]
            isOneToOne: false
            referencedRelation: "colaboradores"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adicionar_documento_politica: {
        Args: { email_caller: string; p_documento: Json; p_politica_id: string }
        Returns: {
          caminho: string
          created_at: string
          enviado_por_email: string
          enviado_por_nome: string
          id: string
          nome: string
          politica_id: string
          tamanho: number | null
          tipo: string | null
        }
        SetofOptions: {
          from: "*"
          to: "politica_documentos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      adicionar_documento_pop: {
        Args: { email_caller: string; p_documento: Json; p_pop_id: string }
        Returns: {
          caminho: string
          created_at: string
          enviado_por_email: string
          enviado_por_nome: string
          id: string
          nome: string
          pop_id: string
          tamanho: number | null
          tipo: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pop_documentos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_list_user_assignments: {
        Args: { _user_id: string }
        Returns: {
          id: string
          kind: string
          status: string
          title: string
        }[]
      }
      admin_transfer_assignments: {
        Args: { _from: string; _items: Json; _to: string }
        Returns: number
      }
      arquivar_almoxarifado: { Args: Record<PropertyKey, never>; Returns: Json }
      atualizar_agenda_evento: {
        Args: {
          email_caller: string
          evento_id: string
          p_convidados?: Json
          p_data_evento: string
          p_descricao?: string
          p_hora_fim?: string
          p_hora_inicio?: string
          p_titulo: string
        }
        Returns: {
          convidados: NonNullable<Json>
          created_at: string
          criado_por: string
          data_evento: string
          descricao: string
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          realizada: boolean
          titulo: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agenda_eventos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      atualizar_ata: {
        Args: {
          ata_id: string
          data_reuniao: string
          documento?: Json
          email_caller: string
          texto?: string
          titulo: string
        }
        Returns: {
          created_at: string
          criado_por: string
          data_reuniao: string
          documento: NonNullable<Json>
          id: string
          origem: string
          status: string
          texto: string
          tipo_reuniao: string | null
          titulo: string
          updated_at: string
          versao: number
        }
        SetofOptions: {
          from: "*"
          to: "atas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      atualizar_tipo_reuniao: {
        Args: {
          dia_previsto: number
          email_caller: string
          id: string
          nome: string
          participantes?: Json
          periodicidade: string
          signatarios?: Json
        }
        Returns: {
          ativo: boolean
          created_at: string
          dia_previsto: number | null
          id: string
          nome: string
          participantes: NonNullable<Json>
          periodicidade: string
          signatarios: NonNullable<Json>
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tipos_reuniao"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      backup_dump_table: { Args: { p_table: string }; Returns: Json }
      backup_list_tables: {
        Args: Record<PropertyKey, never>
        Returns: {
          table_name: string
        }[]
      }
      convite_criar: {
        Args: {
          p_colaborador_id: string
          p_dias?: number
          p_token_hash: string
        }
        Returns: string
      }
      convite_resgatar: {
        Args: { p_hash: string; p_salt: string; p_token_hash: string }
        Returns: boolean
      }
      convite_validar: {
        Args: { p_token_hash: string }
        Returns: {
          email: string
          expira_em: string
          nome: string
        }[]
      }
      convocados_da_ata: { Args: { ata_id: string }; Returns: string[] }
      criar_agenda_evento: {
        Args: {
          convidados?: Json
          data_evento: string
          descricao?: string
          email_caller: string
          hora_fim?: string
          hora_inicio?: string
          titulo: string
        }
        Returns: {
          convidados: NonNullable<Json>
          created_at: string
          criado_por: string
          data_evento: string
          descricao: string
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          realizada: boolean
          titulo: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "agenda_eventos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      criar_ata: {
        Args: {
          data_reuniao: string
          documento?: Json
          email_caller: string
          origem: string
          texto?: string
          tipo_reuniao: string
          titulo: string
        }
        Returns: {
          created_at: string
          criado_por: string
          data_reuniao: string
          documento: NonNullable<Json>
          id: string
          origem: string
          status: string
          texto: string
          tipo_reuniao: string | null
          titulo: string
          updated_at: string
          versao: number
        }
        SetofOptions: {
          from: "*"
          to: "atas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      criar_tipo_reuniao: {
        Args: {
          dia_previsto: number
          email_caller: string
          nome: string
          participantes?: Json
          periodicidade: string
          signatarios?: Json
        }
        Returns: {
          ativo: boolean
          created_at: string
          dia_previsto: number | null
          id: string
          nome: string
          participantes: NonNullable<Json>
          periodicidade: string
          signatarios: NonNullable<Json>
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tipos_reuniao"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      efetivar_ata: {
        Args: { ata_id: string; email_caller: string }
        Returns: number
      }
      eh_participante_do_tipo: {
        Args: { tipo_id: string; usuario_id: string }
        Returns: boolean
      }
      excluir_agenda_evento: {
        Args: { email_caller: string; evento_id: string }
        Returns: undefined
      }
      excluir_parecer_qualidade: {
        Args: { email_caller: string; parecer_id: string }
        Returns: undefined
      }
      grupo_acesso_ajustar_membros: {
        Args: { p_antigo: string; p_novo: string }
        Returns: undefined
      }
      grupo_acesso_excluir: {
        Args: { p_email: string; p_id: string }
        Returns: undefined
      }
      grupo_acesso_pode_gerenciar: {
        Args: { p_email: string }
        Returns: boolean
      }
      grupo_acesso_salvar: {
        Args: {
          p_descricao: string
          p_email: string
          p_id: string
          p_modulos: Json
          p_nome: string
        }
        Returns: {
          created_at: string
          descricao: string
          id: string
          modulos_perm: NonNullable<Json>
          nome: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "grupos_acessos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hippocampus_vault_add: {
        Args: { p_content: string; p_keyword: string; p_title: string }
        Returns: {
          content: string
          created_at: string
          created_by: string | null
          id: string
          title: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "hippocampus_vault_items"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      hippocampus_vault_check_member: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      hippocampus_vault_delete: {
        Args: { p_id: string; p_keyword: string }
        Returns: undefined
      }
      hippocampus_vault_list: {
        Args: { p_keyword: string }
        Returns: {
          content: string
          created_at: string
          created_by: string | null
          id: string
          title: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "hippocampus_vault_items"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      hippocampus_vault_set_keyword: {
        Args: { p_keyword: string }
        Returns: undefined
      }
      hippocampus_vault_status: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      hippocampus_vault_verify: {
        Args: { p_keyword: string }
        Returns: undefined
      }
      is_super_deleter: { Args: Record<PropertyKey, never>; Returns: boolean }
      listar_agenda_eventos: {
        Args: { email_caller: string }
        Returns: {
          convidados: NonNullable<Json>
          created_at: string
          criado_por: string
          data_evento: string
          descricao: string
          hora_fim: string | null
          hora_inicio: string | null
          id: string
          realizada: boolean
          titulo: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "agenda_eventos"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      marcar_agenda_evento_realizada: {
        Args: { email_caller: string; evento_id: string; marcar: boolean }
        Returns: undefined
      }
      mudar_ativo_tipo_reuniao: {
        Args: { ativo?: boolean; email_caller: string; id: string }
        Returns: {
          ativo: boolean
          created_at: string
          dia_previsto: number | null
          id: string
          nome: string
          participantes: NonNullable<Json>
          periodicidade: string
          signatarios: NonNullable<Json>
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tipos_reuniao"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mudar_status_acao: {
        Args: { acao_id: string; email_caller: string; novo_status: string }
        Returns: undefined
      }
      orcoins_conceder: {
        Args: {
          p_acao: string
          p_chave: string
          p_email: string
          p_pontos: number
        }
        Returns: boolean
      }
      orcoins_meu_saldo: { Args: Record<PropertyKey, never>; Returns: number }
      orcoins_registrar_acesso_diario: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      pode_configurar_ocorrencias: {
        Args: { email_caller: string }
        Returns: boolean
      }
      pode_criar_ata: {
        Args: { email_caller: string; origem: string; tipo_id: string }
        Returns: boolean
      }
      pode_editar_ata: {
        Args: { ata_id: string; email_caller: string }
        Returns: boolean
      }
      pode_gerenciar_documentos_pop: {
        Args: { email_caller: string }
        Returns: boolean
      }
      pode_gerenciar_tipos_reuniao: {
        Args: { email_caller: string }
        Returns: boolean
      }
      pode_gerir_acervo: { Args: Record<PropertyKey, never>; Returns: boolean }
      pop_recalcular_contadores: { Args: { alvo: string }; Returns: undefined }
      primeiro_acesso_solicitar: {
        Args: { p_email: string; p_token_hash: string }
        Returns: string
      }
      redefinir_senha_solicitar: {
        Args: { p_email: string; p_token_hash: string }
        Returns: string
      }
      registrar_ciencia: {
        Args: {
          ata_id: string
          decisao: string
          email_caller: string
          motivo?: string
        }
        Returns: string
      }
      remover_documento_politica: {
        Args: { email_caller: string; p_documento_id: string }
        Returns: string
      }
      remover_documento_pop: {
        Args: { email_caller: string; p_documento_id: string }
        Returns: string
      }
      salvar_leitura_assistida: {
        Args: {
          acoes?: Json
          ata_id: string
          email_caller: string
          setores?: Json
        }
        Returns: undefined
      }
      setor_id_por_nome: { Args: { nome: string }; Returns: string }
      setor_renomear_em_tudo: {
        Args: { p_antigo: string; p_novo: string }
        Returns: undefined
      }
      tarefas_gestta_faixas: {
        Args: { partes: number }
        Returns: {
          id_inicio: string
        }[]
      }
      tarefas_gestta_resumo: {
        Args: Record<PropertyKey, never>
        Returns: {
          total: number
          ultima: string
        }[]
      }
      usuario_ativo: { Args: Record<PropertyKey, never>; Returns: boolean }
      usuario_id_por_email: { Args: { email: string }; Returns: string }
      voltar_ata_rascunho: {
        Args: { ata_id: string; email_caller: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
