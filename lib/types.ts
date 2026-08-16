export type ContactInfo = {
  email?: string;
  phone?: string;
  linkedin?: string;
};

export type Contact = {
  id: string;
  owner_id: string;
  name: string;
  company: string | null;
  role: string | null;
  contact_info: ContactInfo;
  personal_bio: string;
  public_bio: string | null;
  public_bio_sources: PublicBioSource[];
  public_bio_source_url: string | null;
  public_bio_generated_at: string | null;
  needs_follow_up: boolean;
  first_meeting_date: string | null;
  last_meeting_date: string | null;
  last_meeting_notes: string | null;
  created_at: string;
  updated_at: string;
};

export type PublicBioSource = {
  title: string;
  url: string;
};

export type ActionItem = {
  text: string;
  done?: boolean;
};

export type Interaction = {
  id: string;
  owner_id: string;
  contact_id: string;
  occurred_at: string;
  raw_notes: string;
  input_mode: "typed" | "voice";
  interaction_summary: string | null;
  bio_delta: string | null;
  action_items: ActionItem[];
  created_at: string;
};

export type ReminderStatus = "open" | "done" | "dismissed";

export type Reminder = {
  id: string;
  owner_id: string;
  contact_id: string;
  interaction_id: string | null;
  due_date: string;
  note: string | null;
  status: ReminderStatus;
  created_at: string;
};

export type ResearchTopic = {
  topic: string;
  why: string;
  source_url?: string;
  snippet?: string;
};

export type ExtractionResult = {
  updated_bio: string;
  bio_additions: string;
  interaction_summary: string;
  action_items: ActionItem[];
  suggested_contact_info: ContactInfo | null;
  meeting_date_note: string | null;
};
