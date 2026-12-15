import { ArrowBigUp, Check, ImagePlus, Link2, MessageSquare, Mic, MonitorPlay, SkipForward, Video, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { clock, endsAt, liveStart, rankQuestions, shrinkImage, softTimeLeft } from "@/logic";
import { useStore } from "@/store";
import type { Question, Share, ShareKind } from "@/types";
import { useView } from "@/view";

import { Button } from "./button";
import { Input, Textarea } from "./fields";
import { useIdentity } from "./PostForm";
import { Byline } from "./QuestionCard";
import { safeHttps, Segmented } from "./ui";

const clockTime = (ts: number) => new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(ts);

function useNow(everyMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** Everything that counts as a useful addition during the live session: shares, plus details added to questions. */
export function useLiveCounts(now: number) {
  const store = useStore();
  const b = store.board;
  const start = b ? liveStart(b) : 0;
  const during = (t: number) => start > 0 && t >= start;
  const answered = store.questions.filter((q) => q.answered).length;
  const newQuestions = store.questions.filter((q) => !q.seeded && during(q.createdAt)).length;
  const additions = store.shares.filter((s) => during(s.createdAt)).length + store.questions.reduce((n, q) => n + q.additions.filter((a) => during(a.createdAt)).length, 0);
  // Votes are only countable from usage events, which only hosts can read.
  const { isHost } = useView();
  const liveVotes = isHost
    ? store.events.filter((e) => e.phase === "live" && e.type === "vote").length - store.events.filter((e) => e.phase === "live" && e.type === "unvote").length
    : null;
  return { start, runMs: start ? now - start : 0, leftMs: b ? endsAt(b) - now : 0, answered, total: store.questions.length, newQuestions, additions, liveVotes };
}

/** The top of the live screen: what this is, when it runs, and a small scoreboard. */
export function LiveHeading() {
  const { isHost } = useView();
  const store = useStore();
  const now = useNow();
  const c = useLiveCounts(now);
  const b = store.board;
  if (!b) return null;
  const zoom = safeHttps(b.zoomUrl);

  return (
    <header className="space-y-3">
      {!isHost && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-night px-3.5 py-2 text-sm text-night-foreground">
          <p className="flex items-center gap-2">
            <span className="size-2 animate-pulse-dot rounded-full bg-brand-bright" aria-hidden />
            <span className="font-semibold uppercase tracking-[0.12em] text-brand-bright">Live</span>
            <span className="text-night-muted">Follow along here while we talk</span>
          </p>
          {zoom && (
            <a href={zoom} target="_blank" rel="noreferrer" onClick={() => store.log("join_zoom")} className="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              <Video className="size-4" aria-hidden />
              Join on Zoom
            </a>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-balance text-2xl leading-tight sm:text-3xl">{b.title}</h1>
        {b.startsAt > 0 && (
          <p className="text-xs text-muted-foreground">
            Started {clockTime(c.start)} · ends about {clockTime(endsAt(b))}
          </p>
        )}
      </div>
      <Scoreboard counts={c} />
    </header>
  );
}

function Stat({ label, value, note, soft }: { label: string; value: ReactNode; note?: string; soft?: boolean }) {
  return (
    <div className={cn("min-w-0 px-3 py-1.5", soft && "text-muted-foreground")}>
      <dd className={cn("font-display text-lg font-extrabold leading-tight tabular-nums", soft && "text-sm font-semibold")}>{value}</dd>
      <dt className="text-[0.7rem] font-medium uppercase leading-tight tracking-[0.08em] text-muted-foreground" title={note ?? label}>
        {label}
      </dt>
    </div>
  );
}

function Scoreboard({ counts: c }: { counts: ReturnType<typeof useLiveCounts> }) {
  return (
    <dl
      aria-label="Session scoreboard"
      className={cn("grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-card", c.liveVotes === null ? "sm:grid-cols-5" : "sm:grid-cols-6")}
    >
      <Stat label="Run time" value={clock(c.runMs)} />
      <Stat label="Answered" value={`${c.answered} of ${c.total}`} />
      <Stat label="New questions" value={c.newQuestions} note="Posted since we went live" />
      <Stat label="Added live" value={c.additions} note="Comments, links, pictures and details posted during the discussion" />
      {c.liveVotes !== null && <Stat label="Votes" value={c.liveVotes} note="Votes cast during the session" />}
      <Stat label={c.leftMs >= 0 ? "Left (soft)" : "Past the end"} value={softTimeLeft(c.leftMs)} soft note="Sessions often run long, so this is a soft end" />
    </dl>
  );
}

/** A picture, big on click. */
function Thumb({ share }: { share: Share }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block cursor-zoom-in overflow-hidden rounded-lg border border-border bg-card" title="Open full size">
        <img src={share.dataUrl} alt={share.text || "Shared picture"} className="block h-28 w-auto max-w-full object-contain sm:h-32" loading="lazy" />
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Picture" className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setOpen(false)}>
          <img src={share.dataUrl} alt={share.text || "Shared picture"} className="max-h-full max-w-full rounded-lg bg-white object-contain" />
          <button type="button" className="absolute right-4 top-4 inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-white/90 text-foreground" aria-label="Close">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </>
  );
}

/** What people posted to a question while it was discussed: pictures, links and comments, oldest first. */
export function ShareList({ qid, className }: { qid: string; className?: string }) {
  const { isHost } = useView();
  const store = useStore();
  const items = store.shares.filter((s) => s.qid === qid);
  if (items.length === 0) return null;
  const pictures = items.filter((s) => s.kind === "image");
  const rest = items.filter((s) => s.kind !== "image");
  const who = (s: Share) => (s.byHost ? `${s.author ?? "Host"} · host` : (s.author ?? "Anonymous"));
  const remove = (s: Share) =>
    (isHost || s.authorUid === store.uid) && (
      <button type="button" className="ml-2 cursor-pointer text-xs text-muted-foreground underline" onClick={() => store.actions?.deleteShare(s.id)}>
        remove
      </button>
    );

  return (
    <div className={cn("space-y-3", className)}>
      {pictures.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {pictures.map((s) => (
            <li key={s.id} className="max-w-full">
              <Thumb share={s} />
              <p className="mt-1 max-w-56 truncate text-xs text-muted-foreground">
                {s.text && <span className="text-ink-soft">{s.text} · </span>}
                {who(s)}
                {remove(s)}
              </p>
            </li>
          ))}
        </ul>
      )}
      {rest.length > 0 && (
        <ul className="space-y-1.5">
          {rest.map((s) => (
            <li key={s.id} className="break-words text-sm leading-relaxed text-ink-soft">
              {s.kind === "link" ? (
                <>
                  <Link2 className="mr-1.5 inline size-3.5 text-muted-foreground" aria-hidden />
                  <a href={safeHttps(s.url)} target="_blank" rel="noreferrer" className="font-medium text-brand-dark underline underline-offset-2">
                    {s.text || s.url.replace(/^https:\/\//i, "")}
                  </a>
                </>
              ) : (
                <>
                  <MessageSquare className="mr-1.5 inline size-3.5 text-muted-foreground" aria-hidden />
                  {s.text}
                </>
              )}{" "}
              <span className="text-muted-foreground">({who(s)})</span>
              {remove(s)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const SHARE_KINDS = [
  { value: "comment", label: "Comment" },
  { value: "link", label: "Link" },
  { value: "image", label: "Picture" },
] as const;

/** Post a comment, a link, or a screenshot or photo to the question being discussed. */
function ShareComposer({ q }: { q: Question }) {
  const { isHost } = useView();
  const store = useStore();
  const id = useId();
  const me = useIdentity();
  const [kind, setKind] = useState<ShareKind>("comment");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [picture, setPicture] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const takeFile = async (file: File | undefined | null) => {
    if (!file || !file.type.startsWith("image/")) return;
    try {
      setPicture(await shrinkImage(file));
      setKind("image");
    } catch {
      toast.error("That picture is too big. Try a smaller screenshot.");
    }
  };

  const author = isHost ? (me.name.trim() || store.board?.hosts.split(/ and |,/)[0]?.trim() || "Host") : me.anonymous ? null : me.name.trim();
  const named = isHost || me.anonymous || me.name.trim().length > 0;
  const fixedUrl = /^https?:\/\//i.test(url.trim()) ? url.trim().replace(/^http:/i, "https:") : url.trim() ? `https://${url.trim()}` : "";
  const ready =
    !busy && named && (kind === "comment" ? text.trim().length > 0 : kind === "link" ? /^https:\/\/[^\s.]+\.[^\s]+$/i.test(fixedUrl) : picture.length > 0);

  return (
    <form
      onPaste={(e) => {
        const file = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
        if (file) {
          e.preventDefault();
          void takeFile(file);
        }
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!ready || !store.actions) return;
        setBusy(true);
        try {
          await store.actions.share(q.id, {
            kind,
            text: text.trim(),
            url: kind === "link" ? fixedUrl : "",
            dataUrl: kind === "image" ? picture : "",
            author,
          });
          setText("");
          setUrl("");
          setPicture("");
          if (fileRef.current) fileRef.current.value = "";
        } catch {
          toast.error("Couldn't post that. Try again.");
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-2.5 rounded-xl bg-muted p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented label="What to add" options={SHARE_KINDS} value={kind} onChange={setKind} className="[&_button]:min-h-8 [&_button]:px-2.5 [&_button]:text-xs" />
        <p className="text-xs text-muted-foreground">Add to the discussion · paste a screenshot anytime</p>
      </div>
      {kind === "link" && (
        <Input aria-label="Link" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} inputMode="url" />
      )}
      {kind === "image" && (
        <div className="flex flex-wrap items-center gap-3">
          {picture ? (
            <img src={picture} alt="Picture to post" className="h-20 w-auto rounded-md border border-border bg-card" />
          ) : (
            <p className="text-sm text-ink-soft">Paste a screenshot, or choose a photo.</p>
          )}
          <input ref={fileRef} id={`${id}-file`} type="file" accept="image/*" className="sr-only" onChange={(e) => void takeFile(e.target.files?.[0])} />
          <label htmlFor={`${id}-file`} className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-foreground/80 bg-card px-3 text-sm font-semibold hover:bg-accent">
            <ImagePlus className="size-4" aria-hidden />
            {picture ? "Choose another" : "Choose a picture"}
          </label>
        </div>
      )}
      <Textarea
        aria-label={kind === "comment" ? "Your comment" : "A few words about it (optional)"}
        rows={kind === "comment" ? 2 : 1}
        maxLength={1000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={kind === "comment" ? "A thought, an example, or a follow-up on what we're discussing" : "A few words about it (optional)"}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button type="submit" size="sm" disabled={!ready}>
          Post
        </Button>
        {isHost ? (
          <Input aria-label="Show my name as" className="h-9 min-h-9 w-40 py-1 text-sm" placeholder="Your name" value={me.name} onChange={(e) => me.setName(e.target.value)} maxLength={80} />
        ) : (
          <>
            {!me.anonymous && (
              <Input aria-label="Your name" className="h-9 min-h-9 w-40 py-1 text-sm" placeholder="Your name" value={me.name} onChange={(e) => me.setName(e.target.value)} maxLength={80} />
            )}
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={me.anonymous} onChange={(e) => me.setAnonymous(e.target.checked)} className="size-4 cursor-pointer accent-primary" />
              Anonymous
            </label>
          </>
        )}
      </div>
    </form>
  );
}

/** The question being discussed, with what people add to it as we talk. */
export function NowPanel() {
  const { isHost, go } = useView();
  const store = useStore();
  const a = store.actions;
  const q = store.questions.find((item) => item.id === store.board?.nowId);
  const queue = rankQuestions(store.questions.filter((x) => !x.answered && x.id !== q?.id));
  const top = queue[0];

  const pick = async (nextId: string | null) => {
    if (!a) return;
    const answeredId = await a.setNow(nextId, { answerPrevious: true });
    const answered = answeredId ? store.questions.find((x) => x.id === answeredId) : undefined;
    if (answered) {
      toast.success("Marked the last one answered", {
        description: answered.text.length > 80 ? `${answered.text.slice(0, 80)}…` : answered.text,
        action: { label: "Undo", onClick: () => void a.reopen(answered.id) },
      });
    }
  };

  if (!q) {
    return (
      <section aria-label="Now discussing" className="rounded-2xl border-2 border-dashed border-primary/50 bg-card p-5">
        <p className="eyebrow flex items-center gap-2">
          <Mic className="size-4" aria-hidden />
          Up first
        </p>
        {top ? (
          <>
            <p className="mt-2 font-display text-xl font-bold leading-snug">{top.text}</p>
            {isHost ? (
              <Button className="mt-4" onClick={() => void pick(top.id)}>
                <Mic aria-hidden />
                Start with this one
              </Button>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">The hosts will start in a moment, most votes first.</p>
            )}
          </>
        ) : (
          <p className="mt-2 text-base text-ink-soft">Every question has been answered. Ask another below.</p>
        )}
      </section>
    );
  }

  return (
    <section aria-live="polite" aria-label="Now discussing" className="rounded-2xl border-2 border-primary bg-focus p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow flex items-center gap-2">
          <Mic className="size-4" aria-hidden />
          Now discussing
        </p>
        <p className="flex items-center gap-1 text-sm font-medium text-ink-soft">
          <ArrowBigUp className="size-4" aria-hidden />
          {q.votes} votes
        </p>
      </div>
      <p className="mt-1.5 whitespace-pre-wrap break-words font-display text-xl font-bold leading-snug sm:text-2xl">{q.text}</p>
      <div className="mt-1">
        <Byline q={q} viewerOwns={false} />
      </div>
      {q.additions.length > 0 && (
        <ul className="mt-2 space-y-1 border-l-2 border-primary/40 pl-3">
          {q.additions.map((d) => (
            <li key={d.id} className="break-words text-sm leading-relaxed text-ink-soft">
              {d.text} <span className="text-muted-foreground">({d.author ?? "Anonymous"})</span>
            </li>
          ))}
        </ul>
      )}
      <ShareList qid={q.id} className="mt-3" />
      {isHost && (
        <div className="mt-3 flex flex-wrap gap-2">
          {top ? (
            <Button size="sm" onClick={() => void pick(top.id)} title="Marks this one answered and puts the top-voted question up next">
              <SkipForward aria-hidden />
              Next question
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              await a?.markAnswered(q.id);
            }}
          >
            <Check aria-hidden />
            Mark answered
          </Button>
          <Button size="sm" variant="ghost" onClick={() => go("present")}>
            <MonitorPlay aria-hidden />
            Presenter view
          </Button>
        </div>
      )}
      <div className="mt-3">
        <ShareComposer q={q} />
      </div>
    </section>
  );
}
