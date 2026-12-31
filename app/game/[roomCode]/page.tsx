"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import type { Socket } from "socket.io-client";
import { MonthSelect, YearSlider, YearStepper } from "@/components/GuessInputs";
import MyRound from "@/components/MyRound";
import CountUp from "@/components/CountUp";
import { FinalStandings } from "@/components/Standings";
import { playerColor } from "@/lib/colors";
import { points } from "@/lib/format";
import { MONTHS } from "@/lib/months";
import { FINAL_MS, REVEAL_MS, type FinalRow, type Guess, type RoomState } from "@/lib/protocol";
import { load, playerKey, remove, save, type PlayerSession } from "@/lib/storage";
import { useRoom, useTicker } from "@/lib/useRoom";

const PickMap = dynamic(() => import("@/components/maps/PickMap"), { ssr: false });
const ResultMap = dynamic(() => import("@/components/maps/ResultMap"), { ssr: false });

type JoinReply = { ok: true; token: string; name: string } | { ok: false; error: string };
type Room = ReturnType<typeof useRoom>;

export default function GamePage() {
  const params = useParams<{ roomCode: string }>();
  const code = (params?.roomCode ?? "").toUpperCase();
  const router = useRouter();
  const [joinError, setJoinError] = useState("");

  const room = useRoom((socket: Socket) => {
    const session = load<PlayerSession>(playerKey(code));
    if (!session) return router.replace(`/?code=${code}`);
    // The name lets the server re-create the player if it restarted and forgot the token.
    socket.emit("player:join", { code, token: session.token, name: session.name }, (res: JoinReply) => {
      if (!res.ok) return setJoinError(res.error);
      setJoinError("");
      save(playerKey(code), { token: res.token, name: res.name } satisfies PlayerSession);
    });
  });
  const { state, connected, closed, kicked } = room;

  function leave() {
    room.emit("player:leave");
    remove(playerKey(code));
    router.push("/");
  }

  if (closed || kicked || joinError) {
    return (
      <Message
        title={closed ? "Spillet er avsluttet" : kicked ? "Du ble fjernet fra rommet" : "Kom ikke inn"}
        body={closed ? "Verten stengte rommet." : kicked ? "Verten tok deg ut av spillet." : joinError}
        action={{ label: "Til forsiden", href: `/?code=${closed ? "" : code}` }}
      />
    );
  }

  if (!state) return <Message title="Kobler til…" body={`Rom ${code}`} />;

  return (
    <>
      {!connected && (
        <div className="fixed top-0 inset-x-0 z-[3000] bg-amber-600 text-white text-sm font-semibold text-center py-1.5">
          Mistet forbindelsen – kobler til igjen…
        </div>
      )}
      {state.status === "lobby" && <Lobby state={state} onLeave={leave} />}
      {state.status === "round_active" && <ActiveRound key={state.round} state={state} room={room} />}
      {state.status === "round_results" && <RevealView key={state.round} state={state} room={room} />}
      {state.status === "finished" && state.final && <FinalView state={state} final={state.final} room={room} onLeave={leave} />}
    </>
  );
}

function Message({ title, body, action }: { title: string; body: string; action?: { label: string; href: string } }) {
  return (
    <main className="page-transition flex flex-col items-center justify-center min-h-dvh gap-4 px-4 text-center">
      <h1 className="text-3xl font-black text-white">{title}</h1>
      <p className="text-slate-400">{body}</p>
      {action && (
        <a href={action.href} className="bg-blue-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-500 transition-colors">
          {action.label}
        </a>
      )}
    </main>
  );
}

