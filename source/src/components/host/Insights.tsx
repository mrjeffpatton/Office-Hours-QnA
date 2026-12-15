import { liveStart } from "@/logic";
import { useStore } from "@/store";
import type { EventType, Phase, UsageEvent } from "@/types";

import { Card, Eyebrow } from "../ui";

const uniq = (events: UsageEvent[], type: EventType, phase?: Phase) =>
  new Set(events.filter((e) => e.type === type && (!phase || e.phase === phase)).map((e) => e.uid)).size;
const count = (events: UsageEvent[], type: EventType, phase?: Phase) =>
  events.filter((e) => e.type === type && (!phase || e.phase === phase)).length;
const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : "—");

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">{value}</p>
      {note && <p className="mt-1 text-xs leading-snug text-muted-foreground">{note}</p>}
    </div>
  );
}

const DAY = 24 * 60 * 60 * 1000;
const dayKey = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

/** What hosts can learn about how the board is used. Counts only: never who posted anonymously. */
export function Insights() {
  const store = useStore();
  const { events, questions, board } = store;
  if (!board) return null;

  const visitors = uniq(events, "visit");
  const visits = count(events, "visit");
  const attendeePosts = questions.filter((q) => !q.seeded);
  const seeded = questions.length - attendeePosts.length;
  const postedBefore = attendeePosts.filter((q) => board.startsAt && q.createdAt < board.startsAt).length;
  const anonPosts = attendeePosts.filter((q) => q.author === null).length;
  const posters = uniq(events, "post");
  const voters = uniq(events, "vote");
  const totalVotes = questions.reduce((s, q) => s + q.votes, 0);
  const details = questions.reduce((s, q) => s + q.additions.length, 0);
  const answered = questions.filter((q) => q.answered).length;
  const joined = uniq(events, "join_zoom");
  const cameBack = uniq(events, "visit", "after");
  const recordingOpens = uniq(events, "open_recording");
  // M9: questions put up as "now discussing" during the session.
  const discussed = questions.filter((q) => q.discussedAt).length;
  // M10: people whose first visit came after the session (never before or during).
  const firstPhase = new Map<string, Phase>();
  for (const e of [...events].filter((e) => e.type === "visit").sort((a, b) => a.at - b.at)) if (!firstPhase.has(e.uid)) firstPhase.set(e.uid, e.phase);
  const firstAfter = [...firstPhase.values()].filter((p) => p === "after").length;
  const start = liveStart(board);
  const duringLive = (t: number) => start > 0 && t >= start;
  const liveShares = store.shares.filter((x) => duringLive(x.createdAt));
  const liveDetails = questions.reduce((n, q) => n + q.additions.filter((a) => duringLive(a.createdAt)).length, 0);
  const sharers = uniq(events, "share");

  // Activity by day, from the first event to today.
  const byDay = new Map<string, { visits: number; posts: number; votes: number }>();
  const times = events.map((e) => e.at);
  if (times.length) {
    const start = Math.min(...times);
    for (let t = start; t <= Date.now() + DAY / 2; t += DAY) byDay.set(dayKey(t), { visits: 0, posts: 0, votes: 0 });
  }
  for (const e of events) {
    const k = dayKey(e.at);
    const row = byDay.get(k) ?? { visits: 0, posts: 0, votes: 0 };
    if (e.type === "visit") row.visits += 1;
    if (e.type === "post") row.posts += 1;
    if (e.type === "vote") row.votes += 1;
    byDay.set(k, row);
  }
  const days = [...byDay.entries()].slice(-14);
  const max = Math.max(1, ...days.map(([, r]) => r.visits));

  const phases: { phase: Phase; label: string }[] = [
    { phase: "before", label: "Before" },
    { phase: "live", label: "Live" },
    { phase: "after", label: "After" },
  ];

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <Eyebrow>Host · Insights</Eyebrow>
        <h1 className="text-3xl leading-tight sm:text-4xl">How the board is being used</h1>
        <p className="max-w-prose text-base text-ink-soft">
          Live counts for this session. A "person" is one browser, so someone on a laptop and a phone counts twice. Anonymous stays anonymous:
          nothing here says who posted what. Your own visits as a host aren't counted.
        </p>
      </header>

      <section aria-labelledby="ins-learn" className="space-y-3">
        <h2 id="ins-learn" className="text-xl">
          What R1 is here to learn
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat
            label="Posted before the session started"
            value={`${postedBefore} of ${attendeePosts.length}`}
            note="Do people post ahead, so you walk in prepared?"
          />
          <Stat label="Posted anonymously" value={pct(anonPosts, attendeePosts.length)} note={`${anonPosts} of ${attendeePosts.length} attendee posts`} />
          <Stat label="Votes per visitor" value={visitors ? (totalVotes / visitors).toFixed(1) : "—"} note={`${totalVotes} votes in all, from ${voters} people since counting began`} />
        </div>
      </section>

      <section aria-labelledby="ins-all" className="space-y-3">
        <h2 id="ins-all" className="text-xl">
          Everything so far
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="People who visited" value={visitors} note={`${visits} visits`} />
          <Stat label="Questions and topics" value={questions.length} note={`${attendeePosts.length} from attendees, ${seeded} seeded`} />
          <Stat label="People who posted" value={posters} note={pct(posters, visitors) + " of visitors"} />
          <Stat label="Details added" value={details} />
          <Stat label="Answered" value={`${answered} of ${questions.length}`} />
          <Stat label="Clicked Join on Zoom" value={joined} />
          <Stat label="Came back for results" value={cameBack} note="Visited after the session ended" />
          <Stat label="Opened the recording" value={recordingOpens} />
        </div>
      </section>

      <section aria-labelledby="ins-live" className="space-y-3">
        <h2 id="ins-live" className="text-xl">
          The live session
        </h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Questions discussed live" value={`${discussed} of ${questions.length}`} note="Put up as Now discussing (M9)" />
          <Stat
            label="Useful additions"
            value={liveShares.length + liveDetails}
            note={`${liveShares.filter((x) => x.kind === "comment").length} comments, ${liveShares.filter((x) => x.kind === "link").length} links, ${liveShares.filter((x) => x.kind === "image").length} pictures, ${liveDetails} details`}
          />
          <Stat label="People who added to the discussion" value={sharers} note="Attendees only; hosts aren't counted" />
          <Stat label="First visit after the session" value={firstAfter} note="Never opened the board before or during (M10)" />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-xl">Activity by day</h2>
          {days.length === 0 ? (
            <p className="text-sm text-muted-foreground">No visits yet. Share the attendee link and check back.</p>
          ) : (
            <ul className="space-y-2">
              {days.map(([day, r]) => (
                <li key={day} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="text-ink-soft">{day}</span>
                  <span className="h-4 rounded-sm bg-muted">
                    <span className="block h-4 rounded-sm bg-primary" style={{ width: `${(r.visits / max) * 100}%` }} />
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {r.visits} visits · {r.posts} posts · {r.votes} votes
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-xl">By session phase</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 font-medium">Phase</th>
                <th className="py-1 text-right font-medium">People</th>
                <th className="py-1 text-right font-medium">Posts</th>
                <th className="py-1 text-right font-medium">Votes</th>
                <th className="py-1 text-right font-medium">Details</th>
              </tr>
            </thead>
            <tbody>
              {phases.map(({ phase, label }) => (
                <tr key={phase} className="border-t border-border">
                  <td className="py-2 font-medium">{label}</td>
                  <td className="py-2 text-right tabular-nums">{uniq(events, "visit", phase)}</td>
                  <td className="py-2 text-right tabular-nums">{count(events, "post", phase)}</td>
                  <td className="py-2 text-right tabular-nums">{count(events, "vote", phase)}</td>
                  <td className="py-2 text-right tabular-nums">{count(events, "detail", phase)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-xs text-muted-foreground">Counting started when this version went live; earlier activity on older boards isn't included.</p>
        </Card>
      </div>
    </main>
  );
}
