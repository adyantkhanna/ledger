export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      plaid_items: {
        Row: {
          id: string
          user_id: string
          access_token: string
          item_id: string
          institution_name: string | null
          institution_id: string | null
          cursor: string | null
          last_synced_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          access_token: string
          item_id: string
          institution_name?: string | null
          institution_id?: string | null
          cursor?: string | null
          last_synced_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          access_token?: string
          item_id?: string
          institution_name?: string | null
          institution_id?: string | null
          cursor?: string | null
          last_synced_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      accounts: {
        Row: {
          id: string
          user_id: string
          plaid_item_id: string
          plaid_account_id: string
          name: string
          official_name: string | null
          type: string | null
          subtype: string | null
          mask: string | null
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          plaid_item_id: string
          plaid_account_id: string
          name: string
          official_name?: string | null
          type?: string | null
          subtype?: string | null
          mask?: string | null
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          plaid_item_id?: string
          plaid_account_id?: string
          name?: string
          official_name?: string | null
          type?: string | null
          subtype?: string | null
          mask?: string | null
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          id: string
          user_id: string
          name: string
          icon: string
          color: string
          is_default: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          icon?: string
          color?: string
          is_default?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          icon?: string
          color?: string
          is_default?: boolean
          created_at?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          id: string
          user_id: string
          account_id: string | null
          plaid_transaction_id: string | null
          date: string
          amount: number
          merchant_name: string | null
          description: string | null
          plaid_category: string | null
          category_id: string | null
          is_group_pay: boolean
          expected_reimbursement: number | null
          reimbursed_amount: number
          linked_reimbursement_id: string | null
          notes: string | null
          pending: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          account_id?: string | null
          plaid_transaction_id?: string | null
          date: string
          amount: number
          merchant_name?: string | null
          description?: string | null
          plaid_category?: string | null
          category_id?: string | null
          is_group_pay?: boolean
          expected_reimbursement?: number | null
          reimbursed_amount?: number
          linked_reimbursement_id?: string | null
          notes?: string | null
          pending?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          account_id?: string | null
          plaid_transaction_id?: string | null
          date?: string
          amount?: number
          merchant_name?: string | null
          description?: string | null
          plaid_category?: string | null
          category_id?: string | null
          is_group_pay?: boolean
          expected_reimbursement?: number | null
          reimbursed_amount?: number
          linked_reimbursement_id?: string | null
          notes?: string | null
          pending?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      merchant_category_rules: {
        Row: {
          id: string
          user_id: string
          merchant_name: string
          category_id: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          merchant_name: string
          category_id: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          merchant_name?: string
          category_id?: string
          created_at?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          id: string
          user_id: string
          category_id: string | null
          monthly_limit: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          category_id?: string | null
          monthly_limit: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          category_id?: string | null
          monthly_limit?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      monthly_summaries: {
        Row: {
          id: string
          user_id: string
          year: number
          month: number
          total_gross: number
          total_net: number
          total_income: number
          category_breakdown: Json
          daily_breakdown: Json
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          year: number
          month: number
          total_gross?: number
          total_net?: number
          total_income?: number
          category_breakdown?: Json
          daily_breakdown?: Json
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          year?: number
          month?: number
          total_gross?: number
          total_net?: number
          total_income?: number
          category_breakdown?: Json
          daily_breakdown?: Json
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          endpoint?: string
          p256dh?: string
          auth?: string
          created_at?: string
        }
        Relationships: []
      }
      budget_alerts: {
        Row: {
          id: string
          user_id: string
          budget_id: string
          month: string
          threshold_pct: number
          fired_at: string
        }
        Insert: {
          id?: string
          user_id: string
          budget_id: string
          month: string
          threshold_pct: number
          fired_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          budget_id?: string
          month?: string
          threshold_pct?: number
          fired_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}

// Convenience type aliases
export type PlaidItem = Database["public"]["Tables"]["plaid_items"]["Row"]
export type Account = Database["public"]["Tables"]["accounts"]["Row"]
export type Category = Database["public"]["Tables"]["categories"]["Row"]
export type Transaction = Database["public"]["Tables"]["transactions"]["Row"]
export type Budget = Database["public"]["Tables"]["budgets"]["Row"]
export type MonthlySummary = Database["public"]["Tables"]["monthly_summaries"]["Row"]
