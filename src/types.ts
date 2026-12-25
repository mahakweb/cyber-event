export interface EventSettings {
  id: number;
  site_title: string;
  header_icon: string;
  header_logo_url: string;
  event_title: string;
  event_subtitle: string;
  hero_badge_text: string;
  hero_title: string;
  event_description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  address: string;
  map_link: string;
  register_form_title: string;
  register_button_text: string;
  ticket_search_title: string;
  ticket_search_description: string;
  ticket_search_placeholder: string;
  ticket_search_button_text: string;
  competition_title: string;
  competition_description: string;
  draw_badge_text: string;
  draw_title: string;
  draw_description: string;
  competition_active: number;
  draw_active: number;
  competition_status: 'waiting' | 'running' | 'finished';
  draw_status: 'waiting' | 'running' | 'finished';
  competition_mode: 'timed_quiz' | 'live_question_draw';
  quiz_duration_seconds: number;
  competition_started_at: string | null;
  competition_ends_at: string | null;
  passing_score_mode: 'percent' | 'points';
  min_passing_score: number;
  min_correct_count: number;
  prize_count: number;
  question_time_limit: number;
  allow_repeat_winners: number;
  allow_winners_to_answer: number;
  current_question_index: number;
  current_question_phase: 'waiting' | 'ready' | 'answering' | 'review' | 'drawing' | 'drawn' | 'finished';
  current_question_started_at: string | null;
  current_question_ends_at: string | null;
  current_question_winner: LiveWinnerCard | null;
  digit_animation_speed: number;
  winner_rank_label: string;
  show_nav_home: number;
  show_nav_competition: number;
  show_nav_draw: number;
  show_nav_ticket: number;
  show_nav_presentation: number;
  show_nav_timeline: number;
  nav_home_label: string;
  nav_competition_label: string;
  nav_draw_label: string;
  nav_ticket_label: string;
  nav_presentation_label: string;
  nav_timeline_label: string;
  timeline_active: number;
  timeline_title: string;
  timeline_subtitle: string;
  timeline_current_index: number;
  registration_open: number;
  registration_closed_message: string;
  presentation_title: string;
  presentation_subtitle: string;
  presentation_active: number;
  presentation_current_index: number;
  presentation_source: 'builtin' | 'file';
  presentation_file_url: string;
  presentation_file_name: string;
  presentation_file_type: '' | 'pdf' | 'pptx';
  presentation_file_pages: number;
  presentation_file_uploaded_at: string | null;
}

export interface LiveDrawRoll {
  ends_at: string;
  duration_ms: number;
  target_mobile: string;
}

export interface LiveQuestionRespondent {
  session_id: number;
  registrant_id: number;
  first_name: string;
  last_name: string;
  mobile: string;
  organization: string;
  selected_answer: string;
  is_correct: number;
  has_won: boolean;
  eligible: boolean;
  answered_at: string;
}

export interface LiveWinnerCard {
  registrant_id: number;
  first_name: string;
  last_name: string;
  organization: string;
  mobile: string;
  selected_answer?: string;
  question_id?: number;
  question_number?: number | null;
  question_text?: string;
  rank: number;
  prize_title: string;
  drawn_at?: string;
}

export interface Registrant {
  id: number;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id: string;
  organization: string;
  token: string;
  registered_at: string;
  present: number;
  checked_in_at?: string | null;
  checked_in_by?: string | null;
  checkin_source?: 'registered' | 'walkin' | null;
  is_fake?: number;
}

export interface Question {
  id: number;
  text: string;
  type: 'multiple_choice' | 'true_false';
  options: string[];
  correct_answer?: string;
  points: number;
  time_limit: number;
  order_index: number;
  active: number;
}

export interface CompetitionSession {
  id: number;
  registrant_id: number;
  started_at: string;
  finished_at?: string;
  score: number;
  correct_count: number;
  incorrect_count: number;
  status: 'waiting' | 'in_progress' | 'finished';
  first_name?: string;
  last_name?: string;
  mobile?: string;
  national_id?: string;
}

export interface Winner {
  id: number;
  registrant_id: number;
  rank: number;
  drawn_at: string;
  prize_title: string;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id?: string;
  organization?: string;
  question_id?: number | null;
  question_number?: number | null;
  question_text?: string | null;
  selected_answer?: string | null;
}

export interface AuditLog {
  id: number;
  action: string;
  details: string | null;
  timestamp: string;
}

export interface ReportQuestionRespondent {
  session_id: number;
  registrant_id: number;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id: string;
  organization: string;
  selected_answer: string;
  is_correct: number;
  has_won: boolean;
  is_question_winner: boolean;
  eligible: boolean;
  answered_at: string;
}

export interface ReportQuestionSummary {
  id: number;
  number: number;
  text: string;
  type: string;
  options: string[];
  correct_answer: string;
  points: number;
  time_limit: number;
  active: number;
  total_answered: number;
  correct_count: number;
  wrong_count: number;
  accuracy_percent: number;
  eligible_count: number;
  winner: Winner | null;
  respondents: ReportQuestionRespondent[];
}

export interface ReportParticipantAnswer {
  question_id: number;
  question_number: number;
  question_text: string;
  selected_answer: string;
  correct_answer: string;
  is_correct: number;
  points: number;
  answered_at: string;
}

export interface ReportParticipantSummary {
  registrant_id: number;
  session_id: number;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id: string;
  organization: string;
  total_answered: number;
  correct_count: number;
  wrong_count: number;
  score: number;
  accuracy_percent: number;
  has_won: boolean;
  won_prizes: string[];
  status: string;
  answers: ReportParticipantAnswer[];
}

export interface ReportOrganizationStat {
  name: string;
  total_registrants: number;
  total_participants: number;
  total_answers: number;
  total_correct: number;
  total_wrong: number;
}

export interface ReportOverview {
  summary: {
    total_registrants: number;
    total_participants: number;
    total_answers: number;
    total_correct: number;
    total_wrong: number;
    accuracy_percent: number;
    total_questions: number;
    total_winners: number;
    completion_rate: number;
  };
  questions: ReportQuestionSummary[];
  participants: ReportParticipantSummary[];
  organizations: ReportOrganizationStat[];
  winners: Winner[];
}

export interface TimelineItem {
  id: number;
  title: string;
  description: string;
  time_label: string;
  speaker: string;
  icon: string;
  action_label: string;
  action_route: string;
  order_index: number;
}

export interface TimelineStatePayload {
  items: TimelineItem[];
  current_index: number;
  completed_all: boolean;
  title: string;
  subtitle: string;
  active: number;
  updated_at: number;
}

export interface CheckinAttendee {
  id: number;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id?: string;
  organization: string;
  present: number;
  registered_at: string;
  checked_in_at: string | null;
  checked_in_by: string | null;
  checkin_source: 'registered' | 'walkin' | null;
}

export interface AttendanceSummary {
  total_registered: number;
  present_count: number;
  pre_registered_present: number;
  walkin_count: number;
  absent_count: number;
  recent_checkins?: CheckinAttendee[];
}

export interface AttendancePayload {
  summary: AttendanceSummary;
  present_list: CheckinAttendee[];
  absent_list: CheckinAttendee[];
  has_checkin_passcode: boolean;
}


