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
  /** When the hosts first switched the board to Live (0 if never, or before this was recorded). */
  liveAt: number;
  /** When the phase was last changed by a host (0 if unknown). */
  phaseAt: number;
  /** The readable link name, like erie-dec15-amber-otter-lake ("" until a host opens the board). */
  slug: string;
}

/** A board left in Live this long after its end time shows as After to everyone. */
export const AUTO_AFTER_GRACE_MIN = 60;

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
  /** A host's short label for long questions ("" if none); see shortLabel(). */
  short: string;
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
  /** When the hosts first put it up as "now discussing" (null if never). */
  discussedAt: number | null;
  additions: Addition[];
}

export type ShareKind = "comment" | "link" | "image";

/** Something posted to a question while it's being discussed: a comment, a link, or a screenshot or photo. */
export interface Share {
  id: string;
  qid: string;
  kind: ShareKind;
  text: string;
  url: string;
  dataUrl: string;
  /** null means anonymous */
  author: string | null;
  authorUid: string;
  byHost: boolean;
  createdAt: number;
}

export interface Drawing {
  id: string;
  title: string;
  dataUrl: string;
  qids: string[];
  createdAt: number;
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
  "share",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface UsageEvent {
  type: EventType;
  uid: string;
  at: number;
  phase: Phase;
  anon?: boolean;
}
