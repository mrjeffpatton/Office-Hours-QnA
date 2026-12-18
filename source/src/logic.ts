import { AUTO_AFTER_GRACE_MIN } from "./types";
import type { Board, Phase, Question } from "./types";

/** When the session's scheduled end is, in ms. */
export const endsAt = (b: Pick<Board, "startsAt" | "durationMin">) => b.startsAt + b.durationMin * 60000;

/** When the live session started: when the hosts switched to Live, or the scheduled start. */
export const liveStart = (b: Pick<Board, "liveAt" | "startsAt">) => b.liveAt || b.startsAt;

/**
 * The phase everyone sees. A board the hosts left in Live well past its end time shows as After,
 * unless a host switched it to Live again after that point (sessions often run long).
 * Only boards that went live with this version (liveAt set) switch by themselves.
 */
export function effectivePhase(b: Pick<Board, "phase" | "liveAt" | "phaseAt" | "startsAt" | "durationMin">, now: number): Phase {
  if (b.phase !== "live" || !b.liveAt || !b.startsAt) return b.phase;
  const cutoff = endsAt(b) + AUTO_AFTER_GRACE_MIN * 60000;
  return now > cutoff && b.phaseAt < cutoff ? "after" : "live";
}

/** 1:02:15, or 0:42:10 */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(sec)}`;
}

/** "~25 min", "~1h 10m", "12 min over": a soft end, since sessions often run long. */
export function softTimeLeft(ms: number): string {
  const mins = Math.round(Math.abs(ms) / 60000);
  const span = mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}` : `${mins} min`;
  if (ms >= 0) return mins <= 1 ? "wrapping up" : `~${span}`;
  return mins <= 1 ? "at the end" : `${span} over`;
}

/** Most votes first; ties keep the order they were posted in. */
export function rankQuestions(questions: Question[]): Question[] {
  return [...questions].sort((a, b) => b.votes - a.votes || a.createdAt - b.createdAt);
}

/** One question per line; blank lines and list markers are ignored. */
export function parseSeedLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim())
    .filter((line) => line.length > 0);
}

export function timestampToSeconds(ts: string): number {
  const parts = ts.split(":").map((p) => Number(p));
  if (parts.length < 2 || parts.some((p) => Number.isNaN(p))) return Number.MAX_SAFE_INTEGER;
  return parts.reduce((total, p) => total * 60 + p, 0);
}

export function resultsMessage(input: {
  title: string;
  link: string;
  answered: number;
  carried: number;
  written: number;
  hasDrawings: boolean;
  hasRecording: boolean;
  hosts: string;
}): string {
  const extras = [
    "a short written answer",
    input.hasDrawings ? "the cleaned-up drawing where there is one" : null,
    input.hasRecording ? "where to find it in the recording" : null,
  ].filter((x): x is string => x !== null);
  const lines = [
    "Hi all,",
    "",
    `Results from "${input.title}" are ready:`,
    input.link,
    "",
    `• ${input.answered} ${input.answered === 1 ? "question" : "questions"} answered, each with ${extras.join(", ")}`,
  ];
  if (input.carried > 0) lines.push(`• ${input.carried} we didn't get to will open the next session`);
  if (input.written > 0) lines.push(`• ${input.written} we'll answer in writing on the same page`);
  lines.push("", "Thanks for the great questions.", input.hosts);
  return lines.join("\n");
}

/** Shrink an uploaded drawing so it fits comfortably in one database document. */
export async function shrinkImage(file: File, maxSide = 1400, quality = 0.82): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    let { width, height } = img;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    width = Math.round(width * scale);
    height = Math.round(height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    let q = quality;
    let out = canvas.toDataURL("image/jpeg", q);
    while (out.length > 850_000 && q > 0.4) {
      q -= 0.1;
      out = canvas.toDataURL("image/jpeg", q);
    }
    if (out.length > 850_000) throw new Error("too big");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A short label for a long question: the host's own if set, else its first question or sentence, without a leading theme label. */
export function shortLabel(q: { text: string; short?: string }, max = 72): string {
  if (q.short?.trim()) return q.short.trim();
  let t = q.text.trim().replace(/\s+/g, " ");
  const theme = t.match(/^([^?:.!]{3,60}):\s+(.+)$/);
  if (theme) t = theme[2];
  const end = t.search(/[?.!](\s|$)/);
  if (end > 0 && end < t.length - 1) t = t.slice(0, end + 1);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max * 0.6 ? cut.lastIndexOf(" ") : max).trimEnd()}…`;
}

/** A video address the page can play itself (and so start at any moment), or "" if it can't. Dropbox file links and direct video files work; Zoom, YouTube and Vimeo pages don't. */
export function playableVideo(url: string): string {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "";
  }
  if (u.protocol !== "https:") return "";
  const host = u.hostname.replace(/^www\./, "");
  if (host === "dropbox.com" && /^\/(scl\/fi|s)\//.test(u.pathname)) {
    u.searchParams.delete("dl");
    u.searchParams.set("raw", "1");
    return u.href;
  }
  if (host.endsWith("dropboxusercontent.com") || /\.(mp4|m4v|webm|mov)$/i.test(u.pathname)) return u.href;
  return "";
}

/** A link that opens the recording at a moment, where the site allows it; otherwise the plain link. */
export function recordingLinkAt(url: string, seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds === Number.MAX_SAFE_INTEGER) return url;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m)\./, "");
    if (host === "youtube.com" || host === "youtu.be") {
      u.searchParams.set("t", `${Math.floor(seconds)}s`);
      return u.href;
    }
    if (host === "vimeo.com") {
      u.hash = `t=${Math.floor(seconds)}s`;
      return u.href;
    }
  } catch {
    /* fall through */
  }
  return url;
}

/** 410 → "6:50"; 4500 → "1:15:00". */
export function secondsToTimestamp(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

type Answerable = { id: string; answer: string; timestamp: string };

/** Questions answered together share the same short answer and the same time in the recording. Keeps the order of first appearance. */
export function answerGroups<T extends Answerable>(qs: T[]): T[][] {
  const groups = new Map<string, T[]>();
  for (const q of qs) {
    const a = q.answer.trim();
    const t = q.timestamp.trim();
    const key = a && t ? `${a}\u0000${t}` : `#${q.id}`;
    const g = groups.get(key);
    if (g) g.push(q);
    else groups.set(key, [q]);
  }
  return [...groups.values()];
}

/** Groups that look like one answer but aren't grouped yet: the same short answer, or the same time and a drawing in common. */
export function suggestedGroups<T extends Answerable>(qs: T[], drawings: { qids: string[] }[]): T[][] {
  const groups = answerGroups(qs);
  const parent = groups.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const pics = groups.map((g) => new Set(drawings.filter((d) => g.some((q) => d.qids.includes(q.id))).map((d) => d)));
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i][0];
      const b = groups[j][0];
      const sameAnswer = a.answer.trim() !== "" && a.answer.trim() === b.answer.trim();
      const sameTime = a.timestamp.trim() !== "" && a.timestamp.trim() === b.timestamp.trim();
      const sharePic = [...pics[i]].some((d) => pics[j].has(d));
      if (sameAnswer || (sameTime && sharePic)) parent[find(j)] = find(i);
    }
  const clusters = new Map<number, T[]>();
  groups.forEach((g, i) => clusters.set(find(i), [...(clusters.get(find(i)) ?? []), ...g]));
  return [...clusters.values()].filter((c) => answerGroups(c).length > 1);
}
