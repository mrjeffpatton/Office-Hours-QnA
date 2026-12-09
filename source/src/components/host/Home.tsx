import { CalendarClock, ExternalLink, Link2, Pencil, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
  addToHome,
  boardsHostedHere,
  createHome,
  findHome,
  homeLink,
  lengthLabel,
  parseHostLink,
  peekBoard,
  timeRange,
  watchBoards,
  type Home as HomeT,
  type ListedBoard,
} from "@/home";
import { attendeeLink, hostLink, remembered } from "@/store";
import { CLIENTS } from "@/types";

import { Button } from "../button";
import { Input } from "../fields";
import { Card, CopyButton, Eyebrow, Segmented, Tag, formatDay } from "../ui";
import { ScheduleForm } from "./CreateBoard";

type Mode = { kind: "list" } | { kind: "new" } | { kind: "edit"; board: ListedBoard } | { kind: "created"; id: string; key: string; title: string };

function Page({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-3xl px-4 py-10">{children}</main>;
}

export function HomePage() {
  const [home, setHome] = useState<HomeT | null | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    findHome()
      .then(setHome)
      .catch((e: Error) => {
        setError(e.message);
        setHome(null);
      });
  }, []);

  if (home === undefined) return <Page><p className="text-ink-soft">Loading…</p></Page>;
  if (!home) return <SetUpHome error={error} onReady={setHome} />;
  return <ScheduledList home={home} />;
}

function SetUpHome({ error, onReady }: { error: string; onReady: (h: HomeT) => void }) {
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [solo, setSolo] = useState<null | "form" | { id: string; key: string; title: string }>(null);
  // Until the database allows the shared list, hosts can still schedule a single Q&A the old way.
  if (solo === "form")
    return (
      <Page>
        <header className="mb-6 space-y-2">
          <Eyebrow>Hosts · Schedule a Q&amp;A</Eyebrow>
          <h1 className="text-3xl leading-tight sm:text-4xl">Schedule an office hours Q&amp;A</h1>
        </header>
        <Card>
          <ScheduleForm home={null} onCreated={(c) => (location.href = hostLink(c.id, c.key))} onSaved={() => setSolo(null)} onCancel={() => setSolo(null)} />
        </Card>
      </Page>
    );
  return (
    <Page>
      <header className="mb-6 space-y-2">
        <Eyebrow>Hosts · Get started</Eyebrow>
        <h1 className="text-3xl leading-tight sm:text-4xl">One list for all your office hours</h1>
        <p className="text-base text-ink-soft">
          See every scheduled Q&amp;A across your clients, schedule new ones and edit them. You'll get a private host home link to share with your co-host, so you both see the
          same list on any device.
        </p>
      </header>
      <Card className="space-y-4">
        {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              onReady(await createHome("Jeff Patton & Associates office hours"));
            } catch (e) {
              const denied = /permission/i.test((e as Error).message);
              if (denied) setBlocked(true);
              else toast.error(`Couldn't set it up: ${(e as Error).message}`);
              setBusy(false);
            }
          }}
        >
          {busy ? "Setting up…" : "Set up our list"}
        </Button>
        <p className="text-sm text-muted-foreground">Already have one? Open your host home link on this device instead.</p>
        {blocked && (
          <div className="space-y-2 rounded-lg bg-sense p-3">
            <p className="text-sm">The shared list isn't switched on in the database yet. You can still schedule a single Q&amp;A now.</p>
            <Button variant="outline" size="sm" onClick={() => setSolo("form")}>
              Schedule one without the list
            </Button>
          </div>
        )}
      </Card>
    </Page>
  );
}

const isOver = (b: ListedBoard) => b.phase === "after" || (b.startsAt > 0 && b.startsAt + b.durationMin * 60000 < Date.now() && b.phase !== "live");

function openLink(id: string) {
  const key = remembered.get(`ohqa-host-${id}`);
  return key ? hostLink(id, key) : `${attendeeLink(id)}`;
}

