# MetroDuel

A standalone iOS rhythm-battle game built with Expo / React Native. Guess or tap the tempo to out-play a four-tier AI ladder, or pass the phone for local hot-seat duels. Ported from the instrumenttuner web Duel engine.

## Stack

Expo SDK 57 · TypeScript (strict) · Expo Router · NativeWind v4 · Zustand · react-native-mmkv · react-native-audio-api · expo-haptics · env-gated AdMob · Jest + React Native Testing Library · Playwright · Maestro · EAS.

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
- For device runs: an EAS dev build ([Building and releasing](#building-and-releasing)). The native modules (MMKV, audio-api, ads) do **not** run in Expo Go.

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
| `pnpm build:web`                    | Export the web build to `dist/`                                  |
| `pnpm build:play`                   | Pack that build into one file, `dist-play/metroduel.html`        |
| `pnpm e2e`                          | Play whole matches on both builds in Chromium (Playwright)       |
| `pnpm test`                         | Jest + RNTL with coverage (100% on `src/lib/**`, `src/hooks/**`) |
| `pnpm typecheck`                    | `tsc --noEmit`                                                   |
| `pnpm lint`                         | ESLint (expo flat config + strict TS)                            |
| `pnpm format` / `pnpm format:check` | Prettier write / check                                           |

`node tools/ladder/measure.mjs` plays thousands of solo matches with the game's own code and prints how five kinds of player do against each AI tier. See [`tools/ladder/README.md`](./tools/ladder/README.md).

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
- **Whole matches in a browser:** Playwright specs in `e2e/` play the exported web build from the menu to the end screen: solo in both game modes, hot-seat, leaving early, and stats and settings after a reload. An error the app logs or throws while a test plays fails it. `e2e/one-file.spec.ts` plays the one-file build from disk with the network cut off.

  ```sh
  pnpm exec playwright install chromium   # once, and after a Playwright update
  pnpm build:web && pnpm build:play       # again after every change to the app
  pnpm e2e
  ```

- **End-to-end on iOS:** Maestro flows in `.maestro/`. They need a Mac with the iOS simulator, and a release-mode build. A dev build opens on its list of dev servers, so the flows never reach the menu:

  ```sh
  eas build --profile simulator --platform ios
  maestro test -e APP_ID=<ios bundle identifier> .maestro
  ```

  | Flow                 | Checks                                                              |
  | -------------------- | ------------------------------------------------------------------- |
  | `solo-match.yaml`    | a guess-mode match against Rookie lands in stats as a win or a loss |
  | `hotseat-match.yaml` | a hot-seat match counts as hot-seat and leaves the AI ladder alone  |
  | `persistence.yaml`   | a finished match and the Sound setting survive a relaunch           |

  `.maestro/subflows/` holds the shared match loops; `maestro test .maestro` runs only the top-level flows.

## Try it in a browser

**The easy way: one file.** Every CI run attaches `metroduel-play` to its summary page. Download it (GitHub asks you to sign in), unzip it, and double-click `metroduel.html`. It opens in Chrome or Edge and plays with no internet and nothing to install. To make the file yourself:

```sh
pnpm build:web && pnpm build:play   # writes dist-play/metroduel.html
```

**As a website.** Every CI run attaches the web build to its summary page as the `web-preview` artifact. Download it (GitHub asks you to sign in), unzip it into a folder called `web-preview`, and from the folder that holds it run this on Windows, macOS or Linux:

```sh
pnpm dlx serve web-preview
```

Then open <http://localhost:3000>. This is a preview for trying the game: v1 is iOS only, and the browser build has no ads and no vibration.

## Building and releasing

iOS only. Builds run on [EAS](https://docs.expo.dev/build/introduction/) with the profiles in `eas.json`:

| Profile       | What you get                                                                                 |
| ------------- | -------------------------------------------------------------------------------------------- |
| `development` | A dev client for registered iPhones. It loads the app from `pnpm start`.                     |
| `preview`     | A release-mode build for registered iPhones, for performance and feel.                       |
| `simulator`   | `preview` for the iOS simulator. The Maestro flows need this one.                            |
| `production`  | The App Store build. EAS raises the build number, and the AdMob app ID must be the real one. |

**Once, before the first build**

1. Join the Apple Developer Program. Install the CLI with `npm install --global eas-cli` and run `eas login`.
2. Add `ios.bundleIdentifier` to `app.json`. EAS can't write it for you, because `app.config.js` makes the config dynamic.
3. Run `eas init`. It creates the EAS project and writes its ID and `owner` to `app.json`. Commit both.
4. Register each test iPhone with `eas device:create`.

**A dev build on a phone**

1. `eas build --profile development --platform ios`, then open the install link on the phone. If iOS says Developer Mode is required, turn it on in Settings, Privacy & Security. The first build asks whether the app uses only standard encryption (it does) and saves the answer in `app.json`; commit it.
2. `pnpm start`, then open the app and pick the dev server.

Build again after any change to a native dependency, `app.json` or `app.config.js`. Everything else reloads from the dev server.

**A release**

1. Set the three `EXPO_PUBLIC_ADMOB_*` values for the `production` environment on EAS, once. They end up inside the app, so `plaintext` is fine:

   ```sh
   eas env:set production --name EXPO_PUBLIC_ADMOB_IOS_APP_ID --value <id> --visibility plaintext
   ```

   With the app ID unset, still one of Google's samples, or an ad unit ID by mistake, the production build fails on the builder. With either ad unit ID unset it builds, and ads are off.

2. Raise `version` in `app.json`.
3. `eas build --profile production --platform ios`
4. `eas submit --profile production --platform ios` sends the build to TestFlight.
5. Read Apple's email about the upload. Apple rejects a build that contains microphone code without an `NSMicrophoneUsageDescription` (ITMS-90683). The game never records, so `patches/react-native-audio-api@1.0.3.patch` leaves that code out, and the iOS build workflow checks the result. Apple's own scan runs only on a real upload, so the first one is the real test. If Apple still objects, find the library the code comes from and leave it out there too, rather than ask players for the microphone.
6. Test the TestFlight build on a phone, then send it for review from App Store Connect.

What the App Store listing still needs is in [`docs/store-checklist.md`](./docs/store-checklist.md). Drafts of the [privacy policy](./docs/privacy-policy.md) and [support page](./docs/support.md) are next to it.

## Notes

- CI (`.github/workflows/ci.yml`) runs lint, format check, typecheck, Jest at 100% coverage and `pnpm audit --audit-level=high` on every pull request and push to `main`. A second job exports the web build, uploads it as `web-preview`, packs it into `metroduel-play` and plays both with `pnpm e2e`; if a test fails, the Playwright report is attached too. Pull requests that can change the native app also get an unsigned Release build on a Mac, checked for microphone code (`.github/workflows/ios-build.yml`). It can be started by hand too. Dependabot opens grouped weekly updates.
