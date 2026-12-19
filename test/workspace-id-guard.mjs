/**
 * workspace-id-guard.mjs — a workspace id is an object key, so a reserved
 * name must be refused instead of reaching Object.prototype.
 *
 * state.workspaces is a plain object keyed by workspace id. For an id of
 * "__proto__", `state.workspaces[id]` resolves to Object.prototype, so the
 * "create the record if missing" check passes and the next line assigns
 * `Object.prototype.disabled` — polluting every object in the process,
 * including the loader's own state. /arm, /follow, /disabled and /capture all
 * take the id from the request body, so all four must refuse it, and a
 * hand-edited state file must be filtered on read.
 *
 * Run: node test/workspace-id-guard.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..')
const ROUTE = '/api/dsh-workspace-isolate'

const results = []
// ctx.effect really runs now (the disposer has to be exercised), which means
// every world starts a 10s replay timer. Collect them so the file can shut them
// down before it exits.
const allWorlds = []
function test(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => { results.push({ name: name, ok: true }) })
    .catch((error) => { results.push({ name: name, ok: false, error: error }) })
}

/** Copy index.js plus the schemastery stub into a temp dir and import it. */
async function loadHost() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-guard-src-'))
  fs.copyFileSync(path.join(REPO, 'index.js'), path.join(root, 'index.js'))
  const stub = path.join(root, 'node_modules', '@deepseek-ai', 'schemastery')
  fs.mkdirSync(stub, { recursive: true })
  for (const file of ['package.json', 'index.js']) {
    fs.copyFileSync(path.join(HERE, 'fixtures', 'schemastery-stub', file), path.join(stub, file))
  }
  return import(pathToFileURL(path.join(root, 'index.js')).href)
}

function entry(id, name) {
  return { id: id, disabled: false, options: { name: name, group: false }, fiber: { inject: {}, provisions: [] } }
}

function makeWorld(options) {
  const opts = options || {}
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wg-guard-'))
  const home = path.join(root, 'home')
  const profile = path.join(root, 'profile')
  const workspace = path.join(root, 'ws1')
  for (const dir of [home, profile, workspace]) fs.mkdirSync(dir, { recursive: true })

  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dependencies: { 'alpha-pkg': '1.0.0' },
    dsh: { profile: { bundles: ['alpha-pkg'] } },
  }, null, 2))
  fs.mkdirSync(path.join(profile, 'node_modules', 'alpha-pkg'), { recursive: true })
  fs.writeFileSync(path.join(profile, 'node_modules', 'alpha-pkg', 'package.json'), JSON.stringify({
    name: 'alpha-pkg', version: '1.0.0', description: 'test package',
  }, null, 2))

  const dataFile = opts.dataFile || path.join(home, 'dsh-workspace-isolate', 'workspaces.json')
  if (opts.stateText !== undefined) {
    fs.mkdirSync(path.dirname(dataFile), { recursive: true })
    fs.writeFileSync(dataFile, opts.stateText)
  }

  const entries = [entry('alpha', 'alpha-pkg')]
  const loader = {
    entries: function () { return entries.map(function (e) { return { ...e, options: { ...e.options } } }) },
    update: async function (id, patch) { entries.find(function (e) { return e.id === id }).disabled = patch.disabled },
  }
  const routes = new Map()
  const effects = []
  const ctx = {
    loader: loader,
    workspaceRegistry: { list: function () { return [{ id: 'ws1', path: workspace, title: 'WS1', status: async function () { return 'ok' } }] } },
    skills: { list: async function () { return [] } },
    get: function () { return undefined },
    inject: function () {},
    effect: function (fn) { const off = fn(); effects.push(off); return off },
    connection: { fetch: { register: function (route) { routes.set(route.path, route) } } },
  }
  const world = { root: root, home: home, profile: profile, workspace: workspace, entries: entries, loader: loader, ctx: ctx, routes: routes, effects: effects, dataFile: dataFile }
  allWorlds.push(world)
  return world
}

async function call(world, routePath, method, body) {
  const route = world.routes.get(ROUTE + routePath)
  assert.ok(route, 'route not registered: ' + routePath)
  const request = {
    method: method,
    url: 'http://test' + ROUTE + routePath,
    json: async function () { return body === undefined ? {} : body },
  }
  const response = await route.fetch(request)
  return { status: response.status, body: await response.json() }
}

const host = await loadHost()
const clean = function () { return Object.prototype.disabled === undefined && ({}).disabled === undefined }

await test('guard: /disabled refuses a reserved id instead of polluting Object.prototype', async function () {
  const world = makeWorld({})
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  const put = await call(world, '/disabled', 'PUT', { workspaceId: '__proto__', ids: ['alpha'] })
  assert.equal(put.status, 400, 'a reserved id is refused: ' + JSON.stringify(put.body))
  assert.equal(put.body.error, 'workspaceId is required')
  assert.ok(clean(), 'Object.prototype must stay clean')
  // A refused request must not persist anything: the id never becomes a record.
  if (fs.existsSync(world.dataFile)) {
    const onDisk = fs.readFileSync(world.dataFile, 'utf8')
    assert.ok(!/"__proto__"\s*:/.test(onDisk), 'the refused id is not written to the state file: ' + onDisk)
  }
})

await test('guard: /capture refuses a reserved id', async function () {
  const world = makeWorld({})
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  const captured = await call(world, '/capture', 'POST', { workspaceId: 'constructor' })
  assert.equal(captured.status, 400)
  assert.ok(clean(), 'Object.prototype must stay clean')
})

