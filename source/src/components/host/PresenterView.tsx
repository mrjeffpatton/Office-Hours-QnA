import { ArrowBigUp, ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { useEffect } from "react";

import { cn } from "@/lib/utils";
import { rankQuestions } from "@/logic";
import { useStore } from "@/store";
import { useView } from "@/view";

const darkButton =
  "inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-night-line px-5 text-base font-semibold text-night-foreground transition-colors hover:border-night-foreground disabled:cursor-not-allowed disabled:opacity-40";

/** One question at a time, large type, made for sharing your screen on Zoom. Whatever it shows is "Now discussing" for everyone. */
export function PresenterView() {
  const { go, phase } = useView();
  const store = useStore();
  const nowId = store.board?.nowId ?? null;

  const queue = rankQuestions(store.questions.filter((q) => !q.answered));
  const found = queue.findIndex((q) => q.id === nowId);
  const index = found === -1 ? 0 : found;
  const current = queue[index];
  const previous = queue[index - 1];
  const next = queue[index + 1];
  const a = store.actions;

  useEffect(() => {
    if (current && nowId !== current.id && phase === "live") void a?.setNow(current.id);
  }, [current?.id, nowId, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) return;
      if (event.key === "ArrowRight" && next) void a?.setNow(next.id);
      if (event.key === "ArrowLeft" && previous) void a?.setNow(previous.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next?.id, previous?.id, a]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="flex min-h-[calc(100vh-7.5rem)] flex-col bg-night text-night-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-6 py-6 lg:px-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-bright">
            {current ? `Now discussing · ${index + 1} of ${queue.length}` : "Presenter view"}
            {phase !== "live" && <span className="ml-2 normal-case tracking-normal text-night-muted">(set the session to Live so attendees see it)</span>}
          </p>
          <button type="button" className={cn(darkButton, "min-h-11 px-3 text-sm")} onClick={() => go("board")}>
            <X className="size-4" aria-hidden />
            Back to board
          </button>
        </div>

        {current ? (
          <div className="grid flex-1 items-center gap-10 py-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <article key={current.id} aria-live="polite" className="animate-slide-in">
              <p className="mb-4 flex items-center gap-3 text-lg text-night-muted">
                <span className="inline-flex items-center gap-1 rounded-full bg-night-line px-3 py-1 font-semibold text-night-foreground">
                  <ArrowBigUp className="size-5 fill-current text-brand-bright" aria-hidden />
                  {current.votes}
                </span>
                {current.kind === "topic" ? "Topic" : "Question"} from {current.author ?? "someone anonymous"}
              </p>
              <h1 className="text-balance break-words text-4xl leading-[1.1] sm:text-5xl xl:text-6xl">{current.text}</h1>
              {current.additions.length > 0 && (
                <ul className="mt-8 space-y-3 border-l-2 border-brand-bright pl-5">
                  {current.additions.map((addition) => (
                    <li key={addition.id} className="text-xl leading-snug text-night-foreground">
                      {addition.text} <span className="text-night-muted">({addition.author ?? "Anonymous"})</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
            <aside className="hidden lg:block">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-night-muted">Up next</p>
              <ol className="mt-3 space-y-3">
                {queue.slice(index + 1, index + 4).map((q) => (
                  <li key={q.id} className="rounded-xl border border-night-line p-3 text-sm leading-snug text-night-muted">
                    <span className="mr-2 font-semibold text-night-foreground">{q.votes}</span>
                    {q.text}
                  </li>
                ))}
                {queue.length <= index + 1 && <li className="text-sm text-night-muted">That's the last one.</li>}
              </ol>
            </aside>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
            <p className="font-hand text-4xl text-brand-bright">that's everything!</p>
            <h1 className="mt-3 text-4xl">Every question has been answered</h1>
            <p className="mt-3 text-lg text-night-muted">New questions will appear here as they're posted.</p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-night-line pt-5">
          <button type="button" className={darkButton} disabled={!previous} onClick={() => previous && a?.setNow(previous.id)}>
            <ArrowLeft className="size-5" aria-hidden />
            Previous
          </button>
          <button
            type="button"
            disabled={!current}
            onClick={async () => {
              if (!current || !a) return;
              const target = next?.id ?? previous?.id ?? null;
              await a.markAnswered(current.id);
              await a.setNow(target);
            }}
            className="inline-flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-7 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Check className="size-5" aria-hidden />
            Mark answered
          </button>
          <button type="button" className={darkButton} disabled={!next} onClick={() => next && a?.setNow(next.id)}>
            Next
            <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
        <p className="mt-3 text-center text-sm text-night-muted">Share this window on Zoom. Use the ← and → keys to move between questions.</p>
      </div>
    </main>
  );
}
