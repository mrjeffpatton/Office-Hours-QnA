import { useId, useState } from "react";
import { toast } from "sonner";

import { parseSeedLines } from "@/logic";
import { useStore } from "@/store";
import type { Kind } from "@/types";
import { useView } from "@/view";

import { Button } from "../button";
import { Input, Textarea } from "../fields";
import { Card, Eyebrow, Segmented } from "../ui";

interface Attribution {
  kind: Kind;
  anonymous: boolean;
  name: string;
}

const DEFAULT: Attribution = { kind: "question", anonymous: true, name: "" };
const WHO_OPTIONS = [
  { value: "anonymous", label: "Anonymous" },
  { value: "named", label: "Named" },
] as const;
const KIND_OPTIONS = [
  { value: "question", label: "Question" },
  { value: "topic", label: "Topic" },
] as const;

export function SeedQuestions() {
  const store = useStore();
  const { go } = useView();
  const id = useId();
  const [text, setText] = useState("");
  const [poster, setPoster] = useState(store.board?.hosts.split(/ and |,/)[0]?.trim() || "the hosts");
  const [attributions, setAttributions] = useState<Record<number, Attribution>>({});
  const [busy, setBusy] = useState(false);

  const lines = parseSeedLines(text);
  const rows = lines.map((line, index) => ({ line, index, ...(attributions[index] ?? DEFAULT) }));
  const update = (index: number, patch: Partial<Attribution>) =>
    setAttributions((prev) => ({ ...prev, [index]: { ...(prev[index] ?? DEFAULT), ...patch } }));
  const missingName = rows.some((row) => !row.anonymous && row.name.trim().length === 0);

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <header className="space-y-2">
        <Eyebrow>Host · Seed questions</Eyebrow>
        <h1 className="text-3xl leading-tight sm:text-4xl">Add the questions you were emailed</h1>
        <p className="text-base text-ink-soft">Paste them in, one per line. Each is posted on that person's behalf, with their name or anonymously.</p>
      </header>

      <Card className="space-y-3">
        <label htmlFor={`${id}-paste`} className="text-sm font-semibold text-foreground">
          Questions, one per line
        </label>
        <Textarea
          id={`${id}-paste`}
          rows={6}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={"How do we handle stories that cut across teams?\nIs it OK to have two maps for one product?"}
        />
        <div className="max-w-xs">
          <label htmlFor={`${id}-poster`} className="mb-1.5 block text-sm font-medium text-ink-soft">
            Posted by
          </label>
          <Input id={`${id}-poster`} value={poster} maxLength={60} onChange={(e) => setPoster(e.target.value)} />
        </div>
      </Card>

      {rows.length > 0 && (
        <section aria-labelledby={`${id}-who`} className="space-y-3">
          <h2 id={`${id}-who`} className="text-2xl">
            Who asked?
          </h2>
          <ul className="space-y-3">
            {rows.map((row) => (
              <li key={row.index} className="rounded-2xl border border-border bg-card p-4 shadow-card sm:p-5">
                <p className="break-words text-[1.05rem] font-medium leading-snug">{row.line}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Segmented label="Type" options={KIND_OPTIONS} value={row.kind} onChange={(kind) => update(row.index, { kind })} />
                  <Segmented
                    label="Attribution"
                    options={WHO_OPTIONS}
                    value={row.anonymous ? "anonymous" : "named"}
                    onChange={(value) => update(row.index, { anonymous: value === "anonymous" })}
                  />
                  {!row.anonymous && (
                    <Input
                      aria-label={`Name of the person who asked question ${row.index + 1}`}
                      placeholder="Their name"
                      maxLength={80}
                      value={row.name}
                      onChange={(event) => update(row.index, { name: event.target.value })}
                      className="w-full sm:w-52"
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2">
            <Button
              disabled={missingName || busy}
              onClick={async () => {
                if (!store.actions) return;
                setBusy(true);
                try {
                  await store.actions.seed(
                    rows.map((row) => ({
                      kind: row.kind,
                      text: row.line.slice(0, 1000),
                      author: row.anonymous ? null : row.name.trim(),
                      onBehalfBy: poster.trim() || null,
                    })),
                  );
                  toast.success(`${rows.length} ${rows.length === 1 ? "question" : "questions"} added to the board`);
                  setText("");
                  setAttributions({});
                  go("board");
                } catch {
                  toast.error("Couldn't add them all. Check the board and try again.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Add {rows.length} to the board
            </Button>
            <p className="text-sm text-muted-foreground">
              {missingName ? "Add a name, or switch that one to Anonymous." : `Attendees see “sent by email, posted by ${poster || "…"}” next to each.`}
            </p>
          </div>
        </section>
      )}
    </main>
  );
}
