// Measures every word on every screen against its box, at each iOS text size.
//
//   node text-fit.cjs <web export dir> <Inter woff2> [--screens] [--match] [--shots=<dir>]
//
// Loads a static web export in Chromium with the native rem (14 px), the real
// `fontScale`, and Inter (a little wider than iOS's own font, so it errs on the
// safe side; buttons use a mono as wide as Menlo). Reports a word that
//   SPLIT     takes more than one line,
//   OUTSIDE   sticks out of the screen or of the space inside a box around it,
//   CUT       is on a one-line text that ends in "…" and doesn't shrink to fit.
// The titles shrink on iOS but not in a browser; they are listed as SHRINKS.
const { execSync } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const path = require('node:path')
const { chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'))

const args = process.argv.slice(2)
const [dir, fontFile] = args.filter((a) => !a.startsWith('--'))
const shots = args.find((a) => a.startsWith('--shots='))?.slice(8)
const root = path.resolve(dir)
const font = fs.readFileSync(fontFile).toString('base64')
const REM = 14
const WIDTHS = [[375, 667], [320, 568]]
// Every iOS text size from the default up (RCTUtils.mm).
const SCALES = [1, 1.118, 1.235, 1.353, 1.786, 2.143, 2.643, 3.143, 3.571]
// The headings with adjustsFontSizeToFit.
const SHRINKS = ['MetroDuel', 'Stats', 'Settings', 'New match']

// maxFontSizeMultiplier by font size at the default text size; browsers ignore it.
const CAPS = { 21: 3, 26.25: 2.5, 31.5: 2, 42: 2.5, 63: 2 }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = [url, `${url}.html`, path.join(url, 'index.html')]
    .map((p) => path.join(root, p))
    .find((p) => p.startsWith(root) && fs.existsSync(p) && fs.statSync(p).isFile())
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

/** Scales the text as iOS would, then lists the words that don't fit. */
function measure([textScale, shrinks, caps]) {
  const els = [...document.querySelectorAll('#root *')].filter(
    (e) => e.getClientRects().length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()),
  )
  for (const e of els) { e.style.removeProperty('font-size'); e.style.removeProperty('line-height') }
  const base = els.map((e) => { const s = getComputedStyle(e); return [e, parseFloat(s.fontSize), parseFloat(s.lineHeight), /mono/i.test(s.fontFamily)] })
  const shrinksToFit = (e) => e.closest('[role=heading],h1,h2,h3') && shrinks.includes(e.textContent)
  for (const [e, f, l, mono] of base) {
    if (shrinksToFit(e)) continue // Left small, or it would widen the column around it.
    const scale = Math.min(textScale, caps[f] ?? textScale)
    e.style.setProperty('font-size', `${f * scale}px`)
    if (l) e.style.setProperty('line-height', `${l * scale}px`)
    if (!mono) e.style.setProperty('font-family', 'Inter')
  }
  const found = []
  let words = 0
  for (const [e] of base) {
    if (shrinksToFit(e)) { found.push(['SHRINKS', e.textContent, '']); continue }
    if (getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) {
      found.push(['CUT', e.textContent, `${e.scrollWidth} in ${e.clientWidth}`])
      continue
    }
    for (const node of e.childNodes) {
      if (node.nodeType !== 3) continue
      // A line may break at a space or after a hyphen, not at a non-breaking space.
      for (const m of node.data.matchAll(/[^ \n-]+-?/g)) {
        words++
        const range = document.createRange()
        range.setStart(node, m.index)
        range.setEnd(node, m.index + m[0].length)
        const rects = [...range.getClientRects()].filter((r) => r.width > 0.5)
        if (!rects.length) continue
        if (new Set(rects.map((r) => Math.round(r.top))).size > 1) { found.push(['SPLIT', m[0], `in "${e.textContent}"`]); continue }
        const left = Math.min(...rects.map((r) => r.left)), right = Math.max(...rects.map((r) => r.right))
        for (let box = e; box && box.id !== 'root'; box = box.parentElement) {
          // Inside the padding: a browser lets a long word spill into it, iOS breaks the word.
          const r = box.getBoundingClientRect(), c = getComputedStyle(box), px = (k) => parseFloat(c[k]) || 0
          const b = { width: r.width, left: r.left + px('borderLeftWidth') + px('paddingLeft'), right: r.right - px('borderRightWidth') - px('paddingRight') }
          if (b.width && (left < b.left - 1 || right > b.right + 1)) {
            found.push(['OUTSIDE', m[0], `by ${Math.round(Math.max(b.left - left, right - b.right))} px in "${e.textContent}"`])
            break
          }
          if (c.position === 'absolute') break // placed over its parent, not inside it
        }
        if (left < -1 || right > innerWidth + 1) found.push(['OUTSIDE', m[0], 'the screen'])
      }
    }
  }
  return { found, words }
}

