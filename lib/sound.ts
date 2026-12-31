// Short beeps for the TV, made with Web Audio so there are no sound files.
// Browsers only allow audio after a click or key press, so the context is opened on the first one.

let ctx: AudioContext | null = null;
let muted = false;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  const open = () => {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
  };
  window.addEventListener("pointerdown", open);
  window.addEventListener("keydown", open);
  return () => {
    window.removeEventListener("pointerdown", open);
    window.removeEventListener("keydown", open);
  };
}

export function setMuted(m: boolean) {
  muted = m;
}

export function beep(freq = 660, ms = 140, volume = 0.25) {
  if (muted || !ctx || ctx.state !== "running") return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  const t = ctx.currentTime;
  // Quick fade in and out, so it doesn't click.
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + ms / 1000 + 0.02);
}
