"use client";

import { useEffect, useState } from "react";
import { points } from "@/lib/format";

/** A number that counts from `from` to `to`, easing out. */
export default function CountUp({ from = 0, to, ms = 1200, prefix = "" }: { from?: number; to: number; ms?: number; prefix?: string }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    let frame = 0;
    const start = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / ms);
      setValue(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [from, to, ms]);
  return <>{prefix}{points(value)}</>;
}
