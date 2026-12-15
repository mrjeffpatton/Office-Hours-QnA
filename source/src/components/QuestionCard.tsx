import { ArrowBigUp, Check, CornerDownRight, GitMerge, MessageSquarePlus, Mic, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { rankQuestions } from "@/logic";
import { useStore } from "@/store";
import type { Question } from "@/types";
import { useView } from "@/view";

import { Button } from "./button";
import { Textarea } from "./fields";
import { NameFields, useIdentity } from "./PostForm";
import { ShareList } from "./Live";
import { Tag } from "./ui";

export function Byline({ q, viewerOwns }: { q: Question; viewerOwns: boolean }) {
  return (
    <p className="text-sm text-muted-foreground">
      <span className="font-medium text-ink-soft">{q.author ?? "Anonymous"}</span>
      {q.onBehalfBy && <> · sent by email, posted by {q.onBehalfBy}</>}
      {viewerOwns && q.author === null && <> · only you know this is yours</>}
    </p>
  );
}

function DetailForm({ q, onDone }: { q: Question; onDone: () => void }) {
  const store = useStore();
  const id = useId();
  const me = useIdentity();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const canAdd = text.trim().length > 0 && (me.anonymous || me.name.trim().length > 0) && !busy;

  return (
    <form
      className="mt-3 space-y-3 rounded-xl bg-muted p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!canAdd || !store.actions) return;
        setBusy(true);
        try {
          await store.actions.addDetail(q.id, me.anonymous ? null : me.name.trim(), text.trim());
          toast.success("Added to the question");
          onDone();
        } catch {
          toast.error("Couldn't add that. Try again.");
          setBusy(false);
        }
      }}
    >
      <div>
        <label htmlFor={`${id}-detail`} className="mb-1.5 block text-sm font-medium text-ink-soft">
          Add a detail or a variation
        </label>
        <Textarea
          id={`${id}-detail`}
          value={text}
          maxLength={1000}
          onChange={(event) => setText(event.target.value)}
          rows={2}
          placeholder="For example: in our case the deadline is fixed by a contract"
        />
        <p className="mt-1.5 text-sm text-muted-foreground">The original question stays exactly as written. Yours appears underneath.</p>
      </div>
      <NameFields name={me.name} anonymous={me.anonymous} onName={me.setName} onAnonymous={me.setAnonymous} />
      <div className="flex gap-2">
        <Button type="submit" disabled={!canAdd}>
          Add
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Hosts can reword a question, or fold a duplicate into another one. */
function HostEdit({ q, onDone }: { q: Question; onDone: () => void }) {
  const store = useStore();
  const id = useId();
  const [text, setText] = useState(q.text);
  const [into, setInto] = useState("");
  const others = rankQuestions(store.questions.filter((x) => x.id !== q.id && !x.answered));

  return (
    <div className="mt-3 space-y-4 rounded-xl border border-border bg-muted p-4">
      <form
        className="space-y-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!text.trim() || !store.actions) return;
          await store.actions.patchQuestion(q.id, { text: text.trim() });
          toast.success("Wording updated");
          onDone();
        }}
      >
        <label htmlFor={`${id}-edit`} className="block text-sm font-semibold text-foreground">
          Reword this question
        </label>
        <Textarea id={`${id}-edit`} rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={!text.trim() || text.trim() === q.text}>
            Save wording
          </Button>
          <Button size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
      {others.length > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <label htmlFor={`${id}-merge`} className="block text-sm font-semibold text-foreground">
            Merge into another question
          </label>
          <p className="text-sm text-muted-foreground">Votes add up, details move over, and this wording stays visible underneath.</p>
          <select
            id={`${id}-merge`}
            value={into}
            onChange={(e) => setInto(e.target.value)}
            className="min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm"
          >
            <option value="">Choose the question to keep…</option>
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                {o.text.length > 90 ? `${o.text.slice(0, 90)}…` : o.text}
              </option>
            ))}
          </select>
          <Button
            size="sm"
            variant="outline"
            disabled={!into}
            onClick={async () => {
              if (!store.actions) return;
              await store.actions.merge(q.id, into);
              toast.success("Merged");
              onDone();
            }}
          >
            <GitMerge aria-hidden />
            Merge
          </Button>
        </div>
      )}
    </div>
  );
}

