import { ArrowRight, ExternalLink, PlayCircle } from "lucide-react";
import { useRef } from "react";

import { playableVideo, rankQuestions, recordingLinkAt, resultsMessage, shortLabel, timestampToSeconds } from "@/logic";
import type { Question } from "@/types";
import { useStore } from "@/store";
import type { FollowUp } from "@/types";
import { useView } from "@/view";

import { Button } from "./button";
import { ShareList } from "./Live";
import { Byline } from "./QuestionCard";
import { Card, CopyButton, DrawingCard, Eyebrow, formatDay, safeHttps, Tag } from "./ui";

const FOLLOW_UP: Record<FollowUp, { label: string; tone: "sense" | "deliver" | "plain"; next: string }> = {
  carry: { label: "First up next session", tone: "sense", next: "Carried over with its votes." },
  written: { label: "Written answer coming", tone: "deliver", next: "The hosts will answer here in writing." },
  drop: { label: "Not carried forward", tone: "plain", next: "" },
};

export function useResults() {
  const store = useStore();
  const answered = store.questions
    .filter((q) => q.answered)
    .sort((a, b) => timestampToSeconds(a.timestamp) - timestampToSeconds(b.timestamp) || (a.answeredAt ?? 0) - (b.answeredAt ?? 0));
  const unanswered = rankQuestions(store.questions.filter((q) => !q.answered));
  const message = resultsMessage({
    title: store.board?.title ?? "",
    link: store.attendeeLink,
    answered: answered.length,
    carried: unanswered.filter((q) => q.followUp === "carry").length,
    written: unanswered.filter((q) => q.followUp === "written").length,
    hasDrawings: store.drawings.some((d) => d.qids.length > 0),
    hasRecording: Boolean(safeHttps(store.board?.recordingUrl ?? "")),
    hosts: store.board?.hosts ?? "",
  });
  return { answered, unanswered, message };
}

