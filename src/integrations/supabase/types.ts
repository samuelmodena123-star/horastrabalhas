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
          id: string
          user_id: string
          date: string
          entry1: string | null
          exit1: string | null
          entry2: string | null
          exit2: string | null
          reason: string
          status: string
          review_note: string | null
          reviewed_by: string | null
          reviewed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          date: string
          entry1?: string | null
          exit1?: string | null
          entry2?: string | null
          exit2?: string | null
          reason: string
          status?: string
          review_note?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          entry1?: string | null
          exit1?: string | null
          entry2?: string | null
          exit2?: string | null
          reason?: string
          status?: string
          review_note?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      announcement_reads: {
        Row: {
          announcement_id: string
          user_id: string
          read_at: string
        }
        Insert: {
          announcement_id: string
          user_id: string
          read_at?: string
        }
        Update: {
          announcement_id?: string
          user_id?: string
          read_at?: string
        }
        Relationships: []
      }
      schedule_requests: {
        Row: {
          id: string
          user_id: string
          kind: string
          date: string
          swap_with: string | null
          swap_date: string | null
          reason: string
          status: string
          review_note: string | null
          reviewed_by: string | null
          reviewed_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          kind: string
          date: string
          swap_with?: string | null
          swap_date?: string | null
          reason: string
          status?: string
          review_note?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          kind?: string
          date?: string
          swap_with?: string | null
          swap_date?: string | null
          reason?: string
          status?: string
          review_note?: string | null
          reviewed_by?: string | null
          reviewed_at?: string | null
          created_at?: string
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
          saturday_shift_schedule_id: string | null
          id: number
          module_ranking: boolean
          module_tasks: boolean
          payroll_closing_day: number
          punch_edit_tolerance_minutes: number
          saturday_minutes: number
          updated_at: string
          weekly_minutes: number
        }
        ComputedFields: never
        Insert: {
          saturday_shift_schedule_id?: string | null
          id?: number
          module_ranking?: boolean
          module_tasks?: boolean
          payroll_closing_day?: number
          punch_edit_tolerance_minutes?: number
          saturday_minutes?: number
          updated_at?: string
          weekly_minutes?: number
        }
        Update: {
          saturday_shift_schedule_id?: string | null
          id?: number
          module_ranking?: boolean
          module_tasks?: boolean
          payroll_closing_day?: number
          punch_edit_tolerance_minutes?: number
          saturday_minutes?: number
          updated_at?: string
          weekly_minutes?: number
        }
        Relationships: []
      }
      hour_bank_adjustments: {
        Row: {
          id: string
          user_id: string
          date: string
          kind: string
          minutes: number
          note: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          date: string
          kind: string
          minutes: number
          note: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          date?: string
          kind?: string
          minutes?: number
          note?: string
          created_by?: string | null
          created_at?: string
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
      workweek_history: {
        Row: {
          valid_until: string
          weekly_minutes: number
          saturday_minutes: number
          note: string | null
          created_at: string
        }
        Insert: {
          valid_until: string
          weekly_minutes: number
          saturday_minutes: number
          note?: string | null
          created_at?: string
        }
        Update: {
          valid_until?: string
          weekly_minutes?: number
          saturday_minutes?: number
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
      payroll_closings: {
        Row: {
          reference_month: string
          closing_date: string
          updated_at: string
        }
        Insert: {
          reference_month: string
          closing_date: string
          updated_at?: string
        }
        Update: {
          reference_month?: string
          closing_date?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          work_schedule_id: string | null
          tracking_start: string
          bank_opening_minutes: number
          active: boolean
          approval_status: string
          created_at: string
          id: string
          name: string
          saturday_compensation: boolean
          sector: Database["public"]["Enums"]["app_sector"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          work_schedule_id?: string | null
          tracking_start?: string
          bank_opening_minutes?: number
          active?: boolean
          approval_status?: string
          created_at?: string
          id?: string
          name: string
          saturday_compensation?: boolean
          sector: Database["public"]["Enums"]["app_sector"]
          updated_at?: string
          user_id: string
        }
        Update: {
          work_schedule_id?: string | null
          tracking_start?: string
          bank_opening_minutes?: number
          active?: boolean
          approval_status?: string
          created_at?: string
          id?: string
          name?: string
          saturday_compensation?: boolean
          sector?: Database["public"]["Enums"]["app_sector"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rh_mirrors: {
        Row: {
          id: string
          user_id: string
          period_start: string
          period_end: string
          opening_balance_minutes: number | null
          closing_balance_minutes: number | null
          compensated_minutes: number | null
          normal_minutes: number | null
          overtime_minutes: number | null
          days: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          period_start: string
          period_end: string
          opening_balance_minutes?: number | null
          closing_balance_minutes?: number | null
          compensated_minutes?: number | null
          normal_minutes?: number | null
          overtime_minutes?: number | null
          days?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          period_start?: string
          period_end?: string
          opening_balance_minutes?: number | null
          closing_balance_minutes?: number | null
          compensated_minutes?: number | null
          normal_minutes?: number | null
          overtime_minutes?: number | null
          days?: Json
          created_at?: string
          updated_at?: string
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
          id: number
          record_id: string
          user_id: string
          date: string
          action: string
          changed_by: string | null
          changed_at: string
          old_values: Json | null
          new_values: Json | null
        }
        Insert: {
          id?: number
          record_id: string
          user_id: string
          date: string
          action: string
          changed_by?: string | null
          changed_at?: string
          old_values?: Json | null
          new_values?: Json | null
        }
        Update: {
          id?: number
          record_id?: string
          user_id?: string
          date?: string
          action?: string
          changed_by?: string | null
          changed_at?: string
          old_values?: Json | null
          new_values?: Json | null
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
      schedule_overrides: {
        Row: {
          created_at: string
          created_by: string | null
          date: string
          entry1: string | null
          exit1: string | null
          entry2: string | null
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
          exit1?: string | null
          entry2?: string | null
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
          exit1?: string | null
          entry2?: string | null
          exit2?: string | null
          note?: string | null
          user_id?: string
          works?: boolean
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
        Relationships: []
      }
      work_schedule_days: {
        Row: {
          entry1: string | null
          exit1: string | null
          entry2: string | null
          exit2: string | null
          schedule_id: string
          weekday: number
          works: boolean
        }
        ComputedFields: never
        Insert: {
          entry1?: string | null
          exit1?: string | null
          entry2?: string | null
          exit2?: string | null
          schedule_id: string
          weekday: number
          works?: boolean
        }
        Update: {
          entry1?: string | null
          exit1?: string | null
          entry2?: string | null
          exit2?: string | null
          schedule_id?: string
          weekday?: number
          works?: boolean
        }
        Relationships: []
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      db_status: {
        Args: Record<string, never>
        Returns: Json
      }
      change_workweek: {
        Args: { p_weekly: number; p_saturday: number; p_from: string; p_note?: string }
        Returns: undefined
      }
      review_schedule_request: {
        Args: { p_request_id: string; p_approve: boolean; p_note?: string }
        Returns: undefined
      }
      team_schedule: {
        Args: { p_from: string; p_to: string }
        Returns: { user_id: string; name: string; sector: string; date: string; works: boolean; source: string }[]
      }
      is_active_colleague: {
        Args: { p_user: string }
        Returns: boolean
      }
      review_adjustment: {
        Args: { p_request_id: string; p_approve: boolean; p_note?: string }
        Returns: undefined
      }
      hour_bank: {
        Args: { p_user_id: string; p_until: string }
        Returns: number
      }
      admin_delete_employee: {
        Args: { p_user_id: string }
        Returns: { arquivos: string[]; login_removido: boolean }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_approved: { Args: { _user_id: string }; Returns: boolean }
      ranking_period: {
        Args: { p_from: string; p_to: string }
        Returns: {
          date: string
          day_type: string | null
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
      schedule_days: {
        Args: { p_from: string; p_to: string; p_user?: string | null }
        Returns: {
          date: string
          entry1: string | null
          entry2: string | null
          exit1: string | null
          exit2: string | null
          expected_minutes: number
          punches: number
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
