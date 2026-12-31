# TidsGuessr

Multiplayer party game: everyone sees the same photo or video and guesses **where** (pin on a map) and **when** (year + month) it was taken. Closest guess wins the round. Built for 17. mai 2026.

## Setup

Needs Node.js 20+.

```bash
npm install
npm run dev
```

The terminal shows the host link (`http://localhost:3000/admin`), the address players use, and a QR code for it. Players must be on the same WiFi as the host machine. The map needs internet.

For a faster game night, run a production build: `npm run build && npm start`.

Optional: copy `.env.example` to `.env` and set `ADMIN_PIN` so only you can host, upload and load packs.

## How to play

1. **Host** opens `/admin` on the laptop connected to the TV and clicks **Opprett rom**.
2. **Players** scan the QR code on the screen (or type the address and the 4-letter room code) and pick a name.
3. Host adds rounds: drop photos and videos in, or load a saved pack. Location and date are read from the photo when it has them; check them, and fill in what's missing (marked in orange).
4. Host picks a time per round and clicks **Start spill**.
5. Each round: 3-2-1, then the photo shows on the TV. Phones are the controller: players drop a pin on the map, pick year and month, and send. Whatever is set when time runs out still counts, even if not sent. The round ends early once everyone has answered.
6. After each round the TV reveals in steps: the photo with the answer, then everyone's pins drop onto the map, then the standings count up. Phones stay on "look at the TV" until the standings show, then show the player's own points. The host moves on with **Neste runde** (or skips the reveal with **Hopp til poeng**). The last round shows no standings: after the pins it goes straight to the final podium on its own.
7. At the end the TV builds a podium: third, second, then the winner with confetti, then the full list. Phones wait for it, then show the player's own place. **Vis hele lista** (or Space) skips the podium; **Spill igjen** starts a new game with the same players.

On the TV, host buttons fade out when the mouse is still. Keys: **Space** skip the reveal or podium / next round (during a round: press twice to end it early), **F** fullscreen, **M** sound on/off.

Phones that lock, lose WiFi or refresh rejoin on their own, with their points. The host screen can be refreshed too; the room waits up to 15 minutes for the host to come back. Players can join mid-game.

### Scoring

| Part     | Max  | Rule                                                       |
| -------- | ---- | ---------------------------------------------------------- |
| Location | 5000 | Full within 50 m; ~3000 at 10 km, ~1000 at 100 km, ~200 at 400 km |
| Year     | 2500 | Zero once you're 10+ years off                             |
| Month    | 500  | Full for the exact month, half for one off (des–jan counts) |

## Photos and privacy

- Photos are re-encoded on upload: GPS and date metadata are removed (after reading them for the answers), HEIC becomes JPEG, and large photos are scaled down.
- Players get each round's photo from an address that reveals nothing (`/m/<room>/<round>`), and only once that round has started.
- Videos are stored as uploaded, including any metadata. `.mov` from iPhones often won't play on Android; use `.mp4` if you can.
- `public/uploads/` and `public/presets/` are gitignored, so personal photos stay out of the repo.

## Packs

**Lagre som pakke** under the media list saves the current rounds, with answers, to `public/presets/<name>/`. Saved packs show up at the top of the media section. To use a pack on another machine, copy its folder.

## Code map

- `server.ts` – HTTP server: Next.js, Socket.IO, media files.
- `server/game.ts` – rooms, players, rounds and scoring. The server sends each screen its full state, so a reconnect just picks up from there.
- `server/media.ts` – EXIF reading, HEIC conversion, metadata removal, safe paths.
- `lib/protocol.ts` – the state and payload shapes shared by server and pages.
- `app/admin/` – host screen (setup, then the TV view). `app/game/[roomCode]/` – player screen.
