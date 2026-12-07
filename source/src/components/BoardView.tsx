import { Mic, Sprout } from "lucide-react";

import { rankQuestions } from "@/logic";
import { useStore } from "@/store";
import { useView } from "@/view";

import { Button } from "./button";
import { PostForm } from "./PostForm";
import { Byline, QuestionCard } from "./QuestionCard";
import { SessionHeader } from "./SessionHeader";
import { Card, CopyButton, Eyebrow, Tag } from "./ui";

function NowDiscussing() {
  const { isHost, go } = useView();
  const store = useStore();
  const q = store.questions.find((item) => item.id === store.board?.nowId);
  if (!q) return null;
  const justAnswered = store.justAnswered.includes(q.id);

  return (
    <section aria-live="polite" aria-label="Now discussing" className="rounded-2xl border-2 border-primary bg-focus p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow flex items-center gap-2">
          <Mic className="size-4" aria-hidden />
          {justAnswered ? "Answered just now" : "Now discussing"}
        </p>
        <p className="text-sm font-medium text-ink-soft">
          {q.votes} votes{q.additions.length > 0 && ` · ${q.additions.length} added details`}
        </p>
      </div>
      <p className="mt-2 font-display text-xl font-bold leading-snug sm:text-2xl">{q.text}</p>
      <div className="mt-2">
        <Byline q={q} viewerOwns={false} />
      </div>
      {isHost && !justAnswered && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => store.actions?.markAnswered(q.id)}>Mark answered</Button>
          <Button variant="outline" onClick={() => go("present")}>
            Open presenter view
          </Button>
        </div>
      )}
    </section>
  );
}

function HostNote() {
  const { isHost, phase, go } = useView();
  const store = useStore();
  if (!isHost || !store.board) return null;
  const invite = `${store.board.hosts} are holding a private office hours for us. Post or upvote the questions you want covered (anonymous is fine), no account needed:\n${store.attendeeLink}`;
  return (
    <Card className="space-y-3">
      <Eyebrow>Host</Eyebrow>
      {phase === "before" && (
        <p className="text-base leading-relaxed text-ink-soft">
          Got questions by email? Seed them so the board isn't empty. Then send the attendee link to the client's organizer.
        </p>
      )}
      <p className="break-all rounded-lg bg-muted px-3 py-2.5 text-sm text-ink-soft">{store.attendeeLink}</p>
      <div className="flex flex-wrap gap-2">
        {phase === "before" && (
          <Button variant="outline" onClick={() => go("seed")}>
            <Sprout aria-hidden />
            Seed questions
          </Button>
        )}
        <CopyButton text={store.attendeeLink} label="Copy attendee link" copiedMessage="Attendee link copied" />
        <CopyButton text={invite} label="Copy an invite for the organizer" copiedMessage="Invite copied" />
      </div>
    </Card>
  );
}

function EmptyState() {
  const { isHost, go } = useView();
  return (
    <div className="rounded-2xl border border-dashed border-input bg-card px-6 py-10 text-center">
      <p className="font-hand text-3xl text-brand-dark">nobody has to go first!</p>
      {isHost ? (
        <>
          <h3 className="mt-3 text-xl">No questions yet</h3>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-ink-soft">
            People rarely post on an empty board. Seed it with the questions you've already been emailed, by name or anonymously.
          </p>
          <Button className="mt-5" onClick={() => go("seed")}>
            <Sprout aria-hidden />
            Seed questions
          </Button>
        </>
      ) : (
        <>
          <h3 className="mt-3 text-xl">Be the one who gets it started</h3>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-ink-soft">
            You can post anonymously. If you're wondering about something, a colleague almost certainly is too.
          </p>
        </>
      )}
    </div>
  );
}

export function BoardView() {
  const { phase } = useView();
  const store = useStore();

  const lingering = (id: string) => store.justAnswered.includes(id);
  const open = store.questions.filter((q) => !q.answered || lingering(q.id));
  const fresh = open.filter((q) => store.fresh.includes(q.id)).sort((a, b) => b.createdAt - a.createdAt);
  const ranked = rankQuestions(open.filter((q) => !store.fresh.includes(q.id)));
  const answered = store.questions.filter((q) => q.answered && !lingering(q.id)).sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0));

  return (
    <main className="mx-auto max-w-6xl gap-10 px-4 py-8 sm:py-10 lg:grid lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-6">
        <SessionHeader />
        {phase === "live" && <NowDiscussing />}
        <HostNote />
        <PostForm startOpen={phase === "before"} />

        <section aria-labelledby="questions-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="questions-heading" className="text-2xl">
              Questions and topics
            </h2>
            <p className="text-sm text-muted-foreground">{open.length} open · most votes first</p>
          </div>
          {open.length === 0 && answered.length === 0 ? (
            <EmptyState />
          ) : (
            <ul className="space-y-3">
              {[...fresh, ...ranked].map((q) => (
                <QuestionCard key={q.id} q={q} mode="open" />
              ))}
            </ul>
          )}
        </section>

        {answered.length > 0 && (
          <section aria-labelledby="answered-heading" className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="answered-heading" className="text-xl">
                Answered so far
              </h2>
              <Tag tone="discover">{answered.length}</Tag>
            </div>
            <p className="text-sm text-muted-foreground">Written answers, drawings and the recording appear here after the session.</p>
            <ul className="space-y-3">
              {answered.map((q) => (
                <QuestionCard key={q.id} q={q} mode="answered" />
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="mt-10 space-y-6 lg:mt-0">
        <div className="space-y-3">
          <Eyebrow>How this works</Eyebrow>
          <ol className="space-y-3 text-sm leading-relaxed text-ink-soft">
            <li>
              <strong className="font-semibold text-foreground">Post or upvote.</strong> One vote per person; tap again to take it back.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Add to someone's question.</strong> Details and variations sit underneath; the
              original isn't changed.
            </li>
            <li>
              <strong className="font-semibold text-foreground">We start at the top.</strong> The hosts work down the list live, most votes
              first.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Come back afterward.</strong> Answers, drawings and the recording are linked to
              each question.
            </li>
          </ol>
        </div>
        {phase === "live" && store.board?.about && (
          <div className="space-y-2">
            <Eyebrow>About this session</Eyebrow>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">{store.board.about}</p>
          </div>
        )}
        <p className="border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          No account needed. Anonymous posts don't store your name. Your votes and posts are tied to this browser. We count visits, posts
          and votes, never who posted anonymously.
        </p>
      </aside>
    </main>
  );
}