const match = (o, w, m, r, d, t) => ({ mode: m, opponent: o, winner: w, rounds: r, damageDealt: d, damageTaken: t, endedAt: 1 })
const some = {
  matchesPlayed: 1284, hotSeatMatches: 317, soloStreak: 12, bestSoloStreak: 105,
  tiers: { rookie: { wins: 107, losses: 101 }, regular: { wins: 0, losses: 3 }, pro: { wins: 0, losses: 0 }, maestro: { wins: 0, losses: 0 } },
  recent: [match('regular', 1, 'tap', 14, 72, 160), match('maestro', 0, 'guess', 15, 160, 138), match('hotseat', 1, 'guess', 16, 120, 160), match('rookie', 0, 'tap', 1, 160, 0)],
}
const all = { ...some, tiers: { rookie: { wins: 107, losses: 101 }, regular: { wins: 111, losses: 103 }, pro: { wins: 101, losses: 109 }, maestro: { wins: 100, losses: 102 } } }

let total = 0, checked = 0
const problems = new Map(), shrinks = new Set(), failures = []

async function visit(browser, { name, link, stats, rng, play }, [width, height], scale) {
  const context = await browser.newContext({ viewport: { width, height } })
  await context.addInitScript(([s, r]) => {
    if (r !== null) Math.random = () => r
    if (s) localStorage.setItem('metroduel-meta\\meta', s)
  }, [stats && JSON.stringify({ state: { stats, settings: { sound: true, haptics: false } }, version: 1 }), rng ?? null])
  const page = await context.newPage()
  page.on('pageerror', (e) => failures.push(`${name}: ${e.message.slice(0, 200)}`))
  await page.route(/\.js$/, async (route) => {
    const res = await route.fetch()
    const text = await res.text()
    await route.fulfill({ response: res, body: text.replaceAll('fontScale:1', `fontScale:${scale}`) })
  })
  const check = async (view) => {
    await page.evaluate(() => document.fonts.ready)
    const { found, words } = await page.evaluate(measure, [scale, SHRINKS, CAPS])
    total += words
    checked++
    for (const [kind, text, where] of found) {
      if (kind === 'SHRINKS') { shrinks.add(text); continue }
      const key = `${kind} ${view}: ${text} (${where.replace(/\d+ in \d+|by \d+ px /, '')})`
      if (!problems.has(key)) problems.set(key, [])
      problems.get(key).push(`${width}@${scale}${/\d/.test(where) ? ` ${where.match(/\d+ in \d+|\d+ px/)?.[0] ?? ''}` : ''}`)
    }
    if (shots && (scale === 3.571)) await page.screenshot({ path: path.join(shots, `${view}-${width}.png`) })
  }
  const btn = (label) => page.getByRole('button', { name: label, exact: typeof label === 'string' })
  const press = async (label, times = 1) => { for (let i = 0; i < times; i++) await btn(label).first().click() }
  const armed = async (label) => { await btn(label).first().waitFor(); await page.waitForTimeout(500); await press(label) }
  try {
    page.setDefaultTimeout(15000)
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' })
    await page.addStyleTag({ content: `@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${font})}html{font-size:${REM}px!important}` })
    await page.evaluate(() => document.fonts.load('16px Inter'))
    if (link) { await page.getByTestId(link).click(); await page.waitForTimeout(400) }
    await play({ page, check, btn, press, armed, radio: (n) => page.getByRole('radio', { name: n }).click() })
  } catch (e) {
    failures.push(`${name} ${width}@${scale}: ${e.message.slice(0, 300)}`)
  }
  await context.close()
}

