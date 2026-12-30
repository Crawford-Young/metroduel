// Packs the web export in dist/ (`pnpm build:web`) into one HTML file that plays from disk:
// `pnpm build:play`. It fails, rather than guess, when the export stops looking as expected.
// Given a folder and a file name (tools/clicks/build.mjs does), it packs that export into that
// file in dist-play/ and leaves the rest of dist-play/ alone.
import { Buffer } from 'node:buffer'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const [exported, name] = process.argv.slice(2)
const DIST = resolve(ROOT, exported ?? 'dist')
const OUT_DIR = join(ROOT, 'dist-play')
const OUT = join(OUT_DIR, name ?? 'metroduel.html')

function check(truth, message) {
  if (!truth) throw new Error(`build:play: ${message}`)
}

async function onlyFile(folder, extension) {
  const found = (await readdir(folder)).filter((f) => f.endsWith(extension))
  // A second chunk would be fetched by URL, which a file on disk can't do.
  check(found.length === 1, `expected one ${extension} file in ${folder}`)
  return readFile(join(folder, found[0]), 'utf8')
}

/** Replaces every match, and insists that there was one. */
function rewrite(code, pattern, replacement) {
  check(code.search(pattern) >= 0, `the bundle no longer has ${pattern}`)
  return code.replace(pattern, replacement)
}

/** The bundle's pictures, written into it. */
async function inlineAssets(code) {
  const urls = new Set(code.match(/(?<=")\/assets\/[^"]+\.png(?=")/g))
  for (const url of urls) {
    const data = await readFile(join(DIST, url), 'base64')
    code = code.replaceAll(`"${url}"`, `"data:image/png;base64,${data}"`)
  }
  check(!code.includes('"/assets/'), 'the bundle has an asset left outside it')
  return code
}

const css = await onlyFile(join(DIST, '_expo/static/css'), '.css')
check(!/url\(|@import/.test(css), 'the stylesheet loads something')

let bundle = await onlyFile(join(DIST, '_expo/static/js/web'), '.js')
bundle = await inlineAssets(bundle)
// window.location can't be replaced, so the app's reads of it are pointed at the address
// that address.js keeps. Bare `location` reads get it from the wrapper's argument below.
bundle = rewrite(bundle, /\bwindow(\??)\.location\b/g, 'window$1.__appLocation')
bundle = rewrite(
  bundle,
  /\{location:([\w$]+)\}=window\b/g,
  '{__appLocation:$1}=window',
)

const app = [
  `var style = document.createElement('style')`,
  `style.textContent = ${JSON.stringify(css)}`,
  `document.head.appendChild(style)`,
  await readFile(join(ROOT, 'tools/play/address.js'), 'utf8'),
  `;(function (location) {`,
  bundle,
  `}).call(window, window.__appLocation)`,
  `window.__oneFileRan = true`,
].join('\n')

const page = await readFile(join(DIST, 'index.html'), 'utf8')
const reset = page.match(/<style id="expo-reset">[\s\S]*?<\/style>/)
check(reset, 'index.html has no expo-reset style')
const icon = await readFile(join(DIST, 'favicon.ico'), 'base64')
const colors = JSON.parse(
  await readFile(join(ROOT, 'src/theme/colors.json'), 'utf8'),
)
const paint = (shade) =>
  `body{background:${colors.background[shade]};color:${colors.foreground[shade]}}`

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
<title>MetroDuel</title>
<link rel="icon" href="data:image/x-icon;base64,${icon}">
${reset[0]}
<style>body{margin:0;font-family:sans-serif}${paint('DEFAULT')}@media (prefers-color-scheme:dark){${paint('dark')}}#one-file-note{margin:auto;padding:24px;text-align:center}</style>
</head>
<body>
<div id="root"><p id="one-file-note">Loading MetroDuel…</p></div>
<noscript>MetroDuel needs JavaScript. Open the file in Chrome, Edge or Safari.</noscript>
<script type="application/octet-stream" id="one-file-app">${gzipSync(app, { level: 9 }).toString('base64')}</script>
<script>
${await readFile(join(ROOT, 'tools/play/unpack.js'), 'utf8')}</script>
</body>
</html>
`

// A normal build leaves nothing but itself there.
if (!name) await rm(OUT_DIR, { recursive: true, force: true })
await mkdir(OUT_DIR, { recursive: true })
await writeFile(OUT, html)

const megabytes = (bytes) => (bytes / 1e6).toFixed(2)
console.log(
  `${OUT}: ${megabytes(Buffer.byteLength(html))} MB (${megabytes(Buffer.byteLength(app))} MB unpacked)`,
)
