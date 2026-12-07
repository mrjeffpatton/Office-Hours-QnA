import type { Question } from "./types";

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
