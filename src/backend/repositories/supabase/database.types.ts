export interface Database {
  public: {
    Tables: {
      buildings: {
        Row: {
          id: string;
          code: string;
          name: string;
          full_name: string;
          floors_count: number;
          floor_labels: string[];
          description: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          full_name: string;
          floors_count: number;
          floor_labels: string[];
          description: string;
        };
        Update: {
          code?: string;
          name?: string;
          full_name?: string;
          floors_count?: number;
          floor_labels?: string[];
          description?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rooms: {
        Row: {
          id: string;
          code: string;
          name: string;
          building_id: string;
          building_code: string;
          floor_number: number;
          floor_label: string;
          room_type: string;
          is_active: boolean;
          timetable_configured: boolean;
          capacity: number | null;
          equipment: string[] | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          building_id: string;
          building_code: string;
          floor_number: number;
          floor_label: string;
          room_type: string;
          is_active?: boolean;
          timetable_configured?: boolean;
          capacity?: number | null;
          equipment?: string[] | null;
          notes?: string | null;
        };
        Update: {
          code?: string;
          name?: string;
          building_id?: string;
          building_code?: string;
          floor_number?: number;
          floor_label?: string;
          room_type?: string;
          is_active?: boolean;
          timetable_configured?: boolean;
          capacity?: number | null;
          equipment?: string[] | null;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      courses: {
        Row: {
          id: string;
          code: string;
          name: string;
          category: string;
          description: string;
          duration: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          category: string;
          description: string;
          duration: string;
        };
        Update: {
          code?: string;
          name?: string;
          category?: string;
          description?: string;
          duration?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      sections: {
        Row: {
          id: string;
          name: string;
          course_id: string;
          course_code: string;
          year: string;
          default_room_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          course_id: string;
          course_code: string;
          year: string;
          default_room_id?: string | null;
        };
        Update: {
          name?: string;
          course_id?: string;
          course_code?: string;
          year?: string;
          default_room_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      subjects: {
        Row: {
          id: string;
          code: string;
          name: string;
          course_code: string;
          is_lab: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          code: string;
          name: string;
          course_code: string;
          is_lab: boolean;
        };
        Update: {
          code?: string;
          name?: string;
          course_code?: string;
          is_lab?: boolean;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          name: string;
          email: string;
          role: string;
          department: string;
          designation: string;
          is_active: boolean;
          course_code: string | null;
          section_id: string | null;
          section_name: string | null;
          year: string | null;
          student_id: string | null;
          phone: string | null;
          bio: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          email: string;
          role: string;
          department: string;
          designation: string;
          is_active?: boolean;
          course_code?: string | null;
          section_id?: string | null;
          section_name?: string | null;
          year?: string | null;
          student_id?: string | null;
          phone?: string | null;
          bio?: string | null;
        };
        Update: {
          name?: string;
          email?: string;
          role?: string;
          department?: string;
          designation?: string;
          is_active?: boolean;
          course_code?: string | null;
          section_id?: string | null;
          section_name?: string | null;
          year?: string | null;
          student_id?: string | null;
          phone?: string | null;
          bio?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      timetable_events: {
        Row: {
          id: string;
          section_id: string;
          section_name: string;
          subject_name: string;
          subject_code: string | null;
          faculty_id: string | null;
          faculty_name: string | null;
          day: string;
          start_time: string;
          end_time: string;
          room_id: string;
          event_type: string;
          batch: string | null;
          source: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          section_id: string;
          section_name: string;
          subject_name: string;
          subject_code?: string | null;
          faculty_id?: string | null;
          faculty_name?: string | null;
          day: string;
          start_time: string;
          end_time: string;
          room_id: string;
          event_type: string;
          batch?: string | null;
          source?: string | null;
        };
        Update: {
          section_id?: string;
          section_name?: string;
          subject_name?: string;
          subject_code?: string | null;
          faculty_id?: string | null;
          faculty_name?: string | null;
          day?: string;
          start_time?: string;
          end_time?: string;
          room_id?: string;
          event_type?: string;
          batch?: string | null;
          source?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          title: string;
          message: string;
          category: string;
          section_id: string | null;
          recipient_user_id: string | null;
          recipient_role: string | null;
          related_room_id: string | null;
          related_page: string | null;
          read_by_user_ids: string[];
          timestamp: string;
        };
        Insert: {
          id?: string;
          title: string;
          message: string;
          category: string;
          section_id?: string | null;
          recipient_user_id?: string | null;
          recipient_role?: string | null;
          related_room_id?: string | null;
          related_page?: string | null;
          read_by_user_ids?: string[];
        };
        Update: {
          read_by_user_ids?: string[];
        };
        Relationships: [];
      };
      activity_logs: {
        Row: {
          id: string;
          timestamp: string;
          actor_user_id: string | null;
          actor_email: string;
          actor_name: string;
          actor_role: string | null;
          action: string;
          target_type: string;
          target_id: string | null;
          target_label: string;
          details: string;
          metadata: Record<string, unknown>;
        };
        Insert: {
          id?: string;
          actor_user_id?: string | null;
          actor_email: string;
          actor_name: string;
          actor_role?: string | null;
          action: string;
          target_type: string;
          target_id?: string | null;
          target_label: string;
          details: string;
          metadata?: Record<string, unknown>;
        };
        Update: Record<string, never>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
