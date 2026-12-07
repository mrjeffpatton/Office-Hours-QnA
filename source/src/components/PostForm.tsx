import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

import { remembered, useStore } from "@/store";
import type { Kind } from "@/types";
import { useView } from "@/view";

import { Button } from "./button";
import { Input, Textarea } from "./fields";
import { Card, Segmented } from "./ui";

const KIND_OPTIONS = [
  { value: "question", label: "A question" },
  { value: "topic", label: "A topic" },
] as const;

export function NameFields({
  name,
  anonymous,
  onName,
  onAnonymous,
}: {
  name: string;
  anonymous: boolean;
  onName: (value: string) => void;
  onAnonymous: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
      <div>
        <label htmlFor={`${id}-name`} className="mb-1.5 block text-sm font-medium text-ink-soft">
          Your name
        </label>
        <Input
          id={`${id}-name`}
          value={anonymous ? "" : name}
          disabled={anonymous}
          maxLength={80}
          placeholder={anonymous ? "Posting anonymously" : "First name is fine"}
          onChange={(event) => onName(event.target.value)}
          autoComplete="name"
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(event) => onAnonymous(event.target.checked)}
          className="size-5 cursor-pointer accent-primary"
        />
        Post anonymously
      </label>
    </div>
  );
}

/** Remembers the person's name and anonymous choice on this device. */
export function useIdentity() {
  const [name, setNameState] = useState(remembered.get("ohqa-name") ?? "");
  const [anonymous, setAnonState] = useState(remembered.get("ohqa-anon") === "1");
  return {
    name,
    anonymous,
    setName: (v: string) => {
      setNameState(v);
      remembered.set("ohqa-name", v);
    },
    setAnonymous: (v: boolean) => {
      setAnonState(v);
      remembered.set("ohqa-anon", v ? "1" : "0");
    },
  };
}

export function PostForm({ startOpen }: { startOpen: boolean }) {
  const { phase } = useView();
  const store = useStore();
  const id = useId();
  const me = useIdentity();
  const [open, setOpen] = useState(startOpen);
  const [kind, setKind] = useState<Kind>("question");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <Button className="w-full sm:w-auto" onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        Ask a question or suggest a topic
      </Button>
    );
  }

  const canPost = text.trim().length > 0 && (me.anonymous || me.name.trim().length > 0) && !busy;

  return (
    <Card>
      <form
        className="space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canPost || !store.actions) return;
          setBusy(true);
          try {
            await store.actions.post({ kind, text: text.trim(), author: me.anonymous ? null : me.name.trim(), onBehalfBy: null });
            setText("");
            toast.success(me.anonymous ? "Posted anonymously" : "Posted", {
              description: phase === "live" ? "The hosts can see it now." : "Colleagues can upvote it now.",
            });
          } catch {
            toast.error("Couldn't post that. Try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="text-xl">What would you like to ask?</h2>
          <p className="-rotate-2 font-hand text-2xl leading-none text-brand-dark">nobody has to go first!</p>
        </div>
        <Segmented label="Type of post" options={KIND_OPTIONS} value={kind} onChange={setKind} />
        <div>
          <label htmlFor={`${id}-text`} className="mb-1.5 block text-sm font-medium text-ink-soft">
            {kind === "question" ? "Your question" : "A topic you'd like covered"}
          </label>
          <Textarea
            id={`${id}-text`}
            value={text}
            maxLength={1000}
            onChange={(event) => setText(event.target.value)}
            rows={3}
            placeholder={kind === "question" ? "For example: how do we decide what goes in the first release?" : "For example: mapping with remote teams"}
          />
        </div>
        <NameFields name={me.name} anonymous={me.anonymous} onName={me.setName} onAnonymous={me.setAnonymous} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" disabled={!canPost}>
            Post {kind === "question" ? "question" : "topic"}
          </Button>
          <p className="text-sm text-muted-foreground">No account needed. Anonymous posts don't store your name.</p>
        </div>
      </form>
    </Card>
  );
}