const see = (name) => ({ check }) => check(name)
const SCREENS = [
  { name: 'menu', play: see('menu') },
  { name: 'setup', link: 'menu-play', play: async (h) => { await h.check('setup locked'); await h.radio(/Guess/); await h.radio(/Hot-seat/); await h.check('setup hot-seat') } },
  { name: 'setup-open', link: 'menu-play', stats: all, play: async (h) => { for (const t of [/Rookie/, /Regular/, /Pro/, /Maestro/]) { await h.radio(t); await h.check('setup open') } } },
  { name: 'stats-empty', link: 'menu-stats', play: see('stats empty') },
  { name: 'stats', link: 'menu-stats', stats: some, play: see('stats') },
  { name: 'stats-open', link: 'menu-stats', stats: all, play: see('stats all tiers') },
  { name: 'settings', link: 'menu-settings', stats: some, play: async (h) => { await h.check('settings'); await h.press(/Reset stats/); await h.check('settings reset question') } },
]
const start = async (h, ...radios) => { for (const r of radios) await h.radio(r); await h.press(/start match/i); await h.page.waitForTimeout(300) }
const GUESS = /Guess/, HOT = /Hot-seat/
const end = async (h) => { await h.btn(/Next round|Rematch/).first().waitFor(); await h.page.waitForTimeout(500) }
const MATCH = [
  { name: 'tap', link: 'menu-play', rng: 0.5, play: async (h) => {
    await start(h, HOT); await h.check('handoff'); await h.armed('Ready'); await h.check('tap turn')
    await h.press('Tap'); await h.page.waitForTimeout(500); await h.press('Tap'); await h.check('tap turn, 2 taps')
    await h.press('Exit'); await h.check('exit question')
  } },
  { name: 'lose', link: 'menu-play', rng: 0, play: async (h) => {
    await start(h, GUESS); await h.check('guess turn'); await h.press('Raise by 10', 4); await h.press('Submit')
    await h.check('AI turn'); await end(h); await h.check('round lost'); await h.press('Next round')
    await h.press('Submit'); await end(h); await h.check('match lost')
    if (await h.btn('Second Wind').count()) { await h.press('Second Wind'); await h.check('second wind loading') }
  } },
  { name: 'win-maestro', link: 'menu-play', rng: 0.9, stats: all, play: async (h) => {
    await start(h, GUESS, /Maestro/)
    for (let round = 1; round <= 14; round++) {
      await h.press('Raise by 10', 6); await h.press('Raise by 1', 4); await h.press('Submit'); await end(h)
      if (await h.btn('Rematch').count()) break
      if (round === 1) await h.check('round won, Maestro')
      await h.press('Next round')
    }
    await h.check('match over, Maestro')
  } },
  { name: 'hotseat', link: 'menu-play', rng: 0, play: async (h) => {
    await start(h, GUESS, HOT)
    for (let round = 1; round <= 3; round++) {
      await h.armed('Ready'); if (round === 1) await h.press('Raise by 10', 8); await h.press('Submit')
      await h.armed('Ready'); await h.press('Lower by 10', round === 1 ? 7 : 8); await h.press('Submit'); await end(h)
      if (await h.btn('Rematch').count()) break
      if (round === 1) await h.check('hot-seat round')
      await h.press('Next round')
    }
    await h.check('hot-seat over')
  } },
]

server.listen(0, '127.0.0.1', async () => {
  if (shots) fs.mkdirSync(shots, { recursive: true })
  const browser = await chromium.launch()
  const jobs = []
  const visits = [...(args.includes('--screens') ? SCREENS : []), ...(args.includes('--match') ? MATCH : [])]
  for (const size of WIDTHS) for (const scale of SCALES) for (const v of visits) jobs.push([v, size, scale])
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift()); ) await visit(browser, ...j) }))
  await browser.close()
  server.close()
  console.log(`${total} words on ${checked} screens at ${SCALES.length} text sizes, ${WIDTHS.map((w) => w[0]).join(' and ')} pt wide`)
  for (const s of [...shrinks].sort()) console.log(`SHRINKS ${s}`)
  for (const [k, at] of [...problems].sort()) console.log(k, '\n   ', at.join(', '))
  for (const f of failures) console.log('FAILED', f)
  console.log(problems.size || failures.length ? `${problems.size} problems, ${failures.length} failures` : 'Every word fits')
  process.exitCode = problems.size || failures.length ? 1 : 0
})
