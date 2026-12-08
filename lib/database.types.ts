export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      whatsapp_lotes_pagamento: {
        Row: { id: string; obra_id: string; conta_bancaria_id: string; valor_pago: number; valor_notas: number; data_pagamento: string; motivo_diferenca: string | null; assinatura: string; criado_em: string };
        Insert: { id?: string; obra_id: string; conta_bancaria_id: string; valor_pago: number; valor_notas: number; data_pagamento: string; motivo_diferenca?: string | null; assinatura: string; criado_em?: string };
        Update: Partial<Database["public"]["Tables"]["whatsapp_lotes_pagamento"]["Insert"]>;
        Relationships: [];
      };
      whatsapp_lote_documentos: {
        Row: { hash: string; lote_id: string; tipo: string; storage_bucket: string; storage_path: string; numero_documento: string | null; valor: number; data: string };
        Insert: { hash: string; lote_id: string; tipo: string; storage_bucket: string; storage_path: string; numero_documento?: string | null; valor: number; data: string };
        Update: Partial<Database["public"]["Tables"]["whatsapp_lote_documentos"]["Insert"]>;
        Relationships: [];
      };
portal_visita_eventos: {Row:{id:number;link_id:string;evento:string;criado_em:string};Insert:{id?:number;link_id:string;evento:string;criado_em?:string};Update:Partial<Database['public']['Tables']['portal_visita_eventos']['Insert']>;Relationships:[]};
portal_visita_sessoes: {Row:{token_hash:string;link_id:string;expira_em:string};Insert:{token_hash:string;link_id:string;expira_em:string};Update:Partial<Database['public']['Tables']['portal_visita_sessoes']['Insert']>;Relationships:[]};
portal_links_visita: {Row:{id:string;obra_id:string;titulo:string;token_hash:string;senha_hash:string;revisoes:string[];evolucao:boolean;download:boolean;expira_em:string;revogado:boolean;criado_por:string;criado_em:string;janela:string;tentativas:number};Insert:{id?:string;obra_id:string;titulo:string;token_hash:string;senha_hash:string;revisoes:string[];evolucao:boolean;download:boolean;expira_em:string;revogado?:boolean;criado_por:string;criado_em?:string;janela?:string;tentativas?:number};Update:Partial<Database['public']['Tables']['portal_links_visita']['Insert']>;Relationships:[]};
portal_viewer_registros: {Row:{id:string;obra_id:string;tipo:string;titulo:string;modelos:string[];dados:Json;publicado:boolean;arquivado:boolean;criado_por:string;atualizado_em:string};Insert:{id?:string;obra_id:string;tipo:string;titulo:string;modelos:string[];dados:Json;publicado?:boolean;arquivado?:boolean;criado_por:string;atualizado_em?:string};Update:Partial<Database['public']['Tables']['portal_viewer_registros']['Insert']>;Relationships:[]};
portal_modelos_alinhamento: {Row: {obra_id:string;modelo_id:string;transformacao:Json;}; Insert: {obra_id:string;modelo_id:string;transformacao:Json;}; Update: Partial<Database["public"]["Tables"]["portal_modelos_alinhamento"]["Insert"]>; Relationships: [];};
portal_elemento_documentos: {Row: {obra_id:string;elemento:string;revisao_id:string;}; Insert: {obra_id:string;elemento:string;revisao_id:string;}; Update: Partial<Database["public"]["Tables"]["portal_elemento_documentos"]["Insert"]>; Relationships: [];};