function ScheduledList({ home }: { home: HomeT }) {
  const [boards, setBoards] = useState<ListedBoard[] | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: "list" });
  const [client, setClient] = useState("all");
  const [showPast, setShowPast] = useState(false);

  useEffect(() => watchBoards(home, setBoards, (e) => toast.error(`Couldn't load the list: ${e.message}`)), [home]);

  const clients = useMemo(() => {
    const extra = (boards ?? []).map((b) => b.client).filter((c) => c && !(CLIENTS as readonly string[]).includes(c));
    return [...CLIENTS, ...new Set(extra)];
  }, [boards]);
  const shown = (boards ?? []).filter((b) => client === "all" || b.client === client);
  const upcoming = shown.filter((b) => !isOver(b)).sort((a, b) => a.startsAt - b.startsAt);
  const past = shown.filter(isOver).sort((a, b) => b.startsAt - a.startsAt);

  if (mode.kind === "new" || mode.kind === "edit") {
    return (
      <Page>
        <header className="mb-6 space-y-2">
          <Eyebrow>Hosts · {mode.kind === "new" ? "Schedule a Q&A" : "Edit a Q&A"}</Eyebrow>
          <h1 className="text-3xl leading-tight sm:text-4xl">{mode.kind === "new" ? "Schedule an office hours Q&A" : mode.board.title}</h1>
          {mode.kind === "edit" && <p className="text-base text-ink-soft">Changes show up right away for everyone who has the link.</p>}
        </header>
        <Card>
          <ScheduleForm
            home={home}
            editing={mode.kind === "edit" ? mode.board : undefined}
            onCreated={(c) => {
              remembered.set(`ohqa-host-${c.id}`, c.key);
              setMode({ kind: "created", ...c });
            }}
            onSaved={() => {
              toast.success("Saved.");
              setMode({ kind: "list" });
            }}
            onCancel={() => setMode({ kind: "list" })}
          />
        </Card>
      </Page>
    );
  }

  if (mode.kind === "created") {
    return (
      <Page>
        <header className="mb-6 space-y-2">
          <Eyebrow>Hosts · Scheduled</Eyebrow>
          <h1 className="text-3xl leading-tight sm:text-4xl">{mode.title}</h1>
          <p className="text-base text-ink-soft">It's on your list. Here are its two links.</p>
        </header>
        <Card className="space-y-5">
          <LinkRow label="Attendee link" hint="Put this in the Zoom invite and send it to the client's organizer." link={attendeeLink(mode.id)} />
          <LinkRow label="Host link (private)" hint="Only for you and your co-host." link={hostLink(mode.id, mode.key)} />
          <div className="flex flex-wrap gap-2">
            <a href={hostLink(mode.id, mode.key)}>
              <Button tabIndex={-1}>Open the board to seed it</Button>
            </a>
            <Button variant="outline" onClick={() => setMode({ kind: "list" })}>
              Back to the list
            </Button>
          </div>
        </Card>
      </Page>
    );
  }

  return (
    <Page>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Eyebrow>Hosts · Scheduled Q&amp;As</Eyebrow>
          <h1 className="text-3xl leading-tight sm:text-4xl">Our office hours</h1>
        </div>
        <Button onClick={() => setMode({ kind: "new" })}>
          <Plus aria-hidden />
          Schedule a Q&amp;A
        </Button>
      </header>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Client"
          options={[{ value: "all", label: "All clients" }, ...clients.map((c) => ({ value: c, label: c }))]}
          value={client}
          onChange={setClient}
        />
        <CopyButton size="sm" text={homeLink(home)} label="Copy host home link" copiedMessage="Host home link copied. Share it only with your co-host." />
      </div>

      {boards === null ? (
        <p className="text-ink-soft">Loading…</p>
      ) : upcoming.length === 0 ? (
        <Card className="text-center">
          <CalendarClock className="mx-auto size-8 text-brand-dark" aria-hidden />
          <p className="mt-2 text-base text-ink-soft">Nothing scheduled{client !== "all" ? ` for ${client}` : ""} yet.</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {upcoming.map((b) => (
            <BoardRow key={b.id} b={b} onEdit={() => setMode({ kind: "edit", board: b })} />
          ))}
        </ul>
      )}

      {past.length > 0 && (
        <section className="mt-8">
          <button type="button" className="min-h-11 cursor-pointer text-sm font-semibold text-brand-dark hover:underline" onClick={() => setShowPast((s) => !s)}>
            {showPast ? "Hide" : "Show"} past Q&amp;As ({past.length})
          </button>
          {showPast && (
            <ul className="mt-2 space-y-3">
              {past.map((b) => (
                <BoardRow key={b.id} b={b} onEdit={() => setMode({ kind: "edit", board: b })} />
              ))}
            </ul>
          )}
        </section>
      )}

      <AddExisting home={home} listed={new Set((boards ?? []).map((b) => b.id))} />
    </Page>
  );
}

