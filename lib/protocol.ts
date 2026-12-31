// Shapes shared by the socket server (server/) and the pages (app/).

export type RoomStatus = "lobby" | "round_active" | "round_results" | "finished";

/** One round as the host sets it up. Answers never leave the server for players until the reveal. */
export interface MediaItem {
  id: string;
  url: string;
  label: string;
  type: "image" | "video";
  lat: number | null;
  lng: number | null;
  year: number | null;
  month: number | null;
}

export interface Guess {
  lat: number | null;
  lng: number | null;
  year: number;
  month: number;
}

export interface RoundScore {
  round: number;
  guess: Guess | null;
  distanceKm: number | null;
  location: number;
  year: number;
  month: number;
  total: number;
}

export interface PlayerView {
  id: string;
  name: string;
  connected: boolean;
  totalScore: number;
  hasGuessed: boolean;
}

export interface RevealRow {
  playerId: string;
  name: string;
  connected: boolean;
  totalScore: number;
  prevRank: number | null;
  score: RoundScore;
}

export interface Reveal {
  correct: { lat: number | null; lng: number | null; year: number | null; month: number | null };
  rows: RevealRow[];
  isLastRound: boolean;
  /** Server clock (ms) when the reveal started; TV and phones time its steps from this. */
  revealedAt: number;
}

export interface FinalRow {
  playerId: string;
  name: string;
  connected: boolean;
  totalScore: number;
  /** Points per round; null for rounds played before the player joined. */
  rounds: (number | null)[];
}

export interface RoomState {
  code: string;
  status: RoomStatus;
  round: number;
  totalRounds: number;
  timerSeconds: number;
  /** Server clock (ms). Guessing opens at startsAt, after the 3-2-1 countdown. */
  startsAt: number | null;
  endsAt: number | null;
  serverNow: number;
  media: { url: string; type: "image" | "video" } | null;
  yearRange: [number, number];
  players: PlayerView[];
  you: { id: string; name: string; guess: Guess | null } | null;
  reveal: Reveal | null;
  final: FinalRow[] | null;
  /** Server clock (ms) when the final standings started; the podium is timed from this. */
  finishedAt: number | null;
  /** Only sent to the host. */
  host: { media: MediaItem[] } | null;
}

export type Ack<T = object> = (res: ({ ok: true } & T) | { ok: false; error: string }) => void;

export const COUNTDOWN_MS = 3000;

/** The TV's reveal: photo with the answer, then pins on the map, then the standings. Phones show scores at the end. */
export const REVEAL_PHOTO_MS = 3000;
export const REVEAL_PINS_MS = 4000;
export const REVEAL_MS = REVEAL_PHOTO_MS + REVEAL_PINS_MS;
/** After the last round's pins the server waits this long, then goes to the final podium. */
export const LAST_ROUND_PAUSE_MS = 2000;

/** The final podium on the TV: third, second, then the winner, then everyone. Phones wait for FINAL_MS. */
export const FINAL_THIRD_MS = 1500;
export const FINAL_SECOND_MS = 3500;
export const FINAL_FIRST_MS = 6000;
export const FINAL_MS = 8500;

export type RevealStage = "photo" | "pins" | "scores";
export function revealStage(elapsedMs: number): RevealStage {
  if (elapsedMs < REVEAL_PHOTO_MS) return "photo";
  if (elapsedMs < REVEAL_MS) return "pins";
  return "scores";
}
export const TIMER_CHOICES = [0, 30, 60, 90, 120];
export const NAME_MAX = 24;
