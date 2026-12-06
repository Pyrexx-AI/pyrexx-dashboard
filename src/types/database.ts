
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      legal_documents: {
        Row: {
          content_markdown: string
          created_at: string
          file_type: string | null
          file_url: string | null
          id: string
          is_active: boolean
          title: string
          type: string
          updated_at: string
          version: string
        }
        Insert: {
          content_markdown: string
          created_at?: string
          file_type?: string | null
          file_url?: string | null
          id?: string
          is_active?: boolean
          title: string
          type: string
          updated_at?: string
          version?: string
        }
        Update: {
          content_markdown?: string
          created_at?: string
          file_type?: string | null
          file_url?: string | null
          id?: string
          is_active?: boolean
          title?: string
          type?: string
          updated_at?: string
          version?: string
        }
        Relationships: []
      }
      call_records: {
        Row: {
          booking_time: string | null
          clinic_id: string
          created_at: string
          duration_ms: number | null
          id: string
          outcome: string | null
          patient_name: string
          raw_payload: Json | null
          recording_url: string | null
          service_type: string
          started_at: string
          status: string
          transcript: string | null
          transcript_preview: string | null
          updated_at: string
        }
        Insert: {
          booking_time?: string | null
          clinic_id: string
          created_at?: string
          duration_ms?: number | null
          id: string
          outcome?: string | null
          patient_name?: string
          raw_payload?: Json | null
          recording_url?: string | null
          service_type?: string
          started_at: string
          status: string
          transcript?: string | null
          transcript_preview?: string | null
          updated_at?: string
        }
        Update: {
          booking_time?: string | null
          clinic_id?: string
          created_at?: string
          duration_ms?: number | null
          id?: string
          outcome?: string | null
          patient_name?: string
          raw_payload?: Json | null
          recording_url?: string | null
          service_type?: string
          started_at?: string
          status?: string
          transcript?: string | null
          transcript_preview?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "call_records_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinic_referrals: {
        Row: {
          created_at: string
          id: string
          referral_code: string
          referred_clinic_id: string | null
          referred_clinic_name: string
          referrer_clinic_id: string
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          referral_code: string
          referred_clinic_id?: string | null
          referred_clinic_name: string
          referrer_clinic_id: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          referral_code?: string
          referred_clinic_id?: string | null
          referred_clinic_name?: string
          referrer_clinic_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "clinic_referrals_referrer_clinic_id_fkey"
            columns: ["referrer_clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      clinics: {
        Row: {
          agent_id: string | null
          agent_phone_number: string | null
          agent_provisioning_error: string | null
          agent_provisioning_status: Database["public"]["Enums"]["provisioning_status"]
          business_hours: Json | null
          contact_email: string
          created_at: string
          crm_deal_id: string | null
          crm_org_id: string | null
          crm_other_name: string | null
          crm_provider: Database["public"]["Enums"]["crm_provider"]
          dodo_customer_id: string | null
          dodo_product_id: string | null
          dodo_subscription_id: string | null
          escalation_phone_number: string | null
          greeting_override: string | null
          id: string
          name: string
          notification_preferences: Json
          phone_number: string
          plan_price_cents: number
          plan_tier: Database["public"]["Enums"]["plan_tier"]
          receptionist_name: string
          referral_code: string | null
          referred_by_clinic_id: string | null
          setup_fee_paid: boolean
          status: Database["public"]["Enums"]["clinic_status"]
          subscription_status:
            | Database["public"]["Enums"]["subscription_status"]
            | null
          updated_at: string
          voice_id: string | null
          website: string | null
        }
        Insert: {
          agent_id?: string | null
          agent_phone_number?: string | null
          agent_provisioning_error?: string | null
          agent_provisioning_status?: Database["public"]["Enums"]["provisioning_status"]
          business_hours?: Json | null
          contact_email: string
          created_at?: string
          crm_deal_id?: string | null
          crm_org_id?: string | null
          crm_other_name?: string | null
          crm_provider?: Database["public"]["Enums"]["crm_provider"]
          dodo_customer_id?: string | null
          dodo_product_id?: string | null
          dodo_subscription_id?: string | null
          escalation_phone_number?: string | null
          greeting_override?: string | null
          id?: string
          name: string
          notification_preferences?: Json
          phone_number: string
          plan_price_cents?: number
          plan_tier?: Database["public"]["Enums"]["plan_tier"]
          receptionist_name: string
          referral_code?: string | null
          referred_by_clinic_id?: string | null
          setup_fee_paid?: boolean
          status?: Database["public"]["Enums"]["clinic_status"]
          subscription_status?:
            | Database["public"]["Enums"]["subscription_status"]
            | null
          updated_at?: string
          voice_id?: string | null
          website?: string | null
        }
        Update: {
          agent_id?: string | null
          agent_phone_number?: string | null
          agent_provisioning_error?: string | null
          agent_provisioning_status?: Database["public"]["Enums"]["provisioning_status"]
          business_hours?: Json | null
          contact_email?: string
          created_at?: string
          crm_deal_id?: string | null
          crm_org_id?: string | null
          crm_other_name?: string | null
          crm_provider?: Database["public"]["Enums"]["crm_provider"]
          dodo_customer_id?: string | null
          dodo_product_id?: string | null
          dodo_subscription_id?: string | null
          escalation_phone_number?: string | null
          greeting_override?: string | null
          id?: string
          name?: string
          notification_preferences?: Json
          phone_number?: string
          plan_price_cents?: number
          plan_tier?: Database["public"]["Enums"]["plan_tier"]
          receptionist_name?: string
          referral_code?: string | null
          referred_by_clinic_id?: string | null
          setup_fee_paid?: boolean
          status?: Database["public"]["Enums"]["clinic_status"]
          subscription_status?:
            | Database["public"]["Enums"]["subscription_status"]
            | null
          updated_at?: string
          voice_id?: string | null
          website?: string | null
        }
        Relationships: []
      }
      demo_prospects: {
        Row: {
          clinic_name: string
          created_at: string
          demo_calls_used: number
          hours: string | null
          insurances: Json
          last_called_at: string | null
          providers: Json
          slug: string
          source_campaign_id: string | null
          specialty: string
        }
        Insert: {
          clinic_name: string
          created_at?: string
          demo_calls_used?: number
          hours?: string | null
          insurances?: Json
          last_called_at?: string | null
          providers?: Json
          slug: string
          source_campaign_id?: string | null
          specialty?: string
        }
        Update: {
          clinic_name?: string
          created_at?: string
          demo_calls_used?: number
          hours?: string | null
          insurances?: Json
          last_called_at?: string | null
          providers?: Json
          slug?: string
          source_campaign_id?: string | null
          specialty?: string
        }
        Relationships: []
      }
      integration_credentials: {
        Row: {
          clinic_id: string
          created_at: string
          credentials: Json
          id: string
          provider: string
          updated_at: string
        }
        Insert: {
          clinic_id: string
          created_at?: string
          credentials?: Json
          id?: string
          provider: string
          updated_at?: string
        }
        Update: {
          clinic_id?: string
          created_at?: string
          credentials?: Json
          id?: string
          provider?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "integration_credentials_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          clinic_id: string | null
          created_at: string
          full_name: string | null
          id: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Insert: {
          clinic_id?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          clinic_id?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: [
          {
            foreignKeyName: "profiles_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      signed_agreements: {
        Row: {
          clinic_id: string
          document_type: string
          document_version: string
          id: string
          ip_address: string | null
          signed_at: string
          signer_name: string
          signer_title: string | null
        }
        Insert: {
          clinic_id: string
          document_type: string
          document_version: string
          id?: string
          ip_address?: string | null
          signed_at?: string
          signer_name: string
          signer_title?: string | null
        }
        Update: {
          clinic_id?: string
          document_type?: string
          document_version?: string
          id?: string
          ip_address?: string | null
          signed_at?: string
          signer_name?: string
          signer_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signed_agreements_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          clinic_id: string | null
          created_at: string
          diagnostics: Json
          email: string
          id: string
          message: string
          source_app: string
          status: string
          subject: string
        }
        Insert: {
          clinic_id?: string | null
          created_at?: string
          diagnostics?: Json
          email: string
          id?: string
          message: string
          source_app: string
          status?: string
          subject: string
        }
        Update: {
          clinic_id?: string | null
          created_at?: string
          diagnostics?: Json
          email: string
          id?: string
          message: string
          source_app: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_clinic_id_fkey"
            columns: ["clinic_id"]
            isOneToOne: false
            referencedRelation: "clinics"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      current_clinic_id: { Args: never; Returns: string }
      is_admin: { Args: never; Returns: boolean }
    }
    Enums: {
      clinic_status: "onboarding" | "pending_setup" | "active" | "suspended"
      crm_provider:
        | "jane"
        | "boulevard"
        | "mindbody"
        | "open_dental"
        | "dentrix"
        | "eaglesoft"
        | "simplepractice"
        | "therapynotes"
        | "chirotouch"
        | "modmed"
        | "drchrono"
        | "cliniko"
        | "vagaro"
        | "acuity"
        | "square_appointments"
        | "athenahealth"
        | "eclinicalworks"
        | "hubspot"
        | "other"
        | "none"
      plan_tier: "overflow" | "full_time" | "usage_based"
      provisioning_status: "pending" | "provisioning" | "provisioned" | "failed"
      subscription_status:
        | "trialing"
        | "active"
        | "past_due"
        | "canceled"
        | "incomplete"
      user_role: "admin" | "owner" | "staff"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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

export type ClinicStatus = Database["public"]["Enums"]["clinic_status"];
export type CrmProvider = Database["public"]["Enums"]["crm_provider"];
export type SubscriptionStatus = Database["public"]["Enums"]["subscription_status"];
export type UserRole = Database["public"]["Enums"]["user_role"];
export type PlanTier = Database["public"]["Enums"]["plan_tier"];
export type ProvisioningStatus = Database["public"]["Enums"]["provisioning_status"];