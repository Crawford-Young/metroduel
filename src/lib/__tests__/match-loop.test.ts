import { STARTING_HP } from '@/lib/duel/types'
import {
  REVIVE_HP,
  INITIAL_LOOP_STATE,
  canRevive,
  matchLoopReducer,
  matchRecord,
  type MatchLoopAction,
  type MatchLoopState,
} from '@/lib/match/loop'

function run(
  actions: readonly MatchLoopAction[],
  from: MatchLoopState = INITIAL_LOOP_STATE,
): MatchLoopState {
  return actions.reduce(matchLoopReducer, from)
}

const start: MatchLoopAction = { type: 'START_MATCH', mode: 'tap', target: 100 }
const submit = (answer: number): MatchLoopAction => ({
  type: 'SUBMIT',
  answer,
})
/** One round: P1 answers `p1`, P2 answers `p2`. */
const round = (p1: number, p2: number): MatchLoopAction[] => [
  submit(p1),
  submit(p2),
]
const next: MatchLoopAction = { type: 'NEXT_ROUND', target: 100 }

describe('REVIVE_HP', () => {
  it('is half the starting health', () => {
    expect(REVIVE_HP).toBe(STARTING_HP / 2)
  })
})

describe('matchLoopReducer — delegation', () => {
  it('plays rounds through the ported duel reducer', () => {
    const state = run([start, ...round(100, 140)])
    expect(state.duel.phase).toBe('reveal')
    expect(state.duel.players[1].hp).toBe(STARTING_HP - 40)
    expect(state.duel.lastResult?.winner).toBe(0)
  })

  it('starts every match with no damage and Second Wind unused', () => {
    const state = run([start])
    expect(state.damageDealt).toBe(0)
    expect(state.damageTaken).toBe(0)
    expect(state.secondWindUsed).toBe(false)
  })
})

describe('matchLoopReducer — damage', () => {
  it('adds the HP each player actually lost, per side', () => {
    // Round 1: P1 wins by 40 (x1). Round 2: P2 wins by 30 (x1).
    const state = run([start, ...round(100, 140), next, ...round(130, 100)])
    expect(state.damageDealt).toBe(40)
    expect(state.damageTaken).toBe(30)
  })

  it('caps a finishing blow at the HP that was left, not the raw damage', () => {
    // Round 1: 100 gap at x1 -> P2 on 60. Round 2: P1 is now x2, 100 gap -> 200 raw.
    const state = run([start, ...round(100, 200), next, ...round(100, 200)])
    expect(state.duel.phase).toBe('victory')
    expect(state.duel.lastResult?.damage).toBe(200)
    expect(state.damageDealt).toBe(STARTING_HP)
  })

  it('leaves damage alone on a tie', () => {
    const state = run([start, ...round(120, 80)])
    expect(state.duel.lastResult?.winner).toBeNull()
    expect(state.damageDealt).toBe(0)
    expect(state.damageTaken).toBe(0)
  })

  it('resets the tally on a rematch', () => {
    const state = run([
      start,
      ...round(100, 260),
      { type: 'REMATCH', target: 100 },
    ])
    expect(state.duel.phase).toBe('p1-turn')
    expect(state.damageDealt).toBe(0)
  })
})

describe('matchLoopReducer — Second Wind', () => {
  const p1Defeated = (): MatchLoopState => run([start, ...round(260, 100)])

  it('can revive player 1 after they are defeated', () => {
    const before = p1Defeated()
    expect(before.duel.phase).toBe('victory')
    expect(canRevive(before)).toBe(true)
  })

  it('brings player 1 back at REVIVE_HP to the reveal of that round', () => {
    const before = p1Defeated()
    const after = matchLoopReducer(before, { type: 'REVIVE' })
    expect(after.duel.phase).toBe('reveal')
    expect(after.duel.players[0].hp).toBe(REVIVE_HP)
    expect(after.duel.players[1]).toEqual(before.duel.players[1])
    expect(after.duel.lastResult).toBe(before.duel.lastResult)
    expect(after.secondWindUsed).toBe(true)
  })

  it('continues the match with the next round after a revive', () => {
    const state = run([{ type: 'REVIVE' }, next], p1Defeated())
    expect(state.duel.phase).toBe('p1-turn')
    expect(state.duel.roundNumber).toBe(2)
  })

  it('counts the HP lost after a revive on top of the first defeat', () => {
    // P2 is x2 after round 1, so a 30 gap costs 60 of the revived 80.
    const state = run(
      [{ type: 'REVIVE' }, next, ...round(130, 100)],
      p1Defeated(),
    )
    expect(state.damageTaken).toBe(STARTING_HP + 60)
  })

  it('works once per match', () => {
    const revived = run(
      [{ type: 'REVIVE' }, next, ...round(260, 100)],
      p1Defeated(),
    )
    expect(revived.duel.phase).toBe('victory')
    expect(canRevive(revived)).toBe(false)
    expect(matchLoopReducer(revived, { type: 'REVIVE' })).toBe(revived)
  })

  it('is available again in a rematch', () => {
    const state = run(
      [
        { type: 'REVIVE' },
        { type: 'REMATCH', target: 100 },
        ...round(260, 100),
      ],
      p1Defeated(),
    )
    expect(canRevive(state)).toBe(true)
  })

  it('never revives when player 1 won', () => {
    const state = run([start, ...round(100, 260)])
    expect(state.duel.phase).toBe('victory')
    expect(canRevive(state)).toBe(false)
    expect(matchLoopReducer(state, { type: 'REVIVE' })).toBe(state)
  })

  it('never revives outside the victory screen', () => {
    const state = run([start])
    expect(canRevive(state)).toBe(false)
    expect(matchLoopReducer(state, { type: 'REVIVE' })).toBe(state)
  })
})

describe('matchRecord', () => {
  it('is null until the match is over', () => {
    expect(matchRecord(run([start, ...round(100, 140)]), 'rookie', 5)).toBe(
      null,
    )
  })

  it('describes a finished match', () => {
    const state = run([start, ...round(100, 140), next, ...round(100, 200)])
    expect(matchRecord(state, 'pro', 1234)).toEqual({
      mode: 'tap',
      opponent: 'pro',
      winner: 0,
      rounds: 2,
      damageDealt: STARTING_HP,
      damageTaken: 0,
      endedAt: 1234,
    })
  })

  it('names player 2 as the winner when player 1 fell', () => {
    const record = matchRecord(run([start, ...round(260, 100)]), 'hotseat', 9)
    expect(record?.winner).toBe(1)
    expect(record?.damageTaken).toBe(STARTING_HP)
    expect(record?.opponent).toBe('hotseat')
  })
})
