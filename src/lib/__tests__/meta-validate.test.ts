import type { MatchRecord } from '@/lib/meta/stats'
import { parseMatchRecord } from '@/lib/meta/validate'

const record: MatchRecord = {
  mode: 'guess',
  opponent: 'pro',
  winner: 1,
  rounds: 4,
  damageDealt: 30,
  damageTaken: 160,
  endedAt: 42,
}

describe('parseMatchRecord', () => {
  it.each<MatchRecord>([
    record,
    { ...record, mode: 'tap', opponent: 'hotseat', winner: 0 },
  ])('accepts a valid record', (valid) => {
    expect(parseMatchRecord(valid)).toStrictEqual(valid)
  })

  it('strips unknown keys', () => {
    expect(parseMatchRecord({ ...record, extra: 1 })).toStrictEqual(record)
  })

  it.each([
    ['null', null],
    ['a string', 'match'],
    ['an array', []],
    ['an empty object', {}],
  ])('rejects %s', (_, value) => {
    expect(parseMatchRecord(value)).toBeNull()
  })

  it.each<[keyof MatchRecord, unknown]>([
    ['mode', 'hum'],
    ['mode', undefined],
    ['opponent', 'legend'],
    ['opponent', null],
    ['winner', 2],
    ['winner', '0'],
    ['rounds', -1],
    ['rounds', 1.5],
    ['damageDealt', NaN],
    ['damageTaken', Infinity],
    ['endedAt', '42'],
  ])('rejects a record with %s = %p', (field, value) => {
    expect(parseMatchRecord({ ...record, [field]: value })).toBeNull()
  })
})
