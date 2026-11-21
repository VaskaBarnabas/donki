// Egységteszt: a memóriabeli kéréskorlátozó (agens/kozos/korlat.ts). Futtatás: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { egyszerre, korlat } from '../agens/kozos/korlat'

test('a keret kimerülése után elutasít, és megmondja, mikor lehet újra', () => {
  for (let i = 0; i < 3; i++) assert.equal(korlat('t1', 'a', 3, 60_000).ok, true)
  const r = korlat('t1', 'a', 3, 60_000)
  assert.equal(r.ok, false)
  assert.ok(!r.ok && r.ujraMp >= 1 && r.ujraMp <= 60)
})

test('a kulcsok (felhasználók, IP-k) egymástól függetlenek', () => {
  for (let i = 0; i < 2; i++) korlat('t2', 'a', 2, 60_000)
  assert.equal(korlat('t2', 'a', 2, 60_000).ok, false)
  assert.equal(korlat('t2', 'b', 2, 60_000).ok, true)
})

test('az ablak lejárta után újra enged', async () => {
  assert.equal(korlat('t3', 'a', 1, 50).ok, true)
  assert.equal(korlat('t3', 'a', 1, 50).ok, false)
  await new Promise((r) => setTimeout(r, 70))
  assert.equal(korlat('t3', 'a', 1, 50).ok, true)
})

test('0 vagy érvénytelen keret: a korlát ki van kapcsolva', () => {
  for (let i = 0; i < 100; i++) assert.equal(korlat('t4', 'a', 0, 60_000).ok, true)
  assert.equal(korlat('t4', 'a', Number.NaN, 60_000).ok, true)
})

test('egyszerre: kulcsonként legfeljebb max futás, utána felszabadul', async () => {
  let enged!: () => void
  const fut = egyszerre('e1', 1, () => new Promise<string>((r) => (enged = () => r('kesz'))))
  assert.equal(await egyszerre('e1', 1, async () => 'masodik'), null)
  assert.equal(await egyszerre('e2', 1, async () => 'mas kulcs'), 'mas kulcs')
  enged()
  assert.equal(await fut, 'kesz')
  assert.equal(await egyszerre('e1', 1, async () => 'ujra'), 'ujra')
})

test('egyszerre: hiba esetén is felszabadul a hely', async () => {
  await assert.rejects(egyszerre('e3', 1, async () => Promise.reject(new Error('x'))))
  assert.equal(await egyszerre('e3', 1, async () => 'ok'), 'ok')
})
