import { ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { shrinkImage } from "@/logic";
import { useStore } from "@/store";
import type { FollowUp, Question } from "@/types";
import { useView } from "@/view";

import { Button } from "../button";
import { Input, Textarea } from "../fields";
import { useResults } from "../ResultsView";
import { Card, CopyButton, DrawingCard, Eyebrow, Segmented } from "../ui";

const FOLLOW_UP_OPTIONS: readonly { value: FollowUp; label: string }[] = [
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

function AnswerFields({ q }: { q: Question }) {
  const store = useStore();
  const id = useId();
  const ts = useDraft(q.timestamp, (v) => store.actions?.patchQuestion(q.id, { timestamp: v.trim().slice(0, 12) }));
  const ans = useDraft(q.answer, (v) => store.actions?.patchQuestion(q.id, { answer: v.slice(0, 3000) }));
  return (
    <li className="border-t border-border pt-4">
      <p className="break-words text-[1.05rem] font-medium leading-snug">{q.text}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
        <div>
          <label htmlFor={`${id}-ts`} className="mb-1.5 block text-sm font-medium text-ink-soft">
            Timestamp
          </label>
          <Input id={`${id}-ts`} placeholder="12:34" inputMode="numeric" {...ts} />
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

export function WrapUp() {
  const store = useStore();
  const { go, setAsAttendee } = useView();
  const { answered, unanswered, message } = useResults();
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [drawingTitle, setDrawingTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const rec = useDraft(store.board?.recordingUrl ?? "", (v) => {
    const url = v.trim();
    if (url && !/^https:\/\//i.test(url)) {
      toast.error("The recording link should start with https://");
      return undefined;
    }
    return store.actions?.updateBoard({ recordingUrl: url.slice(0, 500) });
  });

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <Eyebrow>Host · Wrap up</Eyebrow>
        <h1 className="text-3xl leading-tight sm:text-4xl">Turn the session into results</h1>
        <p className="text-base text-ink-soft">
          Five short steps. When you're ready, set the session to <strong>After</strong> in the bar above and attendees see the results page.
        </p>
      </header>

      <Step n={1} title="Paste the recording link" hint="From Zoom's cloud recordings. Leave it empty if it isn't ready.">
        <label htmlFor={`${id}-rec`} className="sr-only">
          Recording link
        </label>
        <Input id={`${id}-rec`} type="url" placeholder="https://zoom.us/rec/share/..." {...rec} />
      </Step>

      <Step n={2} title="Add your cleaned-up drawings" hint="Upload each picture, then tick the question or questions it answers.">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div>
            <label htmlFor={`${id}-dtitle`} className="mb-1.5 block text-sm font-medium text-ink-soft">
              Caption for the next drawing
            </label>
            <Input id={`${id}-dtitle`} value={drawingTitle} maxLength={120} placeholder="For example: two maps, one backbone" onChange={(e) => setDrawingTitle(e.target.value)} />
          </div>
          <Button variant="outline" disabled={uploading} onClick={() => fileInput.current?.click()}>
            <ImagePlus aria-hidden />
            {uploading ? "Uploading…" : "Upload a drawing"}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="Choose a drawing to upload"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file || !store.actions) return;
              setUploading(true);
              try {
                const dataUrl = await shrinkImage(file);
                await store.actions.addDrawing((drawingTitle.trim() || file.name.replace(/\.[^.]+$/, "")).slice(0, 120), dataUrl);
                setDrawingTitle("");
                toast.success("Drawing added. Now tick the questions it answers.");
              } catch {
                toast.error("Couldn't add that picture. Try a smaller image.");
              } finally {
                setUploading(false);
              }
            }}
          />
        </div>
        <ul className="space-y-4">
          {store.drawings.map((drawing) => (
            <li key={drawing.id} className="grid gap-4 border-t border-border pt-4 sm:grid-cols-[14rem_minmax(0,1fr)]">
              <div className="space-y-2">
                <DrawingCard drawing={drawing} />
                <Button variant="ghost" size="sm" onClick={() => store.actions?.deleteDrawing(drawing.id)}>
                  <Trash2 aria-hidden />
                  Remove
                </Button>
              </div>
              <fieldset>
                <legend className="mb-1 text-sm font-semibold text-foreground">Answers these questions</legend>
                {answered.length === 0 && <p className="text-sm text-muted-foreground">No answered questions yet.</p>}
                {answered.map((q) => (
                  <label key={q.id} className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2 text-sm leading-snug text-ink-soft">
                    <input
                      type="checkbox"
                      checked={drawing.qids.includes(q.id)}
                      onChange={() => store.actions?.toggleDrawing(drawing.id, q.id)}
                      className="mt-0.5 size-5 shrink-0 cursor-pointer accent-primary"
                    />
                    {q.text}
                  </label>
                ))}
              </fieldset>
            </li>
          ))}
        </ul>
      </Step>

      <Step n={3} title="Timestamp and summarize each answer" hint="Minutes and seconds into the recording, plus two or three plain sentences. Saves when you leave the field.">
        <ul className="space-y-5">
          {answered.map((q) => (
            <AnswerFields key={q.id} q={q} />
          ))}
          {answered.length === 0 && <li className="text-sm text-muted-foreground">No answered questions yet.</li>}
        </ul>
      </Step>

      <Step n={4} title="Decide what happens to the rest" hint="Attendees see your choice next to each question, except dropped ones.">
        <ul className="space-y-4">
          {unanswered.map((q) => (
            <li key={q.id} className="border-t border-border pt-4">
              <p className="break-words text-[1.05rem] font-medium leading-snug">{q.text}</p>
              <Segmented
                className="mt-3"
                label={`What to do with: ${q.text}`}
                options={FOLLOW_UP_OPTIONS}
                value={q.followUp}
                onChange={(value) => store.actions?.patchQuestion(q.id, { followUp: value })}
              />
            </li>
          ))}
          {unanswered.length === 0 && <li className="text-sm text-muted-foreground">Everything was answered.</li>}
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
