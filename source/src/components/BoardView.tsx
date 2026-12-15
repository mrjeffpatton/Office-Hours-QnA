import { Sprout } from "lucide-react";
import type { ReactNode } from "react";

import { rankQuestions } from "@/logic";
import { useStore } from "@/store";
import { useView } from "@/view";

import { Button } from "./button";
import { PostForm } from "./PostForm";
import { LiveHeading, NowPanel } from "./Live";
import { QuestionCard } from "./QuestionCard";
import { SessionHeader } from "./SessionHeader";
import { Card, CopyButton, Eyebrow, Tag } from "./ui";

function HostNote() {
  const { isHost, phase, go } = useView();
  const store = useStore();
  if (!isHost || !store.board) return null;
  const invite = `${store.board.hosts} are holding a private office hours for us. Post or upvote the questions you want covered (anonymous is fine), no account needed:\n${store.attendeeLink}`;
  return (
    <Card className="space-y-3 p-4 sm:p-4">
      <Eyebrow>For the hosts</Eyebrow>
      {phase === "before" && (
        <p className="text-base leading-relaxed text-ink-soft">
          Got questions by email? Seed them so the board isn't empty. Then send the attendee link to the client's organizer.
        </p>
      )}
      <p className="break-all rounded-lg bg-muted px-3 py-2 text-xs text-ink-soft">{store.attendeeLink}</p>
      <div className="flex flex-col gap-2 [&_button]:justify-start [&_button]:text-left">
        {phase === "before" && (
          <Button variant="outline" onClick={() => go("seed")}>
            <Sprout aria-hidden />
            Seed questions
          </Button>
        )}
        <CopyButton text={store.attendeeLink} label="Copy attendee link" copiedMessage="Attendee link copied" size="sm" />
        <CopyButton text={invite} label="Copy an invite for the organizer" copiedMessage="Invite copied" size="sm" />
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

const Step = ({ title, children }: { title: string; children: ReactNode }) => (
  <li>
    <strong className="font-semibold text-foreground">{title}</strong> {children}
  </li>
);

function HowItWorks() {
  const { phase } = useView();
  return (
    <div className="space-y-3">
      <Eyebrow>{phase === "live" ? "How the live Q&A works" : "How this works"}</Eyebrow>
      {phase === "live" ? (
        <ol className="space-y-2.5 text-sm leading-relaxed text-ink-soft">
          <Step title="Follow along.">The question we're discussing is at the top, with everything people add to it.</Step>
          <Step title="Join the discussion.">Comment, post a link, or paste a screenshot or photo right under it while we talk.</Step>
          <Step title="Ask or add.">Post a new question, or add a detail to one in the list below.</Step>
          <Step title="Vote for what's next.">We take the most-voted question next.</Step>
          <Step title="Come back afterward.">Answers, pictures, links and the recording stay with each question.</Step>
        </ol>
      ) : (
        <ol className="space-y-3 text-sm leading-relaxed text-ink-soft">
          <Step title="Post or upvote.">One vote per person; tap again to take it back.</Step>
          <Step title="Add to someone's question.">Details and variations sit underneath; the original isn't changed.</Step>
          <Step title="We start at the top.">The hosts work down the list live, most votes first.</Step>
          <Step title="During the session,">comment, post links, screenshots or photos on the question we're discussing.</Step>
          <Step title="Come back afterward.">Answers, drawings and the recording are linked to each question.</Step>
        </ol>
      )}
    </div>
  );
}

export function BoardView() {
  const { phase } = useView();
  const store = useStore();

  const lingering = (id: string) => store.justAnswered.includes(id);
  const nowId = phase === "live" ? store.board?.nowId : null;
  const open = store.questions.filter((q) => (!q.answered || lingering(q.id)) && q.id !== nowId);
  const fresh = open.filter((q) => store.fresh.includes(q.id)).sort((a, b) => b.createdAt - a.createdAt);
  const ranked = rankQuestions(open.filter((q) => !store.fresh.includes(q.id)));
  const answered = store.questions.filter((q) => q.answered && !lingering(q.id)).sort((a, b) => (b.answeredAt ?? 0) - (a.answeredAt ?? 0));

  return (
    <main className={phase === "live" ? "mx-auto max-w-6xl gap-8 px-4 py-4 sm:py-5 lg:grid lg:grid-cols-[minmax(0,1fr)_280px]" : "mx-auto max-w-6xl gap-10 px-4 py-8 sm:py-10 lg:grid lg:grid-cols-[minmax(0,1fr)_300px]"}>
      <div className={phase === "live" ? "min-w-0 space-y-4" : "min-w-0 space-y-6"}>
        {phase === "live" ? (
          <>
            <LiveHeading />
            <NowPanel />
          </>
        ) : (
          <SessionHeader />
        )}
        <PostForm key={phase} startOpen={phase === "before"} />

        <section aria-labelledby="questions-heading" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="questions-heading" className={phase === "live" ? "text-xl" : "text-2xl"}>
              {phase === "live" ? "Up next: vote, add, or ask" : "Questions and topics"}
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
        <HowItWorks />
        <HostNote />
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
