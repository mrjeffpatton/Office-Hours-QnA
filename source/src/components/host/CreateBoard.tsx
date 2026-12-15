import { useId, useState } from "react";

import { lengthLabel, saveBoard, type BoardDetails, type Home, type ListedBoard } from "@/home";
import { createBoard } from "@/store";
import { CLIENTS, DEFAULT_DURATION } from "@/types";

import { Button } from "../button";
import { Input, Textarea } from "../fields";
import { Field, Segmented } from "../ui";

const LENGTHS = [60, 90, 120] as const;
const ABOUT = "Bring the questions you didn't get to ask in class, and the ones that came up since. You can post anonymously.";

const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const localTime = (ts: number) => {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Schedule a new Q&A, or edit one that's already scheduled. */
export function ScheduleForm({
  home,
  editing,
  onCreated,
  onSaved,
  onCancel,
}: {
  home: Home | null;
  editing?: ListedBoard;
  onCreated: (created: { id: string; key: string; slug: string; title: string }) => void;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const knownClient = !editing || !editing.client || (CLIENTS as readonly string[]).includes(editing.client);
  const [clientChoice, setClientChoice] = useState<string>(editing ? (knownClient ? editing.client || CLIENTS[0] : "other") : CLIENTS[0]);
  const [otherClient, setOtherClient] = useState(knownClient ? "" : (editing?.client ?? ""));
  const [title, setTitle] = useState(editing?.title ?? "");
  const [hosts, setHosts] = useState(editing?.hosts ?? "Jeff Patton and Janice");
  const [date, setDate] = useState(editing?.startsAt ? localDate(editing.startsAt) : "");
  const [time, setTime] = useState(editing?.startsAt ? localTime(editing.startsAt) : "");
  const startLen = editing?.durationMin ?? DEFAULT_DURATION;
  const [lengthChoice, setLengthChoice] = useState<string>((LENGTHS as readonly number[]).includes(startLen) ? String(startLen) : "other");
  const [otherLength, setOtherLength] = useState((LENGTHS as readonly number[]).includes(startLen) ? "" : String(startLen));
  const [zoomUrl, setZoomUrl] = useState(editing?.zoomUrl ?? "");
  const [about, setAbout] = useState(editing?.about ?? ABOUT);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const client = clientChoice === "other" ? otherClient.trim() : clientChoice;
  const durationMin = lengthChoice === "other" ? Math.round(Number(otherLength)) : Number(lengthChoice);

  return (
    <form
      className="space-y-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const start = new Date(`${date}T${time}`).getTime();
        if (!title.trim()) return setError("Give the session a title.");
        if (Number.isNaN(start)) return setError("Pick a date and start time.");
        if (!(durationMin >= 15 && durationMin <= 480)) return setError("Set a length between 15 and 480 minutes.");
        if (zoomUrl && !/^https:\/\//i.test(zoomUrl.trim())) return setError("The Zoom link should start with https://");
        setError("");
        setBusy(true);
        const details: BoardDetails = {
          title: title.trim(),
          client,
          hosts: hosts.trim() || "Your hosts",
          about: about.trim(),
          zoomUrl: zoomUrl.trim(),
          startsAt: start,
          durationMin,
        };
        try {
          if (editing) {
            await saveBoard(editing.id, details);
            onSaved();
          } else {
            const created = await createBoard(home ? { ...details, homeId: home.id } : details);
            onCreated({ ...created, title: details.title });
          }
        } catch (e) {
          setError(`Couldn't save: ${(e as Error).message}`);
          setBusy(false);
        }
      }}
    >
      <div>
        <p className="mb-1.5 block text-sm font-semibold text-foreground">Client</p>
        <Segmented
          label="Client"
          options={[...CLIENTS.map((c) => ({ value: c as string, label: c as string })), { value: "other", label: "Other" }]}
          value={clientChoice}
          onChange={setClientChoice}
        />
        {clientChoice === "other" && (
          <Input aria-label="Client name" className="mt-2" maxLength={100} placeholder="Client name" value={otherClient} onChange={(e) => setOtherClient(e.target.value)} />
        )}
      </div>
      <Field id={`${id}-title`} label="Title" hint="Attendees see this first.">
        <Input id={`${id}-title`} maxLength={200} placeholder={`${client || "Client"} office hours: story mapping follow-up`} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id={`${id}-date`} label="Date">
          <Input id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field id={`${id}-time`} label="Start time" hint="In your time zone. Attendees see theirs.">
          <Input id={`${id}-time`} type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <div>
        <p className="mb-1.5 block text-sm font-semibold text-foreground">Length</p>
        <Segmented
          label="Length"
          options={[...LENGTHS.map((m) => ({ value: String(m), label: m === DEFAULT_DURATION ? `${lengthLabel(m)} (usual)` : lengthLabel(m) })), { value: "other", label: "Other" }]}
          value={lengthChoice}
          onChange={setLengthChoice}
        />
        {lengthChoice === "other" && (
          <div className="mt-2 flex items-center gap-2">
            <Input aria-label="Length in minutes" type="number" min={15} max={480} step={5} className="w-28" value={otherLength} onChange={(e) => setOtherLength(e.target.value)} />
            <span className="text-sm text-muted-foreground">minutes</span>
          </div>
        )}
      </div>
      <Field id={`${id}-zoom`} label="Zoom link">
        <Input id={`${id}-zoom`} type="url" maxLength={500} value={zoomUrl} placeholder="https://zoom.us/j/..." onChange={(e) => setZoomUrl(e.target.value)} />
      </Field>
      <Field id={`${id}-hosts`} label="Hosts">
        <Input id={`${id}-hosts`} maxLength={100} value={hosts} onChange={(e) => setHosts(e.target.value)} />
      </Field>
      <Field id={`${id}-about`} label="About this session" hint="A few plain sentences: who it's for and what to bring.">
        <Textarea id={`${id}-about`} rows={4} maxLength={2000} value={about} onChange={(e) => setAbout(e.target.value)} />
      </Field>
      {error && <p className="text-sm font-medium text-destructive">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : editing ? "Save changes" : "Schedule it"}
        </Button>
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
