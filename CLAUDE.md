# CLAUDE.md — MetroDuel

**Inherits:** `~/code/CLAUDE.md` (universal) → `~/code/apps/CLAUDE.md` (apps domain — Expo/RN stack, Definition of Done). This file records only what is specific to this repo.

MetroDuel is a standalone iOS rhythm-battle game (Expo / React Native) built from the instrumenttuner web Duel engine: solo-vs-AI + hot-seat modes, env-gated AdMob, light local meta.

## Stack

Expo SDK 57 (RN 0.86, React 19.2), TypeScript strict, Expo Router (file-based, `src/app/`), NativeWind v4, Zustand, `react-native-mmkv`, `react-native-audio-api`, `react-native-google-mobile-ads`. Jest + React Native Testing Library, Maestro, EAS. pnpm only.

## Deviations from the domain defaults

- **No TanStack Query.** The apps domain lists TanStack Query for client async state; MetroDuel has no backend and no remote data, so it is intentionally absent. All state is local (Zustand + MMKV).
- **Routing lives in `src/app/`, not `app/`.** The Expo SDK 57 `create-expo-app` default template nests the router under `src/`. Route files are `src/app/*.tsx`; the `@/*` path alias maps to `src/*`.
- **Engine files are byte-faithful ports.** Files copied from `instrumenttuner@7156e04` carry a `// ported from instrumenttuner@7156e04` provenance header and have `'use client'` directives removed (meaningless in RN). Any behavioral divergence from the web source is deliberate and documented here:
  - `src/lib/audio/click.ts` and `src/hooks/useTempoPlayback.ts`: `AudioContext` comes from `react-native-audio-api` instead of the DOM global. The hook closes its context on unmount, swallows a rejected `resume()` and a failed `AudioContext` constructor (no clicks, no crash; the next `play()` tries again), and never reuses a closed context. `play()` after unmount is a no-op (before the mount effect it works), and it reads `currentTime` once per call and schedules every beat from that base (the web source reads it per beat, so a render-quantum boundary mid-loop shifted later beats). The iOS session is process-global, so `src/lib/audio/session.ts` owns it: each hook instance claims it (`acquireClickSession`) when it opens a context and releases it once that context has closed; the first claim applies `CLICK_AUDIO_SESSION`, and only the last release deactivates the session (`close()` alone never does). That deactivation is async and pauses the shared native engine when it completes, so `play()` schedules through `whenClickSessionReady`: while one is pending, the resume and every beat wait for it to settle. Its state is module-scope, so tests that assert on the session call `resetClickSessionForTests()` first. The library's config plugin is unused; its defaults add background audio and Android permissions a foreground click never needs.
- **No Sentry.** The apps domain's Definition of Done lists Sentry; it was never installed and is dropped ahead of the GCP move, where crash reporting gets picked (#30).

## Env-gating rule

Ads are fully env-gated. If any `EXPO_PUBLIC_ADMOB_*` value is empty, zero ad code paths run in dev, CI, Jest, and Maestro: `src/lib/ads` never even evaluates the ads library. The native SDK is still linked, and it crashes at launch without an app ID, so `app.config.js` falls back to Google's sample iOS app ID when `EXPO_PUBLIC_ADMOB_IOS_APP_ID` is unset. Release builds must set the real one. Android is out of scope for v1; the plugin warns that no `androidAppId` is set. Web builds (previews and screenshots only) resolve `src/lib/ads/sdk.web.ts`, which has no SDK, because the ads library can't be bundled for web. See `.env.example`; real values live in `.env.local` (gitignored).

## Match loop

- `src/lib/match/loop.ts` layers MetroDuel's meta on the ported `duelReducer` without editing it: per-match damage tallies (HP actually removed, so overkill is capped) and the solo-only **Second Wind** (`REVIVE`, once per match: player 1 back on `REVIVE_HP` at the reveal of the lost round). `useMatchLoop` records each finished match exactly once, with `endedAt` stamped when it ends. A solo defeat with a Second Wind on offer is saved at once as the meta store's `pendingMatch`, and it stays the match's result through a revive: `recordMatch` replaces it when the revived match ends, or records it as is when the player leaves. If the app is killed first, the next launch counts it (`mergePersisted`); `pendingMatch` is never part of the stored stats, so it counts once. Resetting stats drops it.
- Ads: one app-level instance (`appAds` in `src/lib/ads/app-ads.ts`), started from the root layout and passed to `MatchScreen` as a prop (tests pass a fake). Second Wind is offered only when the controller's `canShowAds()` says an ad can really play (consent given and the SDK started), asked once as the answer lands so the offer can't open or close under a defeat already settled; the controller is the only holder of consent and SDK state. The post-match interstitial plays on every `INTERSTITIAL_EVERY_N_MATCHES`th exit from the victory screen, and navigation waits for it behind a visible "Loading ad…". A shown ad that never closes is abandoned after `AD_MAX_SHOW_MS` (counted as not shown; a reward already earned is kept).
- Stray taps: every match screen renders through `MatchStage`, a top-aligned body plus a bottom action area. The tap pad lives in the body; every follow-up button (handoff Ready, Next round, the victory actions) lives in the action area, so a tap where the pad was can't land on one. As a backstop those buttons are `disabled` for `ARMING_DELAY_MS` (`useArmed`); `Button`'s `dimmed={false}` keeps that from flashing. Disable rather than drop `onPress`: Pressability reads `onPress` on release, so a press that started disarmed would still fire.

