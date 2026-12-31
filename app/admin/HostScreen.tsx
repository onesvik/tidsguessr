"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Socket } from "socket.io-client";
import MediaManager, { missingAnswers } from "@/components/admin/MediaManager";
import JoinCard from "@/components/JoinCard";
import Podium from "@/components/Podium";
import { RoundStandings } from "@/components/Standings";
import { playerColor } from "@/lib/colors";
import { MONTHS } from "@/lib/months";
import { FINAL_MS, REVEAL_PHOTO_MS, REVEAL_PINS_MS, revealStage, TIMER_CHOICES, type MediaItem, type Reveal, type RoomState } from "@/lib/protocol";
import { beep, setMuted, unlockAudio } from "@/lib/sound";
import { HOST_KEY, load, PIN_KEY, remove, save, type HostSession } from "@/lib/storage";
import { useRoom, useTicker } from "@/lib/useRoom";

const ResultMap = dynamic(() => import("@/components/maps/ResultMap"), { ssr: false });

type Room = ReturnType<typeof useRoom>;

const button = "font-bold rounded-xl px-5 py-2.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed";

export default function HostScreen() {
  const [pinRequired, setPinRequired] = useState<boolean | null>(null);
  const [pin, setPin] = useState(() => load<string>(PIN_KEY) ?? "");
  const [session, setSession] = useState<HostSession | null>(null);
  const [resuming, setResuming] = useState(true);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const mediaRef = useRef<MediaItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/host-info")
      .then((r) => r.json())
      .then((info: { pinRequired: boolean }) => setPinRequired(info.pinRequired))
      .catch(() => setPinRequired(false));
  }, []);

  // Refreshing or losing WiFi on the host screen picks the same room back up.
  const room = useRoom((socket: Socket) => {
    const saved = load<HostSession>(HOST_KEY);
    if (!saved) return setResuming(false);
    socket.emit("host:resume", saved, (res: { ok: true; media: MediaItem[] } | { ok: false; error: string }) => {
      setResuming(false);
      if (!res.ok) {
        remove(HOST_KEY);
        setSession(null);
        return;
      }
      setSession(saved);
      // Edits made while offline are newer than the server's copy; otherwise take the server's.
      if (mediaRef.current.length > 0) socket.emit("host:media", { media: mediaRef.current });
      else {
        mediaRef.current = res.media;
        setMedia(res.media);
      }
    });
  });

  function changeMedia(update: (prev: MediaItem[]) => MediaItem[]) {
    const next = update(mediaRef.current);
    mediaRef.current = next;
    setMedia(next);
    room.emit("host:media", { media: next });
  }

  async function create() {
    setError("");
    const res = await room.request("host:create", { pin });
    if (!res.ok) {
      setError(res.error);
      if (res.error === "Feil PIN") {
        setPin("");
        remove(PIN_KEY);
      }
      return;
    }
    const s: HostSession = { code: String(res.code), hostToken: String(res.hostToken) };
    save(HOST_KEY, s);
    setSession(s);
    mediaRef.current = [];
    setMedia([]);
  }

  function close() {
    if (!confirm("Stenge rommet? Alle spillerne blir kastet ut.")) return;
    room.emit("host:close");
    remove(HOST_KEY);
    setSession(null);
    mediaRef.current = [];
    setMedia([]);
  }

  const { state } = room;
  const live = session && state && state.code === session.code && state.host ? state : null;

  if (room.closed) {
    return (
      <Centered>
        <h1 className="text-3xl font-black text-white">Rommet er stengt</h1>
        <button onClick={() => { remove(HOST_KEY); location.reload(); }} className={`${button} bg-blue-600 hover:bg-blue-500 text-white`}>
          Lag et nytt rom
        </button>
      </Centered>
    );
  }

  if (pinRequired === null || resuming) return <Centered><p className="text-slate-400">Laster…</p></Centered>;

  if (!live) {
    if (pinRequired && !pin) return <PinGate error={error} onPin={(p) => { setPin(p); save(PIN_KEY, p); setError(""); }} />;
    return (
      <Centered>
        <h1 className="text-5xl font-black text-white">TidsGuessr</h1>
        <p className="text-slate-400">Lag et rom. Spillerne blir med fra mobilen med QR-koden.</p>
        <button onClick={create} className={`${button} bg-blue-600 hover:bg-blue-500 text-white text-xl px-10 py-4`}>
          Opprett rom
        </button>
        {error && <p className="text-red-400">{error}</p>}
      </Centered>
    );
  }

  return (
    <>
      {!room.connected && (
        <div className="fixed top-0 inset-x-0 z-[3000] bg-amber-600 text-white text-sm font-semibold text-center py-1.5">
          Mistet forbindelsen til serveren – kobler til igjen…
        </div>
      )}
      {live.status === "lobby" ? (
        <Lobby state={live} room={room} media={media} onMedia={changeMedia} pin={pin} onClose={close} />
      ) : (
        <Show state={live} room={room} onClose={close} />
      )}
    </>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="page-transition flex flex-col items-center justify-center min-h-dvh gap-6 px-4 text-center">{children}</main>;
}

