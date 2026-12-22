# MetroDuel

A standalone iOS rhythm-battle game built with Expo / React Native. Guess or tap the tempo to out-play a four-tier AI ladder, or pass the phone for local hot-seat duels. Ported from the instrumenttuner web Duel engine.

## Stack

Expo SDK 57 · TypeScript (strict) · Expo Router · NativeWind v4 · Zustand · react-native-mmkv · react-native-audio-api · expo-haptics · env-gated AdMob · Jest + React Native Testing Library · Maestro · EAS.

## How to play

The menu has **Play**, **Stats** and **Settings**. Play opens match setup, where you pick a game mode and an opponent.

**Game modes**

- **Tap the BPM:** a tempo (40–200 BPM) appears; tap it four times. Your answer is the tempo of your taps.
- **Guess the BPM:** listen to eight clicks (one replay) and dial in the number.

**Opponents**

- **Solo vs AI:** you against one of four AI tiers, Rookie, Regular, Pro and Maestro. Beating a tier unlocks the next.
- **Hot-seat:** two players on one phone. A look-away screen hides each turn until that player presses Ready.

**A match**

- Both players start on 160 HP and answer the same target each round. The answer closer to the target wins the round; an equal distance is a tie and nobody takes damage.
- The loser takes the gap between the two distances, times the winner's multiplier. A player's multiplier is 1 plus the rounds they have won, so a lead snowballs.
- The match ends when a player reaches 0 HP. **Exit** leaves it early, after asking; an unfinished match isn't saved, except after a Second Wind (below).
- **Second Wind** (solo only, once per match): when you would lose and ads can play, watch a rewarded ad to come back on 80 HP. Until the revived match ends, the defeat stands: leave or close the app and it counts as a loss.

**Stats** keeps matches played, hot-seat matches, your current and best solo win streak, a win–loss record per AI tier and across the ladder, and the last 20 matches. **Settings** has Sound (while it is off, Listen is silent and guess mode becomes a blind guess), Haptics (a light vibration on each tap of the tap pad), a Privacy options row when your ad-consent region requires one, and Reset stats. Resetting also re-locks the AI ladder, because unlocks come from tier wins.

Stats and settings live on the device (MMKV) and survive a relaunch. There is no account and no backend.

## Requirements

- Node ^20.19.4, ^22.13.0 or >=24.3.0 (React Native 0.86 `engines`; CI uses 22)
- pnpm (this repo is pnpm-only — never npm or yarn)
- For device runs: an EAS dev build. The native modules (MMKV, audio-api, ads) do **not** run in Expo Go.

## Getting started

```sh
pnpm install
pnpm start        # Metro dev server (needs a dev build on device for native modules)
```

## Scripts

| Script                              | What it does                                                     |
| ----------------------------------- | ---------------------------------------------------------------- |
| `pnpm start`                        | Start the Metro dev server                                       |
| `pnpm ios` / `pnpm android`         | Start with the native platform target                            |
| `pnpm web`                          | Start for the browser (previews only; no ads SDK on web)         |
| `pnpm test`                         | Jest + RNTL with coverage (100% on `src/lib/**`, `src/hooks/**`) |
| `pnpm typecheck`                    | `tsc --noEmit`                                                   |
| `pnpm lint`                         | ESLint (expo flat config + strict TS)                            |
| `pnpm format` / `pnpm format:check` | Prettier write / check                                           |

## Environment

Copy `.env.example` to `.env.local` and fill in as needed. Every value is optional.

| Variable                            | Gates                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_ADMOB_IOS_APP_ID`      | The AdMob app ID. Unset, `app.config.js` uses Google's sample ID so dev builds launch. |
| `EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID` | The post-match interstitial unit.                                                      |
| `EXPO_PUBLIC_ADMOB_REWARDED_ID`     | The Second Wind rewarded unit.                                                         |

If any one of them is empty, ads are fully off: no ad code path runs and the ads library is never loaded. Dev, CI, Jest and Maestro all run that way.

## Architecture

```
src/
  app/            Expo Router routes: thin files that pass singletons and native hooks to screens
    _layout.tsx   root stack and theme; starts the ads consent flow (retried if it failed)
    index.tsx     the menu
    match.tsx     a match (MatchScreen + meta store + appAds + useMatchPlayback + useTapHaptic)
    stats.tsx     StatsScreen over the meta store
    settings.tsx  SettingsScreen over the meta store and appAds
  components/
    match/        setup, human and AI turns, reveal, victory, HUD
    stats/        the stats screen
    settings/     the settings screen
    ui/           primitives: AppText, Button, Choice, Screen, PageHeader
  hooks/          match loop, AI turn, tap tempo, playback (native click, sound gate), tap vibration, screen-reader announcements, Reduce Motion, meta store, colour scheme (dark unless the OS says light), large-text check
  lib/
    duel/         the ported Duel engine: types, scoring, AI tiers, guess picker
    match/        MetroDuel's layer over the engine: damage tallies, Second Wind
    meta/         stats records, tier unlocks, MMKV storage
    ads/          env gate, consent and ad controller, the app-wide appAds
    audio/        click synthesis and the iOS audio session policy
  test-support/   fakes and helpers shared by tests
  theme/          semantic colour tokens (light and dark), fed into tailwind.config.js
```

## Testing

- **Unit and screen tests:** `pnpm test` (Jest + React Native Testing Library). Screen components get their native hooks and singletons as props, so their tests load no native module.
- **End-to-end:** Maestro flows in `.maestro/`. They need a dev build on a simulator or device (the native modules don't run in Expo Go):

  ```sh
  eas build --profile development --platform ios   # or a local prebuild
  maestro test -e APP_ID=<ios bundle identifier> .maestro
  ```

  | Flow                 | Checks                                                              |
  | -------------------- | ------------------------------------------------------------------- |
  | `solo-match.yaml`    | a guess-mode match against Rookie lands in stats as a win or a loss |
  | `hotseat-match.yaml` | a hot-seat match counts as hot-seat and leaves the AI ladder alone  |
  | `persistence.yaml`   | a finished match and the Sound setting survive a relaunch           |

  `.maestro/subflows/` holds the shared match loops; `maestro test .maestro` runs only the top-level flows.

## Notes

- CI (`.github/workflows/ci.yml`) runs lint, format check, typecheck, Jest at 100% coverage and `pnpm audit --audit-level=high` on every pull request and push to `main`. Dependabot opens grouped weekly updates.