export function QuestionCard({ q, mode }: { q: Question; mode: "open" | "answered" }) {
  const { phase, isHost } = useView();
  const store = useStore();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const voted = store.myVotes.has(q.id);
  const pending = store.pendingVotes.has(q.id);
  const justAnswered = store.justAnswered.includes(q.id);
  const fresh = store.fresh.includes(q.id);
  const isNow = phase === "live" && store.board?.nowId === q.id && mode === "open";
  const mine = q.authorUid === store.uid && !q.seeded;
  const locked = mode === "answered" || justAnswered;
  const a = store.actions;

  return (
    <li
      className={cn(
        "rounded-2xl border bg-card p-4 shadow-card transition-opacity duration-700 sm:p-5",
        isNow && !justAnswered ? "border-primary" : "border-border",
        fresh && "animate-slide-in",
        justAnswered && "opacity-60",
        mode === "answered" && "shadow-none",
      )}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 sm:gap-4">
        <button
          type="button"
          aria-pressed={voted}
          disabled={locked || pending || !a}
          aria-label={`${voted ? "Remove your upvote" : "Upvote"}. ${q.votes} ${q.votes === 1 ? "vote" : "votes"}.`}
          onClick={() => {
            if (!a) return;
            a.vote(q.id).catch(() => toast.error("Couldn't record your vote. Try again."));
          }}
          className={cn(
            "flex h-16 w-12 cursor-pointer flex-col items-center justify-center rounded-xl border text-sm font-semibold transition-colors disabled:cursor-default",
            voted ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card text-foreground hover:border-foreground",
            locked && !voted && "border-border text-muted-foreground hover:border-border",
            pending && "opacity-70",
          )}
        >
          <ArrowBigUp className={cn("size-5", voted && "fill-current")} aria-hidden />
          <span className="tabular-nums">{q.votes}</span>
        </button>

        <div className="min-w-0">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Tag tone={q.kind === "topic" ? "sense" : "deliver"}>{q.kind === "topic" ? "Topic" : "Question"}</Tag>
            {justAnswered && (
              <Tag tone="discover">
                <Check className="size-3.5" aria-hidden />
                Answered just now
              </Tag>
            )}
            {mode === "answered" && !justAnswered && (
              <Tag tone="discover">
                <Check className="size-3.5" aria-hidden />
                Answered
              </Tag>
            )}
            {isNow && !justAnswered && (
              <Tag tone="focus">
                <Mic className="size-3.5" aria-hidden />
                Now discussing
              </Tag>
            )}
            {fresh && <Tag tone="sense">New</Tag>}
            {mine && <Tag>Yours</Tag>}
          </div>
          <p className="whitespace-pre-wrap break-words text-[1.05rem] font-medium leading-snug text-foreground">{q.text}</p>
          <div className="mt-1.5">
            <Byline q={q} viewerOwns={mine} />
          </div>

          {q.additions.length > 0 && (
            <ul className="mt-3 space-y-2 border-l-2 border-border pl-3">
              {q.additions.map((addition) => (
                <li key={addition.id} className="break-words text-sm leading-relaxed text-ink-soft">
                  <CornerDownRight className="mr-1 inline size-3.5 text-muted-foreground" aria-hidden />
                  {addition.text} <span className="text-muted-foreground">({addition.author ?? "Anonymous"})</span>
                  {isHost && (
                    <button
                      type="button"
                      className="ml-2 cursor-pointer text-xs text-muted-foreground underline"
                      onClick={() => a?.deleteDetail(addition.id)}
                    >
                      remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {!isNow && <ShareList qid={q.id} className="mt-3" />}

          {adding && <DetailForm q={q} onDone={() => setAdding(false)} />}
          {editing && <HostEdit q={q} onDone={() => setEditing(false)} />}

          {!justAnswered && !adding && !editing && (
            <div className="-ml-2 mt-2 flex flex-wrap items-center gap-x-1 gap-y-1">
              {mode === "open" && (
                <Button variant="ghost" size="sm" className="text-brand-dark" onClick={() => setAdding(true)}>
                  <MessageSquarePlus aria-hidden />
                  Add a detail
                </Button>
              )}
              {isHost && mode === "open" && phase === "live" && !isNow && (
                <Button
                  variant="ghost"
                  size="sm"
                  title="Puts this one up now, and marks the one being discussed answered"
                  onClick={async () => {
                    if (!a) return;
                    const answeredId = await a.setNow(q.id, { answerPrevious: true });
                    const prev = answeredId ? store.questions.find((x) => x.id === answeredId) : undefined;
                    if (prev) {
                      toast.success("Marked the last one answered", {
                        description: prev.text.length > 80 ? `${prev.text.slice(0, 80)}…` : prev.text,
                        action: { label: "Undo", onClick: () => void a.reopen(prev.id) },
                      });
                    }
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <Mic aria-hidden />
                  Discuss now
                </Button>
              )}
              {isHost && mode === "open" && (
                <Button variant="ghost" size="sm" onClick={() => a?.markAnswered(q.id)}>
                  <Check aria-hidden />
                  Mark answered
                </Button>
              )}
              {isHost && mode === "answered" && (
                <Button variant="ghost" size="sm" onClick={() => a?.reopen(q.id)}>
                  <RotateCcw aria-hidden />
                  Reopen
                </Button>
              )}
              {isHost && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                    <Pencil aria-hidden />
                    Reword or merge
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={confirmDelete ? "text-destructive" : ""}
                    onClick={() => (confirmDelete ? a?.deleteQuestion(q.id) : setConfirmDelete(true))}
                  >
                    <Trash2 aria-hidden />
                    {confirmDelete ? "Really delete?" : "Delete"}
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
