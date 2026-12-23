// Plays whole solo matches with the game's own code and prints how each kind of player does
// against each AI tier. It only measures: nothing here is part of the app.
//
//   node tools/ladder/measure.mjs [matches per cell] [seed]     (Node 22.18 or later)
//
// The players are models, not recordings. README.md beside this file says where their errors
// come from and what the numbers can't tell you.
import { registerHooks } from 'node:module'

// The app's imports: '@/x' is 'src/x', and none of them carry the .ts.
const SRC = new URL('../../src/', import.meta.url)
registerHooks({
  resolve: (specifier, context, next) =>
    specifier.startsWith('@/')
      ? next(new URL(`${specifier.slice(2)}.ts`, SRC).href, context)
      : /^\.\.?\/[^.]*$/.test(specifier) && context.parentURL?.endsWith('.ts')
        ? next(`${specifier}.ts`, context)
        : next(specifier, context),
})
const { AI_TIERS, aiAnswer } = await import('@/lib/duel/ai')
const { randomTarget } = await import('@/lib/duel/scoring')
const { stepGuess } = await import('@/lib/duel/guess')
const { averageBpmFromTaps } = await import('@/lib/tempo')
const { INITIAL_LOOP_STATE, canRevive, matchLoopReducer, matchRecord } =
  await import('@/lib/match/loop')
const { emptyStats, isTierUnlocked, recordMatch } =
  await import('@/lib/meta/stats')

const MATCHES = Number(process.argv[2] ?? 20000)
const SEED = Number(process.argv[3] ?? 1)
const TAPS = 4 // BEATS in src/components/match/beat-pips.tsx, which Node can't load

/** Seeded generator (mulberry32), so a run repeats exactly. */
function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const gauss = (rng) =>
  Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())

/** Spread (SD) of a normal error whose average size is `mean`. */
const fromMean = (mean) => mean * Math.sqrt(Math.PI / 2)
/** Spread of the error behind a correlation `r` over Gratton 2016's seven tempos, 71 to 143 BPM. */
const fromR = (r) => {
  const step = Math.log(143 / 71) / 6
  return 2 * step * Math.sqrt(1 / r ** 2 - 1)
}

// Errors are shares of the tempo. `hear`: guess mode. `feel`: the tempo in the player's head in
// tap mode. `jitter`: how much one gap between two taps varies.
const PLAYERS = [
  ['Beginner', () => fromMean(0.158), fromR(0.73), 0.06],
  ['Untrained', () => fromMean(0.0791), fromR(0.82), 0.06],
  [
    'Practised',
    (bpm) => fromMean(bpm < 120 ? 0.0757 : 0.031),
    0.08 / 1.08, // 72% of a normal error lies within 1.08 spreads
    0.05,
  ],
  ['Drummer', () => fromMean(0.0384), fromMean(0.0384), 0.05],
  ['Very steady', () => fromMean(0.02), fromMean(0.02), 0.03],
].map(([name, hear, feel, jitter]) => ({ name, hear, feel, jitter }))

function playerAnswer({ hear, feel, jitter }, mode, target, rng) {
  if (mode === 'guess') {
    return stepGuess(
      Math.round(target * Math.exp(gauss(rng) * hear(target))),
      0,
    )
  }
  const beat = 60000 / (target * Math.exp(gauss(rng) * feel))
  const taps = [0]
  while (taps.length < TAPS) {
    taps.push(taps.at(-1) + Math.round(beat * (1 + gauss(rng) * jitter)))
  }
  return averageBpmFromTaps(taps)
}

/** One match to the end. `second` is what Second Wind made of it, null if it was never offered. */
function playMatch(player, mode, tier, rngs) {
  const step = (state, action) => matchLoopReducer(state, action)
  let state = step(INITIAL_LOOP_STATE, {
    type: 'START_MATCH',
    mode,
    target: randomTarget(rngs.target),
  })
  let first = null
  let opener
  const misses = [0, 0]
  for (;;) {
    const { target } = state.duel
    state = step(state, {
      type: 'SUBMIT',
      answer: playerAnswer(player, mode, target, rngs.player),
    })
    state = step(state, {
      type: 'SUBMIT',
      answer: aiAnswer({ target, mode, tier, rng: rngs.ai }),
    })
    const { lastResult } = state.duel
    if (opener === undefined) opener = lastResult.winner // null: round 1 was a tie
    misses[0] += lastResult.p1Distance
    misses[1] += lastResult.p2Distance
    const record = matchRecord(state, tier, 0)
    if (record !== null) {
      first ??= {
        record,
        opener,
        closer: Math.sign(misses[1] - misses[0]),
      }
      if (!canRevive(state)) return { ...first, second: record }
      state = step(state, { type: 'REVIVE' })
    }
    state = step(state, {
      type: 'NEXT_ROUND',
      target: randomTarget(rngs.target),
    })
  }
}