function LinkRow({ label, hint, link }: { label: string; hint: string; link: string }) {
  return (
    <div>
      <p className="text-sm font-semibold text-foreground">{label}</p>
      <p className="text-sm text-muted-foreground">{hint}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-muted px-3 py-2 text-sm">{link}</code>
        <CopyButton size="sm" text={link} />
      </div>
    </div>
  );
}

function BoardRow({ b, onEdit }: { b: ListedBoard; onEdit: () => void }) {
  return (
    <li>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {b.client && <Tag tone="focus">{b.client}</Tag>}
              {b.phase === "live" && <Tag tone="discover">Live now</Tag>}
              {isOver(b) && <Tag>Ended</Tag>}
            </div>
            <h2 className="text-xl leading-snug">{b.title}</h2>
            {b.startsAt > 0 && (
              <p className="text-sm text-ink-soft">
                {formatDay(b.startsAt)} · {timeRange(b.startsAt, b.durationMin)} · <strong className="font-semibold">{lengthLabel(b.durationMin)}</strong>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={openLink(b.id)}>
              <Button size="sm" tabIndex={-1}>
                <ExternalLink aria-hidden />
                Open
              </Button>
            </a>
            <Button size="sm" variant="outline" onClick={onEdit}>
              <Pencil aria-hidden />
              Edit
            </Button>
            <CopyButton size="sm" text={attendeeLink(b.id)} label="Attendee link" copiedMessage="Attendee link copied." />
          </div>
        </div>
      </Card>
    </li>
  );
}

/** Q&As set up before the list existed: ones this browser hosts, or any host link pasted in. */
function AddExisting({ home, listed }: { home: HomeT; listed: Set<string> }) {
  const [local, setLocal] = useState<{ id: string; key: string; title: string }[]>([]);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const here = boardsHostedHere().filter((b) => !listed.has(b.id));
    Promise.all(here.map(async (b) => ({ ...b, board: await peekBoard(b.id).catch(() => null) }))).then((rows) =>
      setLocal(rows.filter((r) => r.board && r.board.homeId !== home.id).map((r) => ({ id: r.id, key: r.key, title: r.board!.title }))),
    );
  }, [listed.size, home.id]);

  const add = async (id: string, key: string) => {
    setBusy(true);
    try {
      await addToHome(home, id, key);
      toast.success("Added to the list.");
      setLocal((l) => l.filter((x) => x.id !== id));
      setPaste("");
    } catch (e) {
      toast.error(`Couldn't add it: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-10 space-y-3 border-t border-border pt-6">
      <h2 className="text-lg">Set one up before this list existed?</h2>
      {local.length > 0 && (
        <ul className="space-y-2">
          {local.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
              <span className="text-sm">{b.title}</span>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => add(b.id, b.key)}>
                <Plus aria-hidden />
                Add to the list
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = parseHostLink(paste);
          if (!parsed) return toast.error("That doesn't look like a host link. It has #host= at the end.");
          void add(parsed.id, parsed.key);
        }}
      >
        <Input aria-label="Host link" className="min-w-0 flex-1" placeholder="Paste its host link" value={paste} onChange={(e) => setPaste(e.target.value)} />
        <Button type="submit" variant="outline" disabled={busy || !paste.trim()}>
          <Link2 aria-hidden />
          Add
        </Button>
      </form>
    </section>
  );
}
