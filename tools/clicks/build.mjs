// `pnpm build:clicks`: the one-file game with a switch for trying the click voices, written to
// dist-play/metroduel-clicks.html. It exports to a folder of its own, so dist/ is not touched.
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const exported = await mkdtemp(join(tmpdir(), 'metroduel-clicks-'))

function run(command, args) {
  execFileSync(command, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, EXPO_PUBLIC_CLICK_CHOICES: '1' },
  })
}

try {
  run('pnpm', [
    'exec',
    'expo',
    'export',
    '--platform',
    'web',
    '--output-dir',
    exported,
  ])
  run(process.execPath, [
    'tools/play/build.mjs',
    exported,
    'metroduel-clicks.html',
  ])
} finally {
  await rm(exported, { recursive: true, force: true })
}
