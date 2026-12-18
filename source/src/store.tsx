import { initializeApp } from "firebase/app";
import { GoogleAuthProvider, getAuth, onAuthStateChanged, signInAnonymously, signInWithPopup, signOut, type User } from "firebase/auth";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { HOST_EMAILS, firebaseConfig } from "./config";
import { effectivePhase } from "./logic";
import { DEFAULT_DURATION } from "./types";
import { WORDS } from "./words";
import type { Addition, Board, Drawing, EventType, FollowUp, Kind, Phase, Question, Share, ShareKind, UsageEvent } from "./types";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
export { auth, db };

/** Jeff and Janice, signed in with Google: hosts of every Q&A. */
export const isStaff = (u: User | null | undefined) =>
  !!u && !u.isAnonymous && u.emailVerified && HOST_EMAILS.includes((u.email ?? "").toLowerCase());

/** The signed-in user, after Firebase has restored any saved sign-in; anonymous if there is none. */
export async function currentUser(): Promise<User> {
  await auth.authStateReady();
  return auth.currentUser ?? (await signInAnonymously(auth)).user;
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account", hd: "jpattonassociates.com" });
  const { user } = await signInWithPopup(auth, provider);
  return user;
}

export async function signOutHost() {
  await signOut(auth);
  await signInAnonymously(auth);
}

const params = new URLSearchParams(location.search);
/** The board this page shows: from ?b=<id>, or looked up from a readable ?q=<link name> by resolveBoardId(). */
export let boardId = params.get("b");
/** A readable link name in the address (?q=…), if any. */
export const linkName = params.get("q");
const hostKeyFromLink = new URLSearchParams(location.hash.slice(1)).get("host");

const baseUrl = () => location.origin + location.pathname;
export const attendeeLink = (id: string, slug?: string) => (slug ? `${baseUrl()}?q=${slug}` : `${baseUrl()}?b=${id}`);
export const hostLink = (id: string, key: string, slug?: string) => `${attendeeLink(id, slug)}#host=${key}`;

/** Look up the board behind a readable link. Links can be opened one at a time but never listed. */
export async function resolveBoardId(): Promise<void> {
  if (boardId || !linkName) return;
  try {
    const s = await getDoc(doc(db, "links", linkName.toLowerCase()));
    if (s.exists()) boardId = String(s.data().boardId ?? "") || null;
  } catch {
    /* not found */
  }
}

/** A readable, hard-to-guess link name: client, date, and three random words, like erie-dec15-amber-otter-lake. */
export function makeSlug(client: string, startsAt: number): string {
  const who = client.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 16) || "qa";
  const when = startsAt
    ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(startsAt).toLowerCase().replace(/[^a-z0-9]/g, "")
    : "";
  const pick = () => WORDS[crypto.getRandomValues(new Uint32Array(1))[0] % WORDS.length];
  return [who, when, pick(), pick(), pick()].filter(Boolean).join("-");
}

/** Give a board its readable link, if it doesn't have one yet. Only hosts can. */
export async function ensureSlug(id: string, client: string, startsAt: number): Promise<string> {
  const current = String((await getDoc(doc(db, "boards", id))).data()?.slug ?? "");
  if (current) return current;
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = makeSlug(client, startsAt);
    try {
      await setDoc(doc(db, "links", slug), { boardId: id, createdAt: serverTimestamp() });
      await updateDoc(doc(db, "boards", id), { slug });
      return slug;
    } catch {
      /* taken or not allowed; try another */
    }
  }
  return "";
}

const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};
export const remembered = store;

const ms = (t: unknown): number =>
  t && typeof (t as Timestamp).toMillis === "function" ? (t as Timestamp).toMillis() : typeof t === "number" ? t : Date.now();

const randomKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");

const JUST_ANSWERED_MS = 6000;
const FRESH_MS = 9000;

export interface NewQuestion {
  kind: Kind;
  text: string;
  author: string | null;
  onBehalfBy: string | null;
}

function toBoard(d: Record<string, unknown>): Board {
  return {
    title: String(d.title ?? ""),
    client: String(d.client ?? ""),
    hosts: String(d.hosts ?? "Jeff Patton and Janice"),
    about: String(d.about ?? ""),
    zoomUrl: String(d.zoomUrl ?? ""),
    startsAt: Number(d.startsAt ?? 0),
    phase: (["before", "live", "after"].includes(String(d.phase)) ? d.phase : "before") as Phase,
    nowId: (d.nowId as string) ?? null,
    recordingUrl: String(d.recordingUrl ?? ""),
    createdBy: String(d.createdBy ?? ""),
    durationMin: Number(d.durationMin) > 0 ? Number(d.durationMin) : DEFAULT_DURATION,
    homeId: String(d.homeId ?? ""),
    liveAt: Number(d.liveAt) > 0 ? Number(d.liveAt) : 0,
    phaseAt: Number(d.phaseAt) > 0 ? Number(d.phaseAt) : 0,
    slug: String(d.slug ?? ""),
  };
}