## App shell

- The stack has no header: sub-pages draw `PageHeader` (Back + title), and Back is `router.dismissTo('/')` so a deep link still lands on the menu.
- `settings.sound` reaches playback at the route: `match.tsx` passes `useMatchPlayback` (`withSoundGate` over `useTempoPlayback`), so the match components stay unaware of settings. `settings.haptics` is stored and toggled, but nothing reads it yet (expo-haptics is not installed).
- Consent is gathered by `ads.start()`, called only from the root layout: at launch, and on each return to the menu. Once a flow has succeeded, later calls don't gather again; a failed one (offline launch) is retried on that next return, so a retry only ever starts on the menu (a slow one can still finish over the next screen). The settings screen reads `ads.currentConsent()` for the Privacy options row: it never runs a flow, and waits for the launch call while that is in flight or not yet made.
- Maestro flows (`.maestro/`) take the bundle identifier as `APP_ID` and run with ads off. Button labels render as written (sentence case, verb first), so flows match them exactly; only the `label` text variant is uppercase and needs a `(?i)` pattern. Rows labelled as one VoiceOver stop (the stats rows) are one element to Maestro too, so flows match the spoken label, not the drawn text.

## Native-module note

`react-native-mmkv`, `react-native-audio-api`, and `react-native-google-mobile-ads` are native modules. **Expo Go cannot run them** — all device QA uses an EAS dev build (`eas build --profile development`) or a local prebuild. Unit tests mock these modules: `jest.setup.ts` stubs the `react-native-nitro-modules` bridge, and `react-native-mmkv` then serves its own in-memory mock under Jest.

## Conventions

- Prettier: `semi: false`, `singleQuote: true`, trailing commas (prettier default), `endOfLine: auto`.
- TypeScript strict; no `any` (`@typescript-eslint/no-explicit-any` is an error); interfaces over type aliases; explicit return types on exported functions; named constants over magic numbers.
- Jest coverage is enforced at 100% (branches/functions/lines/statements) scoped to `src/lib/**` and `src/hooks/**`.
- Conventional Commits (commitlint + husky). Co-Authored-By trailer on every commit.
- Theme: dark-first, light supported. Semantic colour tokens live in `src/theme/colors.json` (a light `DEFAULT` and a `dark` shade each), fed into `tailwind.config.js`; pair them as `bg-x dark:bg-x-dark`. The primitives in `src/components/ui/` (`AppText`, `Button`, `Choice`, `Screen`) hold the pairings, so screens rarely spell colours out.
- Contrast is a test: `src/theme/__tests__/colors.test.ts` holds every pair the primitives draw to 4.5:1 for text and 3:1 for borders in both themes. A new pairing gets a row there. `border` is an outline colour, not a fill behind anything that must be read: accent on it is under 2:1. (The switch's off track uses it: the white thumb and its position carry the state.)
- Colour scheme: read it only through `useAppColorScheme` (never NativeWind's or React Native's `useColorScheme`). It makes no preference mean dark on native; browsers report that as light.
- Sizes: NativeWind's rem is 14 on native and 16 on web, so web pictures overstate rem sizes. Touch targets use `min-h-[44px]`; `Button` and `Choice` already do, unless their `className` sets its own `min-h-*`.
- Large text: screens must scroll and break only between words up to iOS's largest accessibility size (3.571x, `RCTUtils.mm`). Two cards or pills side by side stack when `useLargeText()` is true, as does a switch under its text; a page title shrinks to one line; two buttons side by side sit in a `flex-wrap` row and take `max-w-full grow`, not `flex-1`, whose zero basis never wraps. RN's Jest preset reports a font scale of 2, so a test that depends on it calls `setFontScale` (`src/test-support/`).
- Fixed-width digits: pass `TABULAR_NUMS` (`src/components/ui/text.tsx`) as a `style`; the `tabular-nums` class does nothing on native.
- A pill `Choice` only speaks its `hint`, so match setup draws the picked pill's hint under the pair instead and passes that pill none.
- `src/test-support/`: `native-styles.js` compiles classes with the app's Tailwind config so a test can assert the native style (`min-h-[44px]` really is 44); `appearance.ts` is a fake OS colour scheme; `font-scale.ts` sets the OS text size.
- Screens never import native-backed hooks (`useTempoPlayback`) or app singletons (`appAds`, the meta store) themselves: the route file in `src/app/` passes them in as props (`useTempoPlaybackImpl`, `ads`, `onRecord`, `onPending`), so screen tests load no native module. Screen components and their tests live in `src/components/`, never in `src/app/` (every file there is a route).

## Setup and CI

- `pnpm-workspace.yaml` denies `unrs-resolver`'s install script explicitly (`allowBuilds: false`, read by pnpm 10.33 and 11; `ignoredBuiltDependencies` kept for older pnpm 10 builds), so installs stay clean under both majors.
- `.github/workflows/ci.yml` runs lint, `format:check`, typecheck, Jest (100% coverage) and `pnpm audit --audit-level=high`. Every `pnpm-workspace.yaml` override carries its advisory and drop condition inline.
- Dependabot skips the packages the Expo SDK pins, patches included (security updates still come). Pick up SDK patches by hand: `pnpm update <name>` for ones inside the pinned range, and `pnpm exec expo install --check` for ranges that moved, then `pnpm add` the versions it names. That check needs `api.expo.dev`: with `EXPO_OFFLINE=1` it compares only against the version map inside the installed `expo`, so "up to date" can miss newer patches.