function Lobby({ state, onLeave }: { state: RoomState; onLeave: () => void }) {
  return (
    <main className="page-transition flex flex-col items-center justify-center min-h-dvh gap-6 px-4">
      <div className="text-center">
        <p className="text-slate-400 mb-1">Du er med som</p>
        <h1 className="text-4xl font-black text-white mb-2">{state.you?.name}</h1>
        <p className="text-slate-400">
          Rom <span className="font-mono text-yellow-400 font-bold text-xl">{state.code}</span>
        </p>
      </div>
      <div className="w-full max-w-sm flex flex-col gap-2">
        <p className="text-slate-400 text-sm text-center uppercase tracking-wide font-semibold">
          {state.players.length} {state.players.length === 1 ? "spiller" : "spillere"}
        </p>
        <div className="flex flex-wrap gap-2 justify-center">
          {state.players.map((p) => (
            <span
              key={p.id}
              className={`px-4 py-2 rounded-xl font-bold text-sm ${p.id === state.you?.id ? "bg-blue-600 text-white" : "bg-slate-700 text-slate-200"} ${p.connected ? "" : "opacity-40"}`}
            >
              {p.name}
            </span>
          ))}
        </div>
      </div>
      <p className="text-slate-400 animate-pulse">Venter på at verten starter…</p>
      <button onClick={onLeave} className="text-slate-500 underline text-sm">Forlat rommet</button>
    </main>
  );
}

function ActiveRound({ state, room }: { state: RoomState; room: Room }) {
  useTicker(true);
  const now = room.serverNow();
  if (state.startsAt && now < state.startsAt) {
    const left = Math.ceil((state.startsAt - now) / 1000);
    return (
      <main className="page-transition flex flex-col items-center justify-center h-dvh gap-3 px-6 text-center">
        <div className="text-slate-400 text-sm font-semibold uppercase tracking-widest">Runde {state.round + 1} / {state.totalRounds}</div>
        <div key={left} className="page-transition text-8xl font-black text-white tabular-nums">{left}</div>
        <div className="text-2xl font-bold text-white">Se på TV-en 👀</div>
        <div className="text-slate-400 text-sm">Gjett på kartet her når bildet vises.</div>
      </main>
    );
  }
  return <GuessView state={state} room={room} now={now} />;
}

