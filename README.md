# Coup — كوب

A React Native mobile adaptation of the bluffing card game **Coup** for
playing with friends — each player installs the app on their own device
and everyone joins the same room with a 4-letter code. 2–6 players.

Arabic + English. A felt card table with animal avatars, illustrated
cyborg cards, a neon home screen lit by the five characters' colours, and
voiced characters that announce their own actions.

**Also plays Secret Hitler** (5–10 players): pick it on the Home screen,
then create a room or play offline against 4–9 bots. See
[Secret Hitler](#secret-hitler) below.

**Play in the browser:** [homeo26.github.io/coup-game](https://homeo26.github.io/coup-game/)
— the same app as a mobile web app. Open it on any phone, add it to the
home screen, and it runs full screen like the native build; games against
bots keep working offline once it has loaded. Web and app players can sit
at the same table.

## Screenshots

| Home | The table | Deck tracker | Table chat |
|:---:|:---:|:---:|:---:|
| ![Home](docs/screenshots/home.png) | ![The table](docs/screenshots/table.png) | ![Deck tracker](docs/screenshots/tracker.png) | ![Table chat](docs/screenshots/chat.png) |

| Lobby | Game history | Final standings | العربية |
|:---:|:---:|:---:|:---:|
| ![Lobby](docs/screenshots/lobby.png) | ![History](docs/screenshots/history.png) | ![Standings](docs/screenshots/standings.png) | ![Arabic](docs/screenshots/arabic.png) |

## How multiplayer works

```mermaid
flowchart LR
    subgraph Devices["📱 Player devices (2–6)"]
        A[Player A — host]
        B[Player B]
        C[Player C…]
    end
    subgraph Firebase["🔥 Firebase (coup-game-rooms)"]
        FS[("Firestore
coup_rooms/{code}")]
    end
    A -->|"create room → code"| FS
    B -->|"join by code"| FS
    C -->|"join by code"| FS
    FS -->|"live snapshots"| Devices
```

Rooms are shareable as links — `https://coup-game-rooms.web.app/join/ABCD`
opens straight into the app (or offers the install), so nobody has to
dictate a code. The web app shares its own address instead
(`https://homeo26.github.io/coup-game/?code=ABCD`), which opens the room
in the browser. The host can also set a **30s or 60s turn timer**; when it
expires the table moves on by itself instead of stalling.

No backend server. The full `GameState` lives in a single Firestore doc
as JSON; every move runs the **pure rules engine** locally and commits
the resulting state in a transaction (optimistic concurrency — stale
moves validate against the fresh state and no-op). Hidden cards are
hidden by the UI, not the wire — fine for friendly games.

Storage is self-cleaning: the last player to leave a game deletes the
room doc, and every room creation sweeps rooms older than 24 hours —
no server-side garbage collector needed.

**Offline mode**: play against 1–5 bots with no connection at all — the
same engine runs in-memory and a shared bot policy (`src/ai.ts`) gives
each bot a personality: they hold grudges, gang up on the leader, bluff,
count the cards they can see, and take a moment to think before acting.
The bots are a named cast (`src/personas.ts`) — Rami hoards then coups the
leader, Layla bluffs on a coin flip, Nabil challenges too much, Hind holds
grudges, Sami plays quietly — each with a fixed avatar and a dossier you
can read before you sit down. Offline tables can run a turn clock too
(Settings › Play), and *Bot tells* (off by default) makes a bluffing bot
give a small sign.

**Every choice says what it costs you**: the action sheet reads in coins
and icons rather than paragraphs (`+3`, `−7`, a target pip), and a response
window spells out what you are committing to — *Challenge* carries "1 card"
if you are wrong, *Claim Captain to block* says the actor may challenge you
back, and passing is labelled for its window ("Believe them", "Don't
block", "Accept the block").

**Voices in both languages**: the five characters announce their own
actions and react to how a claim resolved — gloating when it was proven,
owning up when the bluff was caught — in English or Arabic, following the
app's language.

**A card to send afterwards**: the results screen is a shareable image —
winner, finish order with coins collected, and the game's highlights
(bluffs called, coins stolen, times caught) — rasterised and handed to the
OS share sheet.

**Table skins**: the table's surface (`src/skins.ts`) can be the crimson
card room or a majlis — an oxblood carpet in a brass frame. Surface only:
a skin never touches a card, a seat or a rule.

**At the table**: everyone sits around a felt table — animal avatar,
coins, and a card fan; your own two cards face up in front of you. Dead
cards collect in solitaire-style piles per character, cards are dealt
from the Court with an animation, the active seat's ring breathes, and
each character announces its action in its own voice.

## Secret Hitler

The second game shares the app's rooms, chat, timer and offline mode.
Home and Rules have a Coup / Secret Hitler switch, and a room records
which game it plays (`kind` on the Firestore doc).

- `src/sh/engine.ts`: a pure reducer like the Coup engine. Roles by
  player count, elections and term limits, the election tracker and
  chaos policy, the President / Chancellor legislative session, veto at
  five fascist policies, and the powers by player count (investigate,
  special election, policy peek, execution). `src/sh/engine.test.ts`
  covers every rule and fuzzes 3000 random games.
- `src/sh/ai.ts`: bots that only use what their seat may know (own
  role, known teammates, own investigations, the public record).
  `src/sh/ai.test.ts` plays 2400 all-bot games, checks no bot reads
  hidden information, and prints the win rates (liberals win about
  half).
- `src/sh/SHGameScreen.tsx` and `src/sh/components/`: the table (both
  policy tracks, seats, ballots, policy cards, powers, role card,
  game-over roster). `src/sh/SHRules.tsx` holds the rules, and
  `src/sh/i18n.ts` the English and Arabic strings.
- `src/games.ts` routes room creation, moves and replays to the right
  engine.

House rule: if Hitler leaves an online game, the liberals win.

## The rules engine

**Full game specification lives in [GAME.md](GAME.md)** — rules,
characters, state machine, edge-case semantics, and the multiplayer
protocol, complete enough to reconstruct the game from scratch.

`src/engine/` is a dependency-free TypeScript reducer implementing the
complete rule set:

- Income / Foreign Aid / **Coup** (mandatory at 10+ coins, unstoppable)
- **Duke** Tax · **Assassin** Assassinate · **Captain** Steal ·
  **Ambassador** Exchange · **Contessa** blocks assassination
- Challenges on any claim (actions *and* blocks) with the
  reshuffle-and-replace rule for proven claims
- Correct coin semantics: a successfully *challenged* action refunds its
  cost; a successfully *blocked* one does not (the assassin's fee burns)
- Steal takes `min(2, target coins)`; the target-challenges-a-real-assassin
  double-loss is handled; forfeits keep windows consistent

`npm test` runs 100+ assertions covering every branch.
`scripts/integration.test.ts` replays a full game through the Firestore
emulator under the production security rules.

## Stack

- **Expo 57 / React Native 0.86** (Fabric), Expo Router, TypeScript strict
- **Reanimated 4** — press feedback (`Pressy`), card reveals, panel
  transitions; deliberately subtle
- **react-native-pager-view** — Play / Rules / More tabs all mounted at
  once, nothing re-mounts on tab change
- **firebase (web SDK)** — Firestore only, no native Firebase modules
- **react-native-svg** — role emblems and coin art, crisp at any size
- Cairo (Arabic) + Poppins (Latin) fonts; manual RTL (`I18nManager`
  pinned to LTR, `row-reverse`/`textAlign` per component)

## Development

```bash
npm install
npx expo run:android          # or run:ios

# engine tests
npm test

# local end-to-end against the Firestore emulator
firebase emulators:start   # uses firebase.json + .firebaserc (coup-game-rooms)
EXPO_PUBLIC_FIRESTORE_EMULATOR=10.0.2.2:8080 npx expo run:android
FIRESTORE_EMULATOR=localhost:8080 npx tsx scripts/integration.test.ts
FIRESTORE_EMULATOR=localhost:8080 npx tsx scripts/bot.ts auto CODE Bot1
```

`scripts/bot.ts` is a headless player (join / auto-play / scripted
one-shot moves) used for multiplayer testing.

### Web app

```bash
npm run web          # dev server
npm run build:web    # static build in dist/
```

The web build is the same Expo Router app through react-native-web.
Native-only pieces have `.web.tsx` / `.web.ts` stand-ins: the tab pager
(`src/components/Pager.web.tsx`, a scroll-snapped ScrollView) and sharing
(`src/share.web.ts`: the Web Share API, else the clipboard or a
download). `scripts/web-postbuild.js` adds a `404.html` fallback (so
`/coup-game/join/ABCD` still boots the app) and a service worker that
precaches the app for offline play. `public/` holds the HTML shell, the
web manifest and the home-screen icons.

Every push to `main` builds and deploys it to GitHub Pages
(`.github/workflows/pages.yml`).

## Releases

```bash
./scripts/release.sh
```

Produces in `release-out/`:

- `Coup-vX.Y.Z-arm64.apk` — slim arm64-v8a APK (recommended)
- `Coup-vX.Y.Z-universal.apk` — all ABIs (older devices, emulators)
- `Coup-vX.Y.Z.ipa` — unsigned iOS device build for sideloading

## Firestore rules

The game has its **own Firebase project** (`coup-game-rooms`) — fully
separate from the Lawazem apps. Rules live in this repo's
`firestore.rules` (public read/write with structure + size validation,
10-player cap; each game enforces its own cap in the client) and deploy with:

```bash
firebase deploy --only firestore:rules
```

## Credits

Sound effects: synthesised for the game from scratch
([scripts/sfx/synth.py](scripts/sfx/synth.py)): qanun-like plucks tuned to the
soundtrack's D Hijaz, darbuka strokes, coins and cards, in one shared room.
Avatars from [Kenney](https://kenney.nl)'s *Animal Pack* (CC0, public domain). Music: composed for the game ([scripts/music/](scripts/music/README.md)): three cues on one
leitmotif, scored in code, rendered with the MuseScore General soundfont (MIT) and
re-performed by [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT).

Secret Hitler is designed by Max Temkin, Mike Boxleiter and Tommy
Maranges (Goat, Wolf & Cabbage) and released under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
([secrethitler.com](https://www.secrethitler.com)). This adaptation is
unofficial and non-commercial; its rules text and art are our own.

Character voices: generated with [Chatterbox](https://github.com/resemble-ai/chatterbox)
(Resemble AI, MIT), each character cloned from one reference speaker in
[LibriTTS-R](https://www.openslr.org/141/) (CC BY 4.0), Google
[FLEURS](https://huggingface.co/datasets/google/fleurs) (CC BY 4.0) or the
[Arabic Speech Corpus](https://huggingface.co/datasets/MBZUAI/ArVoice) via ArVoice
(CC BY 4.0). `scripts/voices/run.sh` regenerates them: several takes per line,
and the take Whisper hears most accurately (then the most natural one, by
UTMOS) is kept.

## License

Private. Coup game design by Rikki Tahta / Indie Boards & Cards — this
is an unofficial fan adaptation for personal use.