await test('guard: /arm refuses a reserved id', async function () {
  const world = makeWorld({})
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  const armed = await call(world, '/arm', 'POST', { workspaceId: '__proto__', armed: true })
  assert.equal(armed.status, 400)
  assert.ok(clean(), 'Object.prototype must stay clean')
})

await test('guard: /follow refuses a reserved id even when autoFollow is off', async function () {
  const world = makeWorld({ stateText: JSON.stringify({ version: 1, activeWorkspaceId: null, autoFollow: false, workspaces: {} }) })
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  const followed = await call(world, '/follow', 'POST', { workspaceId: '__proto__' })
  assert.equal(followed.status, 400)
  assert.ok(clean(), 'Object.prototype must stay clean')
})

await test('guard: a hand-edited state file cannot smuggle a reserved id back in', async function () {
  const world = makeWorld({
    // JSON.parse keeps "__proto__" as an own property, which is exactly the
    // shape a hand-edited or hostile state file would have.
    stateText: '{"version":1,"activeWorkspaceId":null,"autoFollow":false,"workspaces":{"__proto__":{"disabled":["alpha"],"updatedAt":1},"ws1":{"disabled":[],"updatedAt":2}}}',
  })
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  const state = (await call(world, '/state', 'GET')).body
  assert.deepEqual(state.workspaces.map(function (w) { return w.workspaceId }), ['ws1'],
    'the reserved id is dropped on read')
  assert.ok(clean(), 'Object.prototype must stay clean')
})

await test('guard: an ordinary id still works end to end', async function () {
  const world = makeWorld({})
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  const put = await call(world, '/disabled', 'PUT', { workspaceId: 'ws1', ids: ['alpha'] })
  assert.equal(put.status, 200)
  assert.equal(put.body.state.workspaces.find(function (w) { return w.workspaceId === 'ws1' }).disabled.length, 1)
  const armed = await call(world, '/arm', 'POST', { workspaceId: 'ws1', armed: true })
  assert.equal(armed.status, 200)
})

await test('guard: a reserved id that is an Object member, not a prototype link, is refused too', async function () {
  // '__proto__' is only one way in. 'toString' does not pollute anything, it
  // just makes `!state.workspaces[id]` false, so the record is never created and
  // the policy is written onto a shared function object — silently dropped by
  // JSON.stringify and gone on the next boot.
  const world = makeWorld({})
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  const put = await call(world, '/disabled', 'PUT', { workspaceId: 'toString', ids: ['alpha'] })
  assert.equal(put.status, 400, 'toString is refused: ' + JSON.stringify(put.body))
  const doc = (await call(world, '/doctor', 'GET')).body
  assert.equal(doc.policy, 0, 'no policy was stored for a refused id')
})

await test('doctor: disposing re-enables every switch the plugin holds', async function () {
  // The loader is process-wide. A dispose that only clears the interval leaves
  // every gated plugin off, and the replacement instance starts with an empty
  // `applied`, so nothing can switch them back on.
  const world = makeWorld({})
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  // Gating is enforced for the armed workspace only, so arm it before asserting
  // anything about the loader.
  await call(world, '/arm', 'POST', { workspaceId: 'ws1', armed: true })
  await call(world, '/disabled', 'PUT', { workspaceId: 'ws1', ids: ['alpha'] })
  // /disabled persists the policy and applies it through a fire-and-forget
  // replay, so the loader update lands a tick later.
  await new Promise(function (resolve) { setTimeout(resolve, 30) })
  assert.equal(world.entries.find(function (e) { return e.id === 'alpha' }).disabled, true, 'the switch was applied')
  const off = world.effects[0]
  assert.equal(typeof off, 'function', 'ctx.effect returned a disposer')
  off()
  await new Promise(function (resolve) { setTimeout(resolve, 30) })
  assert.equal(world.entries.find(function (e) { return e.id === 'alpha' }).disabled, false,
    'dispose put the entry back')
})

await test('doctor: a release that failed keeps the record, so a retry can still release it', async function () {
  // release() used to drop the id from `applied` unconditionally. One failed
  // loader.update then stranded the plugin: applyGating stops trying, release
  // finds no id, and only a DSH restart recovers it.
  let failing = false
  const world = makeWorld({})
  const real = world.loader.update
  world.loader.update = async function (id, patch) {
    if (failing) throw new Error('loader is recomposing')
    return real(id, patch)
  }
  host.apply(world.ctx, { gatingEnabled: true, protectIds: [], dataFile: world.dataFile })
  await call(world, '/arm', 'POST', { workspaceId: 'ws1', armed: true })
  await call(world, '/disabled', 'PUT', { workspaceId: 'ws1', ids: ['alpha'] })
  await new Promise(function (resolve) { setTimeout(resolve, 30) })
  failing = true
  await call(world, '/disabled', 'PUT', { workspaceId: 'ws1', ids: [] })
  failing = false
  await call(world, '/disabled', 'PUT', { workspaceId: 'ws1', ids: [] })
  assert.equal(world.entries.find(function (e) { return e.id === 'alpha' }).disabled, false,
    'the second release attempt succeeded')
})

// Every world armed a replay timer through ctx.effect; drop them all so the
// process is free to exit. The disposer is idempotent in the plugin.
for (const world of allWorlds) {
  for (const off of world.effects) {
    try { off() } catch (error) { /* a failing disposer must not fail the run */ }
  }
}

const failed = results.filter(function (r) { return !r.ok })
for (const r of results) console.log((r.ok ? 'ok   ' : 'FAIL ') + r.name + (r.ok ? '' : ' :: ' + (r.error && r.error.message)))
console.log('\n' + (results.length - failed.length) + '/' + results.length + ' passed')
if (failed.length) process.exitCode = 1
