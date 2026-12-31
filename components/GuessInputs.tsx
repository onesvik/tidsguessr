"use client";

import { useState } from "react";
import { MONTHS, MONTHS_SHORT } from "@/lib/months";

const stepBtn =
  "w-11 h-11 shrink-0 rounded-xl bg-slate-800 border border-slate-600 text-white text-2xl font-bold active:bg-slate-700 disabled:opacity-40";

/** − 1987 + on one row. */
export function YearStepper({
  value, onChange, range, disabled,
}: { value: number; onChange: (y: number) => void; range: [number, number]; disabled?: boolean }) {
  const [lo, hi] = range;
  const set = (y: number) => onChange(Math.min(hi, Math.max(lo, y)));
  return (
    <div className="flex items-center gap-1.5 flex-1 min-w-0">
      <button type="button" className={stepBtn} onClick={() => set(value - 1)} disabled={disabled || value <= lo} aria-label="Ett år tidligere">−</button>
      <div className="flex-1 text-center text-3xl font-black font-mono text-white tabular-nums">{value}</div>
      <button type="button" className={stepBtn} onClick={() => set(value + 1)} disabled={disabled || value >= hi} aria-label="Ett år senere">+</button>
    </div>
  );
}

export function YearSlider({
  value, onChange, range, disabled,
}: { value: number; onChange: (y: number) => void; range: [number, number]; disabled?: boolean }) {
  const [lo, hi] = range;
  return (
    <div className="flex items-center gap-2 text-slate-500 text-xs tabular-nums">
      <span>{lo}</span>
      <input
        type="range"
        min={lo}
        max={hi}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        aria-label="År"
        className="flex-1 accent-blue-500 h-7"
      />
      <span>{hi}</span>
    </div>
  );
}

/** A button showing the month; tapping it opens a sheet with all twelve. */
export function MonthSelect({
  value, onChange, disabled,
}: { value: number; onChange: (m: number) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-label={`Måned: ${MONTHS[value - 1]}`}
        className="h-11 shrink-0 min-w-24 px-3 rounded-xl bg-slate-800 border border-slate-600 text-white font-bold capitalize flex items-center justify-between gap-2 active:bg-slate-700 disabled:opacity-40"
      >
        {MONTHS_SHORT[value - 1]}
        <span className="text-slate-400 text-xs">▼</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[2500] flex flex-col justify-end bg-black/60" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="Velg måned"
            className="bg-slate-900 border-t border-slate-700 rounded-t-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-slate-400 text-xs uppercase tracking-wide font-semibold mb-3 text-center">Måned</div>
            <div className="grid grid-cols-4 gap-2" role="radiogroup">
              {MONTHS_SHORT.map((m, i) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={value === i + 1}
                  onClick={() => {
                    onChange(i + 1);
                    setOpen(false);
                  }}
                  className={`h-12 rounded-xl font-bold capitalize transition-colors ${
                    value === i + 1 ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-200 active:bg-slate-700"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
