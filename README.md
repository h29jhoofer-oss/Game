# The Hollow Depths

A pixel-art dungeon crawler played like a hand of cards. Three years ago the King's castle
sank into the hill in a single night. Go down after it.

## Play

**In your browser:** https://h29jhoofer-oss.github.io/Game/

**Offline:** download [`hollow_depths.html`](hollow_depths.html) and double-click it. It is one
self-contained file — no install, no internet needed. Progress is saved in that browser.

## Controls

| Key | Action |
|---|---|
| Arrows / WASD | move |
| Space | dash (in a fight: strike) |
| 1–9 | play a move card |
| Space, in the glow | parry |
| E | interact · I pack · L codex · T swap off-hand · F lamp oil · H talk to the wisp |
| / | whisper a secret word |

On a phone or tablet, use the on-screen buttons.

Some words only work in the right place, or at the right hour. Read the codex.

---

# SCRAPPERS

A fast 2–4 player shooter where **losing a round makes you stronger**. The last one standing wins the
round, and everyone else picks one of five upgrade cards: bouncy bullets, explosions, shields that
reflect, revives and more. Cards stack, builds get ridiculous, and the first player to win 5 rounds
takes the match. The arenas grow with the number of players, and the camera zooms to keep everyone
in view.

**Play:** https://h29jhoofer-oss.github.io/Game/scrappers/

- **Play friends:** click *Host a game*, copy the link, and send it to up to 3 people. Everyone who
  opens it shows up in your lobby (friends can also type the 5-letter room code into the *Join game*
  box on the menu); fill empty seats with bots if you like, then press *Start match*.
  It runs peer-to-peer in the browser (your browser hosts the room), so no accounts or installs are
  needed. If someone leaves mid-match, the rest keep playing.
- **Practice vs bots:** 1–3 bots, Easy, Normal or Hard.

| Input | Action |
|---|---|
| A / D | move |
| W / Space | jump (also wall-jump) |
| Mouse | aim |
| Hold left click | show where your shot will go (bounces and drop included) |
| Release left click | shoot |
| Right click / Shift | block (stops every bullet for a split second, then cools down) |
| R | reload |
| M | mute |
| Esc | leave the match |

Gamepads work too. Winning earns XP, and levelling up unlocks hats.

Online play uses WebRTC through [PeerJS](https://peerjs.com) (MIT, bundled in `scrappers/`) and its
free public matchmaking server. Some school or office networks block peer-to-peer connections. If a
friend can't connect, try a different network.

Tests: `node tests/scrappers.js` (needs Playwright).
