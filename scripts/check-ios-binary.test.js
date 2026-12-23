/* global Buffer, __dirname, afterEach, beforeEach, describe, expect, it */
const { spawnSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const { checkApp } = require('./check-ios-binary')

const MACHO_64 = Buffer.from('cffaedfe', 'hex')
const MACHO_FAT = Buffer.from('cafebabe', 'hex')
const PLAIN = {
  symbols: ['_OBJC_CLASS_$_UIViewController'],
  selectors: ['viewDidLoad'],
}

let root
let app
let contents

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-ios-binary-'))
  app = path.join(root, 'metroduel.app')
  contents = new Map()
  addBinary('metroduel')
})

afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

function addBinary(name, content = {}, magic = MACHO_64) {
  const file = path.join(app, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, magic)
  contents.set(file, { ...PLAIN, text: [], ...content })
}

/** Stands in for the Xcode tools, which only a Mac has, in their output format. */
function fakeTool(tool, args) {
  const file = args.at(-1)
  const { symbols, selectors, text } = contents.get(file)
  if (tool === 'nm') return symbols.map((symbol) => `${symbol}\n`).join('')
  const section = args.at(-2)
  const strings = { __objc_methname: selectors, __cstring: text }[section]
  const rows = strings.map((s, i) => `${String(i).padStart(16, '0')}  ${s}\n`)
  return `${file}:\nContents of (__TEXT,${section}) section\n${rows.join('')}`
}

function check() {
  const lines = []
  const clean = checkApp(app, {
    run: fakeTool,
    log: (line) => lines.push(line),
  })
  return { clean, output: lines.join('\n') }
}

describe('check-ios-binary', () => {
  it('passes an app with no microphone references and names each binary', () => {
    addBinary('Frameworks/React.framework/React', {}, MACHO_FAT)
    fs.writeFileSync(path.join(app, 'Info.plist'), 'not a binary')

    const { clean, output } = check()

    expect(output).toContain('ok    metroduel (read 1 symbols, 1 selectors)')
    expect(output).toContain('ok    Frameworks/React.framework/React')
    expect(output).not.toContain('Info.plist')
    expect(clean).toBe(true)
  })

  it.each([
    ['class', { symbols: ['_OBJC_CLASS_$_AVAudioApplication'] }],
    ['C function', { symbols: ['_malloc', '_AudioQueueNewInput'] }],
    ['selector', { selectors: ['viewDidLoad', 'requestRecordPermission:'] }],
    ['selector looked up by name', { text: ['requestRecordPermission:'] }],
  ])('fails on a microphone %s in the app binary', (_kind, content) => {
    addBinary('metroduel', content)

    const { clean, output } = check()

    expect(output).toContain('FOUND metroduel')
    expect(clean).toBe(false)
  })

  it('fails on a reference in an embedded framework and says which API and why', () => {
    addBinary('Frameworks/Ads.framework/Ads', { selectors: ['inputNode'] })

    const { clean, output } = check()

    expect(output).toContain('ok    metroduel')
    expect(output).toContain('FOUND Frameworks/Ads.framework/Ads')
    expect(output).toMatch(/inputNode: .*AVAudioEngine/)
    expect(clean).toBe(false)
  })

  it('matches whole names, so similar ones do not count', () => {
    addBinary('metroduel', {
      symbols: ['_OBJC_CLASS_$_AVAudioApplicationLike'],
      selectors: [
        '_inputNodeTag',
        'requestRecordingPermissions:reject:',
        'setVoiceProcessingEnabled:',
      ],
      // A bare word is too common in text to mean the selector.
      text: ['inputNode'],
    })

    expect(check().clean).toBe(true)
  })

  it.each([['symbols'], ['selectors']])(
    'refuses an app it can read no %s from, instead of passing it',
    (kind) => {
      addBinary('metroduel', { [kind]: [] })

      expect(check).toThrow('the check is void')
    },
  )

  it('refuses an app without its own binary', () => {
    addBinary('Frameworks/React.framework/React')
    fs.rmSync(path.join(app, 'metroduel'))

    expect(check).toThrow('the check is void')
  })

  it.each([
    ['no path', () => undefined],
    ['a path that is not an app', () => root],
    ['a missing app', () => path.join(root, 'nope.app')],
  ])('refuses %s', (_case, target) => {
    expect(() => checkApp(target())).toThrow('usage')
  })

  it('exits 2 from the command line when it cannot run', () => {
    const script = path.join(__dirname, 'check-ios-binary.js')

    expect(spawnSync(process.execPath, [script]).status).toBe(2)
  })
})
