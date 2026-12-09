export type Phase = "before" | "live" | "after";
export type Screen = "board" | "seed" | "present" | "wrapup" | "insights";
export type Kind = "question" | "topic";
export type FollowUp = "carry" | "written" | "drop";

export interface Board {
  title: string;
  client: string;
  hosts: string;
  about: string;
  zoomUrl: string;
  startsAt: number;
  phase: Phase;
  nowId: string | null;
  recordingUrl: string;
  createdBy: string;
  /** How long the session runs, in minutes. */
  durationMin: number;
  /** The hosts' shared list of Q&As this board belongs to ("" if none). */
  homeId: string;
}

export const DEFAULT_DURATION = 90;
export const CLIENTS = ["MedAbility", "Erie Insurance"] as const;

export interface Addition {
  id: string;
  qid: string;
  /** null means anonymous */
  author: string | null;
  text: string;
  createdAt: number;
}

export interface Question {
  id: string;
  kind: Kind;
  text: string;
  /** null means anonymous */
  author: string | null;
  onBehalfBy: string | null;
  authorUid: string;
  votes: number;
  answered: boolean;
  answeredAt: number | null;
  answer: string;
  timestamp: string;
  followUp: FollowUp;
  mergedInto: string | null;
  seeded: boolean;
  createdAt: number;
  additions: Addition[];
}

export interface Drawing {
  id: string;
  title: string;
  dataUrl: string;
  qids: string[];
}

export const EVENT_TYPES = [
  "visit",
  "post",
  "vote",
  "unvote",
  "detail",
  "join_zoom",
  "open_recording",
  "add_calendar",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface UsageEvent {
  type: EventType;
  uid: string;
  at: number;
  phase: Phase;
  anon?: boolean;
}
