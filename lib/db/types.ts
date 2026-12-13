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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      accountability_settings: {
        Row: {
          id: string
          period_days: number
          period_kind: string
        }
        Insert: {
          id?: string
          period_days?: number
          period_kind?: string
        }
        Update: {
          id?: string
          period_days?: number
          period_kind?: string
        }
        Relationships: []
      }
      app_events: {
        Row: {
          created_at: string
          event_key: string
          id: string
          payload: Json
          processed_at: string | null
        }
        Insert: {
          created_at?: string
          event_key: string
          id?: string
          payload?: Json
          processed_at?: string | null
        }
        Update: {
          created_at?: string
          event_key?: string
          id?: string
          payload?: Json
          processed_at?: string | null
        }
        Relationships: []
      }
      break_rules: {
        Row: {
          age_band: string
          id: string
          max_shift_minutes: number
          meal_minutes_unpaid: number
          min_shift_minutes: number
          rest_minutes_paid: number
          sort: number
        }
        Insert: {
          age_band: string
          id?: string
          max_shift_minutes: number
          meal_minutes_unpaid?: number
          min_shift_minutes: number
          rest_minutes_paid?: number
          sort?: number
        }
        Update: {
          age_band?: string
          id?: string
          max_shift_minutes?: number
          meal_minutes_unpaid?: number
          min_shift_minutes?: number
          rest_minutes_paid?: number
          sort?: number
        }
        Relationships: []
      }
      breaks: {
        Row: {
          authorized_at: string | null
          ended_at: string | null
          id: string
          kind: string
          rule_id: string | null
          sequence: number | null
          setup_id: string | null
          started_at: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          authorized_at?: string | null
          ended_at?: string | null
          id?: string
          kind: string
          rule_id?: string | null
          sequence?: number | null
          setup_id?: string | null
          started_at?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          authorized_at?: string | null
          ended_at?: string | null
          id?: string
          kind?: string
          rule_id?: string | null
          sequence?: number | null
          setup_id?: string | null
          started_at?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "breaks_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "break_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breaks_setup_id_fkey"
            columns: ["setup_id"]
            isOneToOne: false
            referencedRelation: "setups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "breaks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_checklist_defaults: {
        Row: {
          active: boolean
          id: string
          label: string
          sort: number
          stage: string
        }
        Insert: {
          active?: boolean
          id?: string
          label: string
          sort?: number
          stage: string
        }
        Update: {
          active?: boolean
          id?: string
          label?: string
          sort?: number
          stage?: string
        }
        Relationships: []
      }
      catering_checklist_items: {
        Row: {
          done: boolean
          done_at: string | null
          done_by: string | null
          id: string
          label: string
          order_id: string
          sort: number
          setup_section: string | null
          stage: string
        }
        Insert: {
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          id?: string
          label: string
          order_id: string
          sort?: number
          setup_section?: string | null
          stage: string
        }
        Update: {
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          id?: string
          label?: string
          order_id?: string
          sort?: number
          setup_section?: string | null
          stage?: string
        }
        Relationships: [
          {
            foreignKeyName: "catering_checklist_items_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_checklist_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "catering_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_contacts: {
        Row: {
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
        }
        Relationships: []
      }
      catering_driver_reminders: {
        Row: {
          folded: boolean
          id: string
          kind: string
          order_id: string
          recipient_ids: string[]
          sent_at: string
          slot: string
        }
        Insert: {
          folded?: boolean
          id?: string
          kind: string
          order_id: string
          recipient_ids?: string[]
          sent_at?: string
          slot?: string
        }
        Update: {
          folded?: boolean
          id?: string
          kind?: string
          order_id?: string
          recipient_ids?: string[]
          sent_at?: string
          slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "catering_driver_reminders_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "catering_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_driver_settings: {
        Row: {
          escalation_profile_id: string | null
          id: boolean
          reminders_live_from: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          escalation_profile_id?: string | null
          id?: boolean
          reminders_live_from?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          escalation_profile_id?: string | null
          id?: boolean
          reminders_live_from?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catering_driver_settings_escalation_profile_id_fkey"
            columns: ["escalation_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_driver_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_drivers: {
        Row: {
          active: boolean
          car_size: string
          has_ezcater_app: boolean
          has_roadway_app: boolean
          profile_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          active?: boolean
          car_size?: string
          has_ezcater_app?: boolean
          has_roadway_app?: boolean
          profile_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          active?: boolean
          car_size?: string
          has_ezcater_app?: boolean
          has_roadway_app?: boolean
          profile_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catering_drivers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_drivers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_followups: {
        Row: {
          contact_id: string | null
          done_at: string | null
          due_on: string | null
          id: string
          note: string | null
          order_id: string
          outcome: string | null
        }
        Insert: {
          contact_id?: string | null
          done_at?: string | null
          due_on?: string | null
          id?: string
          note?: string | null
          order_id: string
          outcome?: string | null
        }
        Update: {
          contact_id?: string | null
          done_at?: string | null
          due_on?: string | null
          id?: string
          note?: string | null
          order_id?: string
          outcome?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catering_followups_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "catering_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_followups_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "catering_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_menu_items: {
        Row: {
          active: boolean
          category: string | null
          components: Json | null
          delivery_price_cents: number | null
          id: string
          name: string
          pickup_price_cents: number | null
          scaling_rules: Json | null
        }
        Insert: {
          active?: boolean
          category?: string | null
          components?: Json | null
          delivery_price_cents?: number | null
          id?: string
          name: string
          pickup_price_cents?: number | null
          scaling_rules?: Json | null
        }
        Update: {
          active?: boolean
          category?: string | null
          components?: Json | null
          delivery_price_cents?: number | null
          id?: string
          name?: string
          pickup_price_cents?: number | null
          scaling_rules?: Json | null
        }
        Relationships: []
      }
      catering_order_drivers: {
        Row: {
          order_id: string
          profile_id: string
          reserved_at: string
          reserved_by: string | null
        }
        Insert: {
          order_id: string
          profile_id: string
          reserved_at?: string
          reserved_by?: string | null
        }
        Update: {
          order_id?: string
          profile_id?: string
          reserved_at?: string
          reserved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catering_order_drivers_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "catering_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_order_drivers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_order_drivers_reserved_by_fkey"
            columns: ["reserved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_order_items: {
        Row: {
          id: string
          menu_item_id: string
          order_id: string
          qty: number
        }
        Insert: {
          id?: string
          menu_item_id: string
          order_id: string
          qty?: number
        }
        Update: {
          id?: string
          menu_item_id?: string
          order_id?: string
          qty?: number
        }
        Relationships: [
          {
            foreignKeyName: "catering_order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "catering_menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "catering_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      catering_orders: {
        Row: {
          amount: number | null
          contact_id: string | null
          created_at: string
          created_by: string | null
          delivery_address: string | null
          delivery_platform: string
          email: string | null
          event_date: string
          event_time: string | null
          fulfillment: string | null
          guest_name: string
          headcount: number | null
          id: string
          notes: string | null
          paper_goods: boolean
          phone: string | null
          source: string | null
          stage: string
          stage_changed_at: string | null
          setup_generated_at: string | null
          selected_condiments: Json
        }
        Insert: {
          amount?: number | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          delivery_address?: string | null
          delivery_platform?: string
          email?: string | null
          event_date: string
          event_time?: string | null
          fulfillment?: string | null
          guest_name: string
          headcount?: number | null
          id?: string
          notes?: string | null
          paper_goods?: boolean
          phone?: string | null
          source?: string | null
          stage?: string
          stage_changed_at?: string | null
          setup_generated_at?: string | null
          selected_condiments?: Json
        }
        Update: {
          amount?: number | null
          contact_id?: string | null
          created_at?: string
          created_by?: string | null
          delivery_address?: string | null
          delivery_platform?: string
          email?: string | null
          event_date?: string
          event_time?: string | null
          fulfillment?: string | null
          guest_name?: string
          headcount?: number | null
          id?: string
          notes?: string | null
          paper_goods?: boolean
          phone?: string | null
          source?: string | null
          stage?: string
          stage_changed_at?: string | null
          setup_generated_at?: string | null
          selected_condiments?: Json
        }
        Relationships: [
          {
            foreignKeyName: "catering_orders_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "catering_contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catering_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_answers: {
        Row: {
          answered_at: string | null
          answered_by: string | null
          comment: string | null
          corrective_action_note: string | null
          flagged: boolean
          id: string
          is_na: boolean
          photo_url: string | null
          question_id: string
          run_id: string
          value: Json | null
        }
        Insert: {
          answered_at?: string | null
          answered_by?: string | null
          comment?: string | null
          corrective_action_note?: string | null
          flagged?: boolean
          id?: string
          is_na?: boolean
          photo_url?: string | null
          question_id: string
          run_id: string
          value?: Json | null
        }
        Update: {
          answered_at?: string | null
          answered_by?: string | null
          comment?: string | null
          corrective_action_note?: string | null
          flagged?: boolean
          id?: string
          is_na?: boolean
          photo_url?: string | null
          question_id?: string
          run_id?: string
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "checklist_answers_answered_by_fkey"
            columns: ["answered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "checklist_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_answers_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "checklist_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_questions: {
        Row: {
          allow_na: boolean
          choices: Json | null
          corrective_actions: string | null
          food_item_id: string | null
          id: string
          photo_required: boolean
          prompt: string
          section_id: string
          sort: number
          token_value: number
          type: string
        }
        Insert: {
          allow_na?: boolean
          choices?: Json | null
          corrective_actions?: string | null
          food_item_id?: string | null
          id?: string
          photo_required?: boolean
          prompt: string
          section_id: string
          sort?: number
          token_value?: number
          type: string
        }
        Update: {
          allow_na?: boolean
          choices?: Json | null
          corrective_actions?: string | null
          food_item_id?: string | null
          id?: string
          photo_required?: boolean
          prompt?: string
          section_id?: string
          sort?: number
          token_value?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_questions_food_item_id_fkey"
            columns: ["food_item_id"]
            isOneToOne: false
            referencedRelation: "food_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_questions_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "checklist_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_runs: {
        Row: {
          assigned_position_id: string | null
          assigned_team_id: string | null
          assigned_user_id: string | null
          completed_at: string | null
          completed_by: string | null
          day_part_id: string | null
          id: string
          run_date: string
          schedule_id: string | null
          started_at: string | null
          status: string
          template_id: string
        }
        Insert: {
          assigned_position_id?: string | null
          assigned_team_id?: string | null
          assigned_user_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          day_part_id?: string | null
          id?: string
          run_date?: string
          schedule_id?: string | null
          started_at?: string | null
          status?: string
          template_id: string
        }
        Update: {
          assigned_position_id?: string | null
          assigned_team_id?: string | null
          assigned_user_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          day_part_id?: string | null
          id?: string
          run_date?: string
          schedule_id?: string | null
          started_at?: string | null
          status?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_runs_assigned_position_id_fkey"
            columns: ["assigned_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_runs_assigned_team_id_fkey"
            columns: ["assigned_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_runs_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_runs_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_runs_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_runs_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "checklist_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_runs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_schedules: {
        Row: {
          alert_on_incomplete: boolean
          assign_position_id: string | null
          assign_team_id: string | null
          day_of_month: number | null
          day_part_id: string | null
          days_of_week: number[] | null
          discord_channel_id: string | null
          due_time: string | null
          frequency: string
          id: string
          notify_discord: boolean
          start_time: string | null
          template_id: string
        }
        Insert: {
          alert_on_incomplete?: boolean
          assign_position_id?: string | null
          assign_team_id?: string | null
          day_of_month?: number | null
          day_part_id?: string | null
          days_of_week?: number[] | null
          discord_channel_id?: string | null
          due_time?: string | null
          frequency: string
          id?: string
          notify_discord?: boolean
          start_time?: string | null
          template_id: string
        }
        Update: {
          alert_on_incomplete?: boolean
          assign_position_id?: string | null
          assign_team_id?: string | null
          day_of_month?: number | null
          day_part_id?: string | null
          days_of_week?: number[] | null
          discord_channel_id?: string | null
          due_time?: string | null
          frequency?: string
          id?: string
          notify_discord?: boolean
          start_time?: string | null
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_schedules_assign_position_id_fkey"
            columns: ["assign_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_schedules_assign_team_id_fkey"
            columns: ["assign_team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_schedules_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_schedules_discord_channel_id_fkey"
            columns: ["discord_channel_id"]
            isOneToOne: false
            referencedRelation: "discord_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_schedules_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_sections: {
        Row: {
          id: string
          name: string
          sort: number
          template_id: string
        }
        Insert: {
          id?: string
          name: string
          sort?: number
          template_id: string
        }
        Update: {
          id?: string
          name?: string
          sort?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_sections_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_templates: {
        Row: {
          active: boolean
          description: string | null
          id: string
          name: string
        }
        Insert: {
          active?: boolean
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      cleaning_atd_finds: {
        Row: {
          converted_item_id: string | null
          id: string
          note: string
          photo_path: string
          posted_at: string
          posted_by: string
          zone_id: string
        }
        Insert: {
          converted_item_id?: string | null
          id: string
          note: string
          photo_path: string
          posted_at?: string
          posted_by?: string
          zone_id: string
        }
        Update: {
          converted_item_id?: string | null
          id?: string
          note?: string
          photo_path?: string
          posted_at?: string
          posted_by?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_atd_finds_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "cleaning_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_atd_finds_converted_item_id_fkey"
            columns: ["converted_item_id"]
            isOneToOne: false
            referencedRelation: "cleaning_items"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_assignments: {
        Row: {
          carried_from_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          date: string
          half: string
          id: string
          item_id: string
          origin: string
          owner_user_id: string | null
          photo_path: string | null
          reject_note: string | null
          rejected_at: string | null
          rejected_by: string | null
          skip_reason: string | null
          status: string
          week_start: string
        }
        Insert: {
          carried_from_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          date: string
          half: string
          id?: string
          item_id: string
          origin: string
          owner_user_id?: string | null
          photo_path?: string | null
          reject_note?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          skip_reason?: string | null
          status?: string
          week_start: string
        }
        Update: {
          carried_from_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          half?: string
          id?: string
          item_id?: string
          origin?: string
          owner_user_id?: string | null
          photo_path?: string | null
          reject_note?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          skip_reason?: string | null
          status?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_assignments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "cleaning_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_assignments_week_start_fkey"
            columns: ["week_start"]
            isOneToOne: false
            referencedRelation: "cleaning_weeks"
            referencedColumns: ["week_start"]
          },
        ]
      }
      cleaning_coordinators: {
        Row: {
          added_at: string
          added_by: string | null
          side: string
          user_id: string
        }
        Insert: {
          added_at?: string
          added_by?: string | null
          side: string
          user_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          side?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_coordinators_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_item_photos: {
        Row: {
          capture_source: string
          captured_at: string | null
          created_at: string
          id: string
          item_id: string
          kind: string
          markup: Json | null
          storage_path: string
          taken_by: string
        }
        Insert: {
          capture_source: string
          captured_at?: string | null
          created_at?: string
          id: string
          item_id: string
          kind?: string
          markup?: Json | null
          storage_path: string
          taken_by?: string
        }
        Update: {
          capture_source?: string
          captured_at?: string | null
          created_at?: string
          id?: string
          item_id?: string
          kind?: string
          markup?: Json | null
          storage_path?: string
          taken_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_item_photos_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "cleaning_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_item_photos_taken_by_fkey"
            columns: ["taken_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_items: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          days_of_week: number[] | null
          half: string
          id: string
          if_needed: boolean
          interval_weeks: number | null
          kind: string
          name: string
          note: string | null
          sort: number
          start_on: string | null
          status: string
          zone_id: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          days_of_week?: number[] | null
          half: string
          id?: string
          if_needed?: boolean
          interval_weeks?: number | null
          kind: string
          name: string
          note?: string | null
          sort?: number
          start_on?: string | null
          status?: string
          zone_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          days_of_week?: number[] | null
          half?: string
          id?: string
          if_needed?: boolean
          interval_weeks?: number | null
          kind?: string
          name?: string
          note?: string | null
          sort?: number
          start_on?: string | null
          status?: string
          zone_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_items_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "cleaning_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_shift_owners: {
        Row: {
          half: string
          set_at: string
          set_by: string | null
          side: string
          user_id: string
          weekday: number
        }
        Insert: {
          half: string
          set_at?: string
          set_by?: string | null
          side: string
          user_id: string
          weekday: number
        }
        Update: {
          half?: string
          set_at?: string
          set_by?: string | null
          side?: string
          user_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_shift_owners_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cleaning_shift_owners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_slot_caps: {
        Row: {
          half: string
          max_variables: number
          side: string
          weekday: number
        }
        Insert: {
          half: string
          max_variables?: number
          side: string
          weekday: number
        }
        Update: {
          half?: string
          max_variables?: number
          side?: string
          weekday?: number
        }
        Relationships: []
      }
      cleaning_weeks: {
        Row: {
          build_started_at: string | null
          built_at: string | null
          created_at: string
          id: string
          published_at: string | null
          week_start: string
        }
        Insert: {
          build_started_at?: string | null
          built_at?: string | null
          created_at?: string
          id?: string
          published_at?: string | null
          week_start: string
        }
        Update: {
          build_started_at?: string | null
          built_at?: string | null
          created_at?: string
          id?: string
          published_at?: string | null
          week_start?: string
        }
        Relationships: []
      }
      cleaning_zones: {
        Row: {
          active: boolean
          areas: string
          color: string
          id: string
          name: string
          side: string
          sort: number
        }
        Insert: {
          active?: boolean
          areas: string
          color: string
          id?: string
          name: string
          side: string
          sort: number
        }
        Update: {
          active?: boolean
          areas?: string
          color?: string
          id?: string
          name?: string
          side?: string
          sort?: number
        }
        Relationships: []
      }
      course_attachments: {
        Row: {
          course_id: string
          file_url: string
          id: string
          label: string | null
        }
        Insert: {
          course_id: string
          file_url: string
          id?: string
          label?: string | null
        }
        Update: {
          course_id?: string
          file_url?: string
          id?: string
          label?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_attachments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "training_courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_feedback: {
        Row: {
          course_id: string
          created_at: string
          feedback: string | null
          id: string
          rating: number | null
          user_id: string | null
        }
        Insert: {
          course_id: string
          created_at?: string
          feedback?: string | null
          id?: string
          rating?: number | null
          user_id?: string | null
        }
        Update: {
          course_id?: string
          created_at?: string
          feedback?: string | null
          id?: string
          rating?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "course_feedback_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "training_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      day_parts: {
        Row: {
          end_time: string
          id: string
          name: string
          sort: number
          start_time: string
        }
        Insert: {
          end_time: string
          id?: string
          name: string
          sort?: number
          start_time: string
        }
        Update: {
          end_time?: string
          id?: string
          name?: string
          sort?: number
          start_time?: string
        }
        Relationships: []
      }
      disciplinary_action_types: {
        Row: {
          description: string | null
          id: string
          name: string
          sort: number
          threshold_points: number
        }
        Insert: {
          description?: string | null
          id?: string
          name: string
          sort?: number
          threshold_points: number
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          sort?: number
          threshold_points?: number
        }
        Relationships: []
      }
      disciplinary_actions: {
        Row: {
          acknowledged_at: string | null
          id: string
          note: string | null
          status: string
          triggered_at: string
          type_id: string
          user_id: string
        }
        Insert: {
          acknowledged_at?: string | null
          id?: string
          note?: string | null
          status?: string
          triggered_at?: string
          type_id: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string | null
          id?: string
          note?: string | null
          status?: string
          triggered_at?: string
          type_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "disciplinary_actions_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "disciplinary_action_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "disciplinary_actions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      discord_channels: {
        Row: {
          active: boolean
          id: string
          name: string
          purpose: string | null
          webhook_url: string
        }
        Insert: {
          active?: boolean
          id?: string
          name: string
          purpose?: string | null
          webhook_url: string
        }
        Update: {
          active?: boolean
          id?: string
          name?: string
          purpose?: string | null
          webhook_url?: string
        }
        Relationships: []
      }
      discord_event_routes: {
        Row: {
          channel_id: string | null
          enabled: boolean
          event_key: string
        }
        Insert: {
          channel_id?: string | null
          enabled?: boolean
          event_key: string
        }
        Update: {
          channel_id?: string | null
          enabled?: boolean
          event_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "discord_event_routes_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "discord_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      discord_outbox: {
        Row: {
          attempts: number
          channel_id: string
          created_at: string
          id: string
          next_retry_at: string | null
          payload: Json
          sent_at: string | null
          status: string
        }
        Insert: {
          attempts?: number
          channel_id: string
          created_at?: string
          id?: string
          next_retry_at?: string | null
          payload: Json
          sent_at?: string | null
          status?: string
        }
        Update: {
          attempts?: number
          channel_id?: string
          created_at?: string
          id?: string
          next_retry_at?: string | null
          payload?: Json
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "discord_outbox_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "discord_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment: {
        Row: {
          area: string | null
          category: string | null
          id: string
          installed_on: string | null
          model: string | null
          name: string
          notes: string | null
          photo_url: string | null
          serial: string | null
          service_vendor_id: string | null
          status: string
          warranty_expires_on: string | null
        }
        Insert: {
          area?: string | null
          category?: string | null
          id?: string
          installed_on?: string | null
          model?: string | null
          name: string
          notes?: string | null
          photo_url?: string | null
          serial?: string | null
          service_vendor_id?: string | null
          status?: string
          warranty_expires_on?: string | null
        }
        Update: {
          area?: string | null
          category?: string | null
          id?: string
          installed_on?: string | null
          model?: string | null
          name?: string
          notes?: string | null
          photo_url?: string | null
          serial?: string | null
          service_vendor_id?: string | null
          status?: string
          warranty_expires_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_service_vendor_id_fkey"
            columns: ["service_vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_downtime: {
        Row: {
          ended_at: string | null
          equipment_id: string
          id: string
          started_at: string
          work_order_id: string | null
        }
        Insert: {
          ended_at?: string | null
          equipment_id: string
          id?: string
          started_at: string
          work_order_id?: string | null
        }
        Update: {
          ended_at?: string | null
          equipment_id?: string
          id?: string
          started_at?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "equipment_downtime_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "equipment_downtime_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_files: {
        Row: {
          equipment_id: string
          file_url: string
          id: string
          label: string | null
          sort_order: number
        }
        Insert: {
          equipment_id: string
          file_url: string
          id?: string
          label?: string | null
          sort_order?: number
        }
        Update: {
          equipment_id?: string
          file_url?: string
          id?: string
          label?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "equipment_files_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_parts: {
        Row: {
          equipment_id: string
          id: string
          name: string
          notes: string | null
          order_url: string
          part_number: string | null
          sort_order: number
          source_page: number | null
          url_type: string
        }
        Insert: {
          equipment_id: string
          id?: string
          name: string
          notes?: string | null
          order_url: string
          part_number?: string | null
          sort_order?: number
          source_page?: number | null
          url_type?: string
        }
        Update: {
          equipment_id?: string
          id?: string
          name?: string
          notes?: string | null
          order_url?: string
          part_number?: string | null
          sort_order?: number
          source_page?: number | null
          url_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_parts_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_pm_tasks: {
        Row: {
          details: string | null
          equipment_id: string
          id: string
          sort_order: number
          title: string
        }
        Insert: {
          details?: string | null
          equipment_id: string
          id?: string
          sort_order?: number
          title: string
        }
        Update: {
          details?: string | null
          equipment_id?: string
          id?: string
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_pm_tasks_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_reference_sections: {
        Row: {
          body: string
          equipment_id: string
          id: string
          section_type: string
          sort_order: number
          source_page: number | null
          title: string
        }
        Insert: {
          body: string
          equipment_id: string
          id?: string
          section_type: string
          sort_order?: number
          source_page?: number | null
          title: string
        }
        Update: {
          body?: string
          equipment_id?: string
          id?: string
          section_type?: string
          sort_order?: number
          source_page?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_reference_sections_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment_support_contacts: {
        Row: {
          equipment_id: string
          href: string | null
          id: string
          label: string
          sort_order: number
          value: string
        }
        Insert: {
          equipment_id: string
          href?: string | null
          id?: string
          label: string
          sort_order?: number
          value: string
        }
        Update: {
          equipment_id?: string
          href?: string | null
          id?: string
          label?: string
          sort_order?: number
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_support_contacts_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_comments: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          post_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          post_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "feed_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "feed_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      feed_posts: {
        Row: {
          author_id: string | null
          body: string | null
          created_at: string
          id: string
          kind: string
          subject_user_id: string | null
          tokens_awarded: number | null
        }
        Insert: {
          author_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          subject_user_id?: string | null
          tokens_awarded?: number | null
        }
        Update: {
          author_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          subject_user_id?: string | null
          tokens_awarded?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "feed_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "feed_posts_subject_user_id_fkey"
            columns: ["subject_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_ups: {
        Row: {
          assigned_to: string | null
          description: string
          due_at: string | null
          id: string
          resolved_at: string | null
          resolved_by: string | null
          source_answer_id: string | null
          status: string
        }
        Insert: {
          assigned_to?: string | null
          description: string
          due_at?: string | null
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          source_answer_id?: string | null
          status?: string
        }
        Update: {
          assigned_to?: string | null
          description?: string
          due_at?: string | null
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          source_answer_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_ups_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_ups_source_answer_id_fkey"
            columns: ["source_answer_id"]
            isOneToOne: false
            referencedRelation: "checklist_answers"
            referencedColumns: ["id"]
          },
        ]
      }
      food_items: {
        Row: {
          cold_max_f: number | null
          cold_min_f: number | null
          hot_max_f: number | null
          hot_min_f: number | null
          id: string
          name: string
        }
        Insert: {
          cold_max_f?: number | null
          cold_min_f?: number | null
          hot_max_f?: number | null
          hot_min_f?: number | null
          id?: string
          name: string
        }
        Update: {
          cold_max_f?: number | null
          cold_min_f?: number | null
          hot_max_f?: number | null
          hot_min_f?: number | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      graduation_audits: {
        Row: {
          due_on: string
          enrollment_id: string
          id: string
          notes: string | null
          recorded_at: string | null
          recorded_by: string | null
          result: string | null
        }
        Insert: {
          due_on: string
          enrollment_id: string
          id?: string
          notes?: string | null
          recorded_at?: string | null
          recorded_by?: string | null
          result?: string | null
        }
        Update: {
          due_on?: string
          enrollment_id?: string
          id?: string
          notes?: string | null
          recorded_at?: string | null
          recorded_by?: string | null
          result?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "graduation_audits_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "trainee_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "graduation_audits_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_recoveries: {
        Row: {
          assigned_to: string | null
          switched_at: string | null
          expires_at: string
          path: string
          reason: string | null
          created_at: string
          given_at: string | null
          given_by: string | null
          guest_email: string | null
          guest_name: string
          guest_phone: string | null
          id: string
          logged_by: string
          note: string | null
          order_number: string | null
          sms_consent: boolean
          status: string
          submission_id: string
          token: string
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          assigned_to?: string | null
          switched_at?: string | null
          expires_at?: string
          path?: string
          reason?: string | null
          created_at?: string
          given_at?: string | null
          given_by?: string | null
          guest_email?: string | null
          guest_name: string
          guest_phone?: string | null
          id?: string
          logged_by?: string
          note?: string | null
          order_number?: string | null
          sms_consent?: boolean
          status?: string
          submission_id: string
          token?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          assigned_to?: string | null
          switched_at?: string | null
          expires_at?: string
          path?: string
          reason?: string | null
          created_at?: string
          given_at?: string | null
          given_by?: string | null
          guest_email?: string | null
          guest_name?: string
          guest_phone?: string | null
          id?: string
          logged_by?: string
          note?: string | null
          order_number?: string | null
          sms_consent?: boolean
          status?: string
          submission_id?: string
          token?: string
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guest_recoveries_logged_by_fkey"
            columns: ["logged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_recovery_items: {
        Row: {
          family: string
          id: string
          menu_item_id: string | null
          name: string
          qty: number
          recovery_id: string
        }
        Insert: {
          family: string
          id?: string
          menu_item_id?: string | null
          name: string
          qty?: number
          recovery_id: string
        }
        Update: {
          family?: string
          id?: string
          menu_item_id?: string | null
          name?: string
          qty?: number
          recovery_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_recovery_items_recovery_id_fkey"
            columns: ["recovery_id"]
            isOneToOne: false
            referencedRelation: "guest_recoveries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guest_recovery_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "recovery_menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_recovery_settings: {
        Row: {
          backup_id: string | null
          expiry_days: number
          id: boolean
          overseer_id: string | null
          overseer_off: boolean
          store_phone: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          backup_id?: string | null
          expiry_days?: number
          id?: boolean
          overseer_id?: string | null
          overseer_off?: boolean
          store_phone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          backup_id?: string | null
          expiry_days?: number
          id?: boolean
          overseer_id?: string | null
          overseer_off?: boolean
          store_phone?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      guest_recovery_sends: {
        Row: {
          channel: string
          created_at: string
          error: string | null
          id: string
          kind: string
          recovery_id: string
          sent_at: string | null
          status: string
        }
        Insert: {
          channel: string
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          recovery_id: string
          sent_at?: string | null
          status?: string
        }
        Update: {
          channel?: string
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          recovery_id?: string
          sent_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_recovery_sends_recovery_id_fkey"
            columns: ["recovery_id"]
            isOneToOne: false
            referencedRelation: "guest_recoveries"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_sms_optouts: {
        Row: {
          opted_out_at: string
          phone: string
        }
        Insert: {
          opted_out_at?: string
          phone: string
        }
        Update: {
          opted_out_at?: string
          phone?: string
        }
        Relationships: []
      }
      infraction_types: {
        Row: {
          active: boolean
          description: string | null
          id: string
          name: string
          points: number
        }
        Insert: {
          active?: boolean
          description?: string | null
          id?: string
          name: string
          points?: number
        }
        Update: {
          active?: boolean
          description?: string | null
          id?: string
          name?: string
          points?: number
        }
        Relationships: []
      }
      infractions: {
        Row: {
          expires_at: string | null
          id: string
          issued_at: string
          issued_by: string | null
          note: string | null
          points: number
          type_id: string
          user_id: string
        }
        Insert: {
          expires_at?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          note?: string | null
          points: number
          type_id: string
          user_id: string
        }
        Update: {
          expires_at?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          note?: string | null
          points?: number
          type_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "infractions_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "infractions_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "infraction_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "infractions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_cursors: {
        Row: {
          job_name: string
          last_event_at: string | null
          last_event_id: string | null
          updated_at: string
        }
        Insert: {
          job_name: string
          last_event_at?: string | null
          last_event_id?: string | null
          updated_at?: string
        }
        Update: {
          job_name?: string
          last_event_at?: string | null
          last_event_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      layout_tiles: {
        Row: {
          area_label: string | null
          h: number
          id: string
          layout_id: string
          position_id: string | null
          w: number
          x: number
          y: number
        }
        Insert: {
          area_label?: string | null
          h?: number
          id?: string
          layout_id: string
          position_id?: string | null
          w?: number
          x?: number
          y?: number
        }
        Update: {
          area_label?: string | null
          h?: number
          id?: string
          layout_id?: string
          position_id?: string | null
          w?: number
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "layout_tiles_layout_id_fkey"
            columns: ["layout_id"]
            isOneToOne: false
            referencedRelation: "store_layouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "layout_tiles_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_requests: {
        Row: {
          area: string | null
          declined_reason: string | null
          description: string | null
          equipment_id: string | null
          id: string
          photo_urls: string[] | null
          public_submission_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_at: string
          submitted_by: string | null
          suggested_priority: string | null
          title: string
          work_order_id: string | null
        }
        Insert: {
          area?: string | null
          declined_reason?: string | null
          description?: string | null
          equipment_id?: string | null
          id?: string
          photo_urls?: string[] | null
          public_submission_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          suggested_priority?: string | null
          title: string
          work_order_id?: string | null
        }
        Update: {
          area?: string | null
          declined_reason?: string | null
          description?: string | null
          equipment_id?: string | null
          id?: string
          photo_urls?: string[] | null
          public_submission_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_at?: string
          submitted_by?: string | null
          suggested_priority?: string | null
          title?: string
          work_order_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_requests_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_requests_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_requests_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          kind: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          kind: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          kind?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_roadmaps: {
        Row: {
          active: boolean
          id: string
          name: string
          side: string
        }
        Insert: {
          active?: boolean
          id?: string
          name: string
          side: string
        }
        Update: {
          active?: boolean
          id?: string
          name?: string
          side?: string
        }
        Relationships: []
      }
      org_slots: {
        Row: {
          id: string
          label: string | null
          sort: number
          tier_id: string
          user_id: string | null
        }
        Insert: {
          id?: string
          label?: string | null
          sort?: number
          tier_id: string
          user_id?: string | null
        }
        Update: {
          id?: string
          label?: string | null
          sort?: number
          tier_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_slots_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "org_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_slots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      org_tiers: {
        Row: {
          department: string
          goal_count: number
          id: string
          name: string
          sort: number
        }
        Insert: {
          department: string
          goal_count?: number
          id?: string
          name: string
          sort?: number
        }
        Update: {
          department?: string
          goal_count?: number
          id?: string
          name?: string
          sort?: number
        }
        Relationships: []
      }
      passport_enrollments: {
        Row: {
          id: string
          passport_id: string
          stamped_at: string | null
          stamped_by: string | null
          started_at: string
          track: string | null
          user_id: string
        }
        Insert: {
          id?: string
          passport_id: string
          stamped_at?: string | null
          stamped_by?: string | null
          started_at?: string
          track?: string | null
          user_id: string
        }
        Update: {
          id?: string
          passport_id?: string
          stamped_at?: string | null
          stamped_by?: string | null
          started_at?: string
          track?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "passport_enrollments_passport_id_fkey"
            columns: ["passport_id"]
            isOneToOne: false
            referencedRelation: "passports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passport_enrollments_stamped_by_fkey"
            columns: ["stamped_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passport_enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      passport_item_progress: {
        Row: {
          completed_at: string | null
          enrollment_id: string
          id: string
          item_id: string
          photo_url: string | null
          signed_by: string | null
          value: Json | null
        }
        Insert: {
          completed_at?: string | null
          enrollment_id: string
          id?: string
          item_id: string
          photo_url?: string | null
          signed_by?: string | null
          value?: Json | null
        }
        Update: {
          completed_at?: string | null
          enrollment_id?: string
          id?: string
          item_id?: string
          photo_url?: string | null
          signed_by?: string | null
          value?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "passport_item_progress_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "passport_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passport_item_progress_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "passport_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passport_item_progress_signed_by_fkey"
            columns: ["signed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      passport_items: {
        Row: {
          course_id: string | null
          id: string
          label: string
          passport_id: string
          sort: number
          type: string
        }
        Insert: {
          course_id?: string | null
          id?: string
          label: string
          passport_id: string
          sort?: number
          type: string
        }
        Update: {
          course_id?: string | null
          id?: string
          label?: string
          passport_id?: string
          sort?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "passport_items_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "training_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passport_items_passport_id_fkey"
            columns: ["passport_id"]
            isOneToOne: false
            referencedRelation: "passports"
            referencedColumns: ["id"]
          },
        ]
      }
      passports: {
        Row: {
          active: boolean
          id: string
          kind: string
          name: string
          org_tier_id: string | null
          position_id: string | null
          target_role_id: string | null
        }
        Insert: {
          active?: boolean
          id?: string
          kind: string
          name: string
          org_tier_id?: string | null
          position_id?: string | null
          target_role_id?: string | null
        }
        Update: {
          active?: boolean
          id?: string
          kind?: string
          name?: string
          org_tier_id?: string | null
          position_id?: string | null
          target_role_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "passports_org_tier_id_fkey"
            columns: ["org_tier_id"]
            isOneToOne: false
            referencedRelation: "org_tiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passports_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "passports_target_role_id_fkey"
            columns: ["target_role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      pm_schedules: {
        Row: {
          active: boolean
          assign_user_id: string | null
          checklist_template_id: string | null
          description: string | null
          discord_channel_id: string | null
          equipment_id: string
          id: string
          interval_days: number
          lead_days: number
          next_due_on: string | null
          notify_discord: boolean
          priority: string | null
          title: string
          vendor_id: string | null
        }
        Insert: {
          active?: boolean
          assign_user_id?: string | null
          checklist_template_id?: string | null
          description?: string | null
          discord_channel_id?: string | null
          equipment_id: string
          id?: string
          interval_days: number
          lead_days?: number
          next_due_on?: string | null
          notify_discord?: boolean
          priority?: string | null
          title: string
          vendor_id?: string | null
        }
        Update: {
          active?: boolean
          assign_user_id?: string | null
          checklist_template_id?: string | null
          description?: string | null
          discord_channel_id?: string | null
          equipment_id?: string
          id?: string
          interval_days?: number
          lead_days?: number
          next_due_on?: string | null
          notify_discord?: boolean
          priority?: string | null
          title?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pm_schedules_assign_user_id_fkey"
            columns: ["assign_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_schedules_checklist_template_id_fkey"
            columns: ["checklist_template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_schedules_discord_channel_id_fkey"
            columns: ["discord_channel_id"]
            isOneToOne: false
            referencedRelation: "discord_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_schedules_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pm_schedules_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      position_groups: {
        Row: {
          id: string
          name: string
          sort: number
        }
        Insert: {
          id?: string
          name: string
          sort?: number
        }
        Update: {
          id?: string
          name?: string
          sort?: number
        }
        Relationships: []
      }
      position_ratings: {
        Row: {
          category_scores: Json | null
          comment: string | null
          id: string
          is_current: boolean
          position_id: string | null
          rated_at: string
          rated_by: string | null
          stars: number
          user_id: string | null
        }
        Insert: {
          category_scores?: Json | null
          comment?: string | null
          id?: string
          is_current?: boolean
          position_id?: string | null
          rated_at?: string
          rated_by?: string | null
          stars: number
          user_id?: string | null
        }
        Update: {
          category_scores?: Json | null
          comment?: string | null
          id?: string
          is_current?: boolean
          position_id?: string | null
          rated_at?: string
          rated_by?: string | null
          stars?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "position_ratings_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "position_ratings_rated_by_fkey"
            columns: ["rated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "position_ratings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      positions: {
        Row: {
          group_id: string | null
          id: string
          is_rateable: boolean
          name: string
          sort: number
        }
        Insert: {
          group_id?: string | null
          id?: string
          is_rateable?: boolean
          name: string
          sort?: number
        }
        Update: {
          group_id?: string | null
          id?: string
          is_rateable?: boolean
          name?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "positions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "position_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          active: boolean
          avatar_url: string | null
          created_at: string
          id: string
          name: string
          role_id: string | null
          store_id: string
        }
        Insert: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          id: string
          name: string
          role_id?: string | null
          store_id: string
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          id?: string
          name?: string
          role_id?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles_private: {
        Row: {
          birthdate: string | null
          created_at: string
          discord_user_id: string | null
          email: string
          hired_on: string | null
          phone: string | null
          profile_id: string
        }
        Insert: {
          birthdate?: string | null
          created_at?: string
          discord_user_id?: string | null
          email: string
          hired_on?: string | null
          phone?: string | null
          profile_id: string
        }
        Update: {
          birthdate?: string | null
          created_at?: string
          discord_user_id?: string | null
          email?: string
          hired_on?: string | null
          phone?: string | null
          profile_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_private_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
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
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_rubrics: {
        Row: {
          category_1: string | null
          category_2: string | null
          category_3: string | null
          category_4: string | null
          id: string
          position_id: string | null
        }
        Insert: {
          category_1?: string | null
          category_2?: string | null
          category_3?: string | null
          category_4?: string | null
          id?: string
          position_id?: string | null
        }
        Update: {
          category_1?: string | null
          category_2?: string | null
          category_3?: string | null
          category_4?: string | null
          id?: string
          position_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rating_rubrics_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
        ]
      }
      recovery_menu_items: {
        Row: {
          active: boolean
          category: string
          family: string
          id: string
          name: string
          sort: number
        }
        Insert: {
          active?: boolean
          category: string
          family: string
          id?: string
          name: string
          sort?: number
        }
        Update: {
          active?: boolean
          category?: string
          family?: string
          id?: string
          name?: string
          sort?: number
        }
        Relationships: []
      }
      rerate_prompts: {
        Row: {
          due_on: string
          id: string
          position_id: string | null
          resolved_at: string | null
          user_id: string | null
        }
        Insert: {
          due_on: string
          id?: string
          position_id?: string | null
          resolved_at?: string | null
          user_id?: string | null
        }
        Update: {
          due_on?: string
          id?: string
          position_id?: string | null
          resolved_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rerate_prompts_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rerate_prompts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_claims: {
        Row: {
          claimed_at: string
          cost: number
          delivered_at: string | null
          delivered_by: string | null
          fulfillment_task_id: string | null
          id: string
          reward_id: string
          status: string
          user_id: string
        }
        Insert: {
          claimed_at?: string
          cost: number
          delivered_at?: string | null
          delivered_by?: string | null
          fulfillment_task_id?: string | null
          id?: string
          reward_id: string
          status?: string
          user_id: string
        }
        Update: {
          claimed_at?: string
          cost?: number
          delivered_at?: string | null
          delivered_by?: string | null
          fulfillment_task_id?: string | null
          id?: string
          reward_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_claims_delivered_by_fkey"
            columns: ["delivered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_claims_fulfillment_task_id_fkey"
            columns: ["fulfillment_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_claims_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_claims_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          active: boolean
          description: string | null
          id: string
          image_url: string | null
          name: string
          stock: number | null
          token_cost: number
        }
        Insert: {
          active?: boolean
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          stock?: number | null
          token_cost: number
        }
        Update: {
          active?: boolean
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          stock?: number | null
          token_cost?: number
        }
        Relationships: []
      }
      roadmap_stations: {
        Row: {
          id: string
          phase: string
          position_id: string | null
          roadmap_id: string
          sort: number
        }
        Insert: {
          id?: string
          phase: string
          position_id?: string | null
          roadmap_id: string
          sort?: number
        }
        Update: {
          id?: string
          phase?: string
          position_id?: string | null
          roadmap_id?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "roadmap_stations_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "roadmap_stations_roadmap_id_fkey"
            columns: ["roadmap_id"]
            isOneToOne: false
            referencedRelation: "onboarding_roadmaps"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          permission_key: string
          role_id: string
        }
        Insert: {
          permission_key: string
          role_id: string
        }
        Update: {
          permission_key?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          id: string
          is_system: boolean
          name: string
          rank: number | null
        }
        Insert: {
          created_at?: string
          id?: string
          is_system?: boolean
          name: string
          rank?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          is_system?: boolean
          name?: string
          rank?: number | null
        }
        Relationships: []
      }
      schedule_contacts: {
        Row: {
          email: string
          name: string
          updated_at: string
        }
        Insert: {
          email: string
          name: string
          updated_at?: string
        }
        Update: {
          email?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      setup_assignments: {
        Row: {
          arrival_time: string | null
          id: string
          position_id: string | null
          scheduled_end: string | null
          setup_id: string
          user_id: string | null
        }
        Insert: {
          arrival_time?: string | null
          id?: string
          position_id?: string | null
          scheduled_end?: string | null
          setup_id: string
          user_id?: string | null
        }
        Update: {
          arrival_time?: string | null
          id?: string
          position_id?: string | null
          scheduled_end?: string | null
          setup_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "setup_assignments_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setup_assignments_setup_id_fkey"
            columns: ["setup_id"]
            isOneToOne: false
            referencedRelation: "setups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setup_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_template_positions: {
        Row: {
          position_id: string
          sort: number
          template_id: string
        }
        Insert: {
          position_id: string
          sort?: number
          template_id: string
        }
        Update: {
          position_id?: string
          sort?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "setup_template_positions_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setup_template_positions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "setup_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      setup_templates: {
        Row: {
          day_part_id: string | null
          id: string
          name: string
        }
        Insert: {
          day_part_id?: string | null
          id?: string
          name: string
        }
        Update: {
          day_part_id?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "setup_templates_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
        ]
      }
      setups: {
        Row: {
          created_at: string
          date: string
          day_part_id: string | null
          id: string
          posted_at: string | null
          posted_by: string | null
          shift_leader_id: string | null
          template_id: string | null
        }
        Insert: {
          created_at?: string
          date: string
          day_part_id?: string | null
          id?: string
          posted_at?: string | null
          posted_by?: string | null
          shift_leader_id?: string | null
          template_id?: string | null
        }
        Update: {
          created_at?: string
          date?: string
          day_part_id?: string | null
          id?: string
          posted_at?: string | null
          posted_by?: string | null
          shift_leader_id?: string | null
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "setups_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setups_posted_by_fkey"
            columns: ["posted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setups_shift_leader_id_fkey"
            columns: ["shift_leader_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "setups_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "setup_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      shift_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          setup_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          setup_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          setup_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shift_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shift_notes_setup_id_fkey"
            columns: ["setup_id"]
            isOneToOne: false
            referencedRelation: "setups"
            referencedColumns: ["id"]
          },
        ]
      }
      station_progress: {
        Row: {
          enrollment_id: string
          id: string
          roadmap_station_id: string
          score: number | null
          scored_at: string | null
          scored_by: string | null
          status: string
        }
        Insert: {
          enrollment_id: string
          id?: string
          roadmap_station_id: string
          score?: number | null
          scored_at?: string | null
          scored_by?: string | null
          status?: string
        }
        Update: {
          enrollment_id?: string
          id?: string
          roadmap_station_id?: string
          score?: number | null
          scored_at?: string | null
          scored_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "station_progress_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "trainee_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "station_progress_roadmap_station_id_fkey"
            columns: ["roadmap_station_id"]
            isOneToOne: false
            referencedRelation: "roadmap_stations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "station_progress_scored_by_fkey"
            columns: ["scored_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      store_layouts: {
        Row: {
          active: boolean
          day_part_id: string | null
          id: string
          name: string
        }
        Insert: {
          active?: boolean
          day_part_id?: string | null
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          day_part_id?: string | null
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_layouts_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
        ]
      }
      store_setup_areas: {
        Row: {
          area_key: string
          confirmed_at: string
          confirmed_by: string | null
        }
        Insert: {
          area_key: string
          confirmed_at?: string
          confirmed_by?: string | null
        }
        Update: {
          area_key?: string
          confirmed_at?: string
          confirmed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "store_setup_areas_confirmed_by_fkey"
            columns: ["confirmed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          created_at: string
          id: string
          name: string
          timezone: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          timezone?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          timezone?: string
        }
        Relationships: []
      }
      task_templates: {
        Row: {
          active: boolean
          assign_position_id: string | null
          assign_user_id: string | null
          day_part_id: string | null
          days_of_week: number[] | null
          description: string | null
          discord_channel_id: string | null
          due_time: string | null
          frequency: string | null
          id: string
          notify_discord: boolean
          start_time: string | null
          title: string
          token_value: number
        }
        Insert: {
          active?: boolean
          assign_position_id?: string | null
          assign_user_id?: string | null
          day_part_id?: string | null
          days_of_week?: number[] | null
          description?: string | null
          discord_channel_id?: string | null
          due_time?: string | null
          frequency?: string | null
          id?: string
          notify_discord?: boolean
          start_time?: string | null
          title: string
          token_value?: number
        }
        Update: {
          active?: boolean
          assign_position_id?: string | null
          assign_user_id?: string | null
          day_part_id?: string | null
          days_of_week?: number[] | null
          description?: string | null
          discord_channel_id?: string | null
          due_time?: string | null
          frequency?: string | null
          id?: string
          notify_discord?: boolean
          start_time?: string | null
          title?: string
          token_value?: number
        }
        Relationships: [
          {
            foreignKeyName: "task_templates_assign_position_id_fkey"
            columns: ["assign_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_templates_assign_user_id_fkey"
            columns: ["assign_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_templates_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_templates_discord_channel_id_fkey"
            columns: ["discord_channel_id"]
            isOneToOne: false
            referencedRelation: "discord_channels"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_position_id: string | null
          assigned_user_id: string | null
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string | null
          date: string
          day_part_id: string | null
          description: string | null
          discord_channel_id: string | null
          due_at: string | null
          id: string
          kind: string
          notify_discord: boolean
          ref: Json | null
          request_id: string | null
          setup_id: string | null
          start_time: string | null
          status: string
          template_id: string | null
          title: string
          token_value: number
        }
        Insert: {
          assigned_position_id?: string | null
          assigned_user_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          day_part_id?: string | null
          description?: string | null
          discord_channel_id?: string | null
          due_at?: string | null
          id?: string
          kind?: string
          notify_discord?: boolean
          ref?: Json | null
          request_id?: string | null
          setup_id?: string | null
          start_time?: string | null
          status?: string
          template_id?: string | null
          title: string
          token_value?: number
        }
        Update: {
          assigned_position_id?: string | null
          assigned_user_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          date?: string
          day_part_id?: string | null
          description?: string | null
          discord_channel_id?: string | null
          due_at?: string | null
          id?: string
          kind?: string
          notify_discord?: boolean
          ref?: Json | null
          request_id?: string | null
          setup_id?: string | null
          start_time?: string | null
          status?: string
          template_id?: string | null
          title?: string
          token_value?: number
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_position_id_fkey"
            columns: ["assigned_position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_discord_channel_id_fkey"
            columns: ["discord_channel_id"]
            isOneToOne: false
            referencedRelation: "discord_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_setup_id_fkey"
            columns: ["setup_id"]
            isOneToOne: false
            referencedRelation: "setups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "task_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      team_members: {
        Row: {
          team_id: string
          user_id: string
        }
        Insert: {
          team_id: string
          user_id: string
        }
        Update: {
          team_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      token_earning_rules: {
        Row: {
          amount: number
          event_key: string
        }
        Insert: {
          amount?: number
          event_key: string
        }
        Update: {
          amount?: number
          event_key?: string
        }
        Relationships: []
      }
      token_processed_events: {
        Row: {
          event_id: string
          processed_at: string
        }
        Insert: {
          event_id: string
          processed_at?: string
        }
        Update: {
          event_id?: string
          processed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "token_processed_events_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "app_events"
            referencedColumns: ["id"]
          },
        ]
      }
      token_transactions: {
        Row: {
          created_at: string
          created_by: string | null
          delta: number
          id: string
          kind: string
          note: string | null
          ref: Json | null
          user_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          delta: number
          id?: string
          kind: string
          note?: string | null
          ref?: Json | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delta?: number
          id?: string
          kind?: string
          note?: string | null
          ref?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "token_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trainee_enrollments: {
        Row: {
          graduated_on: string | null
          id: string
          roadmap_id: string
          started_on: string
          status: string
          user_id: string
        }
        Insert: {
          graduated_on?: string | null
          id?: string
          roadmap_id: string
          started_on?: string
          status?: string
          user_id: string
        }
        Update: {
          graduated_on?: string | null
          id?: string
          roadmap_id?: string
          started_on?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainee_enrollments_roadmap_id_fkey"
            columns: ["roadmap_id"]
            isOneToOne: false
            referencedRelation: "onboarding_roadmaps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainee_enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      training_courses: {
        Row: {
          content: string | null
          description: string | null
          id: string
          name: string
          sort: number
          vendor_id: string | null
        }
        Insert: {
          content?: string | null
          description?: string | null
          id?: string
          name: string
          sort?: number
          vendor_id?: string | null
        }
        Update: {
          content?: string | null
          description?: string | null
          id?: string
          name?: string
          sort?: number
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_courses_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
      training_sessions: {
        Row: {
          date: string
          end_time: string | null
          enrollment_id: string
          id: string
          note: string | null
          position_id: string | null
          start_time: string | null
          tags: string[]
          trainer_user_id: string | null
        }
        Insert: {
          date: string
          end_time?: string | null
          enrollment_id: string
          id?: string
          note?: string | null
          position_id?: string | null
          start_time?: string | null
          tags?: string[]
          trainer_user_id?: string | null
        }
        Update: {
          date?: string
          end_time?: string | null
          enrollment_id?: string
          id?: string
          note?: string | null
          position_id?: string | null
          start_time?: string | null
          tags?: string[]
          trainer_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "training_sessions_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "trainee_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_sessions_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "training_sessions_trainer_user_id_fkey"
            columns: ["trainer_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vendors: {
        Row: {
          account_number: string | null
          active: boolean
          category: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          rep_name: string | null
          website: string | null
        }
        Insert: {
          account_number?: string | null
          active?: boolean
          category?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          rep_name?: string | null
          website?: string | null
        }
        Update: {
          account_number?: string | null
          active?: boolean
          category?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          rep_name?: string | null
          website?: string | null
        }
        Relationships: []
      }
      waste_categories: {
        Row: {
          id: string
          name: string
          sort: number
        }
        Insert: {
          id?: string
          name: string
          sort?: number
        }
        Update: {
          id?: string
          name?: string
          sort?: number
        }
        Relationships: []
      }
      waste_entries: {
        Row: {
          day_part_id: string | null
          id: string
          item_id: string
          logged_at: string
          logged_by: string | null
          note: string | null
          quantity: number
        }
        Insert: {
          day_part_id?: string | null
          id?: string
          item_id: string
          logged_at?: string
          logged_by?: string | null
          note?: string | null
          quantity: number
        }
        Update: {
          day_part_id?: string | null
          id?: string
          item_id?: string
          logged_at?: string
          logged_by?: string | null
          note?: string | null
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "waste_entries_day_part_id_fkey"
            columns: ["day_part_id"]
            isOneToOne: false
            referencedRelation: "day_parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_entries_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "waste_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_entries_logged_by_fkey"
            columns: ["logged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      waste_items: {
        Row: {
          category_id: string | null
          id: string
          name: string
          sort: number
          unit: string
          unit_cost: number | null
        }
        Insert: {
          category_id?: string | null
          id?: string
          name: string
          sort?: number
          unit: string
          unit_cost?: number | null
        }
        Update: {
          category_id?: string | null
          id?: string
          name?: string
          sort?: number
          unit?: string
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "waste_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "waste_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      work_order_comments: {
        Row: {
          author_id: string | null
          body: string | null
          created_at: string
          id: string
          photo_url: string | null
          work_order_id: string
        }
        Insert: {
          author_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          photo_url?: string | null
          work_order_id: string
        }
        Update: {
          author_id?: string | null
          body?: string | null
          created_at?: string
          id?: string
          photo_url?: string | null
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_order_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_comments_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: false
            referencedRelation: "work_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      work_orders: {
        Row: {
          assigned_user_id: string | null
          checklist_run_id: string | null
          completed_at: string | null
          completed_by: string | null
          cost: number | null
          created_at: string
          created_by: string | null
          description: string | null
          discord_channel_id: string | null
          due_at: string | null
          equipment_id: string | null
          id: string
          invoice_url: string | null
          notify_discord: boolean
          photo_urls: string[] | null
          pm_schedule_id: string | null
          priority: string
          request_id: string | null
          scheduled_for: string | null
          status: string
          title: string
          vendor_id: string | null
        }
        Insert: {
          assigned_user_id?: string | null
          checklist_run_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          discord_channel_id?: string | null
          due_at?: string | null
          equipment_id?: string | null
          id?: string
          invoice_url?: string | null
          notify_discord?: boolean
          photo_urls?: string[] | null
          pm_schedule_id?: string | null
          priority?: string
          request_id?: string | null
          scheduled_for?: string | null
          status?: string
          title: string
          vendor_id?: string | null
        }
        Update: {
          assigned_user_id?: string | null
          checklist_run_id?: string | null
          completed_at?: string | null
          completed_by?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          discord_channel_id?: string | null
          due_at?: string | null
          equipment_id?: string | null
          id?: string
          invoice_url?: string | null
          notify_discord?: boolean
          photo_urls?: string[] | null
          pm_schedule_id?: string | null
          priority?: string
          request_id?: string | null
          scheduled_for?: string | null
          status?: string
          title?: string
          vendor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_orders_assigned_user_id_fkey"
            columns: ["assigned_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_checklist_run_id_fkey"
            columns: ["checklist_run_id"]
            isOneToOne: false
            referencedRelation: "checklist_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_completed_by_fkey"
            columns: ["completed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_discord_channel_id_fkey"
            columns: ["discord_channel_id"]
            isOneToOne: false
            referencedRelation: "discord_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_equipment_id_fkey"
            columns: ["equipment_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_pm_schedule_id_fkey"
            columns: ["pm_schedule_id"]
            isOneToOne: false
            referencedRelation: "pm_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "maintenance_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_orders_vendor_id_fkey"
            columns: ["vendor_id"]
            isOneToOne: false
            referencedRelation: "vendors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      cleaning_item_last_done: {
        Row: {
          item_id: string | null
          last_done_at: string | null
        }
        Relationships: []
      }
      my_infractions: {
        Row: {
          expires_at: string | null
          id: string | null
          issued_at: string | null
          note: string | null
          points: number | null
          type_id: string | null
          type_name: string | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "infractions_type_id_fkey"
            columns: ["type_id"]
            isOneToOne: false
            referencedRelation: "infraction_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "infractions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      can_plan_cleaning: { Args: never; Returns: boolean }
      can_plan_cleaning_side: { Args: { p_side: string }; Returns: boolean }
      cleaning_item_side: { Args: { p_item_id: string }; Returns: string }
      cleaning_zone_side: { Args: { p_zone_id: string }; Returns: string }
      cleaning_store_trend: {
        Args: { p_weeks?: number; p_side?: string }
        Returns: { week_start: string; owed: number; on_time: number; missed: number }[]
      }
      close_cleaning_days: { Args: { p_today: string }; Returns: Json }
      complete_cleaning_assignment: {
        Args: { p_assignment_id: string; p_photo_path: string; p_not_needed?: boolean }
        Returns: string
      }
      current_store_id: { Args: never; Returns: string }
      claim_guest_recovery_send: {
        Args: { p_recovery_id: string; p_channel: string; p_kind: string }
        Returns: string | null
      }
      give_guest_recovery: { Args: { p_id: string }; Returns: string }
      assign_guest_recovery: { Args: { p_id: string; p_assignee: string }; Returns: string }
      guest_recovery_prior_counts: {
        Args: { p_ids: string[] }
        Returns: { out_id: string; out_prior: number }[]
      }
      guest_recovery_repeat_summary: {
        Args: { p_from: string; p_to: string }
        Returns: { repeat_recoveries: number; repeat_guests: number }[]
      }
      log_guest_recovery: {
        Args: {
          p_submission_id: string
          p_guest_name: string
          p_guest_email: string
          p_guest_phone: string
          p_order_number: string
          p_note: string | null
          p_sms_consent: boolean
          p_items: Json
          p_reason: string
          p_path: string
        }
        Returns: { out_id: string; out_created: boolean; out_assigned_to: string | null }[]
      }
      save_guest_recovery_settings: {
        Args: {
          p_expiry_days: number
          p_overseer: string | null
          p_backup: string | null
          p_store_phone?: string | null
        }
        Returns: string
      }
      set_guest_recovery_overseer_off: { Args: { p_off: boolean }; Returns: string }
      switch_guest_recovery_to_standard: { Args: { p_id: string }; Returns: string }
      void_guest_recovery: { Args: { p_id: string }; Returns: string }
      has_permission: { Args: { permission_key: string }; Returns: boolean }
      reject_cleaning_assignment: {
        Args: { p_assignment_id: string; p_note: string; p_redo_date: string; p_redo_half: string }
        Returns: string
      }
      redeem_reward: {
        Args: { p_reward_id: string; p_request_id?: string | null }
        Returns: {
          transaction_id: string
          claim_id: string
          balance_after: number
          cost: number
        }[]
      }
      cancel_reward_claim: {
        Args: { p_claim_id: string }
        Returns: { transaction_id: string; balance_after: number }[]
      }
      gift_tokens: {
        Args: {
          p_to_user_id: string
          p_amount: number
          p_note?: string | null
          p_request_id?: string | null
        }
        Returns: {
          debit_transaction_id: string
          credit_transaction_id: string
          balance_after: number
        }[]
      }
      setup_has_top_performer: {
        Args: { p_setup_id: string }
        Returns: boolean
      }
      graduate_trainee: {
        Args: { p_enrollment_id: string }
        Returns: { graduated: boolean; audit_created: boolean }[]
      }
      adjust_tokens: {
        Args: { p_user_id: string; p_delta: number; p_note?: string | null }
        Returns: { transaction_id: string; balance_after: number }[]
      }
      delete_position: {
        Args: { p_position_id: string }
        Returns: undefined
      }
      delete_position_group: {
        Args: { p_group_id: string }
        Returns: undefined
      }
      catering_replace_setup: {
        Args: {
          p_order_id: string
          p_force: boolean
          p_stages: string[]
          p_planned_from: Json
          p_rows: Json
          p_preorder_rows: Json
        }
        Returns: {
          generated: boolean
          outcome: string
          setup_rows: number
          preorder_rows: number
        }[]
      }
      catering_bulk_close: {
        Args: { p_order_ids: string[]; p_reason: string }
        Returns: { order_id: string; outcome: string }[]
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

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
