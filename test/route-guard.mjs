/**
 * route-guard.mjs — the local routes must refuse a browser that did not come
 * from this machine's panel.
 *
 * Every route is served from the panel's own origin, so cross-site JavaScript
 * cannot read them. What it can do is rebind its own DNS name to 127.0.0.1: the
 * connection lands here, but the browser still sends Host: <attacker name>. A
 * handler that never looks at Host therefore hands its state and its switch
 * endpoints to any page the user visits. Writes have the same problem through a
 * plain cross-origin form post, which sends no Origin but does send
 * Sec-Fetch-Site: cross-site.
 *
 * These tests pin the guard: loopback hosts pass, a rebound host is refused,
 * same-origin writes pass, cross-site writes are refused, and a client that
 * sends no Host at all (curl, a test) is left alone.
 *
 * Run: node test/route-guard.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..')

const results = []
function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { results.push({ name: name, ok: true }) })
    .catch((error) => { results.push({ name: name, ok: false, error: error }) })
}

/** Copy index.js plus the schemastery stub into a temp dir and import it. */
async function loadHost() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-route-src-'))
  fs.copyFileSync(path.join(REPO, 'index.js'), path.join(root, 'index.js'))
  const stub = path.join(root, 'node_modules', '@deepseek-ai', 'schemastery')
  fs.mkdirSync(stub, { recursive: true })
  for (const file of ['package.json', 'index.js']) {
    fs.copyFileSync(path.join(HERE, 'fixtures', 'schemastery-stub', file), path.join(stub, file))
  }
  return import(pathToFileURL(path.join(root, 'index.js')).href)
}

function request(headers) {
  return new Request('http://127.0.0.1:8330/api/dsh-workspace-isolate/state', { headers: headers })
}

const host = await loadHost()
const guard = host.guardRequest

await test('loopback host is allowed', () => {
  for (const value of ['127.0.0.1:8330', 'localhost:8330', 'LOCALHOST', '[::1]:8330', '127.0.0.2']) {
    const refusal = guard(request({ host: value }), { mutating: false, allowedHosts: [] })
    assert.equal(refusal, null, value + ' must be allowed')
  }
})

await test('a rebound public host is refused', () => {
  for (const value of ['attacker.example', 'attacker.example:8330', '192.168.1.220:8330']) {
    const refusal = guard(request({ host: value }), { mutating: false, allowedHosts: [] })
    assert.ok(refusal, value + ' must be refused')
    assert.equal(refusal.status, 403)
  }
})

await test('an explicitly allowed host is allowed', () => {
  const refusal = guard(request({ host: 'panel.lan:8330' }), { mutating: false, allowedHosts: ['panel.lan'] })
  assert.equal(refusal, null)
})

await test('no Host header is not a browser and is allowed', () => {
  const refusal = guard(request({}), { mutating: true, allowedHosts: [] })
  assert.equal(refusal, null)
})

await test('same-origin write is allowed', () => {
  const refusal = guard(request({
    host: '127.0.0.1:8330',
    origin: 'http://127.0.0.1:8330',
    'sec-fetch-site': 'same-origin',
  }), { mutating: true, allowedHosts: [] })
  assert.equal(refusal, null)
})

await test('cross-site write is refused', () => {
  const refusal = guard(request({
    host: '127.0.0.1:8330',
    origin: 'https://attacker.example',
    'sec-fetch-site': 'cross-site',
  }), { mutating: true, allowedHosts: [] })
  assert.ok(refusal)
  assert.equal(refusal.status, 403)
})

await test('an opaque origin is refused on writes', () => {
  // A sandboxed iframe posts with Origin: null, which is not a host at all.
  const refusal = guard(request({ host: '127.0.0.1:8330', origin: 'null' }), { mutating: true, allowedHosts: [] })
  assert.ok(refusal)
  assert.equal(refusal.status, 403)
})

await test('a cross-site GET is still refused on host', () => {
  const refusal = guard(request({ host: 'attacker.example', origin: 'https://attacker.example' }), { mutating: false, allowedHosts: [] })
  assert.ok(refusal)
  assert.equal(refusal.status, 403)
})

await test('every route in index.js is registered through the guard', () => {
  const source = fs.readFileSync(path.join(REPO, 'index.js'), 'utf8')
  assert.match(source, /connection\.fetch\.register\(Object\.assign\(\{\}, route, \{/)
  assert.match(source, /guardRequest\(request, \{ mutating: mutating, allowedHosts: allowedHosts \}\)/)
  // The diag seam is the only route that writes to disk without a caller limit.
  assert.match(source, /diag payload too large/)
})

let failed = 0
for (const result of results) {
  if (result.ok) {
    console.log('PASS ' + result.name)
  } else {
    failed += 1
    console.log('FAIL ' + result.name)
    console.log('  ' + (result.error && result.error.stack ? result.error.stack.split('\n').slice(0, 3).join('\n  ') : result.error))
  }
}
console.log('')
console.log(failed === 0 ? 'route-guard: ' + results.length + '/' + results.length + ' passed' : 'route-guard: ' + (results.length - failed) + '/' + results.length + ' passed')
process.exit(failed === 0 ? 0 : 1)
