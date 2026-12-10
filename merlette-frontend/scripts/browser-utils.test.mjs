import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { copyShareLink } from '../src/utils/share.ts'
import { getCurrentLocation } from '../src/utils/geolocation.ts'

const originals = new Map()
function global(name, value) {
  if (!originals.has(name)) originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name))
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}
afterEach(() => {
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  }
  originals.clear()
})

test('share copies the public path without current filters or anchors', async () => {
  const copied = []
  global('window', { location: { origin: 'https://merlette.example', href: 'https://merlette.example/users/7?page=2#top' } })
  global('navigator', { clipboard: { writeText: async value => copied.push(value) } })
  assert.equal(await copyShareLink('/users/7'), true)
  assert.equal(await copyShareLink('/observations/19'), true)
  assert.deepEqual(copied, ['https://merlette.example/users/7', 'https://merlette.example/observations/19'])
})

function fallbackBrowser(copyWorks) {
  const prompts = []
  let removed = false
  let selected = false
  const textarea = { style: {}, value: '', focus() {}, select() { selected = true }, remove() { removed = true } }
  global('window', { location: { origin: 'http://merlette.example' }, prompt: (...args) => prompts.push(args) })
  global('HTMLElement', class {})
  global('document', {
    activeElement: null, createElement: () => textarea, querySelector: () => null,
    body: { appendChild() {} }, execCommand: command => {
      assert.equal(command, 'copy'); assert.ok(selected); return copyWorks
    },
  })
  return { prompts, textarea, removed: () => removed }
}

test('share copies through the fallback when the Clipboard API is absent on HTTP', async () => {
  const fixture = fallbackBrowser(true)
  global('navigator', {})
  assert.equal(await copyShareLink('/observations/4'), true)
  assert.equal(fixture.textarea.value, 'http://merlette.example/observations/4')
  assert.ok(fixture.removed())
  assert.equal(fixture.prompts.length, 0)
})

test('a denied clipboard permission exposes a selectable link and never reports a successful copy', async () => {
  const fixture = fallbackBrowser(false)
  global('navigator', { clipboard: { writeText: async () => { throw new Error('Permission denied') } } })
  assert.equal(await copyShareLink('/users/8'), false)
  assert.equal(fixture.prompts[0][1], 'http://merlette.example/users/8')
  assert.ok(fixture.removed())
})

test('location explains the HTTPS requirement without calling the browser on HTTP', async () => {
  global('window', { isSecureContext: false })
  global('navigator', { geolocation: { getCurrentPosition() { assert.fail('Must not request on HTTP') } } })
  await assert.rejects(getCurrentLocation(), /HTTPS/)
})

test('location works without a Permissions API, including browsers that do not support permission queries', async () => {
  global('window', { isSecureContext: true })
  const position = { coords: { latitude: 48.8566, longitude: 2.3522 } }
  global('navigator', { geolocation: { getCurrentPosition(success, _failure, options) {
    assert.equal(options.enableHighAccuracy, false)
    assert.equal(options.timeout, 15000)
    success(position)
  } } })
  assert.equal(await getCurrentLocation(), position)
})

for (const [code, message] of [[1, /paramètres du site/], [2, /service de localisation/], [3, /expiré/]]) {
  test(`location gives an actionable explanation for browser error ${code}`, async () => {
    global('window', { isSecureContext: true })
    global('navigator', { geolocation: { getCurrentPosition(_success, failure) { failure({ code }) } } })
    await assert.rejects(getCurrentLocation(), message)
  })
}

test('location handles browsers with no geolocation provider', async () => {
  global('window', { isSecureContext: true })
  global('navigator', {})
  await assert.rejects(getCurrentLocation(), /indisponible dans ce navigateur/)
})
