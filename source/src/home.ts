import { collection, count, doc, getAggregateFromServer, getDoc, sum, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from "firebase/firestore";

import { TEAM_HOME_ID } from "./config";
import { currentUser, db, isStaff, remembered } from "./store";
import { DEFAULT_DURATION, type Board, type Phase } from "./types";

/** The hosts' shared list of Q&As. Anyone with the host home link (id + key) can see and manage every Q&A on it. */
export interface Home {
  id: string;
  key: string;
}

export interface ListedBoard {
  id: string;
  title: string;
  client: string;
  hosts: string;
  about: string;
  zoomUrl: string;
  startsAt: number;
  durationMin: number;
  phase: Phase;
  slug: string;
}

const HOME_KEY = "ohqa-home";
const base = () => location.origin + location.pathname;
export const homeLink = (h: Home) => `${base()}?home=${h.id}#key=${h.key}`;

const randomKey = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");

const me = currentUser;

function savedHome(): Home | null {
  try {
    const h = JSON.parse(remembered.get(HOME_KEY) ?? "null");
    return h && typeof h.id === "string" && typeof h.key === "string" ? h : null;
  } catch {
    return null;
  }
}

/** Finds this browser's host home: from a host home link (joining it), or from last time. */
export async function findHome(): Promise<Home | null> {
  const user = await me();
  // Hosts signed in with Google always get the team's list; no key needed.
  if (isStaff(user)) {
    if (new URLSearchParams(location.search).get("home")) history.replaceState(null, "", base());
    return { id: TEAM_HOME_ID, key: "" };
  }
  const id = new URLSearchParams(location.search).get("home");
  const key = new URLSearchParams(location.hash.slice(1)).get("key");
  if (id && key) {
    const ref = doc(db, "homes", id, "hosts", user.uid);
    if (!(await getDoc(ref)).exists()) await setDoc(ref, { key });
    const h = { id, key };
    remembered.set(HOME_KEY, JSON.stringify(h));
    history.replaceState(null, "", base());
    return h;
  }
  const h = savedHome();
  if (!h) return null;
  // Make sure this browser is still registered (it may have signed in fresh).
  const ref = doc(db, "homes", h.id, "hosts", user.uid);
  if (!(await getDoc(ref)).exists()) await setDoc(ref, { key: h.key });
  return h;
}

export async function createHome(name: string): Promise<Home> {
  const user = await me();
  const id = doc(collection(db, "homes")).id;
  const key = randomKey();
  const batch = writeBatch(db);
  batch.set(doc(db, "homes", id), { name, createdBy: user.uid, createdAt: serverTimestamp() });
  batch.set(doc(db, "homes", id, "private", "key"), { key });
  batch.set(doc(db, "homes", id, "hosts", user.uid), { key });
  await batch.commit();
  const h = { id, key };
  remembered.set(HOME_KEY, JSON.stringify(h));
  return h;
}

export function toListed(id: string, d: Record<string, unknown>): ListedBoard {
  return {
    id,
    title: String(d.title ?? ""),
    client: String(d.client ?? ""),
    hosts: String(d.hosts ?? ""),
    about: String(d.about ?? ""),
    zoomUrl: String(d.zoomUrl ?? ""),
    startsAt: Number(d.startsAt ?? 0),
    durationMin: Number(d.durationMin) > 0 ? Number(d.durationMin) : DEFAULT_DURATION,
    phase: (["before", "live", "after"].includes(String(d.phase)) ? d.phase : "before") as Phase,
    slug: String(d.slug ?? ""),
  };
}

export function watchBoards(h: Home, onChange: (boards: ListedBoard[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    query(collection(db, "boards"), where("homeId", "==", h.id)),
    (s) => onChange(s.docs.map((d) => toListed(d.id, d.data()))),
    onError,
  );
}

/** Boards this browser has a host key for (opened their host link before the list existed). */
export function boardsHostedHere(): { id: string; key: string }[] {
  const out: { id: string; key: string }[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? "";
      if (k.startsWith("ohqa-host-")) out.push({ id: k.slice("ohqa-host-".length), key: localStorage.getItem(k) ?? "" });
    }
  } catch {
    /* private mode */
  }
  return out.filter((b) => b.id && b.key);
}

export async function peekBoard(id: string): Promise<(ListedBoard & { homeId: string }) | null> {
  const s = await getDoc(doc(db, "boards", id));
  return s.exists() ? { ...toListed(id, s.data()), homeId: String(s.data().homeId ?? "") } : null;
}

/** Put a Q&A made before the list existed onto the list, using its host key. */
export async function addToHome(h: Home, boardId: string, key: string) {
  const user = await me();
  const ref = doc(db, "boards", boardId, "hosts", user.uid);
  if (!(await getDoc(ref)).exists()) await setDoc(ref, { key });
  remembered.set(`ohqa-host-${boardId}`, key);
  await updateDoc(doc(db, "boards", boardId), { homeId: h.id });
}

export function parseHostLink(text: string): { id: string; key: string } | null {
  try {
    const u = new URL(text.trim());
    const id = u.searchParams.get("b");
    const key = new URLSearchParams(u.hash.slice(1)).get("host");
    return id && key ? { id, key } : null;
  } catch {
    return null;
  }
}

export type BoardDetails = Pick<Board, "title" | "client" | "hosts" | "about" | "zoomUrl" | "startsAt" | "durationMin">;

export const saveBoard = (id: string, patch: BoardDetails) => updateDoc(doc(db, "boards", id), patch);

export function lengthLabel(min: number) {
  if (min < 120) return `${min} min`;
  if (min % 60 === 0) return `${min / 60} hours`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

export function timeRange(start: number, min: number) {
  const end = start + min * 60000;
  const t = (ts: number, zone = false) =>
    new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", ...(zone ? { timeZoneName: "short" } : {}) }).format(ts);
  return `${t(start)} – ${t(end, true)}`;
}

/** How engaged people are with a Q&A: questions and topics posted, and upvotes across them. */
export async function engagement(boardId: string): Promise<{ questions: number; votes: number }> {
  const a = await getAggregateFromServer(collection(db, "boards", boardId, "questions"), { questions: count(), votes: sum("votes") });
  return { questions: a.data().questions, votes: a.data().votes ?? 0 };
}