portal_contas: {Row: {usuario_id:string;cliente_id:string;created_at:string;}; Insert: {usuario_id:string;cliente_id:string;created_at?:string;}; Update: Partial<Database["public"]["Tables"]["portal_contas"]["Insert"]>; Relationships: [];};
portal_publicacoes: {Row: {obra_id:string;resumo:string;progresso:number|null;orcamento:number|null;gastos:number|null;atualizado_em:string;}; Insert: {obra_id:string;resumo?:string;progresso?:number|null;orcamento?:number|null;gastos?:number|null;atualizado_em?:string;}; Update: Partial<Database["public"]["Tables"]["portal_publicacoes"]["Insert"]>; Relationships: [];};
portal_versoes_publicadas: {Row: {revisao_id:string;publicado_em:string;}; Insert: {revisao_id:string;publicado_em?:string;}; Update: Partial<Database["public"]["Tables"]["portal_versoes_publicadas"]["Insert"]>; Relationships: [];};
portal_visualizacoes: {Row: {revisao_id:string;arquivo_id:string;}; Insert: {revisao_id:string;arquivo_id:string;}; Update: Partial<Database["public"]["Tables"]["portal_visualizacoes"]["Insert"]>; Relationships: [];};

      portal_clientes: {Row: {id:string; nome:string; email:string|null; telefone:string|null; ativo:boolean; created_at:string;}; Insert: {id?:string; nome:string; email?:string|null; telefone?:string|null; ativo?:boolean; created_at?:string;}; Update: Partial<Database["public"]["Tables"]["portal_clientes"]["Insert"]>; Relationships: [];};
      portal_cliente_obras: {Row: {cliente_id:string; obra_id:string; created_at:string;}; Insert: {cliente_id:string; obra_id:string; created_at?:string;}; Update: Partial<Database["public"]["Tables"]["portal_cliente_obras"]["Insert"]>; Relationships: [];};
      portal_documentos: {Row: {id:string; obra_id:string; titulo:string; disciplina:string; created_at:string;}; Insert: {id?:string; obra_id:string; titulo:string; disciplina?:string; created_at?:string;}; Update: Partial<Database["public"]["Tables"]["portal_documentos"]["Insert"]>; Relationships: [];};
      portal_revisoes: {Row: {id:string; documento_id:string; arquivo_id:string; numero:number; observacao:string; criado_por:string; created_at:string;}; Insert: {id?:string; documento_id:string; arquivo_id:string; numero:number; observacao?:string; criado_por:string; created_at?:string;}; Update: Partial<Database["public"]["Tables"]["portal_revisoes"]["Insert"]>; Relationships: [];};

      obras: {
        Row: {
          id: string;
          nome: string;
          orcamento_total: number;
          data_inicio: string | null;
          status: "ativa" | "concluida";
          categoria_medicao_padrao_id: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          orcamento_total?: number;
          data_inicio?: string | null;
          status?: "ativa" | "concluida";
          categoria_medicao_padrao_id?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["obras"]["Insert"]>;
        Relationships: [];
      };
      categorias: {
        Row: {
          id: string;
          nome: string;
          usa_etapa: boolean;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          usa_etapa?: boolean;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["categorias"]["Insert"]>;
        Relationships: [];
      };
      etapas: {
        Row: {
          id: string;
          nome: string;
          ordem: number;
          obra_id: string | null;
          valor_orcado: number | null;
          fornecedor_id: string | null;
          situacao_qualidade: string;
          checklist_template_id: string | null;
          data_inicio_prevista: string | null;
          data_fim_prevista: string | null;
          data_conclusao_real: string | null;
          percentual_executado: number;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          ordem?: number;
          obra_id?: string | null;
          valor_orcado?: number | null;
          fornecedor_id?: string | null;
          situacao_qualidade?: string;
          checklist_template_id?: string | null;
          data_inicio_prevista?: string | null;
          data_fim_prevista?: string | null;
          data_conclusao_real?: string | null;
          percentual_executado?: number;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["etapas"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "etapas_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "etapas_fornecedor_id_fkey";
            columns: ["fornecedor_id"];
            isOneToOne: false;
            referencedRelation: "fornecedores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "etapas_checklist_template_id_fkey";
            columns: ["checklist_template_id"];
            isOneToOne: false;
            referencedRelation: "checklist_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      etapa_distribuicao_mensal: {
        Row: {
          id: string;
          etapa_id: string;
          mes: string;
          percentual: number;
          duracao_dias: number;
          observacao: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          etapa_id: string;
          mes: string;
          percentual?: number;
          duracao_dias?: number;
          observacao?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["etapa_distribuicao_mensal"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "etapa_distribuicao_mensal_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
        ];
      };
      materiais: {
        Row: {
          id: string;
          nome: string;
          categoria_id: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          categoria_id?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["materiais"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "materiais_categoria_id_fkey";
            columns: ["categoria_id"];
            isOneToOne: false;
            referencedRelation: "categorias";
            referencedColumns: ["id"];
          },
        ];
      };
      fornecedores: {
        Row: {
          id: string;
          nome: string;
          contato: string | null;
          cnpj: string | null;
          cpf: string | null;
          chave_pix: string | null;
          conta_banco: string | null;
          conta_agencia: string | null;
          conta_numero: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          contato?: string | null;
          cnpj?: string | null;
          cpf?: string | null;
          chave_pix?: string | null;
          conta_banco?: string | null;
          conta_agencia?: string | null;
          conta_numero?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["fornecedores"]["Insert"]
        >;
        Relationships: [];
      };
      despesas: {
        Row: {
          lote_pagamento_id: string | null;
          id: string;
          obra_id: string | null;
          categoria_id: string;
          etapa_id: string | null;
          material_id: string | null;
          fornecedor_id: string | null;
          conta_bancaria_id: string | null;
          descricao: string | null;
          valor: number;
          quantidade: number | null;
          valor_unitario: number | null;
          data: string;
          origem: "whatsapp" | "dashboard";
          criado_por_telefone: string | null;
          criado_por_nome: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          lote_pagamento_id?: string | null;
          id?: string;
          obra_id?: string | null;
          categoria_id: string;
          etapa_id?: string | null;
          material_id?: string | null;
          fornecedor_id?: string | null;
          conta_bancaria_id?: string | null;
          descricao?: string | null;
          valor: number;
          quantidade?: number | null;
          valor_unitario?: number | null;
          data?: string;
          origem?: "whatsapp" | "dashboard";
          criado_por_telefone?: string | null;
          criado_por_nome?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["despesas"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "despesas_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "despesas_categoria_id_fkey";
            columns: ["categoria_id"];
            isOneToOne: false;
            referencedRelation: "categorias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "despesas_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "despesas_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "materiais";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "despesas_fornecedor_id_fkey";
            columns: ["fornecedor_id"];
            isOneToOne: false;
            referencedRelation: "fornecedores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "despesas_conta_bancaria_id_fkey";
            columns: ["conta_bancaria_id"];
            isOneToOne: false;
            referencedRelation: "contas_bancarias";
            referencedColumns: ["id"];
          },
        ];
      };
      contas_bancarias: {
        Row: {
          id: string;
          nome: string;
          banco: string | null;
          agencia: string | null;
          numero: string | null;
          titular: string | null;
          documento: string | null;
          saldo_inicial: number;
          tipo: "corrente" | "investimento";
          data_saldo_inicial: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          banco?: string | null;
          agencia?: string | null;
          numero?: string | null;
          titular?: string | null;
          documento?: string | null;
          saldo_inicial?: number;
          tipo?: "corrente" | "investimento";
          data_saldo_inicial?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["contas_bancarias"]["Insert"]
        >;
        Relationships: [];
      };
      despesa_comprovantes: {
        Row: {
          id: string;
          despesa_id: string | null;
          tipo_documento: "documento_cobranca" | "comprovante_pagamento" | "outro";
          whatsapp_media_id: string | null;
          storage_bucket: string;
          storage_path: string;
          mime_type: string;
          nome_arquivo: string | null;
          conta_origem_banco: string | null;
          conta_origem_titular: string | null;
          conta_origem_documento: string | null;
          conta_origem_agencia: string | null;
          conta_origem_numero: string | null;
          metodo_pagamento: string | null;
          numero_documento: string | null;
          valor_desconto: number | null;
          valor_itens_original: number | null;
          origem: "whatsapp" | "dashboard";
          created_at: string;
        };
        Insert: {
          id?: string;
          despesa_id?: string | null;
          tipo_documento?: "documento_cobranca" | "comprovante_pagamento" | "outro";
          whatsapp_media_id?: string | null;
          storage_bucket?: string;
          storage_path: string;
          mime_type: string;
          nome_arquivo?: string | null;
          numero_documento?: string | null;
          conta_origem_banco?: string | null;
          conta_origem_titular?: string | null;
          conta_origem_documento?: string | null;
          conta_origem_agencia?: string | null;
          conta_origem_numero?: string | null;
          metodo_pagamento?: string | null;
          valor_desconto?: number | null;
          valor_itens_original?: number | null;
          origem?: "whatsapp" | "dashboard";
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["despesa_comprovantes"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "despesa_comprovantes_despesa_id_fkey";
            columns: ["despesa_id"];
            isOneToOne: false;
            referencedRelation: "despesas";
            referencedColumns: ["id"];
          },
        ];
      };
      whatsapp_sessions: {
        Row: {
          telefone: string;
          estado_atual: string;
          dados_coletados: Json;
          updated_at: string;
        };
        Insert: {
          telefone: string;
          estado_atual?: string;
          dados_coletados?: Json;
          updated_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["whatsapp_sessions"]["Insert"]
        >;
        Relationships: [];
      };
      usuarios_whatsapp: {
        Row: {
          telefone: string;
          nome: string;
          ativo: boolean;
          dono: boolean;
          limitar_obras: boolean;
          created_at: string;
        };
        Insert: {
          telefone: string;
          nome: string;
          ativo?: boolean;
          dono?: boolean;
          limitar_obras?: boolean;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["usuarios_whatsapp"]["Insert"]
        >;
        Relationships: [];
      };
      usuarios_whatsapp_obras: {
        Row: { telefone: string; obra_id: string; created_at: string };
        Insert: { telefone: string; obra_id: string; created_at?: string };
        Update: Partial<Database["public"]["Tables"]["usuarios_whatsapp_obras"]["Insert"]>;
        Relationships: [];
      };
      whatsapp_mensagens_processadas: {
        Row: {
          wamid: string;
          created_at: string;
        };
        Insert: {
          wamid: string;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["whatsapp_mensagens_processadas"]["Insert"]
        >;
        Relationships: [];
      };
      conciliacao_regras: {
        Row: {
          id: string;
          chave: string;
          acao: "ignorar" | "lancar";
          obra_id: string | null;
          categoria_id: string | null;
          fornecedor_id: string | null;
          exemplo: string | null;
          vezes_usada: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          chave: string;
          acao: "ignorar" | "lancar";
          obra_id?: string | null;
          categoria_id?: string | null;
          fornecedor_id?: string | null;
          exemplo?: string | null;
          vezes_usada?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["conciliacao_regras"]["Insert"]>;
        Relationships: [];
      };
      saude_canais: {
        Row: {
          canal: string;
          ok: boolean;
          detalhe: string | null;
          mudou_em: string;
          ultimo_aviso_em: string | null;
        };
        Insert: {
          canal: string;
          ok: boolean;
          detalhe?: string | null;
          mudou_em?: string;
          ultimo_aviso_em?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["saude_canais"]["Insert"]>;
        Relationships: [];
      };
      google_conexao: {
        Row: {
          id: boolean;
          refresh_token: string;
          email: string | null;
          conectado_em: string;
        };
        Insert: {
          id?: boolean;
          refresh_token: string;
          email?: string | null;
          conectado_em?: string;
        };
        Update: Partial<Database["public"]["Tables"]["google_conexao"]["Insert"]>;
        Relationships: [];
      };
      vendas: {
        Row: {
          id: string;
          obra_id: string | null;
          cliente_nome: string;
          cliente_telefone: string | null;
          cliente_documento: string | null;
          unidade: string | null;
          valor_total: number;
          data_contrato: string | null;
          observacao: string | null;
          status: "ativa" | "quitada" | "cancelada";
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          obra_id?: string | null;
          cliente_nome: string;
          cliente_telefone?: string | null;
          cliente_documento?: string | null;
          unidade?: string | null;
          valor_total: number;
          data_contrato?: string | null;
          observacao?: string | null;
          status?: "ativa" | "quitada" | "cancelada";
          created_at?: string;
          created_by?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["vendas"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "vendas_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
        ];
      };
      parcelas_venda: {
        Row: {
          id: string;
          venda_id: string;
          numero: number;
          tipo: "entrada" | "parcela" | "intermediaria" | "chaves" | "outra";
          vencimento: string;
          valor: number;
          status: "a_receber" | "recebida" | "cancelada";
          recebido_em: string | null;
          valor_recebido: number | null;
          conta_bancaria_id: string | null;
          aviso_enviado_em: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          venda_id: string;
          numero?: number;
          tipo?: "entrada" | "parcela" | "intermediaria" | "chaves" | "outra";
          vencimento: string;
          valor: number;
          status?: "a_receber" | "recebida" | "cancelada";
          recebido_em?: string | null;
          valor_recebido?: number | null;
          conta_bancaria_id?: string | null;
          aviso_enviado_em?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["parcelas_venda"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "parcelas_venda_venda_id_fkey";
            columns: ["venda_id"];
            isOneToOne: false;
            referencedRelation: "vendas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "parcelas_venda_conta_bancaria_id_fkey";
            columns: ["conta_bancaria_id"];
            isOneToOne: false;
            referencedRelation: "contas_bancarias";
            referencedColumns: ["id"];
          },
        ];
      };
      saldos_conta: {
        Row: {
          id: string;
          conta_bancaria_id: string;
          data: string;
          valor: number;
          observacao: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conta_bancaria_id: string;
          data: string;
          valor: number;
          observacao?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["saldos_conta"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "saldos_conta_conta_bancaria_id_fkey";
            columns: ["conta_bancaria_id"];
            isOneToOne: false;
            referencedRelation: "contas_bancarias";
            referencedColumns: ["id"];
          },
        ];
      };
      arquivo_pastas: {
        Row: {
          id: string;
          area: "obra" | "licitacao" | "empresa" | "pessoal";
          obra_id: string | null;
          pasta: string | null;
          tipo: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          area: "obra" | "licitacao" | "empresa" | "pessoal";
          obra_id?: string | null;
          pasta?: string | null;
          tipo?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["arquivo_pastas"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "arquivo_pastas_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
        ];
      };
      arquivos: {
        Row: {
          id: string;
          area: "obra" | "licitacao" | "empresa" | "pessoal";
          obra_id: string | null;
          pasta: string | null;
          tipo: string;
          nome: string;
          descricao: string | null;
          texto_busca: string | null;
          nome_arquivo: string | null;
          storage_bucket: string;
          storage_path: string;
          mime_type: string | null;
          tamanho_bytes: number | null;
          validade: string | null;
          avisar_dias_antes: number;
          aviso_antecipado_em: string | null;
          aviso_vencimento_em: string | null;
          origem: string;
          enviado_por: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          area?: "obra" | "licitacao" | "empresa" | "pessoal";
          obra_id?: string | null;
          pasta?: string | null;
          tipo?: string;
          nome: string;
          descricao?: string | null;
          texto_busca?: string | null;
          nome_arquivo?: string | null;
          storage_bucket?: string;
          storage_path: string;
          mime_type?: string | null;
          tamanho_bytes?: number | null;
          validade?: string | null;
          avisar_dias_antes?: number;
          aviso_antecipado_em?: string | null;
          aviso_vencimento_em?: string | null;
          origem?: string;
          enviado_por?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["arquivos"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "arquivos_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
        ];
      };
      compromissos: {
        Row: {
          id: string;
          telefone: string;
          titulo: string;
          local: string | null;
          inicio: string;
          lembrar_min_antes: number;
          lembrete_enviado_em: string | null;
          status: "agendado" | "cancelado" | "concluido";
          origem: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          telefone: string;
          titulo: string;
          local?: string | null;
          inicio: string;
          lembrar_min_antes?: number;
          lembrete_enviado_em?: string | null;
          status?: "agendado" | "cancelado" | "concluido";
          origem?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["compromissos"]["Insert"]>;
        Relationships: [];
      };
      eventos_meta: {
        Row: {
          id: string;
          recebido_em: string;
          campo: string;
          evento: string;
          resumo: string;
          importante: boolean;
          payload: Json | null;
        };
        Insert: {
          id?: string;
          recebido_em?: string;
          campo: string;
          evento: string;
          resumo: string;
          importante?: boolean;
          payload?: Json | null;
        };
        Update: Partial<Database["public"]["Tables"]["eventos_meta"]["Insert"]>;
        Relationships: [];
      };
      icones_personalizados: {
        Row: {
          nome_normalizado: string;
          nome: string;
          svg: string;
          created_at: string;
        };
        Insert: {
          nome_normalizado: string;
          nome: string;
          svg: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["icones_personalizados"]["Insert"]>;
        Relationships: [];
      };
      leituras_pendentes: {
        Row: {
          id: string;
          telefone: string;
          comprovante: Json;
          forcar_nova_despesa: boolean;
          tentativas: number;
          status: "pendente" | "processando" | "concluida" | "desistiu";
          ultimo_erro: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          telefone: string;
          comprovante: Json;
          forcar_nova_despesa?: boolean;
          tentativas?: number;
          status?: "pendente" | "processando" | "concluida" | "desistiu";
          ultimo_erro?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["leituras_pendentes"]["Insert"]>;
        Relationships: [];
      };
      configuracoes_notificacao: {
        Row: {
          id: boolean;
          numero_whatsapp: string | null;
          notificar_atraso: boolean;
          notificar_estouro: boolean;
          notificar_saldo_negativo: boolean;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          numero_whatsapp?: string | null;
          notificar_atraso?: boolean;
          notificar_estouro?: boolean;
          notificar_saldo_negativo?: boolean;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["configuracoes_notificacao"]["Insert"]>;
        Relationships: [];
      };
      atividades: {
        Row: {
          id: string;
          tipo: "criacao" | "edicao" | "exclusao";
          entidade:
            | "despesa"
            | "obra"
            | "categoria"
            | "material"
            | "fornecedor"
            | "orcamento"
            | "usuario_whatsapp"
            | "medicao"
            | "contrato_fornecedor"
            | "cronograma_template"
            | "checklist_template"
            | "conta_bancaria"
            | "etapa"
            | "extrato_bancario"
            | "conta_a_pagar";
          entidade_id: string | null;
          origem: "whatsapp" | "dashboard";
          autor_telefone: string | null;
          autor_nome: string | null;
          resumo: string;
          dados_antes: Json | null;
          dados_depois: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tipo: "criacao" | "edicao" | "exclusao";
          entidade:
            | "despesa"
            | "obra"
            | "categoria"
            | "material"
            | "fornecedor"
            | "orcamento"
            | "usuario_whatsapp"
            | "medicao"
            | "contrato_fornecedor"
            | "cronograma_template"
            | "checklist_template"
            | "conta_bancaria"
            | "etapa"
            | "extrato_bancario"
            | "conta_a_pagar";
          entidade_id?: string | null;
          origem: "whatsapp" | "dashboard";
          autor_telefone?: string | null;
          autor_nome?: string | null;
          resumo: string;
          dados_antes?: Json | null;
          dados_depois?: Json | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["atividades"]["Insert"]>;
        Relationships: [];
      };
      checklist_templates: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["checklist_templates"]["Insert"]
        >;
        Relationships: [];
      };
      checklist_itens: {
        Row: {
          id: string;
          template_id: string;
          descricao: string;
          critico: boolean;
          ordem: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          template_id: string;
          descricao: string;
          critico?: boolean;
          ordem?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["checklist_itens"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "checklist_itens_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "checklist_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      inspecoes: {
        Row: {
          id: string;
          etapa_id: string;
          template_id: string | null;
          resultado: "aprovado" | "pendente" | "reprovado";
          observacao: string | null;
          inspecionado_por: string | null;
          origem: "dashboard";
          created_at: string;
        };
        Insert: {
          id?: string;
          etapa_id: string;
          template_id?: string | null;
          resultado: "aprovado" | "pendente" | "reprovado";
          observacao?: string | null;
          inspecionado_por?: string | null;
          origem?: "dashboard";
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["inspecoes"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "inspecoes_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inspecoes_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "checklist_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      inspecao_respostas: {
        Row: {
          id: string;
          inspecao_id: string;
          checklist_item_id: string;
          resposta: "aprovado" | "pendente" | "reprovado" | "nao_aplica";
          created_at: string;
        };
        Insert: {
          id?: string;
          inspecao_id: string;
          checklist_item_id: string;
          resposta: "aprovado" | "pendente" | "reprovado" | "nao_aplica";
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["inspecao_respostas"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "inspecao_respostas_inspecao_id_fkey";
            columns: ["inspecao_id"];
            isOneToOne: false;
            referencedRelation: "inspecoes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inspecao_respostas_checklist_item_id_fkey";
            columns: ["checklist_item_id"];
            isOneToOne: false;
            referencedRelation: "checklist_itens";
            referencedColumns: ["id"];
          },
        ];
      };
      inspecao_evidencias: {
        Row: {
          id: string;
          inspecao_id: string;
          storage_bucket: string;
          storage_path: string;
          mime_type: string;
          nome_arquivo: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          inspecao_id: string;
          storage_bucket?: string;
          storage_path: string;
          mime_type: string;
          nome_arquivo?: string | null;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["inspecao_evidencias"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "inspecao_evidencias_inspecao_id_fkey";
            columns: ["inspecao_id"];
            isOneToOne: false;
            referencedRelation: "inspecoes";
            referencedColumns: ["id"];
          },
        ];
      };
      medicoes: {
        Row: {
          id: string;
          obra_id: string;
          categoria_id: string;
          periodo_inicio: string;
          periodo_fim: string;
          status: "preparada" | "aprovada" | "paga";
          valor_total: number;
          observacao: string | null;
          criado_por: string | null;
          aprovado_por: string | null;
          aprovado_em: string | null;
          pago_em: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          obra_id: string;
          categoria_id: string;
          periodo_inicio: string;
          periodo_fim: string;
          status?: "preparada" | "aprovada" | "paga";
          valor_total?: number;
          observacao?: string | null;
          criado_por?: string | null;
          aprovado_por?: string | null;
          aprovado_em?: string | null;
          pago_em?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["medicoes"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "medicoes_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "medicoes_categoria_id_fkey";
            columns: ["categoria_id"];
            isOneToOne: false;
            referencedRelation: "categorias";
            referencedColumns: ["id"];
          },
        ];
      };
      medicao_itens: {
        Row: {
          id: string;
          medicao_id: string;
          etapa_id: string;
          fornecedor_id: string | null;
          percentual_medido: number;
          valor_medido: number;
          despesa_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          medicao_id: string;
          etapa_id: string;
          fornecedor_id?: string | null;
          percentual_medido: number;
          valor_medido: number;
          despesa_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["medicao_itens"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "medicao_itens_medicao_id_fkey";
            columns: ["medicao_id"];
            isOneToOne: false;
            referencedRelation: "medicoes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "medicao_itens_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "medicao_itens_fornecedor_id_fkey";
            columns: ["fornecedor_id"];
            isOneToOne: false;
            referencedRelation: "fornecedores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "medicao_itens_despesa_id_fkey";
            columns: ["despesa_id"];
            isOneToOne: false;
            referencedRelation: "despesas";
            referencedColumns: ["id"];
          },
        ];
      };
      cronograma_templates: {
        Row: {
          id: string;
          nome: string;
          descricao: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          nome: string;
          descricao?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["cronograma_templates"]["Insert"]
        >;
        Relationships: [];
      };
      cronograma_template_fases: {
        Row: {
          id: string;
          template_id: string;
          nome: string;
          ordem: number;
          mes_inicio: number;
          duracao_meses: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          template_id: string;
          nome: string;
          ordem?: number;
          mes_inicio?: number;
          duracao_meses?: number;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["cronograma_template_fases"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "cronograma_template_fases_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "cronograma_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      cronograma_template_atividades: {
        Row: {
          id: string;
          fase_id: string;
          descricao: string;
          ordem: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          fase_id: string;
          descricao: string;
          ordem?: number;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["cronograma_template_atividades"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "cronograma_template_atividades_fase_id_fkey";
            columns: ["fase_id"];
            isOneToOne: false;
            referencedRelation: "cronograma_template_fases";
            referencedColumns: ["id"];
          },
        ];
      };
      obra_cronograma_fases: {
        Row: {
          id: string;
          obra_id: string;
          nome: string;
          ordem: number;
          data_inicio_prevista: string;
          data_fim_prevista: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          obra_id: string;
          nome: string;
          ordem?: number;
          data_inicio_prevista: string;
          data_fim_prevista: string;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["obra_cronograma_fases"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "obra_cronograma_fases_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
        ];
      };
      obra_cronograma_atividades: {
        Row: {
          id: string;
          fase_id: string;
          etapa_id: string | null;
          descricao: string;
          ordem: number;
          status: "a_fazer" | "em_andamento" | "concluida";
          concluida_em: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          fase_id: string;
          etapa_id?: string | null;
          descricao: string;
          ordem?: number;
          status?: "a_fazer" | "em_andamento" | "concluida";
          concluida_em?: string | null;
          created_at?: string;
        };
        Update: Partial<
          Database["public"]["Tables"]["obra_cronograma_atividades"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "obra_cronograma_atividades_fase_id_fkey";
            columns: ["fase_id"];
            isOneToOne: false;
            referencedRelation: "obra_cronograma_fases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "obra_cronograma_atividades_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
        ];
      };
      contratos_fornecedor: {
        Row: {
          id: string;
          obra_id: string;
          fornecedor_id: string;
          etapa_id: string | null;
          categoria_id: string | null;
          descricao: string | null;
          valor_contrato: number;
          arquivo_storage_path: string | null;
          arquivo_nome: string | null;
          arquivo_mime_type: string | null;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          obra_id: string;
          fornecedor_id: string;
          etapa_id?: string | null;
          categoria_id?: string | null;
          descricao?: string | null;
          valor_contrato?: number;
          arquivo_storage_path?: string | null;
          arquivo_nome?: string | null;
          arquivo_mime_type?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<
          Database["public"]["Tables"]["contratos_fornecedor"]["Insert"]
        >;
        Relationships: [
          {
            foreignKeyName: "contratos_fornecedor_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contratos_fornecedor_fornecedor_id_fkey";
            columns: ["fornecedor_id"];
            isOneToOne: false;
            referencedRelation: "fornecedores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contratos_fornecedor_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contratos_fornecedor_categoria_id_fkey";
            columns: ["categoria_id"];
            isOneToOne: false;
            referencedRelation: "categorias";
            referencedColumns: ["id"];
          },
        ];
      };
      etapa_tarefas: {
        Row: {
          id: string;
          etapa_id: string;
          descricao: string;
          status: "pendente" | "concluida" | "atrasada";
          ordem: number;
          data_conclusao_real: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          etapa_id: string;
          descricao: string;
          status?: "pendente" | "concluida" | "atrasada";
          ordem?: number;
          data_conclusao_real?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["etapa_tarefas"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "etapa_tarefas_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
        ];
      };
      contas_a_pagar: {
        Row: {
          id: string;
          descricao: string;
          valor: number;
          categoria_id: string | null;
          obra_id: string | null;
          etapa_id: string | null;
          fornecedor_id: string | null;
          contrato_fornecedor_id: string | null;
          data_vencimento: string;
          recorrencia: "nenhuma" | "semanal" | "mensal";
          avisar_dias_antes: number;
          status: "pendente" | "pago" | "cancelado";
          despesa_id: string | null;
          storage_bucket: string | null;
          storage_path: string | null;
          nome_arquivo: string | null;
          created_at: string;
          created_by: string | null;
          pago_em: string | null;
          deleted_at: string | null;
          deleted_by: string | null;
          deleted_reason: string | null;
        };
        Insert: {
          id?: string;
          descricao: string;
          valor: number;
          categoria_id?: string | null;
          obra_id?: string | null;
          etapa_id?: string | null;
          fornecedor_id?: string | null;
          contrato_fornecedor_id?: string | null;
          data_vencimento: string;
          recorrencia?: "nenhuma" | "semanal" | "mensal";
          avisar_dias_antes?: number;
          status?: "pendente" | "pago" | "cancelado";
          despesa_id?: string | null;
          storage_bucket?: string | null;
          storage_path?: string | null;
          nome_arquivo?: string | null;
          created_at?: string;
          created_by?: string | null;
          pago_em?: string | null;
          deleted_at?: string | null;
          deleted_by?: string | null;
          deleted_reason?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["contas_a_pagar"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "contas_a_pagar_categoria_id_fkey";
            columns: ["categoria_id"];
            isOneToOne: false;
            referencedRelation: "categorias";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contas_a_pagar_obra_id_fkey";
            columns: ["obra_id"];
            isOneToOne: false;
            referencedRelation: "obras";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contas_a_pagar_fornecedor_id_fkey";
            columns: ["fornecedor_id"];
            isOneToOne: false;
            referencedRelation: "fornecedores";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contas_a_pagar_contrato_fornecedor_id_fkey";
            columns: ["contrato_fornecedor_id"];
            isOneToOne: false;
            referencedRelation: "contratos_fornecedor";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contas_a_pagar_despesa_id_fkey";
            columns: ["despesa_id"];
            isOneToOne: false;
            referencedRelation: "despesas";
            referencedColumns: ["id"];
          },
        ];
      };
      orcamento_material_etapa: {
        Row: {
          id: string;
          etapa_id: string;
          material_id: string;
          quantidade_orcada: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          etapa_id: string;
          material_id: string;
          quantidade_orcada: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["orcamento_material_etapa"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "orcamento_material_etapa_etapa_id_fkey";
            columns: ["etapa_id"];
            isOneToOne: false;
            referencedRelation: "etapas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orcamento_material_etapa_material_id_fkey";
            columns: ["material_id"];
            isOneToOne: false;
            referencedRelation: "materiais";
            referencedColumns: ["id"];
          },
        ];
      };
      webhook_rate_limit: {
        Row: {
          telefone: string;
          contador: number;
          janela_inicio: string;
        };
        Insert: {
          telefone: string;
          contador?: number;
          janela_inicio?: string;
        };
        Update: Partial<Database["public"]["Tables"]["webhook_rate_limit"]["Insert"]>;
        Relationships: [];
      };
      extratos_bancarios: {
        Row: {
          id: string;
          conta_bancaria_id: string | null;
          periodo_inicio: string | null;
          periodo_fim: string | null;
          storage_bucket: string;
          storage_path: string;
          nome_arquivo: string | null;
          status: "processando" | "concluido" | "erro";
          erro: string | null;
          total_transacoes: number;
          total_conciliadas: number;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: string;
          conta_bancaria_id?: string | null;
          periodo_inicio?: string | null;
          periodo_fim?: string | null;
          storage_bucket?: string;
          storage_path: string;
          nome_arquivo?: string | null;
          status?: "processando" | "concluido" | "erro";
          erro?: string | null;
          total_transacoes?: number;
          total_conciliadas?: number;
          created_at?: string;
          created_by?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["extratos_bancarios"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "extratos_bancarios_conta_bancaria_id_fkey";
            columns: ["conta_bancaria_id"];
            isOneToOne: false;
            referencedRelation: "contas_bancarias";
            referencedColumns: ["id"];
          },
        ];
      };
      extrato_transacoes: {
        Row: {
          lote_pagamento_id: string | null;
          id: string;
          extrato_id: string;
          data: string;
          descricao: string | null;
          valor: number;
          tipo: "debito" | "credito";
          despesa_id: string | null;
          status: "pendente" | "conciliado" | "ignorado";
          classificacao: "venda" | "aporte" | "rendimento" | "outra_entrada" | "resgate" | "aplicacao" | "outra_saida" | null;
          parcela_id: string | null;
          observacao: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          extrato_id: string;
          data: string;
          descricao?: string | null;
          valor: number;
          tipo: "debito" | "credito";
          despesa_id?: string | null;
          status?: "pendente" | "conciliado" | "ignorado";
          classificacao?: "venda" | "aporte" | "rendimento" | "outra_entrada" | "resgate" | "aplicacao" | "outra_saida" | null;
          parcela_id?: string | null;
          observacao?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["extrato_transacoes"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "extrato_transacoes_extrato_id_fkey";
            columns: ["extrato_id"];
            isOneToOne: false;
            referencedRelation: "extratos_bancarios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "extrato_transacoes_despesa_id_fkey";
            columns: ["despesa_id"];
            isOneToOne: false;
            referencedRelation: "despesas";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "extrato_transacoes_parcela_id_fkey";
            columns: ["parcela_id"];
            isOneToOne: false;
            referencedRelation: "parcelas_venda";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: {
      enviar_despesas_para_lixeira: { Args: { p_ids: string[] }; Returns: string[] };
      whatsapp_fila_enfileirar: { Args: { p_mensagens: Json }; Returns: undefined };
      whatsapp_fila_reservar: { Args: { p_telefone: string; p_ids: string[]; p_dono: string }; Returns: Json };
      whatsapp_fila_iniciar: { Args: { p_id: string; p_dono: string }; Returns: boolean };
      whatsapp_fila_finalizar: { Args: { p_id: string; p_dono: string; p_resultado: string }; Returns: undefined };
      registrar_lote_notas_whatsapp: { Args: { p: Json }; Returns: string[] };
portal_visita_tentar:{Args:{p_hash:string};Returns:boolean};portal_eh_operador:{Args:Record<string, never>;Returns:boolean};portal_registrar_revisao:{Args:{p_arquivo:string;p_titulo:string;p_disciplina:string;p_observacao:string;p_documento:string|null};Returns:string}};
  };
}
