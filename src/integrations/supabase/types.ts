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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      adjustment_requests: {
        Row: {
          created_at: string
          date: string
          entry1: string | null
          entry2: string | null
          exit1: string | null
          exit2: string | null
          id: string
          reason: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          id?: string
          reason: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          id?: string
          reason?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      announcement_reads: {
        Row: {
          announcement_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          announcement_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "announcement_reads_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      announcements: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          attachment_type: string | null
          audience: Database["public"]["Enums"]["announcement_audience"]
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          message: string
          pinned: boolean
          starts_at: string
          target_sector: Database["public"]["Enums"]["app_sector"] | null
          target_user: string | null
          title: string
          type: Database["public"]["Enums"]["announcement_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_type?: string | null
          audience?: Database["public"]["Enums"]["announcement_audience"]
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          message: string
          pinned?: boolean
          starts_at?: string
          target_sector?: Database["public"]["Enums"]["app_sector"] | null
          target_user?: string | null
          title: string
          type?: Database["public"]["Enums"]["announcement_type"]
          updated_at?: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_type?: string | null
          audience?: Database["public"]["Enums"]["announcement_audience"]
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          message?: string
          pinned?: boolean
          starts_at?: string
          target_sector?: Database["public"]["Enums"]["app_sector"] | null
          target_user?: string | null
          title?: string
          type?: Database["public"]["Enums"]["announcement_type"]
          updated_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          id: number
          module_ranking: boolean
          module_tasks: boolean
          payroll_closing_day: number
          punch_edit_tolerance_minutes: number
          saturday_minutes: number
          saturday_shift_schedule_id: string | null
          updated_at: string
          weekly_minutes: number
        }
        ComputedFields: never
        Insert: {
          id?: number
          module_ranking?: boolean
          module_tasks?: boolean
          payroll_closing_day?: number
          punch_edit_tolerance_minutes?: number
          saturday_minutes?: number
          saturday_shift_schedule_id?: string | null
          updated_at?: string
          weekly_minutes?: number
        }
        Update: {
          id?: number
          module_ranking?: boolean
          module_tasks?: boolean
          payroll_closing_day?: number
          punch_edit_tolerance_minutes?: number
          saturday_minutes?: number
          saturday_shift_schedule_id?: string | null
          updated_at?: string
          weekly_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_saturday_shift_schedule_id_fkey"
            columns: ["saturday_shift_schedule_id"]
            isOneToOne: false
            referencedRelation: "work_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      birthdays: {
        Row: {
          birth_date: string
          share_with_team: boolean
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        Insert: {
          birth_date: string
          share_with_team?: boolean
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          birth_date?: string
          share_with_team?: boolean
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      holidays: {
        Row: {
          active: boolean
          date: string
          name: string
          scope: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active?: boolean
          date: string
          name: string
          scope?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          date?: string
          name?: string
          scope?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      hour_bank_adjustments: {
        Row: {
          created_at: string
          created_by: string | null
          date: string
          id: string
          kind: string
          minutes: number
          note: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          date: string
          id?: string
          kind: string
          minutes: number
          note: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date?: string
          id?: string
          kind?: string
          minutes?: number
          note?: string
          user_id?: string
        }
        Relationships: []
      }
      medical_certificates: {
        Row: {
          created_at: string
          created_by: string | null
          end_date: string
          file_path: string | null
          id: string
          note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          end_date: string
          file_path?: string | null
          id?: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_date?: string
          file_path?: string | null
          id?: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      payroll_closings: {
        Row: {
          closing_date: string
          reference_month: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closing_date: string
          reference_month: string
          updated_at?: string
        }
        Update: {
          closing_date?: string
          reference_month?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          active: boolean
          approval_status: string
          bank_opening_minutes: number
          hour_tracking: boolean
          manages_sector: string | null
          manages_sectors: string[]
          manages_users: string[]
          created_at: string
          id: string
          name: string
          saturday_compensation: boolean
          sector: Database["public"]["Enums"]["app_sector"]
          tracking_start: string
          updated_at: string
          user_id: string
          work_schedule_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          approval_status?: string
          bank_opening_minutes?: number
          hour_tracking?: boolean
          manages_sector?: string | null
          manages_sectors?: string[]
          manages_users?: string[]
          created_at?: string
          id?: string
          name: string
          saturday_compensation?: boolean
          sector: Database["public"]["Enums"]["app_sector"]
          tracking_start?: string
          updated_at?: string
          user_id: string
          work_schedule_id?: string | null
        }
        Update: {
          active?: boolean
          approval_status?: string
          bank_opening_minutes?: number
          hour_tracking?: boolean
          manages_sector?: string | null
          manages_sectors?: string[]
          manages_users?: string[]
          created_at?: string
          id?: string
          name?: string
          saturday_compensation?: boolean
          sector?: Database["public"]["Enums"]["app_sector"]
          tracking_start?: string
          updated_at?: string
          user_id?: string
          work_schedule_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_work_schedule_id_fkey"
            columns: ["work_schedule_id"]
            isOneToOne: false
            referencedRelation: "work_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      push_keys: {
        Row: {
          created_at: string
          id: number
          private_key: string
          public_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: number
          private_key: string
          public_key: string
        }
        Update: {
          created_at?: string
          id?: number
          private_key?: string
          public_key?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      rewards: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          points: number
          reference_month: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          points?: number
          reference_month?: string | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          points?: number
          reference_month?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rh_mirrors: {
        Row: {
          closing_balance_minutes: number | null
          compensated_minutes: number | null
          created_at: string
          days: NonNullable<Json>
          id: string
          normal_minutes: number | null
          opening_balance_minutes: number | null
          overtime_minutes: number | null
          period_end: string
          period_start: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          closing_balance_minutes?: number | null
          compensated_minutes?: number | null
          created_at?: string
          days?: NonNullable<Json>
          id?: string
          normal_minutes?: number | null
          opening_balance_minutes?: number | null
          overtime_minutes?: number | null
          period_end: string
          period_start: string
          updated_at?: string
          user_id: string
        }
        Update: {
          closing_balance_minutes?: number | null
          compensated_minutes?: number | null
          created_at?: string
          days?: NonNullable<Json>
          id?: string
          normal_minutes?: number | null
          opening_balance_minutes?: number | null
          overtime_minutes?: number | null
          period_end?: string
          period_start?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      schedule_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          date: string
          entry1: string | null
          entry2: string | null
          exit1: string | null
          exit2: string | null
          note: string | null
          user_id: string
          works: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          date: string
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          note?: string | null
          user_id: string
          works: boolean
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date?: string
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          note?: string | null
          user_id?: string
          works?: boolean
        }
        Relationships: []
      }
      schedule_requests: {
        Row: {
          created_at: string
          date: string
          id: string
          kind: string
          reason: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          swap_date: string | null
          swap_with: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          id?: string
          kind: string
          reason: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          swap_date?: string | null
          swap_with?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          kind?: string
          reason?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          swap_date?: string | null
          swap_with?: string | null
          user_id?: string
        }
        Relationships: []
      }
      schedule_weeks: {
        Row: {
          created_at: string
          created_by: string | null
          schedule_id: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          schedule_id: string
          user_id: string
          week_start: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          schedule_id?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_weeks_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "work_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      sector_settings: {
        Row: {
          active: boolean
          created_at: string
          label: string
          sector: string
          signup: boolean
          sort: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          label: string
          sector: string
          signup?: boolean
          sort?: number
        }
        Update: {
          active?: boolean
          created_at?: string
          label?: string
          sector?: string
          signup?: boolean
          sort?: number
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          id: string
          points: number
          status: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          points?: number
          status?: Database["public"]["Enums"]["task_status"]
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          id?: string
          points?: number
          status?: Database["public"]["Enums"]["task_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      time_record_history: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          date: string
          id: number
          new_values: Json | null
          old_values: Json | null
          record_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          date: string
          id?: number
          new_values?: Json | null
          old_values?: Json | null
          record_id: string
          user_id: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          date?: string
          id?: number
          new_values?: Json | null
          old_values?: Json | null
          record_id?: string
          user_id?: string
        }
        Relationships: []
      }
      time_records: {
        Row: {
          created_at: string
          date: string
          day_type: string
          entry1: string | null
          entry2: string | null
          exit1: string | null
          exit2: string | null
          id: string
          justification: string | null
          observation: string | null
          punch_recorded_at: NonNullable<Json>
          total_minutes: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          day_type?: string
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          id?: string
          justification?: string | null
          observation?: string | null
          punch_recorded_at?: NonNullable<Json>
          total_minutes?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          day_type?: string
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          id?: string
          justification?: string | null
          observation?: string | null
          punch_recorded_at?: NonNullable<Json>
          total_minutes?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vacations: {
        Row: {
          announcement_id: string | null
          created_at: string
          created_by: string | null
          end_date: string
          id: string
          note: string | null
          start_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date: string
          id?: string
          note?: string | null
          start_date: string
          user_id: string
        }
        Update: {
          announcement_id?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string
          id?: string
          note?: string | null
          start_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vacations_announcement_id_fkey"
            columns: ["announcement_id"]
            isOneToOne: false
            referencedRelation: "announcements"
            referencedColumns: ["id"]
          },
        ]
      }
      work_schedule_days: {
        Row: {
          entry1: string | null
          entry2: string | null
          exit1: string | null
          exit2: string | null
          schedule_id: string
          weekday: number
          works: boolean
        }
        ComputedFields: never
        Insert: {
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          schedule_id: string
          weekday: number
          works?: boolean
        }
        Update: {
          entry1?: string | null
          entry2?: string | null
          exit1?: string | null
          exit2?: string | null
          schedule_id?: string
          weekday?: number
          works?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "work_schedule_days_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "work_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      work_schedules: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      workweek_history: {
        Row: {
          created_at: string
          note: string | null
          saturday_minutes: number
          valid_until: string
          weekly_minutes: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          note?: string | null
          saturday_minutes: number
          valid_until: string
          weekly_minutes: number
        }
        Update: {
          created_at?: string
          note?: string | null
          saturday_minutes?: number
          valid_until?: string
          weekly_minutes?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_user_emails: {
        Args: Record<PropertyKey, never>
        Returns: { email: string; user_id: string }[]
      }
      admin_delete_employee: {
        Args: { p_user_id: string }
        Returns: {
          arquivos: string[]
          login_removido: boolean
        }[]
      }
      cancel_vacation: { Args: { p_id: string }; Returns: undefined }
      change_workweek: {
        Args: {
          p_from: string
          p_note?: string
          p_saturday: number
          p_weekly: number
        }
        Returns: undefined
      }
      create_sector: {
        Args: { p_label: string; p_signup?: boolean }
        Returns: string
      }
      db_status: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hhmm_to_minutes: { Args: { v: string }; Returns: number }
      hour_bank: {
        Args: { p_until: string; p_user_id: string }
        Returns: number
      }
      is_active_colleague: { Args: { p_user: string }; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
      ranking_period: {
        Args: { p_from: string; p_to: string }
        Returns: {
          date: string
          day_type: string
          expected_minutes: number
          justified: boolean
          late: boolean
          name: string
          reward_points: number
          saturday_compensation: boolean
          sector: string
          total_minutes: number
          user_id: string
        }[]
      }
      register_vacation: {
        Args: {
          p_end: string
          p_note?: string
          p_start: string
          p_user: string
        }
        Returns: Json
      }
      seed_holidays: { Args: { p_year: number }; Returns: number }
      publish_birthday_notices: { Args: Record<PropertyKey, never>; Returns: number }
      upcoming_birthdays: {
        Args: { p_from: string; p_to: string }
        Returns: { birthday: string; is_me: boolean; name: string; user_id: string }[]
      }
      resolve_schedule_days: {
        Args: { p_from: string; p_to: string; p_users: string[] }
        Returns: {
          date: string
          entry1: string
          entry2: string
          exit1: string
          exit2: string
          expected_minutes: number
          punches: number
          source: string
          user_id: string
          works: boolean
        }[]
      }
      review_adjustment: {
        Args: { p_approve: boolean; p_note?: string; p_request_id: string }
        Returns: undefined
      }
      review_schedule_request: {
        Args: { p_approve: boolean; p_note?: string; p_request_id: string }
        Returns: undefined
      }
      schedule_days: {
        Args: { p_from: string; p_to: string; p_user?: string }
        Returns: {
          date: string
          entry1: string
          entry2: string
          exit1: string
          exit2: string
          expected_minutes: number
          punches: number
          source: string
          user_id: string
          works: boolean
        }[]
      }
      team_schedule: {
        Args: { p_from: string; p_to: string }
        Returns: {
          date: string
          name: string
          sector: string
          source: string
          user_id: string
          works: boolean
        }[]
      }
    }
    Enums: {
      announcement_audience: "todos" | "setor" | "pessoa"
      announcement_type:
        | "aviso"
        | "comunicado"
        | "aniversario"
        | "folga"
        | "urgente"
      app_role: "admin" | "user"
      app_sector: "assistente_administrativo" | "analista_fiscal" | "gestor"
      task_status: "pendente" | "em_andamento" | "concluida" | "aprovada"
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
    Enums: {
      announcement_audience: ["todos", "setor", "pessoa"],
      announcement_type: [
        "aviso",
        "comunicado",
        "aniversario",
        "folga",
        "urgente",
      ],
      app_role: ["admin", "user"],
      app_sector: ["assistente_administrativo", "analista_fiscal", "gestor"],
      task_status: ["pendente", "em_andamento", "concluida", "aprovada"],
    },
  },
} as const
