import { Eye, Lock } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { useStore } from "@/store";
import type { Phase, Screen } from "@/types";
import { useView } from "@/view";

import { copyText } from "./ui";

const TABS: { screen: Screen; label: string }[] = [
  { screen: "board", label: "Board" },
  { screen: "seed", label: "Seed questions" },
  { screen: "present", label: "Presenter view" },
  { screen: "wrapup", label: "Wrap up" },
  { screen: "insights", label: "Insights" },
];

const PHASES: { phase: Phase; label: string; hint: string }[] = [
  { phase: "before", label: "Before", hint: "Collecting questions" },
  { phase: "live", label: "Live", hint: "Session in progress" },
  { phase: "after", label: "After", hint: "Results page" },
];

const tab = (active: boolean) =>
  cn(
    "min-h-11 shrink-0 cursor-pointer rounded-lg px-3.5 text-sm font-semibold transition-colors focus-visible:outline-brand-bright",
    active ? "bg-night-foreground text-night" : "text-night-muted hover:text-night-foreground",
  );

export function HostBar() {
  const { screen, go, phase, asAttendee, setAsAttendee } = useView();
  const store = useStore();

  if (asAttendee) {
    return (
      <div className="bg-night text-night-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2">
          <p className="flex items-center gap-2 text-sm text-night-muted">
            <Eye className="size-4" aria-hidden />
            You're seeing the board as attendees do.
          </p>
          <button type="button" className={tab(false)} onClick={() => setAsAttendee(false)}>
            Back to host view
          </button>
        </div>
      </div>
    );
  }

  return (
    <nav aria-label="Host tools" className="bg-night text-night-foreground">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5">
        <p className="hidden shrink-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-brand-bright lg:flex">
          <Lock className="size-3.5" aria-hidden />
          Host
        </p>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button key={t.screen} type="button" aria-current={t.screen === screen ? "page" : undefined} className={tab(t.screen === screen)} onClick={() => go(t.screen)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <a href={location.origin + location.pathname} className={cn(tab(false), "inline-flex items-center")}>
            All Q&amp;As
          </a>
          <button type="button" className={tab(false)} onClick={() => setAsAttendee(true)}>
            View as attendee
          </button>
          {store.hostLink && (
            <button type="button" className={tab(false)} onClick={() => copyText(store.hostLink, "Host link copied. Share it only with your co-host.")}>
              Copy host link
            </button>
          )}
        </div>
      </div>
      <div className="border-t border-night-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-night-muted">Session</span>
          <div role="group" aria-label="Session phase" className="inline-flex rounded-lg border border-night-line p-0.5">
            {PHASES.map((p) => (
              <button
                key={p.phase}
                type="button"
                aria-pressed={p.phase === phase}
                title={p.hint}
                onClick={async () => {
                  if (p.phase === phase || !store.actions) return;
                  await store.actions.setPhase(p.phase);
                  toast.success(p.phase === "live" ? "You're live. Everyone sees the live view." : p.phase === "after" ? "Session ended. Attendees now see the results page." : "Back to collecting questions.");
                }}
                className={cn(
                  "min-h-9 cursor-pointer rounded-md px-3 text-sm font-semibold",
                  p.phase === phase ? (p.phase === "live" ? "bg-brand-bright text-night" : "bg-night-foreground text-night") : "text-night-muted hover:text-night-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-night-muted">Attendees see whichever you pick.</span>
        </div>
      </div>
    </nav>
  );
}
