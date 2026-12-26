/* global Buffer */
// Usage: node scripts/check-ios-binary.js <path to the built .app>
//
// Apple rejects an upload (ITMS-90683) whose code references a microphone API
// while Info.plist has no NSMicrophoneUsageDescription. MetroDuel never records,
// so its build must hold no such reference, with or without that text. This reads
// the classes, C functions and method names in every binary of the app: the app
// itself (static libraries, such as the ads SDK, end up in there) and each
// embedded framework.
//
// Apple doesn't publish its list and scans only real uploads, so a pass here is
// good evidence, not proof.
//
// Exit codes: 0 fine, 1 microphone references found, 2 the check itself could not
// run. Needs nm and otool, so a Mac.
const { spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

// Imported classes and C functions, as nm prints them.
const SYMBOLS = {
  _OBJC_CLASS_$_AVAudioApplication: 'asks for and reads microphone permission',
  _OBJC_CLASS_$_AVAudioRecorder: 'records the microphone to a file',
  _OBJC_CLASS_$_AVAudioSinkNode: 'receives live input from AVAudioEngine',
  _OBJC_CLASS_$_AVCaptureAudioDataOutput: 'captures microphone samples',
  _AudioQueueNewInput: 'opens a recording queue',
  _AudioQueueNewInputWithDispatchQueue: 'opens a recording queue',
}

// Objective-C methods. The binary stores the names of those it calls and those it
// has itself, not whose they are, so any method with one of these names counts.
const SELECTORS = {
  'requestRecordPermission:': 'AVAudioSession asks for the microphone',
  'requestRecordPermissionWithCompletionHandler:':
    'AVAudioApplication asks for the microphone',
  recordPermission: 'reads whether the microphone is allowed',
  inputNode: 'opens the microphone side of an AVAudioEngine',
  'setVoiceProcessingEnabled:error:':
    'turns on echo cancellation for microphone input',
}

const MACHO_MAGICS = ['cffaedfe', 'cefaedfe', 'cafebabe', 'cafebabf']
const MAX_TOOL_OUTPUT = 1024 ** 3

function runTool(tool, args) {
  const result = spawnSync(tool, args, {
    encoding: 'utf8',
    maxBuffer: MAX_TOOL_OUTPUT,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${tool} ${args.join(' ')} failed: ${result.stderr}`)
  }
  return result.stdout
}

function isMachO(file) {
  const magic = Buffer.alloc(4)
  const fd = fs.openSync(file, 'r')
  fs.readSync(fd, magic, 0, magic.length, 0)
  fs.closeSync(fd)
  return MACHO_MAGICS.includes(magic.toString('hex'))
}

function findBinaries(app) {
  return fs
    .readdirSync(app, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter(isMachO)
}

/** The strings in one __TEXT section: otool prints "<address>  <string>". */
function readStrings(binary, section, run) {
  const lines = run('otool', ['-v', '-s', '__TEXT', section, binary]).split(
    '\n',
  )
  return new Set(
    lines.flatMap((line) => line.match(/^(?:0x)?[0-9a-f]+\s+(.+)$/)?.[1] ?? []),
  )
}

function inspect(binary, run) {
  // One name per line. Lines with spaces are nm's headings for each architecture.
  const symbols = new Set(run('nm', ['-u', '-j', binary]).match(/^\S+$/gm))
  const selectors = readStrings(binary, '__objc_methname', run)
  const text = readStrings(binary, '__cstring', run)
  const references = [
    ...Object.entries(SYMBOLS).filter(([name]) => symbols.has(name)),
    // A selector can also be looked up from plain text. Only names with a colon
    // are distinctive enough to look for there.
    ...Object.entries(SELECTORS).filter(
      ([name]) => selectors.has(name) || (name.includes(':') && text.has(name)),
    ),
  ]
  return { references, symbols: symbols.size, selectors: selectors.size }
}

/** Lists what each binary references. True when none of it is a microphone API. */
function checkApp(app, { run = runTool, log = console.log } = {}) {
  if (!app?.endsWith('.app') || !fs.existsSync(app)) {
    throw new Error(
      'usage: node scripts/check-ios-binary.js <path to the built .app>',
    )
  }
  const mainBinary = path.basename(app, '.app')
  let clean = true
  let mainHasSelectors = false

  for (const binary of findBinaries(app)) {
    const name = path.relative(app, binary).replaceAll(path.sep, '/')
    const { references, symbols, selectors } = inspect(binary, run)
    // Every binary uses something from the system, and every iOS app has methods.
    // None means the tools' output was misread. (A C framework has no methods.)
    if (symbols === 0) {
      throw new Error(`no symbols read from ${name}, so the check is void`)
    }
    if (name === mainBinary) mainHasSelectors = selectors > 0
    if (references.length > 0) clean = false
    const verdict = references.length > 0 ? 'FOUND' : 'ok   '
    log(`${verdict} ${name} (read ${symbols} symbols, ${selectors} selectors)`)
    for (const [api, why] of references) log(`        ${api}: ${why}`)
  }

  if (!mainHasSelectors) {
    throw new Error(
      `no selectors read from ${mainBinary}, so the check is void`,
    )
  }
  return clean
}

/** Runs the check and turns its outcome into the exit code. */
function main(app, options) {
  try {
    if (checkApp(app, options)) return 0
    console.error(
      'Microphone APIs are referenced: without NSMicrophoneUsageDescription Apple would reject this build (ITMS-90683).',
    )
    return 1
  } catch (error) {
    console.error(error.message)
    return 2
  }
}

module.exports = { checkApp, main, runTool }

if (require.main === module) process.exitCode = main(process.argv[2])
