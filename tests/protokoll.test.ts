// Egységteszt: a számlázó szöveges protokolljának mezőszűrése (a protokollban nincs escape, így a | ; és a sortörés
// új mezőt vagy új parancsot nyitna). Futtatás: npm test
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { protokollMezo, protokollOsszeg } from '../legacy/orders/kulso'

test('a mezőelválasztók és a sortörés nem juthat a parancssorba', () => {
  const v = protokollMezo('Kft|SZAMLA|TOROL;x\nAUTH|kulcs\r\n')
  assert.doesNotMatch(v, /[|;\r\n]/)
})

test('az ártalmatlan érték változatlan', () => {
  assert.equal(protokollMezo('  Duna Irodaház Kft  '), 'Duna Irodaház Kft')
})

test('az összeg a protokoll formájában (két tizedes, vessző)', () => {
  assert.equal(protokollOsszeg(1270), '1270,00')
  assert.equal(protokollOsszeg('38100.5'), '38100,50')
})