export function ResultsView() {
  const { isHost, go } = useView();
  const store = useStore();
  const { answered, unanswered, message } = useResults();
  if (!store.board) return null;
  const shownUnanswered = isHost ? unanswered : unanswered.filter((q) => q.followUp !== "drop");
  const recording = safeHttps(store.board.recordingUrl);
  const chapters = answered.filter((q) => q.timestamp);
  const openRecording = () => store.log("open_recording");
  const playable = recording ? playableVideo(recording) : "";
  const video = useRef<HTMLVideoElement>(null);
  const logged = useRef(false);
  const logOnce = () => {
    if (logged.current) return;
    logged.current = true;
    openRecording();
  };
  /** Start the recording at a question's moment: in the player on this page, or a link that opens there where the site allows it. */
  const watchAt = (q: Question) => {
    const at = timestampToSeconds(q.timestamp);
    const v = video.current;
    if (playable && v) {
      v.scrollIntoView({ behavior: "smooth", block: "center" });
      if (at !== Number.MAX_SAFE_INTEGER) v.currentTime = at;
      void v.play().catch(() => {});
      logOnce();
      return;
    }
    openRecording();
    window.open(recordingLinkAt(recording, at), "_blank", "noopener");
  };

  return (
    <main className="mx-auto max-w-6xl gap-10 px-4 py-8 sm:py-10 lg:grid lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-8">
        <header className="space-y-3">
          <Eyebrow>{store.board.client ? `${store.board.client} · ` : ""}Results are ready</Eyebrow>
          <h1 className="text-balance text-3xl leading-tight sm:text-4xl">{store.board.title}</h1>
          <p className="text-base text-ink-soft">
            {store.board.startsAt > 0 && <>Held {formatDay(store.board.startsAt)} · </>}
            {answered.length} answered, {shownUnanswered.length} still open
          </p>
          <p className="rounded-xl bg-deliver px-4 py-3 text-base leading-relaxed">
            <strong className="font-semibold">Missed it?</strong> You don't need to watch the whole thing. Each answer below says where to find it
            in the recording.
          </p>
        </header>

        {isHost && (
          <Card className="space-y-3">
            <Eyebrow>Host · Send this to attendees</Eyebrow>
            <pre className="whitespace-pre-wrap rounded-lg bg-muted p-4 font-sans text-sm leading-relaxed text-ink-soft">{message}</pre>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={message} label="Copy message" copiedMessage="Message copied" variant="default" />
              <Button variant="outline" onClick={() => go("wrapup")}>
                Edit in wrap up
              </Button>
            </div>
          </Card>
        )}

        <section aria-labelledby="recording-heading" className="rounded-2xl bg-night p-5 text-night-foreground sm:p-6">
          <div className="sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-bright">Recording</p>
              <h2 id="recording-heading" className="mt-1 text-2xl">
                {recording ? "Watch the session" : "The recording isn't up yet"}
              </h2>
            </div>
            {recording && !playable && (
              <a href={recording} target="_blank" rel="noreferrer" onClick={openRecording} className="mt-4 block sm:mt-0">
                <Button className="w-full sm:w-auto" tabIndex={-1}>
                  <PlayCircle aria-hidden />
                  Watch the recording
                </Button>
              </a>
            )}
            {playable && (
              <a
                href={recording}
                target="_blank"
                rel="noreferrer"
                onClick={openRecording}
                className="mt-3 inline-flex items-center gap-1.5 text-sm text-night-foreground/80 underline-offset-4 hover:underline sm:mt-0"
              >
                <ExternalLink className="size-4" aria-hidden />
                Open in a new tab
              </a>
            )}
          </div>
          {playable && (
            <video
              ref={video}
              src={playable}
              controls
              preload="metadata"
              onPlay={logOnce}
              className="mt-4 aspect-video w-full scroll-mt-24 rounded-xl bg-black"
            >
              <a href={recording}>Watch the recording</a>
            </video>
          )}
          {recording && chapters.length > 0 && (
            <ol className="mt-4 divide-y divide-night-line border-t border-night-line">
              {chapters.map((q) => (
                <li key={q.id}>
                  <button
                    type="button"
                    onClick={() => (playable ? watchAt(q) : document.getElementById(`answer-${q.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }))}
                    title={q.text}
                    className="grid min-h-11 w-full cursor-pointer grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2 py-2 text-left text-sm hover:text-brand-bright"
                  >
                    <span className="font-semibold tabular-nums text-brand-bright">{q.timestamp}</span>
                    <span className="truncate">{shortLabel(q)}</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="answered-heading" className="space-y-4">
          <h2 id="answered-heading" className="text-2xl">
            What we answered
          </h2>
          {answered.length === 0 && <p className="text-base text-ink-soft">Nothing was marked answered in this session.</p>}
          <ul className="space-y-4">
            {answered.map((q) => {
              const drawings = store.drawings.filter((d) => d.qids.includes(q.id));
              const mine = q.authorUid === store.uid && !q.seeded;
              return (
                <li key={q.id} id={`answer-${q.id}`} className="scroll-mt-24 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
                  <div className="mb-2 flex flex-wrap items-center gap-1.5">
                    <Tag tone={q.kind === "topic" ? "sense" : "deliver"}>{q.kind === "topic" ? "Topic" : "Question"}</Tag>
                    <Tag tone="discover">Answered</Tag>
                    {mine && <Tag>Yours</Tag>}
                    <span className="text-sm text-muted-foreground">{q.votes} votes</span>
                  </div>
                  <h3 className="break-words text-xl leading-snug">{q.text}</h3>
                  <div className="mt-1.5">
                    <Byline q={q} viewerOwns={mine} />
                  </div>
                  {q.additions.length > 0 && (
                    <p className="mt-2 text-sm text-muted-foreground">
                      Included {q.additions.length} added {q.additions.length === 1 ? "detail" : "details"} from colleagues.
                    </p>
                  )}
                  <div className="mt-4 border-l-4 border-primary pl-4">
                    <p className="eyebrow">The short answer</p>
                    <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-ink-soft">
                      {q.answer || "Written notes for this one are on their way."}
                    </p>
                  </div>
                  {store.shares.some((x) => x.qid === q.id) && (
                    <div className="mt-4">
                      <p className="eyebrow">From the discussion</p>
                      <ShareList qid={q.id} className="mt-2" />
                    </div>
                  )}
                  {drawings.length > 0 && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2">
                      {drawings.map((drawing) => (
                        <DrawingCard key={drawing.id} drawing={drawing} />
                      ))}
                    </div>
                  )}
                  {recording && q.timestamp && (
                    <Button variant="outline" className="mt-4" onClick={() => watchAt(q)}>
                      <PlayCircle aria-hidden />
                      Watch at {q.timestamp} in the recording
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {shownUnanswered.length > 0 && (
          <section aria-labelledby="open-heading" className="space-y-4">
            <div>
              <h2 id="open-heading" className="text-2xl">
                What we didn't get to
              </h2>
              <p className="mt-1 text-base text-ink-soft">Nothing here is forgotten. Here's what happens next.</p>
            </div>
            <ul className="space-y-3">
              {shownUnanswered.map((q) => {
                const followUp = FOLLOW_UP[q.followUp];
                return (
                  <li key={q.id} className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                      <Tag tone={followUp.tone}>
                        <ArrowRight className="size-3.5" aria-hidden />
                        {followUp.label}
                      </Tag>
                      <span className="text-sm text-muted-foreground">{q.votes} votes</span>
                    </div>
                    <p className="break-words text-[1.05rem] font-medium leading-snug">{q.text}</p>
                    <div className="mt-1.5">
                      <Byline q={q} viewerOwns={false} />
                    </div>
                    {followUp.next && <p className="mt-2 text-sm text-ink-soft">{followUp.next}</p>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <aside className="mt-10 space-y-6 lg:mt-0">
        <div className="space-y-3">
          <Eyebrow>What happens next</Eyebrow>
          <ul className="space-y-3 text-sm leading-relaxed text-ink-soft">
            <li>
              <strong className="font-semibold text-foreground">Written answers</strong> will be added to this page.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Carried questions</strong> open the next office hours, with their votes.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Thought of something new?</strong> Your organizer will share the next board
              when it's scheduled.
            </li>
          </ul>
        </div>
      </aside>
    </main>
  );
}