function GuessView({ state, room, now }: { state: RoomState; room: Room; now: number }) {
  const [lo, hi] = state.yearRange;
  const sent = state.you?.guess ?? null;
  const [lat, setLat] = useState<number | null>(sent?.lat ?? null);
  const [lng, setLng] = useState<number | null>(sent?.lng ?? null);
  const [year, setYear] = useState(sent?.year ?? Math.round((lo + hi) / 2));
  const [month, setMonth] = useState(sent?.month ?? 6);
  const [hint, setHint] = useState("");
  const [sending, setSending] = useState(false);
  const { emit } = room;

  // Keep the server up to date from the start, so year and month count even if time runs out before "Send".
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (sent) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => emit("player:draft", { lat, lng, year, month } satisfies Guess), 300);
  }, [lat, lng, year, month, sent, emit]);

  const secondsLeft = state.endsAt ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : null;
  const waitingFor = state.players.filter((p) => p.connected && !p.hasGuessed).length;
  const myColor = state.you ? playerColor(state.you.id) : undefined;

  // One buzz when ten seconds are left.
  const buzzed = useRef(false);
  useEffect(() => {
    if (sent || buzzed.current || secondsLeft === null || secondsLeft > 10 || secondsLeft === 0) return;
    buzzed.current = true;
    navigator.vibrate?.(200);
  }, [secondsLeft, sent]);

  async function send(withoutPin = false) {
    if (lat === null && !withoutPin) {
      setHint("Trykk på kartet der du tror bildet er tatt");
      return;
    }
    setSending(true);
    const res = await room.request("player:guess", { lat, lng, year, month } satisfies Guess);
    setSending(false);
    if (!res.ok) setHint(res.error);
  }

  return (
    <main className="flex flex-col h-dvh overflow-hidden">
      {/* Header with the timer as a draining bar */}
      <div className="shrink-0 relative overflow-hidden bg-slate-900">
        {secondsLeft !== null && state.timerSeconds > 0 && (
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-300 ${secondsLeft <= 10 ? "bg-red-500" : "bg-sky-500"}`}
            style={{ width: `${Math.min(100, (secondsLeft / state.timerSeconds) * 100)}%` }}
          />
        )}
        <div className="relative flex items-center justify-between px-4 py-2.5">
          <span className="text-white font-bold text-sm drop-shadow">Runde {state.round + 1} / {state.totalRounds}</span>
          {secondsLeft !== null && <span className="font-black text-xl tabular-nums text-white drop-shadow">{secondsLeft}s</span>}
        </div>
      </div>

      <div className="relative flex-1 min-h-0">
        <PickMap
          lat={lat}
          lng={lng}
          disabled={Boolean(sent)}
          color={myColor}
          onPick={(a, b) => {
            setLat(a);
            setLng(b);
            setHint("");
          }}
        />
        {lat === null && !sent && !hint && (
          <div className="absolute top-2 inset-x-2 z-[1000] pointer-events-none text-center">
            <span className="inline-block bg-slate-900/85 text-white text-sm font-semibold rounded-lg px-3 py-1.5 shadow">
              Trykk der du tror bildet er tatt
            </span>
          </div>
        )}
        {hint && (
          <div className="absolute bottom-3 inset-x-2 z-[1000] bg-blue-600 text-white text-sm font-semibold text-center rounded-lg px-3 py-2 shadow-lg">
            {hint}
          </div>
        )}
      </div>

      <div className="shrink-0 bg-slate-900 border-t border-slate-700 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-2">
        {sent ? (
          <div className="text-center py-1">
            <div className="text-green-400 font-black text-lg">Svar sendt ✓</div>
            <div className="text-slate-300 text-sm">
              {sent.lat !== null ? "📍 Sted satt" : "📍 Uten sted"} · {sent.year} · {MONTHS[sent.month - 1]}
            </div>
            <div className="text-slate-500 text-sm mt-1">
              {waitingFor > 0 ? `Venter på ${waitingFor} ${waitingFor === 1 ? "spiller" : "spillere"}…` : "Alle har svart!"}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <YearStepper value={year} onChange={setYear} range={state.yearRange} />
              <MonthSelect value={month} onChange={setMonth} />
            </div>
            <YearSlider value={year} onChange={setYear} range={state.yearRange} />
            <div className="flex gap-2 items-center">
              <button
                onClick={() => send()}
                disabled={sending}
                className="flex-1 h-13 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-black text-lg rounded-xl transition-colors"
              >
                {lat === null ? "Velg sted på kartet" : "Send svar"}
              </button>
              {lat === null && (
                <button onClick={() => send(true)} disabled={sending} className="px-2 text-slate-400 text-sm underline">
                  Uten sted
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function RevealView({ state, room }: { state: RoomState; room: Room }) {
  const reveal = state.reveal;
  const elapsed = reveal ? room.serverNow() - reveal.revealedAt : 0;
  // After the last round phones show no points at all; the podium on the TV comes next.
  const waiting = elapsed < REVEAL_MS || Boolean(reveal?.isLastRound);
  // Tick only until the TV reaches the standings.
  useTicker(waiting);
  if (!reveal) return null;
  const meId = state.you?.id;
  const myIndex = reveal.rows.findIndex((r) => r.playerId === meId);
  const myRow = myIndex >= 0 ? reveal.rows[myIndex] : undefined;
  const myRank = myIndex + 1;
  const delta = myRow?.prevRank != null ? myRow.prevRank - myRank : null;
  const { correct } = reveal;

  // Nothing here until the TV has shown the answer and the pins, so no phone spoils it.
  if (waiting) {
    return (
      <main className="page-transition flex flex-col items-center justify-center h-dvh gap-3 px-6 text-center">
        <div className="text-slate-400 text-sm font-semibold uppercase tracking-widest">Runde {state.round + 1} / {state.totalRounds}</div>
        <div className="text-6xl">👀</div>
        <div className="text-2xl font-bold text-white">Se på TV-en</div>
        <div className="text-slate-400 text-sm">{reveal.isLastRound ? "Sluttresultatet kommer straks…" : "Poengene dine kommer straks."}</div>
      </main>
    );
  }

  const myGuess = myRow?.score.guess;
  return (
    <main className="page-transition flex flex-col h-dvh overflow-hidden">
      <div className="shrink-0 bg-slate-800 border-b border-slate-700 px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-slate-400 text-xs">Runde {state.round + 1} / {state.totalRounds}</div>
          {myRow ? (
            <div className="text-yellow-400 font-black text-2xl leading-tight tabular-nums">
              <CountUp to={myRow.score.total} prefix="+" />
            </div>
          ) : (
            <div className="text-slate-400 font-semibold">Du var ikke med</div>
          )}
        </div>
        {myRow && (
          <div className="text-right shrink-0">
            <div className="text-white font-black text-2xl">nr. {myRank}</div>
            {delta !== null && delta !== 0 && (
              <div className={`text-sm font-bold ${delta > 0 ? "text-green-400" : "text-red-400"}`}>
                {delta > 0 ? `↑ ${delta} plass${delta === 1 ? "" : "er"}` : `↓ ${-delta} plass${delta === -1 ? "" : "er"}`}
              </div>
            )}
            <div className="text-slate-400 text-xs tabular-nums">{points(myRow.totalScore)} totalt</div>
          </div>
        )}
      </div>

      <div className="shrink-0 h-[34dvh] border-b border-slate-700">
        <ResultMap
          answer={correct.lat !== null && correct.lng !== null ? { lat: correct.lat, lng: correct.lng } : null}
          guesses={
            myRow && myGuess?.lat != null && myGuess.lng != null
              ? [{ id: myRow.playerId, name: "Deg", lat: myGuess.lat, lng: myGuess.lng, color: playerColor(myRow.playerId), me: true }]
              : []
          }
        />
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {myRow ? <MyRound score={myRow.score} correct={correct} /> : <p className="text-slate-400 text-center mt-8">Du var ikke med denne runden.</p>}
      </div>

      <div className="shrink-0 px-4 py-3 text-center border-t border-slate-700">
        <p className="text-slate-500 text-sm animate-pulse">
          {reveal.isLastRound ? "Venter på sluttresultatet…" : "Venter på neste runde…"}
        </p>
      </div>
    </main>
  );
}

function FinalView({ state, final, room, onLeave }: { state: RoomState; final: FinalRow[]; room: Room; onLeave: () => void }) {
  const elapsed = state.finishedAt ? room.serverNow() - state.finishedAt : FINAL_MS;
  const waiting = elapsed < FINAL_MS;
  // Tick only until the TV's podium is done.
  useTicker(waiting);
  const meId = state.you?.id;
  const myIndex = final.findIndex((r) => r.playerId === meId);
  const me = myIndex >= 0 ? final[myIndex] : undefined;

  if (waiting) {
    return (
      <main className="page-transition flex flex-col items-center justify-center h-dvh gap-3 px-6 text-center">
        <div className="text-slate-400 text-sm font-semibold uppercase tracking-widest">Sluttresultat</div>
        <div className="text-6xl">🏆</div>
        <div className="text-2xl font-bold text-white">Se på TV-en</div>
        <div className="text-slate-400 text-sm">Hvem vant?</div>
      </main>
    );
  }

  return (
    <main className="page-transition flex flex-col items-center min-h-dvh px-4 py-8 gap-6 max-w-lg mx-auto w-full">
      {me && (
        <div className="w-full bg-slate-800 rounded-2xl p-5 text-center">
          <div className="text-slate-400 text-sm">Du ble</div>
          <div className="text-white font-black text-5xl my-1">
            {myIndex < 3 ? ["🥇", "🥈", "🥉"][myIndex] + " " : ""}nr. {myIndex + 1}
          </div>
          <div className="text-slate-400 text-sm">av {final.length}</div>
          <div className="text-yellow-400 font-black text-3xl mt-3 tabular-nums">
            <CountUp to={me.totalScore} /> <span className="text-slate-400 text-base font-semibold">poeng</span>
          </div>
        </div>
      )}
      <FinalStandings rows={final} meId={meId} />
      <p className="text-slate-400 text-sm animate-pulse text-center">Venter på at verten starter et nytt spill…</p>
      <button onClick={onLeave} className="text-slate-400 underline text-sm">Forlat rommet</button>
    </main>
  );
}
