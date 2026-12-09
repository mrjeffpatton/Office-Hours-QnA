import { CalendarPlus, Video } from "lucide-react";
import { useEffect, useState } from "react";

import { useStore } from "@/store";
import { useView } from "@/view";

import { Button } from "./button";
import { Eyebrow, formatWhen, safeHttps } from "./ui";
import { lengthLabel } from "@/home";

const endTime = (start: number, min: number) =>
  new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(start + min * 60000);

const HOUR = 60 * 60 * 1000;

function calendarLinks(title: string, about: string, zoomUrl: string, start: number, minutes: number) {
  const end = start + minutes * 60000;
  const compact = (ts: number) => new Date(ts).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const details = `${about}\n\nJoin on Zoom: ${zoomUrl}\nQuestions board: ${location.href.split("#")[0]}`;
  const google = new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${compact(start)}/${compact(end)}`, details, location: zoomUrl });
  const outlook = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    startdt: new Date(start).toISOString(),
    enddt: new Date(end).toISOString(),
    body: details,
    location: zoomUrl,
  });
  return {
    google: `https://calendar.google.com/calendar/render?${google.toString()}`,
    outlook: `https://outlook.office.com/calendar/0/deeplink/compose?${outlook.toString()}`,
  };
}

function Countdown({ target }: { target: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, target - now);
  if (left === 0) return <p className="text-base font-semibold text-brand-dark">Starting any minute now.</p>;
  const parts = [
    { value: Math.floor(left / (24 * HOUR)), unit: "days" },
    { value: Math.floor(left / HOUR) % 24, unit: "hours" },
    { value: Math.floor(left / 60000) % 60, unit: "min" },
    { value: Math.floor(left / 1000) % 60, unit: "sec" },
  ];
  return (
    <div role="timer" aria-label="Time until the session starts" className="flex gap-2">
      {parts.map((part) => (
        <div key={part.unit} className="min-w-16 rounded-xl border border-border bg-card px-3 py-2 text-center">
          <div className="font-display text-2xl font-extrabold tabular-nums leading-none">{part.value}</div>
          <div className="mt-1 text-xs font-medium text-muted-foreground">{part.unit}</div>
        </div>
      ))}
    </div>
  );
}

function sinceStart(start: number) {
  const mins = Math.round((Date.now() - start) / 60000);
  if (mins <= 1) return "Just started";
  if (mins < 120) return `Started ${mins} minutes ago`;
  return "In progress";
}

export function SessionHeader() {
  const { phase } = useView();
  const { board, log } = useStore();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);
  if (!board) return null;
  const zoom = safeHttps(board.zoomUrl);
  const links = board.startsAt ? calendarLinks(board.title, board.about, board.zoomUrl, board.startsAt, board.durationMin) : null;

  return (
    <header className="space-y-5">
      <div className="space-y-3">
        <Eyebrow>{board.client ? `${board.client} · ` : ""}Private office hours</Eyebrow>
        <h1 className="text-balance text-3xl leading-tight sm:text-4xl">{board.title}</h1>
        <p className="text-base text-ink-soft">
          With <strong className="font-semibold text-foreground">{board.hosts}</strong> · on Zoom
        </p>
      </div>

      {phase === "before" && (
        <div className="space-y-4">
          {board.startsAt > 0 && (
            <div className="space-y-3">
              <p className="text-base font-medium text-foreground">
                {formatWhen(board.startsAt)} <span className="font-normal text-muted-foreground">(your time)</span>
              </p>
              <p className="text-sm text-ink-soft">
                Runs {lengthLabel(board.durationMin)}, until {endTime(board.startsAt, board.durationMin)}
              </p>
              <Countdown target={board.startsAt} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {links && (
              <>
                <a href={links.google} target="_blank" rel="noreferrer" onClick={() => log("add_calendar")}>
                  <Button variant="outline" tabIndex={-1}>
                    <CalendarPlus aria-hidden />
                    Add to Google Calendar
                  </Button>
                </a>
                <a href={links.outlook} target="_blank" rel="noreferrer" onClick={() => log("add_calendar")}>
                  <Button variant="outline" tabIndex={-1}>
                    <CalendarPlus aria-hidden />
                    Add to Outlook
                  </Button>
                </a>
              </>
            )}
          </div>
          {board.about && <p className="max-w-prose whitespace-pre-wrap text-base leading-relaxed text-ink-soft">{board.about}</p>}
        </div>
      )}

      {phase === "live" && (
        <section
          aria-label="The session is live"
          className="rounded-2xl bg-night p-5 text-night-foreground sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6"
        >
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-brand-bright">
              <span className="size-2.5 animate-pulse-dot rounded-full bg-brand-bright" aria-hidden />
              We're live
            </p>
            <p className="mt-1.5 font-display text-2xl font-extrabold">{sinceStart(board.startsAt)}</p>
            <p className="mt-1 text-sm text-night-muted">Until {endTime(board.startsAt, board.durationMin)}. Camera and mic are optional. Keep posting and upvoting here while we talk.</p>
          </div>
          {zoom && (
            <a href={zoom} target="_blank" rel="noreferrer" onClick={() => log("join_zoom")} className="mt-4 block sm:mt-0">
              <Button size="lg" className="w-full sm:w-auto" tabIndex={-1}>
                <Video aria-hidden />
                Join on Zoom
              </Button>
            </a>
          )}
        </section>
      )}
    </header>
  );
}
