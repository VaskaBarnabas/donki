// Egységteszt: a rendszerek HTTP-hosztolója (systems/kozos/host.ts) – törzsméret-korlát, hibás URL-kódolás, és hogy a
// kulcs nélkül elérhető /health nem ad ki hibaszöveget. Futtatás: npm test
import assert from 'node:assert/strict'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'

let alap = ''
let szerver: Server

before(async () => {
  // a korlátot a modul betöltéskor olvassa, ezért a környezet beállítása után töltjük be
  process.env.RENDSZER_MAX_TORZS = '1024'
  const { inditas } = await import('../systems/kozos/host')
  szerver = inditas({
    rendszer: 'teszt',
    nev: 'Teszt',
    port: 0,
    utvonalak: [
      { method: 'POST', minta: '/echo', handler: async (req) => new Response(await req.text()) },
      { method: 'GET', minta: '/elem/:id', handler: async (_req, { params }) => Response.json(await params) },
    ],
    ellenorzesek: { adatbazis: async () => Promise.reject(new Error('titkos belső részlet: postgres://u:p@db')) },
  })
  await new Promise<void>((r) => (szerver.listening ? r() : szerver.once('listening', () => r())))
  alap = `http://127.0.0.1:${(szerver.address() as AddressInfo).port}`
})
after(() => {
  szerver.close()
  szerver.closeAllConnections()
})

test('a korlát alatti törzs átmegy', async () => {
  const r = await fetch(`${alap}/echo`, { method: 'POST', body: 'x'.repeat(1000) })
  assert.equal(r.status, 200)
  assert.equal((await r.text()).length, 1000)
})

test('a korlátnál nagyobb törzs: 413', async () => {
  const r = await fetch(`${alap}/echo`, { method: 'POST', body: 'x'.repeat(5000) })
  assert.equal(r.status, 413)
})

test('a Content-Length nélkül (darabolva) érkező túl nagy törzs is: 413', async () => {
  const folyam = new ReadableStream({
    start(c) {
      for (let i = 0; i < 5; i++) c.enqueue(new TextEncoder().encode('x'.repeat(500)))
      c.close()
    },
  })
  const r = await fetch(`${alap}/echo`, { method: 'POST', body: folyam, duplex: 'half' } as RequestInit)
  assert.equal(r.status, 413)
})

test('hibás URL-kódolás: 400 (nem 500)', async () => {
  const r = await fetch(`${alap}/elem/%E0%A4%A`)
  assert.equal(r.status, 400)
})

test('helyes URL-kódolás dekódolva jut a handlerhez', async () => {
  const r = await fetch(`${alap}/elem/SZ-2026%2F1`)
  assert.deepEqual(await r.json(), { id: 'SZ-2026/1' })
})

test('a /health nem ad ki hibaszöveget, csak az állapotot', async () => {
  const r = await fetch(`${alap}/health`)
  assert.equal(r.status, 503)
  const szoveg = await r.text()
  assert.doesNotMatch(szoveg, /titkos|postgres:\/\//)
  const v = JSON.parse(szoveg) as { status: string; checks: Record<string, { ok: boolean }> }
  assert.equal(v.status, 'degraded')
  assert.equal(v.checks.adatbazis.ok, false)
})
