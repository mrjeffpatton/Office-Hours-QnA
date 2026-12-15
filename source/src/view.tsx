import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { effectivePhase } from "./logic";

import { useStore } from "./store";
import type { Phase, Screen } from "./types";

interface ViewState {
  screen: Screen;
  /** Hosts can look at the board the way attendees see it. */
  asAttendee: boolean;
}

const Ctx = createContext<{ state: ViewState; set: (patch: Partial<ViewState>) => void } | null>(null);

export function ViewProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ViewState>({ screen: "board", asAttendee: false });
  // Re-check the phase every half minute, so a board left in Live turns to After on its own.
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <Ctx.Provider
      value={{
        state,
        set: (patch) => {
          setState((s) => ({ ...s, ...patch }));
          if (patch.screen) window.scrollTo({ top: 0 });
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useView() {
  const ctx = useContext(Ctx);
  const store = useStore();
  if (!ctx) throw new Error("useView outside ViewProvider");
  const isHost = store.isHost && !ctx.state.asAttendee;
  const phase: Phase = store.board ? effectivePhase(store.board, Date.now()) : "before";
  const screen: Screen = store.isHost ? ctx.state.screen : "board";
  return {
    isHost,
    realHost: store.isHost,
    asAttendee: ctx.state.asAttendee,
    phase,
    screen,
    go: (screen: Screen) => ctx.set({ screen }),
    setAsAttendee: (asAttendee: boolean) => ctx.set({ asAttendee, screen: "board" }),
  };
}
