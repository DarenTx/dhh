export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1';
  };
  public: {
    Tables: {
      ai_extraction_attempts: {
        Row: {
          created_at: string;
          draft_id: string;
          error_message: string | null;
          function_name: string;
          id: string;
          latency_ms: number;
          model: string;
          provider: string;
          request_id: string | null;
          response_payload: Json | null;
          retry_count: number;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          draft_id: string;
          error_message?: string | null;
          function_name: string;
          id?: string;
          latency_ms: number;
          model: string;
          provider: string;
          request_id?: string | null;
          response_payload?: Json | null;
          retry_count?: number;
          status: string;
        };
        Update: {
          created_at?: string;
          draft_id?: string;
          error_message?: string | null;
          function_name?: string;
          id?: string;
          latency_ms?: number;
          model?: string;
          provider?: string;
          request_id?: string | null;
          response_payload?: Json | null;
          retry_count?: number;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_extraction_attempts_draft_id_fkey';
            columns: ['draft_id'];
            isOneToOne: false;
            referencedRelation: 'ai_extraction_drafts';
            referencedColumns: ['id'];
          },
        ];
      };
      ai_extraction_drafts: {
        Row: {
          confidence_data: Json | null;
          created_at: string;
          created_by: string | null;
          error_message: string | null;
          expires_at: string;
          extracted_data: Json | null;
          flow_type: string;
          id: string;
          property_id: string | null;
          status: string;
          storage_bucket: string;
          storage_path: string;
          updated_at: string;
          warnings: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          confidence_data?: Json | null;
          created_at?: string;
          created_by?: string | null;
          error_message?: string | null;
          expires_at?: string;
          extracted_data?: Json | null;
          flow_type: string;
          id?: string;
          property_id?: string | null;
          status?: string;
          storage_bucket: string;
          storage_path: string;
          updated_at?: string;
          warnings?: NonNullable<Json>;
        };
        Update: {
          confidence_data?: Json | null;
          created_at?: string;
          created_by?: string | null;
          error_message?: string | null;
          expires_at?: string;
          extracted_data?: Json | null;
          flow_type?: string;
          id?: string;
          property_id?: string | null;
          status?: string;
          storage_bucket?: string;
          storage_path?: string;
          updated_at?: string;
          warnings?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'ai_extraction_drafts_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      audit_log: {
        Row: {
          id: string;
          new_data: Json | null;
          old_data: Json | null;
          operation: string;
          performed_at: string;
          performed_by: string | null;
          performed_by_text: string | null;
          record_id: string;
          table_name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          new_data?: Json | null;
          old_data?: Json | null;
          operation: string;
          performed_at?: string;
          performed_by?: string | null;
          performed_by_text?: string | null;
          record_id: string;
          table_name: string;
        };
        Update: {
          id?: string;
          new_data?: Json | null;
          old_data?: Json | null;
          operation?: string;
          performed_at?: string;
          performed_by?: string | null;
          performed_by_text?: string | null;
          record_id?: string;
          table_name?: string;
        };
        Relationships: [];
      };
      bank_accounts: {
        Row: {
          account_id: string;
          available: number | null;
          current: number | null;
          mask: string | null;
          name: string | null;
          subtype: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          available?: number | null;
          current?: number | null;
          mask?: string | null;
          name?: string | null;
          subtype?: string | null;
          updated_at?: string | null;
        };
        Update: {
          account_id?: string;
          available?: number | null;
          current?: number | null;
          mask?: string | null;
          name?: string | null;
          subtype?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      bank_transactions: {
        Row: {
          account_id: string | null;
          account_mask: string | null;
          account_name: string | null;
          amount: number;
          authorized_date: string | null;
          category: string | null;
          created_at: string | null;
          date: string;
          id: string;
          is_active: boolean | null;
          merchant_name: string | null;
          name: string | null;
          pending: boolean | null;
          plaid_transaction_id: string;
          property_id: string | null;
          raw: Json | null;
          source: string | null;
          updated_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          account_mask?: string | null;
          account_name?: string | null;
          amount: number;
          authorized_date?: string | null;
          category?: string | null;
          created_at?: string | null;
          date: string;
          id?: string;
          is_active?: boolean | null;
          merchant_name?: string | null;
          name?: string | null;
          pending?: boolean | null;
          plaid_transaction_id: string;
          property_id?: string | null;
          raw?: Json | null;
          source?: string | null;
          updated_at?: string | null;
        };
        Update: {
          account_id?: string | null;
          account_mask?: string | null;
          account_name?: string | null;
          amount?: number;
          authorized_date?: string | null;
          category?: string | null;
          created_at?: string | null;
          date?: string;
          id?: string;
          is_active?: boolean | null;
          merchant_name?: string | null;
          name?: string | null;
          pending?: boolean | null;
          plaid_transaction_id?: string;
          property_id?: string | null;
          raw?: Json | null;
          source?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'bank_transactions_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      document_files: {
        Row: {
          content_type: string;
          created_at: string;
          document_id: string;
          id: string;
          original_name: string;
          sort_order: number;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          content_type: string;
          created_at?: string;
          document_id: string;
          id?: string;
          original_name: string;
          sort_order?: number;
          storage_path: string;
        };
        Update: {
          content_type?: string;
          created_at?: string;
          document_id?: string;
          id?: string;
          original_name?: string;
          sort_order?: number;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'document_files_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
        ];
      };
      documents: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          property_id: string | null;
          storage_path: string;
          title: string;
          updated_at: string;
          uploaded_by: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          property_id?: string | null;
          storage_path: string;
          title: string;
          updated_at?: string;
          uploaded_by?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          property_id?: string | null;
          storage_path?: string;
          title?: string;
          updated_at?: string;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'documents_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_evidence: {
        Row: {
          created_at: string;
          expense_id: string;
          file_name: string;
          id: string;
          mime_type: string;
          storage_path: string;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expense_id: string;
          file_name: string;
          id?: string;
          mime_type: string;
          storage_path: string;
          uploaded_by?: string | null;
        };
        Update: {
          created_at?: string;
          expense_id?: string;
          file_name?: string;
          id?: string;
          mime_type?: string;
          storage_path?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'expense_evidence_expense_id_fkey';
            columns: ['expense_id'];
            isOneToOne: false;
            referencedRelation: 'expenses';
            referencedColumns: ['id'];
          },
        ];
      };
      expense_subcategories: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          irs_category_id: number;
          is_active: boolean;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          irs_category_id: number;
          is_active?: boolean;
          name: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          irs_category_id?: number;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'expense_subcategories_irs_category_id_fkey';
            columns: ['irs_category_id'];
            isOneToOne: false;
            referencedRelation: 'irs_expense_categories';
            referencedColumns: ['id'];
          },
        ];
      };
      expenses: {
        Row: {
          amount: number;
          bank_transaction_id: string | null;
          created_at: string;
          created_by: string | null;
          date: string;
          description: string;
          id: string;
          irs_category_id: number;
          is_active: boolean;
          mileage_rate: number | null;
          miles: number | null;
          property_id: string | null;
          reimbursed_at: string | null;
          reimbursed_via: string | null;
          status: string;
          subcategory_id: string;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          bank_transaction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          date: string;
          description: string;
          id?: string;
          irs_category_id: number;
          is_active?: boolean;
          mileage_rate?: number | null;
          miles?: number | null;
          property_id?: string | null;
          reimbursed_at?: string | null;
          reimbursed_via?: string | null;
          status?: string;
          subcategory_id: string;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          bank_transaction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          date?: string;
          description?: string;
          id?: string;
          irs_category_id?: number;
          is_active?: boolean;
          mileage_rate?: number | null;
          miles?: number | null;
          property_id?: string | null;
          reimbursed_at?: string | null;
          reimbursed_via?: string | null;
          status?: string;
          subcategory_id?: string;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'expenses_bank_transaction_id_fkey';
            columns: ['bank_transaction_id'];
            isOneToOne: false;
            referencedRelation: 'bank_transactions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_irs_category_id_fkey';
            columns: ['irs_category_id'];
            isOneToOne: false;
            referencedRelation: 'irs_expense_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'expenses_subcategory_id_fkey';
            columns: ['subcategory_id'];
            isOneToOne: false;
            referencedRelation: 'expense_subcategories';
            referencedColumns: ['id'];
          },
        ];
      };
      guaranteed_payments: {
        Row: {
          amount: number | null;
          bank_transaction_id: string | null;
          created_at: string;
          created_by: string | null;
          hourly_rate: number;
          hours_billed: number;
          id: string;
          is_active: boolean;
          reimbursed_at: string | null;
          reimbursed_via: string | null;
          status: string;
          updated_at: string;
          work_date: string;
          work_description: string;
        };
        ComputedFields: never;
        Insert: {
          amount?: never;
          bank_transaction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          hourly_rate?: number;
          hours_billed: number;
          id?: string;
          is_active?: boolean;
          reimbursed_at?: string | null;
          reimbursed_via?: string | null;
          status?: string;
          updated_at?: string;
          work_date: string;
          work_description: string;
        };
        Update: {
          amount?: never;
          bank_transaction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          hourly_rate?: number;
          hours_billed?: number;
          id?: string;
          is_active?: boolean;
          reimbursed_at?: string | null;
          reimbursed_via?: string | null;
          status?: string;
          updated_at?: string;
          work_date?: string;
          work_description?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'guaranteed_payments_bank_transaction_id_fkey';
            columns: ['bank_transaction_id'];
            isOneToOne: false;
            referencedRelation: 'bank_transactions';
            referencedColumns: ['id'];
          },
        ];
      };
      inbound_emails: {
        Row: {
          body_text: string | null;
          created_at: string;
          error_detail: string | null;
          id: string;
          message_id: string | null;
          processed_at: string | null;
          raw: Json | null;
          sender: string | null;
          status: string;
          subject: string | null;
        };
        ComputedFields: never;
        Insert: {
          body_text?: string | null;
          created_at?: string;
          error_detail?: string | null;
          id?: string;
          message_id?: string | null;
          processed_at?: string | null;
          raw?: Json | null;
          sender?: string | null;
          status?: string;
          subject?: string | null;
        };
        Update: {
          body_text?: string | null;
          created_at?: string;
          error_detail?: string | null;
          id?: string;
          message_id?: string | null;
          processed_at?: string | null;
          raw?: Json | null;
          sender?: string | null;
          status?: string;
          subject?: string | null;
        };
        Relationships: [];
      };
      inbox_items: {
        Row: {
          created_at: string;
          detail: string | null;
          id: string;
          kind: string;
          payload: Json | null;
          property_id: string | null;
          resolved_at: string | null;
          source_email_id: string | null;
          status: string;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          detail?: string | null;
          id?: string;
          kind: string;
          payload?: Json | null;
          property_id?: string | null;
          resolved_at?: string | null;
          source_email_id?: string | null;
          status?: string;
          title: string;
        };
        Update: {
          created_at?: string;
          detail?: string | null;
          id?: string;
          kind?: string;
          payload?: Json | null;
          property_id?: string | null;
          resolved_at?: string | null;
          source_email_id?: string | null;
          status?: string;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'inbox_items_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inbox_items_source_email_id_fkey';
            columns: ['source_email_id'];
            isOneToOne: false;
            referencedRelation: 'inbound_emails';
            referencedColumns: ['id'];
          },
        ];
      };
      inspection_photos: {
        Row: {
          created_at: string;
          description: string | null;
          file_name: string;
          id: string;
          inspection_id: string;
          is_flagged: boolean;
          mime_type: string;
          room_id: string;
          storage_path: string;
          updated_at: string;
          uploaded_by: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          file_name: string;
          id?: string;
          inspection_id: string;
          is_flagged?: boolean;
          mime_type?: string;
          room_id: string;
          storage_path: string;
          updated_at?: string;
          uploaded_by?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          file_name?: string;
          id?: string;
          inspection_id?: string;
          is_flagged?: boolean;
          mime_type?: string;
          room_id?: string;
          storage_path?: string;
          updated_at?: string;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'inspection_photos_inspection_id_fkey';
            columns: ['inspection_id'];
            isOneToOne: false;
            referencedRelation: 'inspections';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inspection_photos_room_id_fkey';
            columns: ['room_id'];
            isOneToOne: false;
            referencedRelation: 'inspection_rooms';
            referencedColumns: ['id'];
          },
        ];
      };
      inspection_rooms: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          inspection_id: string;
          room_type: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id?: string;
          inspection_id: string;
          room_type: string;
          sort_order: number;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          inspection_id?: string;
          room_type?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'inspection_rooms_inspection_id_fkey';
            columns: ['inspection_id'];
            isOneToOne: false;
            referencedRelation: 'inspections';
            referencedColumns: ['id'];
          },
        ];
      };
      inspections: {
        Row: {
          cover_photo_id: string | null;
          created_at: string;
          created_by: string;
          deleted_at: string | null;
          deleted_by: string | null;
          id: string;
          inspection_type: string;
          is_active: boolean;
          lease_id: string | null;
          property_id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cover_photo_id?: string | null;
          created_at?: string;
          created_by?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          inspection_type: string;
          is_active?: boolean;
          lease_id?: string | null;
          property_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          cover_photo_id?: string | null;
          created_at?: string;
          created_by?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          id?: string;
          inspection_type?: string;
          is_active?: boolean;
          lease_id?: string | null;
          property_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'inspections_cover_photo_id_fkey';
            columns: ['cover_photo_id'];
            isOneToOne: false;
            referencedRelation: 'inspection_photos';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inspections_lease_id_fkey';
            columns: ['lease_id'];
            isOneToOne: false;
            referencedRelation: 'leases';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'inspections_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      irs_expense_categories: {
        Row: {
          id: number;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          id?: number;
          name: string;
        };
        Update: {
          id?: number;
          name?: string;
        };
        Relationships: [];
      };
      lease_tenants: {
        Row: {
          created_at: string;
          id: string;
          lease_id: string;
          tenant_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          lease_id: string;
          tenant_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          lease_id?: string;
          tenant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'lease_tenants_lease_id_fkey';
            columns: ['lease_id'];
            isOneToOne: false;
            referencedRelation: 'leases';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lease_tenants_tenant_id_fkey';
            columns: ['tenant_id'];
            isOneToOne: false;
            referencedRelation: 'tenants';
            referencedColumns: ['id'];
          },
        ];
      };
      leases: {
        Row: {
          created_at: string;
          created_by: string | null;
          document_url: string | null;
          end_date: string | null;
          id: string;
          is_active: boolean;
          monthly_rent: number;
          property_id: string;
          security_deposit: number;
          start_date: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          document_url?: string | null;
          end_date?: string | null;
          id?: string;
          is_active?: boolean;
          monthly_rent: number;
          property_id: string;
          security_deposit: number;
          start_date: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          document_url?: string | null;
          end_date?: string | null;
          id?: string;
          is_active?: boolean;
          monthly_rent?: number;
          property_id?: string;
          security_deposit?: number;
          start_date?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leases_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_statements: {
        Row: {
          created_at: string;
          created_by: string | null;
          disbursement: number;
          id: string;
          is_active: boolean;
          line_items: NonNullable<Json>;
          management_fee: number;
          other_expenses: number;
          other_income: number;
          period_start: string;
          property_id: string;
          rent_collected: number;
          source: string;
          source_detail: string | null;
          total_expenses: number;
          total_income: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          disbursement?: number;
          id?: string;
          is_active?: boolean;
          line_items?: NonNullable<Json>;
          management_fee?: number;
          other_expenses?: number;
          other_income?: number;
          period_start: string;
          property_id: string;
          rent_collected?: number;
          source?: string;
          source_detail?: string | null;
          total_expenses?: number;
          total_income?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          disbursement?: number;
          id?: string;
          is_active?: boolean;
          line_items?: NonNullable<Json>;
          management_fee?: number;
          other_expenses?: number;
          other_income?: number;
          period_start?: string;
          property_id?: string;
          rent_collected?: number;
          source?: string;
          source_detail?: string | null;
          total_expenses?: number;
          total_income?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'monthly_statements_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      notes: {
        Row: {
          content: string;
          created_at: string;
          created_by: string | null;
          created_by_email: string | null;
          id: string;
          is_active: boolean;
          lease_id: string | null;
          property_id: string | null;
          tenant_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          created_by?: string | null;
          created_by_email?: string | null;
          id?: string;
          is_active?: boolean;
          lease_id?: string | null;
          property_id?: string | null;
          tenant_id?: string | null;
          updated_at?: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          created_by?: string | null;
          created_by_email?: string | null;
          id?: string;
          is_active?: boolean;
          lease_id?: string | null;
          property_id?: string | null;
          tenant_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'notes_lease_id_fkey';
            columns: ['lease_id'];
            isOneToOne: false;
            referencedRelation: 'leases';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notes_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'notes_tenant_id_fkey';
            columns: ['tenant_id'];
            isOneToOne: false;
            referencedRelation: 'tenants';
            referencedColumns: ['id'];
          },
        ];
      };
      properties: {
        Row: {
          address_line1: string;
          bathrooms: number | null;
          bedrooms: number | null;
          city: string | null;
          cover_photo_url: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          is_active: boolean;
          square_footage: number | null;
          state: string | null;
          updated_at: string;
          year_built: number | null;
          zip: string | null;
        };
        ComputedFields: never;
        Insert: {
          address_line1: string;
          bathrooms?: number | null;
          bedrooms?: number | null;
          city?: string | null;
          cover_photo_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          square_footage?: number | null;
          state?: string | null;
          updated_at?: string;
          year_built?: number | null;
          zip?: string | null;
        };
        Update: {
          address_line1?: string;
          bathrooms?: number | null;
          bedrooms?: number | null;
          city?: string | null;
          cover_photo_url?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_active?: boolean;
          square_footage?: number | null;
          state?: string | null;
          updated_at?: string;
          year_built?: number | null;
          zip?: string | null;
        };
        Relationships: [];
      };
      property_market_values: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          market_value: number;
          notes: string | null;
          property_id: string;
          source: string;
          updated_at: string;
          value_date: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          market_value: number;
          notes?: string | null;
          property_id: string;
          source?: string;
          updated_at?: string;
          value_date: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          market_value?: number;
          notes?: string | null;
          property_id?: string;
          source?: string;
          updated_at?: string;
          value_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'property_market_values_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      property_room_templates: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          property_id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          id?: string;
          property_id: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          property_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'property_room_templates_property_id_fkey';
            columns: ['property_id'];
            isOneToOne: false;
            referencedRelation: 'properties';
            referencedColumns: ['id'];
          },
        ];
      };
      telegram_messages: {
        Row: {
          chat_id: number;
          created_at: string;
          id: string;
          is_bot: boolean;
          message_id: number;
          raw: Json | null;
          sender_id: number | null;
          sender_name: string | null;
          text: string | null;
        };
        ComputedFields: never;
        Insert: {
          chat_id: number;
          created_at?: string;
          id?: string;
          is_bot?: boolean;
          message_id: number;
          raw?: Json | null;
          sender_id?: number | null;
          sender_name?: string | null;
          text?: string | null;
        };
        Update: {
          chat_id?: number;
          created_at?: string;
          id?: string;
          is_bot?: boolean;
          message_id?: number;
          raw?: Json | null;
          sender_id?: number | null;
          sender_name?: string | null;
          text?: string | null;
        };
        Relationships: [];
      };
      telegram_people: {
        Row: {
          created_at: string | null;
          display_name: string | null;
          sender_id: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string | null;
          display_name?: string | null;
          sender_id: number;
          user_id: string;
        };
        Update: {
          created_at?: string | null;
          display_name?: string | null;
          sender_id?: number;
          user_id?: string;
        };
        Relationships: [];
      };
      tenants: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string | null;
          first_name: string;
          id: string;
          is_active: boolean;
          last_name: string;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          first_name: string;
          id?: string;
          is_active?: boolean;
          last_name: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          first_name?: string;
          id?: string;
          is_active?: boolean;
          last_name?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          email: string;
          first_name: string | null;
          invited_by: string | null;
          is_active: boolean;
          last_name: string | null;
          role: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          email: string;
          first_name?: string | null;
          invited_by?: string | null;
          is_active?: boolean;
          last_name?: string | null;
          role: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string;
          first_name?: string | null;
          invited_by?: string | null;
          is_active?: boolean;
          last_name?: string | null;
          role?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      tenants_public: {
        Row: {
          created_at: string | null;
          created_by: string | null;
          email: string | null;
          first_name: string | null;
          id: string | null;
          is_active: boolean | null;
          last_name: string | null;
          phone: string | null;
          updated_at: string | null;
        };
        Insert: {
          created_at?: string | null;
          created_by?: string | null;
          email?: string | null;
          first_name?: string | null;
          id?: string | null;
          is_active?: boolean | null;
          last_name?: string | null;
          phone?: string | null;
          updated_at?: string | null;
        };
        Update: {
          created_at?: string | null;
          created_by?: string | null;
          email?: string | null;
          first_name?: string | null;
          id?: string | null;
          is_active?: boolean | null;
          last_name?: string | null;
          phone?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      run_ai_extraction_retention_cleanup: {
        Args: Record<PropertyKey, never>;
        Returns: {
          deleted_attempts: number;
          deleted_drafts: number;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
