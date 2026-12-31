"use client";

import { useEffect } from "react";
import CountUp from "./CountUp";
import { FinalStandings } from "./Standings";
import { FINAL_FIRST_MS, FINAL_MS, FINAL_SECOND_MS, FINAL_THIRD_MS, type FinalRow } from "@/lib/protocol";
import { playerColor } from "@/lib/colors";
import { beep } from "@/lib/sound";

const SLOTS = [
  // Shown left to right: second, first, third.
  { place: 1, at: FINAL_SECOND_MS, height: "h-44", medal: "🥈", tone: "from-slate-300/30 to-slate-500/20 border-slate-300/50" },
  { place: 0, at: FINAL_FIRST_MS, height: "h-60", medal: "🥇", tone: "from-yellow-400/40 to-amber-600/20 border-yellow-400/70" },
  { place: 2, at: FINAL_THIRD_MS, height: "h-32", medal: "🥉", tone: "from-orange-400/30 to-orange-700/20 border-orange-400/50" },
];

/** The TV's final: third, second and first place one at a time, then confetti and the full list. */
export default function Podium({ rows, elapsed }: { rows: FinalRow[]; elapsed: number }) {
  const shown = SLOTS.filter((s) => rows[s.place] && elapsed >= s.at).length;
  const done = elapsed >= FINAL_MS;
  const winnerOut = elapsed >= FINAL_FIRST_MS;

  useEffect(() => {
    if (shown === 0) return;
    if (winnerOut) {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 180, 0.22), i * 120));
    } else {
      beep(440 + shown * 110, 200);
    }
  }, [shown, winnerOut]);

  return (
    <div className="relative flex flex-col gap-8 w-full">
      {winnerOut && <Confetti />}
      <h1 className="text-center text-5xl font-black text-white">{winnerOut && rows[0] ? `Gratulerer, ${rows[0].name}! 🎉` : "Og vinneren er…"}</h1>

      <div className="grid grid-cols-3 gap-4 items-end max-w-3xl mx-auto w-full">
        {SLOTS.map((s) => {
          const row = rows[s.place];
          const out = row && elapsed >= s.at;
          return (
            <div key={s.place} className="flex flex-col items-center gap-3">
              {out ? (
                <div className="page-transition flex flex-col items-center gap-1 text-center min-w-0 w-full">
                  <div className={s.place === 0 ? "text-7xl" : "text-5xl"}>{s.medal}</div>
                  <div className={`font-black text-white truncate max-w-full ${s.place === 0 ? "text-4xl" : "text-2xl"}`}>
                    <span className="inline-block w-3 h-3 rounded-full mr-2 align-middle" style={{ background: playerColor(row.playerId) }} />
                    {row.name}
                  </div>
                  <div className={`font-black tabular-nums ${s.place === 0 ? "text-yellow-400 text-3xl" : "text-slate-200 text-xl"}`}>
                    <CountUp to={row.totalScore} ms={900} />
                  </div>
                </div>
              ) : (
                <div className="text-5xl text-slate-600 font-black">{row ? "?" : ""}</div>
              )}
              <div
                className={`w-full ${s.height} rounded-t-2xl border-t-4 bg-linear-to-b ${s.tone} flex items-start justify-center pt-3 transition-opacity duration-500 ${
                  row ? "" : "opacity-20"
                }`}
              >
                <span className="text-white/70 font-black text-4xl">{s.place + 1}</span>
              </div>
            </div>
          );
        })}
      </div>

      {done && (
        <div className="page-transition max-w-2xl mx-auto w-full">
          <FinalStandings rows={rows} hideWinner />
        </div>
      )}
    </div>
  );
}

const CONFETTI_COLORS = ["#ef4444", "#ffffff", "#3b82f6", "#facc15", "#22c55e"];

// A fixed pseudo-random spread, made once, so the pieces are the same on every render.
const rand = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};
const PIECES = Array.from({ length: 90 }, (_, i) => ({
  left: rand(i) * 100,
  delay: rand(i + 100) * 1.2,
  duration: 2.6 + rand(i + 200) * 1.8,
  size: 6 + rand(i + 300) * 8,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
  spin: rand(i + 400) > 0.5 ? 1 : -1,
}));

function Confetti() {
  const pieces = PIECES;
  return (
    <div className="pointer-events-none fixed inset-0 z-[1500] overflow-hidden" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="tg-confetti"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.45,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            ["--spin" as string]: p.spin,
          }}
        />
      ))}
    </div>
  );
}
