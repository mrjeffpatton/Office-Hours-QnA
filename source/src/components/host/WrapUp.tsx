import { Clock, ImagePlus, Play, Trash2, Undo2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";

import { playableVideo, secondsToTimestamp, shortLabel, shrinkImage, timestampToSeconds } from "@/logic";
import { useStore } from "@/store";
import type { Drawing, FollowUp, Question } from "@/types";
import { useView } from "@/view";

import { Button } from "../button";
import { Input, Textarea } from "../fields";
import { useResults } from "../ResultsView";
import { Card, CopyButton, Eyebrow, PictureViewer, Segmented } from "../ui";

type Outcome = FollowUp | "answered";

const OUTCOME_OPTIONS: readonly { value: Outcome; label: string }[] = [
  { value: "answered", label: "Answered in the session" },
  { value: "carry", label: "Carry to next session" },
  { value: "written", label: "Answer in writing" },
  { value: "drop", label: "Drop" },
];

function Step({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-4">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
        <span className="flex size-9 items-center justify-center rounded-full bg-foreground font-display text-base font-extrabold text-background">{n}</span>
        <div>
          <h2 className="text-xl leading-tight">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
        </div>
      </div>
      {children}
    </Card>
  );
}

/** Text that saves when you leave the field, so typing never fights live updates. */
function useDraft(saved: string, save: (v: string) => Promise<unknown> | undefined) {
  const [value, setValue] = useState(saved);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setValue(saved);
  }, [saved, focused]);
  return {
    value,
    onChange: (e: { target: { value: string } }) => setValue(e.target.value),
    onFocus: () => setFocused(true),
    onBlur: () => {
      setFocused(false);
      if (value !== saved) void save(value)?.then(() => toast.success("Saved"));
    },
  };
}

const LONG = 72;

/** For long questions: a short label used when tagging drawings and in the recording's chapter list. */
function ShortLabelField({ q }: { q: Question }) {
  const store = useStore();
  const id = useId();
  const draft = useDraft(q.short, (v) => store.actions?.patchQuestion(q.id, { short: v.trim().slice(0, 120) }));
  if (q.text.length <= LONG && !q.short) return null;
  return (
    <div className="mt-2 grid items-center gap-x-2 gap-y-1 sm:grid-cols-[auto_minmax(0,1fr)]">
      <label htmlFor={`${id}-short`} className="text-sm font-medium text-ink-soft">
        Short label
      </label>
      <Input id={`${id}-short`} maxLength={120} placeholder={shortLabel({ text: q.text })} {...draft} />
    </div>
  );
}

function AnswerFields({ q, video }: { q: Question; video: RefObject<HTMLVideoElement | null> | null }) {
  const store = useStore();
  const id = useId();
  const ts = useDraft(q.timestamp, (v) => store.actions?.patchQuestion(q.id, { timestamp: v.trim().slice(0, 12) }));
  const ans = useDraft(q.answer, (v) => store.actions?.patchQuestion(q.id, { answer: v.slice(0, 3000) }));
  return (
    <li className="border-t border-border pt-4">
      <div className="flex items-start justify-between gap-3">
        <p className="break-words text-[1.05rem] font-medium leading-snug">{q.text}</p>
        <Button variant="ghost" size="sm" className="shrink-0" onClick={() => store.actions?.reopen(q.id)}>
          <Undo2 aria-hidden />
          Not answered
        </Button>
      </div>
      <ShortLabelField q={q} />
      <div className="mt-3 grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <div>
          <label htmlFor={`${id}-ts`} className="mb-1.5 block text-sm font-medium text-ink-soft">
            Timestamp
          </label>
          <Input id={`${id}-ts`} placeholder="12:34" inputMode="numeric" {...ts} />
          {video && (
            <div className="mt-1.5 flex flex-col items-start">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const v = video.current;
                  if (!v) return;
                  const stamp = secondsToTimestamp(v.currentTime);
                  void store.actions?.patchQuestion(q.id, { timestamp: stamp })?.then(() => toast.success(`Timestamp set to ${stamp}`));
                }}
              >
                <Clock aria-hidden />
                Use player time
              </Button>
              {q.timestamp && timestampToSeconds(q.timestamp) !== Number.MAX_SAFE_INTEGER && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const v = video.current;
                    if (!v) return;
                    v.currentTime = timestampToSeconds(q.timestamp);
                    void v.play().catch(() => {});
                  }}
                >
                  <Play aria-hidden />
                  Play from {q.timestamp}
                </Button>
              )}
            </div>
          )}
        </div>
        <div>
          <label htmlFor={`${id}-ans`} className="mb-1.5 block text-sm font-medium text-ink-soft">
            Short written answer
          </label>
          <Textarea id={`${id}-ans`} rows={3} {...ans} />
        </div>
      </div>
    </li>
  );
}

