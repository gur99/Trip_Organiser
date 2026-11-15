export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      equipment_template_items: {
        Row: {
          category: Database["public"]["Enums"]["equipment_category"];
          default_quantity: number;
          id: string;
          kind: Database["public"]["Enums"]["equipment_kind"];
          name: string;
          position: number;
          template_id: string;
        };
        ComputedFields: never;
        Insert: {
          category: Database["public"]["Enums"]["equipment_category"];
          default_quantity?: number;
          id?: string;
          kind: Database["public"]["Enums"]["equipment_kind"];
          name: string;
          position: number;
          template_id: string;
        };
        Update: {
          category?: Database["public"]["Enums"]["equipment_category"];
          default_quantity?: number;
          id?: string;
          kind?: Database["public"]["Enums"]["equipment_kind"];
          name?: string;
          position?: number;
          template_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "equipment_template_items_template_id_fkey";
            columns: ["template_id"];
            isOneToOne: false;
            referencedRelation: "equipment_templates";
            referencedColumns: ["id"];
          },
        ];
      };
      equipment_templates: {
        Row: {
          id: string;
          position: number;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          position: number;
          slug: string;
        };
        Update: {
          id?: string;
          position?: number;
          slug?: string;
        };
        Relationships: [];
      };
      group_allocations: {
        Row: {
          created_at: string;
          id: string;
          item_id: string;
          quantity: number;
          status: Database["public"]["Enums"]["allocation_status"];
          trip_id: string;
          updated_at: string;
          user_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          item_id: string;
          quantity: number;
          status?: Database["public"]["Enums"]["allocation_status"];
          trip_id: string;
          updated_at?: string;
          user_id: string;
          version?: number;
        };
        Update: {
          created_at?: string;
          id?: string;
          item_id?: string;
          quantity?: number;
          status?: Database["public"]["Enums"]["allocation_status"];
          trip_id?: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "group_allocations_item_in_trip";
            columns: ["trip_id", "item_id"];
            isOneToOne: false;
            referencedRelation: "group_items";
            referencedColumns: ["trip_id", "id"];
          },
          {
            foreignKeyName: "group_allocations_user_is_participant";
            columns: ["trip_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "trip_members";
            referencedColumns: ["trip_id", "user_id"];
          },
        ];
      };
      group_items: {
        Row: {
          category: Database["public"]["Enums"]["equipment_category"] | null;
          created_at: string;
          created_by: string | null;
          custom_category: string | null;
          id: string;
          name: string;
          notes: string | null;
          quantity_required: number;
          trip_id: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          category?: Database["public"]["Enums"]["equipment_category"] | null;
          created_at?: string;
          created_by?: string | null;
          custom_category?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          quantity_required?: number;
          trip_id: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          category?: Database["public"]["Enums"]["equipment_category"] | null;
          created_at?: string;
          created_by?: string | null;
          custom_category?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          quantity_required?: number;
          trip_id?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "group_items_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "my_trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "group_items_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      personal_items: {
        Row: {
          category: Database["public"]["Enums"]["equipment_category"] | null;
          created_at: string;
          custom_category: string | null;
          id: string;
          name: string;
          notes: string | null;
          quantity: number;
          status: Database["public"]["Enums"]["allocation_status"];
          trip_id: string;
          updated_at: string;
          user_id: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          category?: Database["public"]["Enums"]["equipment_category"] | null;
          created_at?: string;
          custom_category?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          quantity?: number;
          status?: Database["public"]["Enums"]["allocation_status"];
          trip_id: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Update: {
          category?: Database["public"]["Enums"]["equipment_category"] | null;
          created_at?: string;
          custom_category?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          quantity?: number;
          status?: Database["public"]["Enums"]["allocation_status"];
          trip_id?: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "personal_items_owner_is_participant";
            columns: ["trip_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "trip_members";
            referencedColumns: ["trip_id", "user_id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          onboarded_at: string | null;
          preferred_locale: Database["public"]["Enums"]["locale"] | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          id: string;
          onboarded_at?: string | null;
          preferred_locale?: Database["public"]["Enums"]["locale"] | null;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          onboarded_at?: string | null;
          preferred_locale?: Database["public"]["Enums"]["locale"] | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          assignee_id: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          due_date: string | null;
          id: string;
          status: Database["public"]["Enums"]["task_status"];
          title: string;
          trip_id: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          assignee_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          status?: Database["public"]["Enums"]["task_status"];
          title: string;
          trip_id: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          assignee_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          due_date?: string | null;
          id?: string;
          status?: Database["public"]["Enums"]["task_status"];
          title?: string;
          trip_id?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_assignee_is_participant";
            columns: ["trip_id", "assignee_id"];
            isOneToOne: false;
            referencedRelation: "trip_members";
            referencedColumns: ["trip_id", "user_id"];
          },
          {
            foreignKeyName: "tasks_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "my_trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_invites: {
        Row: {
          created_at: string;
          created_by: string | null;
          expires_at: string;
          id: string;
          last_used_at: string | null;
          revoked_at: string | null;
          token_hash: string;
          trip_id: string;
          updated_at: string;
          use_count: number;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          token_hash: string;
          trip_id: string;
          updated_at?: string;
          use_count?: number;
          version?: number;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          expires_at?: string;
          id?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          token_hash?: string;
          trip_id?: string;
          updated_at?: string;
          use_count?: number;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "trip_invites_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_invites_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "my_trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_invites_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_members: {
        Row: {
          joined_at: string;
          role: Database["public"]["Enums"]["trip_role"];
          trip_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          joined_at?: string;
          role?: Database["public"]["Enums"]["trip_role"];
          trip_id: string;
          user_id: string;
        };
        Update: {
          joined_at?: string;
          role?: Database["public"]["Enums"]["trip_role"];
          trip_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_members_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "my_trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_members_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      trip_signals: {
        Row: {
          changed_at: string;
          details_version: number;
          equipment_version: number;
          id: string;
          members_version: number;
          tasks_version: number;
          trip_id: string;
        };
        ComputedFields: never;
        Insert: {
          changed_at?: string;
          details_version?: number;
          equipment_version?: number;
          id?: string;
          members_version?: number;
          tasks_version?: number;
          trip_id: string;
        };
        Update: {
          changed_at?: string;
          details_version?: number;
          equipment_version?: number;
          id?: string;
          members_version?: number;
          tasks_version?: number;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trip_signals_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: true;
            referencedRelation: "my_trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trip_signals_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: true;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trips: {
        Row: {
          cover_path: string | null;
          created_at: string;
          created_by: string | null;
          custom_type_label: string | null;
          deletion_started_at: string | null;
          description: string | null;
          destination_text: string | null;
          end_date: string;
          id: string;
          name: string;
          start_date: string;
          timezone: string;
          trip_type: Database["public"]["Enums"]["trip_type"] | null;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          custom_type_label?: string | null;
          deletion_started_at?: string | null;
          description?: string | null;
          destination_text?: string | null;
          end_date: string;
          id?: string;
          name: string;
          start_date: string;
          timezone: string;
          trip_type?: Database["public"]["Enums"]["trip_type"] | null;
          updated_at?: string;
          version?: number;
        };
        Update: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          custom_type_label?: string | null;
          deletion_started_at?: string | null;
          description?: string | null;
          destination_text?: string | null;
          end_date?: string;
          id?: string;
          name?: string;
          start_date?: string;
          timezone?: string;
          trip_type?: Database["public"]["Enums"]["trip_type"] | null;
          updated_at?: string;
          version?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      my_trips: {
        Row: {
          cover_path: string | null;
          created_at: string | null;
          custom_type_label: string | null;
          deletion_started_at: string | null;
          description: string | null;
          destination_text: string | null;
          end_date: string | null;
          id: string | null;
          my_role: Database["public"]["Enums"]["trip_role"] | null;
          name: string | null;
          participant_count: number | null;
          start_date: string | null;
          timezone: string | null;
          trip_type: Database["public"]["Enums"]["trip_type"] | null;
          version: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      accept_invite: {
        Args: { p_token: string };
        Returns: {
          status: string;
          trip_id: string;
        }[];
      };
      apply_template: {
        Args: {
          p_group_item_ids?: string[];
          p_include_group: boolean;
          p_include_personal: boolean;
          p_personal_item_ids?: string[];
          p_template_id: string;
          p_trip_id: string;
        };
        Returns: {
          added: number;
          personal_added: number;
          personal_skipped: number;
          skipped: number;
        }[];
      };
      begin_trip_deletion: {
        Args: { p_confirm_name: string; p_trip_id: string };
        Returns: undefined;
      };
      can_attempt_password_change: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      create_invite: {
        Args: { p_trip_id: string };
        Returns: {
          expires_at: string;
          invite_id: string;
          token: string;
        }[];
      };
      create_trip: {
        Args: {
          p_custom_type_label?: string;
          p_description?: string;
          p_destination_text?: string;
          p_end_date: string;
          p_name: string;
          p_start_date: string;
          p_timezone: string;
          p_trip_type?: Database["public"]["Enums"]["trip_type"];
        };
        Returns: string;
      };
      delete_trip: {
        Args: { p_confirm_name: string; p_trip_id: string };
        Returns: undefined;
      };
      leave_trip: { Args: { p_trip_id: string }; Returns: undefined };
      record_failed_password_change: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      remove_member: {
        Args: { p_trip_id: string; p_user_id: string };
        Returns: undefined;
      };
      revoke_invite: { Args: { p_invite_id: string }; Returns: undefined };
      set_allocation: {
        Args: {
          p_expected_quantity: number;
          p_item_id: string;
          p_quantity: number;
          p_user_id: string;
        };
        Returns: string;
      };
      set_allocations: {
        Args: { p_changes: Json; p_item_id: string };
        Returns: {
          user_id: string;
        }[];
      };
      transfer_allocation: {
        Args: {
          p_from: string;
          p_item_id: string;
          p_quantity: number;
          p_to: string;
        };
        Returns: string;
      };
      transfer_ownership: {
        Args: { p_new_owner_id: string; p_trip_id: string };
        Returns: undefined;
      };
      trip_participants: {
        Args: { p_trip_id: string };
        Returns: {
          avatar_path: string;
          display_name: string;
          email: string;
          joined_at: string;
          role: Database["public"]["Enums"]["trip_role"];
          user_id: string;
        }[];
      };
    };
    Enums: {
      allocation_status: "not_ready" | "ready" | "packed";
      equipment_category:
        | "shelter"
        | "sleeping"
        | "cooking"
        | "food_water"
        | "clothing"
        | "navigation"
        | "safety_first_aid"
        | "tools"
        | "electronics"
        | "documents"
        | "toiletries"
        | "other";
      equipment_kind: "group" | "personal";
      locale: "en" | "he";
      task_status: "todo" | "in_progress" | "completed";
      trip_role: "owner" | "editor";
      trip_type: "camping" | "hiking" | "vacation" | "road_trip" | "custom";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      allocation_status: ["not_ready", "ready", "packed"],
      equipment_category: [
        "shelter",
        "sleeping",
        "cooking",
        "food_water",
        "clothing",
        "navigation",
        "safety_first_aid",
        "tools",
        "electronics",
        "documents",
        "toiletries",
        "other",
      ],
      equipment_kind: ["group", "personal"],
      locale: ["en", "he"],
      task_status: ["todo", "in_progress", "completed"],
      trip_role: ["owner", "editor"],
      trip_type: ["camping", "hiking", "vacation", "road_trip", "custom"],
    },
  },
} as const;
