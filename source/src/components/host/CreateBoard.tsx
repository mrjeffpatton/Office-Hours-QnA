import { useId, useState } from "react";

import { createBoard, hostLink } from "@/store";

import { Button } from "../button";
import { Input, Textarea } from "../fields";
import { Card, Eyebrow, Field } from "../ui";

export function CreateBoard() {
  const id = useId();
  const [title, setTitle] = useState("");
  const [client, setClient] = useState("");
  const [hosts, setHosts] = useState("Jeff Patton and Janice");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [zoomUrl, setZoomUrl] = useState("");
  const [about, setAbout] = useState("Bring the questions you didn't get to ask in class, and the ones that came up since. You can post anonymously.");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <header className="mb-6 space-y-2">
        <Eyebrow>Host · New board</Eyebrow>
        <h1 className="text-3xl leading-tight sm:text-4xl">Set up an office hours board</h1>
        <p className="text-base text-ink-soft">One board per session. You'll get a link for attendees and a private host link for you and your co-host.</p>
      </header>
      <Card>
        <form
          className="space-y-5"
          onSubmit={async (event) => {
            event.preventDefault();
            const start = new Date(`${date}T${time}`).getTime();
            if (!title.trim()) return setError("Give the session a title.");
            if (Number.isNaN(start)) return setError("Pick a date and start time.");
            if (zoomUrl && !/^https:\/\//i.test(zoomUrl.trim())) return setError("The Zoom link should start with https://");
            setError("");
            setBusy(true);
            try {
              const { id: boardId, key } = await createBoard({
                title: title.trim(),
                client: client.trim(),
                hosts: hosts.trim() || "Your hosts",
                about: about.trim(),
                zoomUrl: zoomUrl.trim(),
                startsAt: start,
              });
              location.href = hostLink(boardId, key);
            } catch (e) {
              setError(`Couldn't create the board: ${(e as Error).message}`);
              setBusy(false);
            }
          }}
        >
          <Field id={`${id}-title`} label="Title" hint="Attendees see this first. Naming the client helps.">
            <Input id={`${id}-title`} maxLength={200} placeholder="MedAbility office hours: story mapping follow-up" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id={`${id}-client`} label="Client">
              <Input id={`${id}-client`} maxLength={100} placeholder="MedAbility" value={client} onChange={(e) => setClient(e.target.value)} />
            </Field>
            <Field id={`${id}-hosts`} label="Hosts">
              <Input id={`${id}-hosts`} maxLength={100} value={hosts} onChange={(e) => setHosts(e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id={`${id}-date`} label="Date">
              <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field id={`${id}-time`} label="Start time" hint="In your time zone. Attendees see theirs.">
              <Input id={`${id}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>
          <Field id={`${id}-zoom`} label="Zoom link">
            <Input id={`${id}-zoom`} type="url" maxLength={500} value={zoomUrl} placeholder="https://zoom.us/j/..." onChange={(e) => setZoomUrl(e.target.value)} />
          </Field>
          <Field id={`${id}-about`} label="About this session" hint="A few plain sentences: who it's for and what to bring.">
            <Textarea id={`${id}-about`} rows={4} maxLength={2000} value={about} onChange={(e) => setAbout(e.target.value)} />
          </Field>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
          <Button type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create board"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
