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
  min_passing_score: number;
  min_correct_count: number;
  prize_count: number;
  digit_animation_speed: number;
  show_nav_home: number;
  show_nav_competition: number;
  show_nav_draw: number;
  show_nav_ticket: number;
  nav_home_label: string;
  nav_competition_label: string;
  nav_draw_label: string;
  nav_ticket_label: string;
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
  status: 'in_progress' | 'finished';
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
}
