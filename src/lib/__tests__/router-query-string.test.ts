// Guards the decode-uri-component 0.5.1 override (pnpm-workspace.yaml): it is ESM-only, so
// expo-router's query-string 7 needs patches/query-string@7.1.3.patch and the Jest transform
// allow-list in jest.config.js. Delete with them once expo-router leaves query-string 7.
import { getStateFromPath } from 'expo-router/build/fork/getStateFromPath'

describe('expo-router query parsing', () => {
  it('decodes percent-encoded params', () => {
    const route = getStateFromPath('/duel?name=caf%C3%A9')?.routes[0]

    expect(route?.params).toEqual({ name: 'café' })
  })

  it('parses a malformed escape without throwing', () => {
    const route = getStateFromPath('/duel?bad=%E0%A4%A')?.routes[0]

    expect(route?.params).toEqual({ bad: expect.any(String) })
  })
})