const streams = (seed) => ({
  target: seeded(seed),
  ai: seeded(seed + 7919),
  player: seeded(seed + 104729),
})
const share = (n, of) => (of === 0 ? '-' : `${((100 * n) / of).toFixed(1)}%`)

function cell(player, mode, tier) {
  const rngs = streams(SEED)
  const sum = {
    won: 0,
    saved: 0,
    openerWon: 0,
    upset: 0,
    uneven: 0,
    opened: 0,
  }
  const lengths = []
  for (let i = 0; i < MATCHES; i++) {
    const m = playMatch(player, mode, tier, rngs)
    const won = m.record.winner === 0
    lengths.push(m.record.rounds)
    if (won) sum.won++
    else if (m.second.winner === 0) sum.saved++
    if (m.opener !== null) sum.opened++
    if (m.opener === m.record.winner) sum.openerWon++
    if (m.closer !== 0) sum.uneven++
    if (m.closer !== 0 && m.closer > 0 !== won) sum.upset++
  }
  lengths.sort((a, b) => a - b)
  return { ...sum, lengths }
}

/** Matches at `tier` until its first win, which opens the next one: the median player and the 90th in 100. */
function climb(player, mode, tier, second) {
  const rngs = streams(SEED + 1)
  const next = AI_TIERS[AI_TIERS.indexOf(tier) + 1]
  const counts = []
  const climbers = Math.max(1, Math.round(MATCHES / 10))
  const CAP = 1000
  for (let i = 0; i < climbers; i++) {
    let stats = emptyStats()
    while (stats.matchesPlayed < CAP) {
      const m = playMatch(player, mode, tier, rngs)
      stats = recordMatch(stats, second ? m.second : m.record)
      if (next ? isTierUnlocked(stats, next) : stats.tiers[tier].wins > 0) break
    }
    counts.push(stats.matchesPlayed)
  }
  counts.sort((a, b) => a - b)
  const at = (q) => counts[Math.floor(q * (counts.length - 1))]
  const text = (n) => (n >= CAP ? `${CAP} or more` : String(n))
  return `${text(at(0.5))} (${text(at(0.9))})`
}

/** Average miss of a player's answers, as a share of the target. */
function averageMiss(player, mode) {
  const rngs = streams(SEED + 3)
  let sum = 0
  for (let i = 0; i < MATCHES; i++) {
    const target = randomTarget(rngs.target)
    const answer = playerAnswer(player, mode, target, rngs.player)
    sum += Math.abs(answer - target) / target
  }
  return `${((100 * sum) / MATCHES).toFixed(1)}%`
}

/** The average miss (as `averageMiss` counts it) of a player who wins half their matches. */
function breakEven(mode, tier) {
  let low = 0.001
  let high = 0.6
  const withError = (mean) => ({
    hear: () => fromMean(mean),
    feel: fromMean(mean),
    jitter: 0,
  })
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2
    const player = withError(mid)
    const rngs = streams(SEED + 2)
    let won = 0
    const n = Math.max(1, Math.round(MATCHES / 5))
    for (let k = 0; k < n; k++) {
      if (playMatch(player, mode, tier, rngs).record.winner === 0) won++
    }
    if (won > n / 2) low = mid
    else high = mid
  }
  return averageMiss(withError(low), mode)
}

console.log(`${MATCHES} matches per row, seed ${SEED}\n`)
for (const mode of ['tap', 'guess']) {
  console.log(
    `### ${mode} mode\n\n| Player | Tier | Wins | Wins with Second Wind | Rounds, median (10-90%) | Matches to a first win, median (90%) | The same with Second Wind | Won by whoever took round 1 (ties left out) | Won by the less accurate side |\n|---|---|---|---|---|---|---|---|---|`,
  )
  for (const player of PLAYERS) {
    for (const tier of AI_TIERS) {
      const c = cell(player, mode, tier)
      const at = (q) => c.lengths[Math.floor(q * (c.lengths.length - 1))]
      console.log(
        `| ${player.name} | ${tier} | ${share(c.won, MATCHES)} | ${share(c.won + c.saved, MATCHES)} | ${at(0.5)} (${at(0.1)}-${at(0.9)}) | ${climb(player, mode, tier, false)} | ${climb(player, mode, tier, true)} | ${share(c.openerWon, c.opened)} | ${share(c.upset, c.uneven)} |`,
      )
    }
  }
  console.log(
    `\nAverage miss of each player's answers: ${PLAYERS.map((player) => `${player.name} ${averageMiss(player, mode)}`).join(', ')}\n\nAverage miss that wins half the matches: ${AI_TIERS.map((tier) => `${tier} ${breakEven(mode, tier)}`).join(', ')}\n`,
  )
}
