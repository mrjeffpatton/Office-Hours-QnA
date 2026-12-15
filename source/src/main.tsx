import "./styles.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";

import { BoardView } from "./components/BoardView";
import { HomePage } from "./components/host/Home";
import { Insights } from "./components/host/Insights";
import { PresenterView } from "./components/host/PresenterView";
import { SeedQuestions } from "./components/host/SeedQuestions";
import { WrapUp } from "./components/host/WrapUp";
import { HostBar } from "./components/HostBar";
import { ResultsView } from "./components/ResultsView";
import { boardId, linkName, OfficeHoursProvider, resolveBoardId, useStore } from "./store";
import { useView, ViewProvider } from "./view";

const LOGO = "https://jpattonassociates.com/wp-content/uploads/2021/06/cropped-cropped-JPA-Logo.png";

function Header() {
  return (
    <div className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <a href="https://jpattonassociates.com" target="_blank" rel="noreferrer" className="shrink-0 rounded-sm">
          <img src={LOGO} alt="Jeff Patton & Associates" width={150} height={44} className="h-10 w-auto sm:h-12" />
        </a>
        <p className="eyebrow text-right">Office Hours Q&amp;A</p>
      </div>
    </div>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-3 text-base text-ink-soft">{body}</p>
    </main>
  );
}

function Screen() {
  const store = useStore();
  const { screen, phase, realHost } = useView();
  if (store.authError) return <Message title="Can't connect" body="Check your internet connection and reload the page." />;
  if (store.missing) return <Message title="Board not found" body="Check the link, or ask your host for a new one." />;
  if (!store.board || !store.hostChecked) return <Message title="Loading the board…" body="" />;
  if (realHost) {
    if (screen === "seed") return <SeedQuestions />;
    if (screen === "present") return <PresenterView />;
    if (screen === "wrapup") return <WrapUp />;
    if (screen === "insights") return <Insights />;
  }
  return phase === "after" ? <ResultsView /> : <BoardView />;
}

function App() {
  const store = useStore();
  const { screen, realHost } = useView();
  return (
    <div className="min-h-screen bg-background">
      {realHost && <HostBar />}
      {screen !== "present" && <Header />}
      {store.ready ? <Screen /> : <Message title="Loading…" body="" />}
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);
void resolveBoardId().then(() =>
  root.render(
  <StrictMode>
    {boardId ? (
      <OfficeHoursProvider>
        <ViewProvider>
          <App />
        </ViewProvider>
      </OfficeHoursProvider>
    ) : linkName ? (
      <div className="min-h-screen bg-background">
        <Header />
        <Message title="Board not found" body="Check the link, or ask your host for a new one." />
      </div>
    ) : (
      <div className="min-h-screen bg-background">
        <Header />
        <HomePage />
      </div>
    )}
    <Toaster position="bottom-center" richColors />
  </StrictMode>,
  ),
);