/** Mark a question answered after the fact, with Undo. */
function useMarkAnswered() {
  const store = useStore();
  return (q: Question, why = "Marked answered in the session") => {
    if (!store.actions || q.answered) return;
    void store.actions.markAnswered(q.id).then(() =>
      toast.success(why, {
        description: q.text.length > 90 ? `${q.text.slice(0, 90)}…` : q.text,
        action: { label: "Undo", onClick: () => void store.actions?.reopen(q.id) },
      }),
    );
  };
}

/** One row of the drawings table: thumbnail, caption, and the questions it answers. */
function DrawingRow({ drawing, n }: { drawing: Drawing; n: number }) {
  const store = useStore();
  const id = useId();
  const markAnswered = useMarkAnswered();
  const [viewing, setViewing] = useState(false);
  const caption = useDraft(drawing.title, (v) => store.actions?.renameDrawing(drawing.id, v.trim().slice(0, 120)));
  const byId = new Map(store.questions.map((q) => [q.id, q]));
  const tagged = drawing.qids.map((qid) => byId.get(qid)).filter((q): q is Question => Boolean(q));
  const untagged = store.questions.filter((q) => !drawing.qids.includes(q.id));
  const answeredOnes = untagged.filter((q) => q.answered);
  const otherOnes = untagged.filter((q) => !q.answered);

  return (
    <li className="grid gap-3 border-t border-border py-4 sm:grid-cols-[13.5rem_minmax(0,1fr)_minmax(0,1.3fr)_auto] sm:items-start sm:gap-4">
      <button type="button" onClick={() => setViewing(true)} title="Open full size" className="block cursor-zoom-in overflow-hidden rounded-lg border border-border bg-card">
        <img src={drawing.dataUrl} alt={`Drawing ${n}: ${drawing.title || "no caption yet"}`} loading="lazy" className="block aspect-[8/5] w-full object-contain" />
      </button>
      {viewing && <PictureViewer src={drawing.dataUrl} title={drawing.title} onClose={() => setViewing(false)} />}
      <div>
        <label htmlFor={`${id}-cap`} className="mb-1.5 block text-sm font-medium text-ink-soft sm:sr-only">
          Caption
        </label>
        <Textarea id={`${id}-cap`} rows={2} maxLength={120} placeholder={`Caption for drawing ${n}`} {...caption} />
      </div>
      <div className="space-y-2">
        {tagged.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Questions this drawing answers">
            {tagged.map((q) => (
              <li key={q.id} className="inline-flex max-w-full items-start gap-1 rounded-md bg-accent py-1 pl-2.5 pr-1 text-sm leading-snug text-foreground">
                <span className="min-w-0 break-words" title={q.text}>
                  {shortLabel(q)}
                </span>
                <button
                  type="button"
                  className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-background"
                  aria-label={`Untag: ${q.text}`}
                  onClick={() => store.actions?.toggleDrawing(drawing.id, q.id)}
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <label htmlFor={`${id}-tag`} className="sr-only">
          Tag a question for drawing {n}
        </label>
        <select
          id={`${id}-tag`}
          value=""
          className="min-h-10 w-full cursor-pointer rounded-lg border border-input bg-card px-3 text-sm text-ink-soft"
          onChange={(e) => {
            const q = byId.get(e.target.value);
            if (!q) return;
            void store.actions?.toggleDrawing(drawing.id, q.id);
            if (!q.answered) markAnswered(q, "Tagged, and marked answered in the session");
          }}
        >
          <option value="">{tagged.length ? "Tag another question…" : "Tag the question it answers…"}</option>
          {answeredOnes.length > 0 && (
            <optgroup label="Answered">
              {answeredOnes.map((q) => (
                <option key={q.id} value={q.id} title={q.text}>
                  {shortLabel(q, 90)}
                </option>
              ))}
            </optgroup>
          )}
          {otherOnes.length > 0 && (
            <optgroup label="Not marked answered yet (tagging marks it answered)">
              {otherOnes.map((q) => (
                <option key={q.id} value={q.id} title={q.text}>
                  {shortLabel(q, 90)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
      <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => store.actions?.deleteDrawing(drawing.id)} aria-label={`Remove drawing ${n}`}>
        <Trash2 aria-hidden />
        <span className="sm:sr-only">Remove</span>
      </Button>
    </li>
  );
}

export function WrapUp() {
  const store = useStore();
  const { go, setAsAttendee } = useView();
  const { answered, unanswered, message } = useResults();
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const markAnswered = useMarkAnswered();
  const video = useRef<HTMLVideoElement>(null);
  const recordingUrl = store.board?.recordingUrl ?? "";
  const playable = playableVideo(recordingUrl);

  const uploadAll = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (!images.length || !store.actions) return;
    setProgress({ done: 0, total: images.length });
    let failed = 0;
    for (const [i, file] of images.entries()) {
      try {
        const dataUrl = await shrinkImage(file);
        const caption = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
        await store.actions.addDrawing(caption.slice(0, 120), dataUrl);
      } catch {
        failed += 1;
      }
      setProgress({ done: i + 1, total: images.length });
    }
    setProgress(null);
    const added = images.length - failed;
    if (added) toast.success(`${added} drawing${added === 1 ? "" : "s"} added. Now caption and tag them below.`);
    if (failed) toast.error(`${failed} picture${failed === 1 ? "" : "s"} couldn't be added. Try smaller images.`);
  };
  const rec = useDraft(store.board?.recordingUrl ?? "", (v) => {
    const url = v.trim();
    if (url && !/^https:\/\//i.test(url)) {
      toast.error("The recording link should start with https://");
      return undefined;
    }
    return store.actions?.updateBoard({ recordingUrl: url.slice(0, 500) });
  });

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <Eyebrow>Host · Wrap up</Eyebrow>
        <h1 className="text-3xl leading-tight sm:text-4xl">Turn the session into results</h1>
        <p className="text-base text-ink-soft">
          Five short steps. Start with which questions got answered, so they're ready to tag drawings to. When you're ready, set the session to{" "}
          <strong>After</strong> in the bar above and attendees see the results page.
        </p>
      </header>

      <Step n={1} title="Paste the recording link" hint="Wherever you shared it: Dropbox, Zoom, YouTube. The board only keeps the link; the video stays there, with its sharing settings. Leave it empty if it isn't ready.">
        <label htmlFor={`${id}-rec`} className="sr-only">
          Recording link
        </label>
        <Input id={`${id}-rec`} type="url" placeholder="https://www.dropbox.com/scl/fi/... or https://zoom.us/rec/share/..." {...rec} />
        {recordingUrl && (
          <p className="text-sm text-muted-foreground">
            {playable
              ? "This one plays right on the results page, so each answer's \"Watch at\" starts at its moment."
              : "This link opens at the start: Zoom and most video sites can't be told where to begin. A Dropbox link to the mp4 (or a YouTube link) can."}
          </p>
        )}
      </Step>

      <Step
        n={2}
        title="Which questions got answered?"
        hint="Anything you answered but didn't check off live: mark it answered in the session. For the rest, choose what happens next; attendees see your choice, except dropped ones."
      >
        <ul className="space-y-4">
          {unanswered.map((q) => (
            <li key={q.id} className="border-t border-border pt-4">
              <p className="break-words text-[1.05rem] font-medium leading-snug">{q.text}</p>
              <ShortLabelField q={q} />
              <Segmented<Outcome>
                className="mt-3"
                label={`What happened to: ${q.text}`}
                options={OUTCOME_OPTIONS}
                value={q.followUp}
                onChange={(value) => {
                  if (value === "answered") markAnswered(q);
                  else void store.actions?.patchQuestion(q.id, { followUp: value });
                }}
              />
            </li>
          ))}
          {unanswered.length === 0 && <li className="text-sm text-muted-foreground">Everything is marked answered.</li>}
        </ul>
        {answered.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {answered.length} answered so far. They're listed in step 4, where you can move one back if you marked it by mistake.
          </p>
        )}
      </Step>

      <Step n={3} title="Add your cleaned-up drawings" hint="Choose or drop all of them at once. Then caption each one and tag the question it answers. Captions save when you leave the field.">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void uploadAll(Array.from(e.dataTransfer.files));
          }}
          className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${dragging ? "border-primary bg-accent" : "border-input"}`}
        >
          <Button variant="outline" disabled={progress !== null} onClick={() => fileInput.current?.click()}>
            <ImagePlus aria-hidden />
            {progress ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…` : "Upload drawings"}
          </Button>
          <p className="text-sm text-muted-foreground">or drop them here, as many as you like</p>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose drawings to upload"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              void uploadAll(files);
            }}
          />
        </div>
        {store.drawings.length > 0 && (
          <div>
            <div className="hidden gap-4 pb-2 text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground sm:grid sm:grid-cols-[13.5rem_minmax(0,1fr)_minmax(0,1.3fr)_auto]">
              <span>Drawing</span>
              <span>Caption</span>
              <span>Answers these questions</span>
              <span className="sr-only">Remove</span>
            </div>
            <ol>
              {store.drawings.map((drawing, i) => (
                <DrawingRow key={drawing.id} drawing={drawing} n={i + 1} />
              ))}
            </ol>
          </div>
        )}
      </Step>

      <Step n={4} title="Timestamp and summarize each answer" hint="Minutes and seconds into the recording, plus two or three plain sentences. Saves when you leave the field.">
        {playable && (
          <div className="sticky top-2 z-10 rounded-xl bg-night p-2 shadow-card">
            <video ref={video} src={playable} controls preload="metadata" className="aspect-video max-h-[40vh] w-full rounded-lg bg-black" />
            <p className="px-1 pt-1.5 text-xs text-night-foreground/80">Find the moment, then press "Use player time" on its question.</p>
          </div>
        )}
        <ul className="space-y-5">
          {answered.map((q) => (
            <AnswerFields key={q.id} q={q} video={playable ? video : null} />
          ))}
          {answered.length === 0 && <li className="text-sm text-muted-foreground">No answered questions yet.</li>}
        </ul>
      </Step>

      <Step n={5} title="Tell everyone the results are ready" hint="Copy this into an email or the client's chat. It updates as you edit above.">
        <pre className="whitespace-pre-wrap rounded-lg bg-muted p-4 font-sans text-sm leading-relaxed text-ink-soft">{message}</pre>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={message} label="Copy message" copiedMessage="Message copied" variant="default" />
          <Button
            variant="outline"
            onClick={() => {
              setAsAttendee(true);
              go("board");
            }}
          >
            Preview as an attendee
          </Button>
        </div>
      </Step>
    </main>
  );
}
