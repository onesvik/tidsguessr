// localStorage can throw (private mode, blocked storage); the game should still work without it.

export function load<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function remove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {}
}

export const playerKey = (code: string) => `tidsguessr:player:${code.toUpperCase()}`;
export const HOST_KEY = "tidsguessr:host";
export const PIN_KEY = "tidsguessr:pin";
export const PACK_KEY = "tidsguessr:pack";

export interface PlayerSession {
  token: string;
  name: string;
}

export interface HostSession {
  code: string;
  hostToken: string;
}

/** The pack the host chose for a room; its photos stay hidden on the TV until "edit". */
export interface SelectedPack {
  code: string;
  slug: string;
  name: string;
}