export interface NewShare {
  kind: ShareKind;
  text: string;
  url: string;
  dataUrl: string;
  author: string | null;
}

function useOfficeHours() {
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [board, setBoard] = useState<Board | null>(null);
  const [missing, setMissing] = useState(false);
  const [rawQuestions, setRawQuestions] = useState<Omit<Question, "additions">[]>([]);
  const [additions, setAdditions] = useState<Addition[]>([]);
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [shares, setShares] = useState<Share[]>([]);
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [events, setEvents] = useState<UsageEvent[]>([]);
  const [isHost, setIsHost] = useState(false);
  const [hostChecked, setHostChecked] = useState(false);
  const [justAnswered, setJustAnswered] = useState<string[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);
  const [pendingVotes, setPendingVotes] = useState<Set<string>>(new Set());

  const seen = useRef<Map<string, boolean> | null>(null);
  const boardRef = useRef<Board | null>(null);
  boardRef.current = board;
  const isHostRef = useRef(false);
  isHostRef.current = isHost;
  const effectivePhaseRef = useRef<Phase>("before");
  effectivePhaseRef.current = board ? effectivePhase(board, Date.now()) : "before";

  useEffect(() => {
    // Keep a saved Google sign-in; otherwise sign in anonymously.
    const off = onAuthStateChanged(auth, (u) => {
      if (u) setUser(u);
      else signInAnonymously(auth).catch((e: Error) => setAuthError(e.message));
    });
    return off;
  }, []);

  // Host check: a browser that has opened the host link once stays a host on this board.
  useEffect(() => {
    if (!user || !boardId) return;
    const key = hostKeyFromLink || store.get(`ohqa-host-${boardId}`);
    const ref = doc(db, "boards", boardId, "hosts", user.uid);
    (async () => {
      try {
        if (isStaff(user)) {
          setIsHost(true);
          return;
        }
        const snap = await getDoc(ref);
        if (snap.exists()) {
          setIsHost(true);
        } else if (key) {
          await setDoc(ref, { key });
          setIsHost(true);
        } else {
          // Hosts who share a list of Q&As are hosts of every board on it.
          const b = await getDoc(doc(db, "boards", boardId));
          const homeId = String(b.data()?.homeId ?? "");
          if (homeId && (await getDoc(doc(db, "homes", homeId, "hosts", user.uid))).exists()) setIsHost(true);
        }
        if (key) store.set(`ohqa-host-${boardId}`, key);
      } catch {
        setIsHost(false);
      } finally {
        setHostChecked(true);
      }
    })();
  }, [user]);

  useEffect(() => {
    if (!user || !boardId) return;
    const offs = [
      onSnapshot(
        doc(db, "boards", boardId),
        (s) => (s.exists() ? setBoard(toBoard(s.data())) : setMissing(true)),
        () => setMissing(true),
      ),
      onSnapshot(collection(db, "boards", boardId, "questions"), (s) => {
        const list = s.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            kind: (x.kind === "topic" ? "topic" : "question") as Kind,
            text: String(x.text ?? ""),
            short: String(x.short ?? ""),
            author: x.anon ? null : String(x.name || "Someone"),
            onBehalfBy: (x.onBehalfBy as string) || null,
            authorUid: String(x.authorUid ?? ""),
            votes: Number(x.votes ?? 0),
            answered: Boolean(x.answered),
            answeredAt: x.answeredAt ? Number(x.answeredAt) : null,
            answer: String(x.answer ?? ""),
            timestamp: String(x.timestamp ?? ""),
            followUp: (["carry", "written", "drop"].includes(x.followUp) ? x.followUp : "carry") as FollowUp,
            mergedInto: (x.mergedInto as string) || null,
            seeded: Boolean(x.seeded),
            createdAt: ms(x.createdAt),
            discussedAt: x.discussedAt ? Number(x.discussedAt) : null,
          };
        });
        // Mark what changed since the first load: new posts slide in; answered ones linger briefly.
        if (seen.current) {
          const prev = seen.current;
          const newIds = list.filter((q) => !prev.has(q.id)).map((q) => q.id);
          const nowAnswered = list.filter((q) => q.answered && prev.get(q.id) === false).map((q) => q.id);
          if (newIds.length) {
            setFresh((f) => [...f, ...newIds]);
            setTimeout(() => setFresh((f) => f.filter((id) => !newIds.includes(id))), FRESH_MS);
          }
          if (nowAnswered.length) {
            setJustAnswered((j) => [...j, ...nowAnswered]);
            setTimeout(() => setJustAnswered((j) => j.filter((id) => !nowAnswered.includes(id))), JUST_ANSWERED_MS);
          }
        }
        seen.current = new Map(list.map((q) => [q.id, q.answered]));
        setRawQuestions(list);
      }),
      onSnapshot(collection(db, "boards", boardId, "comments"), (s) =>
        setAdditions(
          s.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                qid: String(x.qid ?? ""),
                author: x.anon ? null : String(x.name || "Someone"),
                text: String(x.text ?? ""),
                createdAt: ms(x.createdAt),
              };
            })
            .sort((a, b) => a.createdAt - b.createdAt),
        ),
      ),
      onSnapshot(collection(db, "boards", boardId, "drawings"), (s) =>
        setDrawings(
          s.docs
            .map((d) => {
              const x = d.data();
              return { id: d.id, title: String(x.title ?? ""), dataUrl: String(x.dataUrl ?? ""), qids: (x.qids as string[]) ?? [], createdAt: ms(x.createdAt) };
            })
            .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id)),
        ),
      ),
      onSnapshot(collection(db, "boards", boardId, "shares"), (s) =>
        setShares(
          s.docs
            .map((d) => {
              const x = d.data();
              const kind = (["comment", "link", "image"].includes(x.kind) ? x.kind : "comment") as ShareKind;
              return {
                id: d.id,
                qid: String(x.qid ?? ""),
                kind,
                text: String(x.text ?? ""),
                url: String(x.url ?? ""),
                dataUrl: String(x.dataUrl ?? ""),
                author: x.anon ? null : String(x.name || "Someone"),
                authorUid: String(x.authorUid ?? ""),
                byHost: Boolean(x.byHost),
                createdAt: ms(x.createdAt),
              };
            })
            .sort((a, b) => a.createdAt - b.createdAt),
        ),
      ),
      onSnapshot(query(collection(db, "boards", boardId, "votes"), where("uid", "==", user.uid)), (s) =>
        setMyVotes(new Set(s.docs.map((d) => String(d.data().qid)))),
      ),
    ];
    return () => offs.forEach((off) => off());
  }, [user]);

  // Hosts see usage data; nobody else can read it.
  useEffect(() => {
    if (!isHost || !boardId) return;
    return onSnapshot(collection(db, "boards", boardId, "events"), (s) =>
      setEvents(
        s.docs.map((d) => {
          const x = d.data();
          return { type: x.type as EventType, uid: String(x.uid), at: ms(x.at), phase: x.phase as Phase, anon: Boolean(x.anon) };
        }),
      ),
    );
  }, [isHost]);

  const log = useCallback(
    (type: EventType, extra: { anon?: boolean; phase?: Phase } = {}) => {
      if (!user || !boardId || isHostRef.current) return;
      const phase = extra.phase ?? effectivePhaseRef.current;
      addDoc(collection(db, "boards", boardId, "events"), {
        type,
        uid: user.uid,
        phase,
        anon: Boolean(extra.anon),
        at: serverTimestamp(),
      }).catch(() => {
        /* usage data is best-effort */
      });
    },
    [user],
  );

  // One visit per page load.
  const visited = useRef(false);
  useEffect(() => {
    if (board && user && hostChecked && !visited.current) {
      visited.current = true;
      if (!isHost) log("visit");
    }
  }, [board, user, hostChecked, isHost, log]);

  const questions: Question[] = useMemo(
    () =>
      rawQuestions
        .filter((q) => !q.mergedInto)
        .map((q) => ({ ...q, additions: additions.filter((a) => a.qid === q.id) })),
    [rawQuestions, additions],
  );

  const actions = useMemo(() => {
    if (!user || !boardId) return null;
    const b = boardId;
    const qref = (id: string) => doc(db, "boards", b, "questions", id);

    const add = async (item: NewQuestion, seeded: boolean) => {
      await addDoc(collection(db, "boards", b, "questions"), {
        text: item.text,
        kind: item.kind,
        name: item.author ?? "",
        anon: item.author === null,
        onBehalfBy: item.onBehalfBy ?? "",
        authorUid: user.uid,
        votes: 0,
        answered: false,
        seeded,
        createdAt: serverTimestamp(),
      });
    };

    return {
      post: async (item: NewQuestion) => {
        await add(item, false);
        log("post", { anon: item.author === null });
      },
      seed: async (items: NewQuestion[]) => {
        for (const item of items) await add(item, true);
      },
      /** One vote per person, enforced by the database; taps while a vote is saving are ignored. */
      vote: async (qid: string) => {
        if (pendingVotes.has(qid)) return;
        setPendingVotes((p) => new Set(p).add(qid));
        const had = myVotes.has(qid);
        const batch = writeBatch(db);
        const vref = doc(db, "boards", b, "votes", `${user.uid}_${qid}`);
        if (had) batch.delete(vref);
        else batch.set(vref, { uid: user.uid, qid });
        batch.update(qref(qid), { votes: increment(had ? -1 : 1) });
        try {
          await batch.commit();
          log(had ? "unvote" : "vote");
        } finally {
          setPendingVotes((p) => {
            const n = new Set(p);
            n.delete(qid);
            return n;
          });
        }
      },
      addDetail: async (qid: string, author: string | null, text: string) => {
        await addDoc(collection(db, "boards", b, "comments"), {
          qid,
          text,
          name: author ?? "",
          anon: author === null,
          authorUid: user.uid,
          createdAt: serverTimestamp(),
        });
        log("detail", { anon: author === null });
      },
      markAnswered: async (qid: string) => {
        const patch: Record<string, unknown> = { answered: true, answeredAt: Date.now() };
        await updateDoc(qref(qid), patch);
        if (boardRef.current?.nowId === qid) await updateDoc(doc(db, "boards", b), { nowId: null });
      },
      reopen: (qid: string) => updateDoc(qref(qid), { answered: false, answeredAt: null }),
      /** Put a question up as "now discussing". With answerPrevious, the one it replaces is marked answered; returns its id so it can be undone. */
      setNow: async (qid: string | null, opts: { answerPrevious?: boolean } = {}): Promise<string | null> => {
        const prevId = boardRef.current?.nowId ?? null;
        const prev = prevId ? rawQuestions.find((q) => q.id === prevId) : undefined;
        const batch = writeBatch(db);
        batch.update(doc(db, "boards", b), { nowId: qid });
        const target = qid ? rawQuestions.find((q) => q.id === qid) : undefined;
        if (target && !target.discussedAt) batch.update(qref(target.id), { discussedAt: Date.now() });
        let answeredPrev: string | null = null;
        if (opts.answerPrevious && prev && prev.id !== qid && !prev.answered) {
          batch.update(qref(prev.id), { answered: true, answeredAt: Date.now() });
          answeredPrev = prev.id;
        }
        await batch.commit();
        return answeredPrev;
      },
      setPhase: (phase: Phase) => {
        const now = Date.now();
        const patch: Record<string, unknown> = { phase, phaseAt: now };
        if (phase !== "live") patch.nowId = null;
        if (phase === "live" && !boardRef.current?.liveAt) patch.liveAt = now;
        return updateDoc(doc(db, "boards", b), patch);
      },
      share: async (qid: string, item: NewShare) => {
        await addDoc(collection(db, "boards", b, "shares"), {
          qid,
          kind: item.kind,
          text: item.text,
          url: item.url,
          dataUrl: item.dataUrl,
          name: item.author ?? "",
          anon: item.author === null,
          authorUid: user.uid,
          byHost: isHostRef.current,
          createdAt: serverTimestamp(),
        });
        log("share", { anon: item.author === null });
      },
      deleteShare: (id: string) => deleteDoc(doc(db, "boards", b, "shares", id)),
      updateBoard: (patch: Partial<Pick<Board, "title" | "client" | "hosts" | "about" | "zoomUrl" | "startsAt" | "durationMin" | "recordingUrl">>) =>
        updateDoc(doc(db, "boards", b), patch),
      patchQuestion: (qid: string, patch: Partial<{ text: string; short: string; kind: Kind; answer: string; timestamp: string; followUp: FollowUp }>) =>
        updateDoc(qref(qid), patch),
      /** The same change to several questions at once, so a group of questions answered together never splits halfway. */
      patchQuestions: (qids: string[], patch: Partial<{ answer: string; timestamp: string }>) => {
        const batch = writeBatch(db);
        for (const qid of qids) batch.update(qref(qid), patch);
        return batch.commit();
      },
      deleteQuestion: (qid: string) => deleteDoc(qref(qid)),
      deleteDetail: (id: string) => deleteDoc(doc(db, "boards", b, "comments", id)),
      /** Fold one question into another: votes add up, details move over, and the merged wording stays visible as a detail. */
      merge: async (fromId: string, intoId: string) => {
        const from = rawQuestions.find((q) => q.id === fromId);
        if (!from || fromId === intoId) return;
        const batch = writeBatch(db);
        batch.update(qref(intoId), { votes: increment(from.votes) });
        batch.update(qref(fromId), { mergedInto: intoId });
        for (const a of additions.filter((x) => x.qid === fromId)) {
          batch.update(doc(db, "boards", b, "comments", a.id), { qid: intoId });
        }
        batch.set(doc(collection(db, "boards", b, "comments")), {
          qid: intoId,
          text: `Merged in: ${from.text}`,
          name: from.author ?? "",
          anon: from.author === null,
          authorUid: user.uid,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      },
      addDrawing: (title: string, dataUrl: string) =>
        addDoc(collection(db, "boards", b, "drawings"), { title, dataUrl, qids: [], createdAt: serverTimestamp() }),
      toggleDrawing: (drawingId: string, qid: string) => {
        const d = drawings.find((x) => x.id === drawingId);
        if (!d) return Promise.resolve();
        const qids = d.qids.includes(qid) ? d.qids.filter((x) => x !== qid) : [...d.qids, qid];
        return updateDoc(doc(db, "boards", b, "drawings", drawingId), { qids });
      },
      renameDrawing: (drawingId: string, title: string) => updateDoc(doc(db, "boards", b, "drawings", drawingId), { title }),
      deleteDrawing: (drawingId: string) => deleteDoc(doc(db, "boards", b, "drawings", drawingId)),
    };
  }, [user, myVotes, pendingVotes, rawQuestions, additions, drawings, log]);

  const hostKey = boardId ? hostKeyFromLink || store.get(`ohqa-host-${boardId}`) || "" : "";
  const slug = board?.slug ?? "";

  // Old ?b= links keep working, and show the readable address once the board has one.
  useEffect(() => {
    if (slug && params.get("b")) history.replaceState(null, "", `${baseUrl()}?q=${slug}${location.hash}`);
  }, [slug]);

  // Hosts give older boards a readable link the first time they open them.
  const slugAsked = useRef(false);
  useEffect(() => {
    if (!isHost || !board || board.slug || !boardId || slugAsked.current) return;
    slugAsked.current = true;
    void ensureSlug(boardId, board.client, board.startsAt);
  }, [isHost, board]);

  return {
    ready: Boolean(user),
    authError,
    uid: user?.uid ?? "",
    boardId,
    board,
    missing,
    questions,
    drawings,
    shares,
    myVotes,
    pendingVotes,
    events,
    isHost,
    hostChecked,
    justAnswered,
    fresh,
    attendeeLink: boardId ? attendeeLink(boardId, slug) : "",
    hostLink: boardId && hostKey ? hostLink(boardId, hostKey, slug) : "",
    log,
    actions,
  };
}

export async function createBoard(input: {
  title: string;
  client: string;
  hosts: string;
  about: string;
  zoomUrl: string;
  startsAt: number;
  durationMin: number;
  homeId?: string;
}): Promise<{ id: string; key: string; slug: string }> {
  const user = await currentUser();
  const id = doc(collection(db, "boards")).id;
  const key = randomKey();
  const batch = writeBatch(db);
  batch.set(doc(db, "boards", id), {
    ...input,
    phase: "before",
    nowId: null,
    recordingUrl: "",
    createdBy: user.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, "boards", id, "private", "key"), { key });
  batch.set(doc(db, "boards", id, "hosts", user.uid), { key });
  await batch.commit();
  store.set(`ohqa-host-${id}`, key);
  const slug = await ensureSlug(id, input.client, input.startsAt).catch(() => "");
  return { id, key, slug };
}

type Store = ReturnType<typeof useOfficeHours>;
const Ctx = createContext<Store | null>(null);
/** For test pages that supply a stand-in store. */
export const StoreContext = Ctx;

export function OfficeHoursProvider({ children }: { children: ReactNode }) {
  const value = useOfficeHours();
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside OfficeHoursProvider");
  return s;
}