function PinGate({ error, onPin }: { error: string; onPin: (pin: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <Centered>
      <h1 className="text-3xl font-black text-white">Vert-PIN</h1>
      <form onSubmit={(e) => { e.preventDefault(); onPin(value); }} className="flex flex-col gap-3 w-full max-w-xs">
        <input
          type="password"
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoFocus
          className="bg-slate-700 border border-slate-600 rounded-lg px-4 py-3 text-white text-2xl text-center tracking-widest focus:outline-none focus:border-blue-500"
        />
        <button disabled={!value} className={`${button} bg-blue-600 hover:bg-blue-500 text-white`}>Fortsett</button>
        {error && <p className="text-red-400 text-sm">{error}</p>}
      </form>
    </Centered>
  );
}

function Lobby({ state, room, media, onMedia, pin, onClose }: {
  state: RoomState; room: Room; media: MediaItem[]; onMedia: (u: (prev: MediaItem[]) => MediaItem[]) => void; pin: string; onClose: () => void;
}) {
  const incomplete = media.filter((m) => missingAnswers(m).length > 0).length;
  const online = state.players.filter((p) => p.connected).length;

  function start() {
    if (incomplete > 0 && !confirm(`${incomplete} av ${media.length} runder mangler svar. Det gir 0 poeng for den delen. Starte likevel?`)) return;
    room.emit("host:start");
  }

  return (
    <main className="page-transition min-h-dvh px-4 py-6 max-w-6xl mx-auto w-full flex flex-col gap-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-black text-white">TidsGuessr <span className="text-slate-500 font-semibold text-lg">· vert</span></h1>
        <button onClick={onClose} className="text-slate-400 hover:text-red-400 text-sm underline">Steng rom</button>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start">
        <section className="flex flex-col gap-4 lg:sticky lg:top-6">
          <JoinCard code={state.code} />

          <div className="bg-slate-800 rounded-2xl p-5 flex flex-col gap-3">
            <div className="text-slate-400 text-xs uppercase tracking-wide font-semibold">
              Spillere ({online}{online !== state.players.length ? ` av ${state.players.length}` : ""})
            </div>
            {state.players.length === 0 ? (
              <p className="text-slate-500 text-sm">Ingen enda. Be folk skanne QR-koden.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {state.players.map((p) => (
                  <span key={p.id} className={`flex items-center gap-2 bg-slate-700 text-white pl-3 pr-1.5 py-1 rounded-full text-sm font-semibold ${p.connected ? "" : "opacity-40"}`}>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: playerColor(p.id) }} />
                    {p.name}
                    <button onClick={() => room.emit("host:kick", { playerId: p.id })} className="text-slate-400 hover:text-red-400 px-1" aria-label={`Fjern ${p.name}`}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-800 rounded-2xl p-5 flex flex-col gap-3">
            <div className="text-slate-400 text-xs uppercase tracking-wide font-semibold">Tid per runde</div>
            <div className="flex flex-wrap gap-2">
              {TIMER_CHOICES.map((s) => (
                <button
                  key={s}
                  onClick={() => room.emit("host:timer", { seconds: s })}
                  className={`px-4 py-2 rounded-lg font-bold text-sm transition-colors ${state.timerSeconds === s ? "bg-blue-600 text-white" : "bg-slate-700 text-slate-300 hover:bg-slate-600"}`}
                >
                  {s === 0 ? "Ingen" : `${s} s`}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={start}
            disabled={media.length === 0 || online === 0}
            className={`${button} bg-green-600 hover:bg-green-500 text-white text-xl py-4`}
          >
            {media.length === 0 ? "Legg til bilder først" : online === 0 ? "Venter på spillere…" : `Start spill (${media.length} runder)`}
          </button>
        </section>

        <section className="bg-slate-800 rounded-2xl p-5">
          <MediaManager media={media} onChange={onMedia} pin={pin} roomCode={state.code} />
        </section>
      </div>
    </main>
  );
}

/** True once the mouse has been still for `ms`; any movement makes it false again. */
function useIdle(ms: number) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), ms);
    };
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [ms]);
  return idle;
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.();
}

/** What runs on the TV during the game, with the host's controls. */
function Show({ state, room, onClose }: { state: RoomState; room: Room; onClose: () => void }) {
  const now = room.serverNow();
  const revealElapsed = state.reveal ? now - state.reveal.revealedAt : 0;
  const revealing = state.status === "round_results" && revealStage(revealElapsed) !== "scores";
  const finalElapsed = state.finishedAt ? now - state.finishedAt : FINAL_MS;
  const podium = state.status === "finished" && finalElapsed < FINAL_MS;
  useTicker(state.status === "round_active" || revealing || podium, 100);
  const counting = state.status === "round_active" && state.startsAt !== null && now < state.startsAt;
  const guessing = state.status === "round_active" && !counting;
  const countLeft = counting && state.startsAt ? Math.ceil((state.startsAt - now) / 1000) : null;
  const secondsLeft = state.endsAt ? Math.max(0, Math.ceil((state.endsAt - now) / 1000)) : null;
  const online = state.players.filter((p) => p.connected);
  const answered = online.filter((p) => p.hasGuessed).length;
  const idle = useIdle(3000);
  const [sound, setSound] = useState(true);
  const [confirmEnd, setConfirmEnd] = useState(false);

  useEffect(() => unlockAudio(), []);
  useEffect(() => setMuted(!sound), [sound]);

  // 3-2-1 beeps, a higher one when the photo shows, and ticks for the last five seconds.
  useEffect(() => {
    if (countLeft !== null && countLeft >= 1 && countLeft <= 3) beep(520, 120);
  }, [countLeft]);
  useEffect(() => {
    if (guessing) beep(880, 260);
  }, [guessing, state.round]);
  useEffect(() => {
    if (guessing && secondsLeft !== null && state.timerSeconds > 0 && secondsLeft >= 1 && secondsLeft <= 5) beep(440, 80, 0.15);
  }, [guessing, secondsLeft, state.timerSeconds]);

  const endRound = () => room.emit("host:end-round");
  const next = () => room.emit("host:next");

  // Space moves the game on; ending a round early needs a second press so it can't happen by accident.
  useEffect(() => {
    if (!confirmEnd) return;
    const t = setTimeout(() => setConfirmEnd(false), 2500);
    return () => clearTimeout(t);
  }, [confirmEnd]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
      if (e.key === "f" || e.key === "F") toggleFullscreen();
      else if (e.key === "m" || e.key === "M") setSound((s) => !s);
      else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (state.status === "round_results") room.emit(revealing ? "host:skip-reveal" : "host:next");
        else if (podium) room.emit("host:skip-final");
        else if (guessing) {
          setConfirmEnd(!confirmEnd);
          if (confirmEnd) room.emit("host:end-round");
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.status, guessing, confirmEnd, revealing, podium, room]);

  const controls = (
    <div className="flex items-center gap-2">
      {guessing && (
        <button onClick={endRound} className={`${button} bg-amber-600 hover:bg-amber-500 text-white text-sm`}>
          Avslutt runde
        </button>
      )}
      {state.status === "round_results" && revealing && (
        <button onClick={() => room.emit("host:skip-reveal")} className={`${button} bg-slate-700 hover:bg-slate-600 text-white`}>
          {state.reveal?.isLastRound ? "Gå til sluttresultat" : "Hopp til poeng"}
        </button>
      )}
      {state.status === "round_results" && !revealing && (
        <button onClick={next} className={`${button} ${state.reveal?.isLastRound ? "bg-purple-600 hover:bg-purple-500" : "bg-green-600 hover:bg-green-500"} text-white`}>
          {state.reveal?.isLastRound ? "Vis sluttresultat" : "Neste runde →"}
        </button>
      )}
      {podium && (
        <button onClick={() => room.emit("host:skip-final")} className={`${button} bg-slate-700 hover:bg-slate-600 text-white`}>
          Vis hele lista
        </button>
      )}
      {state.status === "finished" && (
        <>
          <button onClick={() => room.emit("host:restart")} className={`${button} bg-green-600 hover:bg-green-500 text-white`}>
            Spill igjen
          </button>
          <button onClick={onClose} className={`${button} bg-slate-700 hover:bg-slate-600 text-white`}>Steng rom</button>
        </>
      )}
      <button onClick={() => setSound((s) => !s)} className={`${button} bg-slate-700/80 hover:bg-slate-600 text-white px-3`} aria-label={sound ? "Slå av lyd" : "Slå på lyd"} title="Lyd (M)">
        {sound ? "🔊" : "🔇"}
      </button>
      <button onClick={toggleFullscreen} className={`${button} bg-slate-700/80 hover:bg-slate-600 text-white px-3`} aria-label="Fullskjerm" title="Fullskjerm (F)">
        ⛶
      </button>
    </div>
  );

  const roomCode = (
    <div className="bg-black/60 backdrop-blur rounded-xl px-4 py-2 text-slate-300 text-sm">
      Bli med: <span className="font-mono text-yellow-400 font-black text-2xl tracking-widest align-middle">{state.code}</span>
    </div>
  );

  // During a round the photo gets the whole screen; everything else floats on top of it.
  if (state.status === "round_active") {
    return (
      <main className={`relative h-dvh overflow-hidden bg-black ${idle ? "cursor-none" : ""}`}>
        {counting && countLeft !== null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-900">
            <div className="text-slate-400 text-2xl font-semibold uppercase tracking-widest">Runde {state.round + 1} / {state.totalRounds}</div>
            <div key={countLeft} className="page-transition text-[14rem] leading-none font-black text-white tabular-nums">{countLeft}</div>
          </div>
        )}

        {guessing && state.media?.type === "image" && (
          <img src={state.media.url} alt="" className="absolute inset-0 w-full h-full object-contain" />
        )}
        {guessing && state.media?.type === "video" && (
          <video src={state.media.url} className="absolute inset-0 w-full h-full object-contain" autoPlay loop muted playsInline />
        )}
        {/* Preload during the countdown so the photo is there the moment it starts. */}
        {counting && state.media?.type === "image" && <link rel="preload" as="image" href={state.media.url} />}

        {/* Top: round, host controls (hide when the mouse is still), timer */}
        <div className="absolute top-0 inset-x-0 flex items-start justify-between gap-4 p-4 bg-linear-to-b from-black/70 to-transparent">
          <div className="bg-black/60 backdrop-blur rounded-xl px-4 py-2 text-white font-black text-2xl">
            Runde {state.round + 1} / {state.totalRounds}
          </div>
          <div className={`transition-opacity duration-300 ${idle ? "opacity-0 pointer-events-none" : "opacity-100"}`}>{controls}</div>
          {guessing && secondsLeft !== null && (
            <div
              className={`min-w-28 text-center rounded-2xl px-5 py-2 font-black text-6xl tabular-nums backdrop-blur ${
                secondsLeft <= 10 ? "bg-red-600/90 text-white animate-pulse" : "bg-black/60 text-white"
              }`}
            >
              {secondsLeft}
            </div>
          )}
        </div>

        {confirmEnd && (
          <div className="absolute top-24 inset-x-0 flex justify-center pointer-events-none">
            <div className="bg-amber-600 text-white font-bold text-lg rounded-xl px-5 py-2 shadow-lg">Trykk mellomrom igjen for å avslutte runden</div>
          </div>
        )}

        {/* Bottom: who has answered, and the room code for latecomers */}
        {guessing && (
          <div className="absolute bottom-0 inset-x-0 flex items-end justify-between gap-4 p-4 bg-linear-to-t from-black/80 to-transparent">
            <div className="flex flex-col gap-2 min-w-0">
              <div className="text-white font-black text-xl drop-shadow">
                {answered} / {online.length} <span className="text-slate-300 font-semibold text-base">har svart</span>
              </div>
              <ul className="flex flex-wrap gap-1.5">
                {state.players.map((p) => (
                  <li
                    key={p.id}
                    className={`flex items-center gap-1.5 rounded-full pl-2 pr-3 py-1 text-sm font-semibold backdrop-blur transition-colors ${
                      p.hasGuessed ? "bg-green-600/90 text-white" : "bg-black/60 text-slate-300"
                    } ${p.connected ? "" : "opacity-40"}`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: playerColor(p.id) }} />
                    {p.name}
                    {p.hasGuessed && " ✓"}
                  </li>
                ))}
              </ul>
            </div>
            <div className="shrink-0">{roomCode}</div>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="h-dvh flex flex-col overflow-hidden">
      <header className="shrink-0 flex items-center justify-between gap-4 px-5 py-3 bg-slate-800 border-b border-slate-700">
        <div className="text-white font-black text-xl">
          {state.status === "finished" ? "Ferdig!" : `Runde ${state.round + 1} / ${state.totalRounds}`}
        </div>
        <div className="text-slate-400 text-sm hidden sm:block">
          Bli med: <span className="font-mono text-yellow-400 font-bold text-lg tracking-widest">{state.code}</span>
        </div>
        {controls}
      </header>

      {state.status === "round_results" && state.reveal && (
        <HostReveal state={state} reveal={state.reveal} elapsed={revealElapsed} />
      )}

      {state.status === "finished" && state.final && (
        <div className="flex-1 overflow-y-auto">
          <div className="px-4 py-8">
            <Podium rows={state.final} elapsed={finalElapsed} />
          </div>
        </div>
      )}
    </main>
  );
}

/** The TV's reveal, in three steps timed from the server's `revealedAt`. */
function HostReveal({ state, reveal, elapsed }: { state: RoomState; reveal: Reveal; elapsed: number }) {
  const stage = revealStage(elapsed);
  const { correct } = reveal;
  const date = `${correct.month ? `${MONTHS[correct.month - 1]} ` : ""}${correct.year ?? ""}`.trim();

  // Farthest guess first, closest last, for suspense.
  const guesses = reveal.rows
    .filter((r) => r.score.guess?.lat != null && r.score.guess.lng != null)
    .sort((a, b) => (b.score.distanceKm ?? 0) - (a.score.distanceKm ?? 0))
    .map((r) => ({ id: r.playerId, name: r.name, lat: r.score.guess!.lat!, lng: r.score.guess!.lng!, color: playerColor(r.playerId) }));
  const perPin = REVEAL_PINS_MS / Math.max(1, guesses.length + 1);
  const shown = stage === "photo" ? 0 : stage === "scores" ? guesses.length : Math.min(guesses.length, Math.floor((elapsed - REVEAL_PHOTO_MS) / perPin));

  // Pips as pins land, and a little fanfare for the standings.
  useEffect(() => {
    if (shown > 0 && stage === "pins") beep(600 + shown * 40, 70, 0.12);
  }, [shown, stage]);
  useEffect(() => {
    if (stage === "pins") beep(700, 160);
    if (stage === "scores" && !reveal.isLastRound) {
      beep(660, 120);
      setTimeout(() => beep(990, 260), 130);
    }
  }, [stage, reveal.isLastRound]);

  const answerBlock = (big: boolean) => (
    <div className="min-w-0">
      {date && <div className={`text-green-400 font-black capitalize ${big ? "text-7xl drop-shadow-lg" : "text-3xl"}`}>{date}</div>}
    </div>
  );

  if (stage === "photo") {
    return (
      <div className="relative flex-1 min-h-0 bg-black">
        {state.media?.type === "image" && <img src={state.media.url} alt="" className="absolute inset-0 w-full h-full object-contain" />}
        {state.media?.type === "video" && (
          <video src={state.media.url} className="absolute inset-0 w-full h-full object-contain" autoPlay loop muted playsInline />
        )}
        <div className="page-transition absolute bottom-0 inset-x-0 p-10 bg-linear-to-t from-black/90 via-black/60 to-transparent">
          <div className="text-slate-300 text-xl font-semibold uppercase tracking-widest mb-2">Fasit</div>
          {answerBlock(true)}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 grid lg:grid-cols-[1fr_460px]">
      <div className="min-h-[50dvh]">
        <ResultMap
          answer={correct.lat !== null && correct.lng !== null ? { lat: correct.lat, lng: correct.lng } : null}
          guesses={guesses}
          shown={shown}
        />
      </div>
      <aside className="bg-slate-900 border-l border-slate-700 p-5 flex flex-col gap-4 overflow-y-auto">
        <div className="bg-slate-800 rounded-xl overflow-hidden">
          {state.media?.type === "image" && <img src={state.media.url} alt="" className="w-full aspect-video object-cover" />}
          <div className="p-4">{answerBlock(false)}</div>
        </div>
        {stage === "scores" && reveal.isLastRound ? (
          // No standings after the last round: the podium is the big reveal.
          <div className="page-transition text-center py-6">
            <div className="text-6xl mb-3">🏆</div>
            <div className="text-white font-black text-3xl">Og nå… sluttresultatet!</div>
          </div>
        ) : stage === "scores" ? (
          <RoundStandings rows={reveal.rows} big animate />
        ) : (
          <div className="text-slate-400 text-xl text-center animate-pulse py-6">
            {shown} / {guesses.length} gjetninger…
          </div>
        )}
      </aside>
    </div>
  );
}
