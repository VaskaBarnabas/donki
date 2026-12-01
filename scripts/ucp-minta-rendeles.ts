/**
 * Egy jóváhagyásra váró UCP-rendelés létrehozása (pl. a portál „UCP-rendelések” oldalának bemutatásához).
 * A 21-ucp.ts füstteszt a saját rendeléseit maga dönti el és takarítja, ez a szkript viszont a lezárt
 * checkoutot jóváhagyásra várva hagyja: a döntést a portálon az értékesítési vezető hozza meg.
 * Ugyanúgy dolgozik, mint a füstteszt: saját átjáró-példány (4191), aláírt vásárló platform (4192), díjbekérős
 * lezárás. A konténeres átjáró a futás idejére leáll, a végén újraindul.
 * Előfeltétel: npm run stack:up. Futtatás: npx tsx scripts/ucp-minta-rendeles.ts [darab]
 */
import { execFileSync, spawn } from 'node:child_process'
import { createHash, generateKeyPairSync, randomUUID, sign, type KeyObject } from 'node:crypto'
import { createServer } from 'node:http'
import '../agens/kozos/kornyezet'
import { dbZar } from '../agens/kozos/naplo'
import { Mcp, MONITOR } from './ertekeles/kozos'

const KAPU = 4191
const PLATFORM = 4192
const ALAP = `http://localhost:${KAPU}`
const PROFIL = `http://localhost:${PLATFORM}/profil.json`
const VERZIO = '2026-04-08'
const DARAB = Math.max(1, Math.min(5, Number(process.argv[2] ?? 1) || 1))

type Json = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

const kulcs = generateKeyPairSync('ed25519')
const jwk = (k: KeyObject) => ({ ...(k.export({ format: 'jwk' }) as object), kid: 'platform-1', use: 'sig', alg: 'EdDSA' })
const profil = {
  ucp: {
    version: VERZIO,
    services: { 'dev.ucp.shopping': [{ version: VERZIO, transport: 'rest' }] },
    capabilities: {
      'dev.ucp.shopping.checkout': [{ version: VERZIO }],
      'dev.ucp.shopping.order': [{ version: VERZIO, config: { webhook_url: `http://localhost:${PLATFORM}/webhook` } }],
      'com.example.donki.b2b_buyer': [{ version: VERZIO }],
      'dev.ucp.shopping.fulfillment': [{ version: VERZIO }],
    },
    payment_handlers: {},
  },
  signing_keys: [jwk(kulcs.publicKey)],
}

// RFC 9421 aláírás, ugyanúgy, mint a füstteszt vásárló platformja
function alairt(metodus: string, url: string, torzs: string | undefined, fejlec: Record<string, string>) {
  const f: Record<string, string> = Object.fromEntries(Object.entries(fejlec).map(([k, v]) => [k.toLowerCase(), v]))
  if (torzs !== undefined) f['content-digest'] = `sha-256=:${createHash('sha256').update(torzs).digest('base64')}:`
  const komp = ['@method', '@target-uri', ...['content-digest', 'content-type', 'ucp-agent', 'idempotency-key'].filter((k) => f[k] !== undefined)]
  const param = `(${komp.map((k) => `"${k}"`).join(' ')});created=${Math.floor(Date.now() / 1000)};keyid="platform-1";alg="ed25519"`
  const alap = [...komp.map((k) => `"${k}": ${k === '@method' ? metodus : k === '@target-uri' ? url : f[k]}`), `"@signature-params": ${param}`].join('\n')
  return { ...f, 'signature-input': `sig1=${param}`, signature: `sig1=:${sign(null, Buffer.from(alap), kulcs.privateKey).toString('base64')}:` }
}

async function keres(metodus: string, ut: string, torzs?: unknown) {
  const szoveg = torzs === undefined ? undefined : JSON.stringify(torzs)
  const fejlec = { 'content-type': 'application/json', 'ucp-agent': `profile="${PROFIL}"`, 'idempotency-key': randomUUID(), 'request-id': randomUUID() }
  const v = await fetch(`${ALAP}${ut}`, { method: metodus, headers: alairt(metodus, `${ALAP}${ut}`, szoveg, fejlec), body: szoveg })
  return { statusz: v.status, adat: (await v.json().catch(() => null)) as Json }
}

async function main() {
  const m = await Mcp.nyit()
  const srv = createServer((req, res) => {
    if (req.url === '/profil.json') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(profil))
    req.resume()
    req.on('end', () => res.writeHead(200).end('{}'))
  }).listen(PLATFORM)
  execFileSync('docker', ['stop', 'donki-ucp-gateway-1'], { stdio: 'ignore' })
  const kapu = spawn('npx', ['tsx', 'ucp/szerver.ts'], {
    env: { ...process.env, UCP_PORT: String(KAPU), UCP_ALAP_URL: ALAP, UCP_FEJLESZTES: '1', UCP_ALAIRAS_KOTELEZO: '1', UCP_PLATFORMOK: `http://localhost:${PLATFORM}`, UCP_KONFORMANCIA: '0' },
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  let naplo = ''
  kapu.stderr.on('data', (d) => (naplo += d))
  try {
    let fut = false
    for (let i = 0; i < 60 && !fut; i++) {
      fut = (await fetch(`${ALAP}/health`).catch(() => null))?.ok === true
      if (!fut) await new Promise((r) => setTimeout(r, 500))
    }
    if (!fut) throw new Error(`az átjáró nem indult el: ${naplo.slice(-300)}`)

    const vevo = (await m.hiv('get_customer', { customerId: (await m.hiv('search_customers', { query: 'Duna', limit: 1 })).items[0].customerId })).customer
    const email = vevo.contacts.find((c: Json) => c.email)?.email as string
    const cim = { id: 'dest_1', street_address: 'Váci út 118.', address_locality: 'Budapest', postal_code: '1133', address_country: 'HU' }
    const szallitas = { methods: [{ id: 'method_1', type: 'shipping', destinations: [cim], selected_destination_id: 'dest_1', groups: [{ id: 'group_1', selected_option_id: 'std-ship' }] }] }

    for (let i = 0; i < DARAB; i++) {
      const kosar = { line_items: [{ id: 'li_1', item: { id: MONITOR }, quantity: 2 + i }], buyer: { email }, currency: 'HUF', fulfillment: szallitas }
      const c = await keres('POST', '/ucp/checkout-sessions', kosar)
      if (c.adat?.status !== 'ready_for_complete') throw new Error(`a checkout nem kész a lezárásra: ${JSON.stringify(c.adat?.messages ?? c.adat)}`)
      const lz = await keres('POST', `/ucp/checkout-sessions/${c.adat.id}/complete`, { payment: { instruments: [{ id: 'i1', handler_id: 'donki_proforma', type: 'proforma_invoice' }] } })
      if (lz.adat?.status !== 'complete_in_progress') throw new Error(`a lezárás nem sikerült: ${JSON.stringify(lz.adat?.messages ?? lz.adat)}`)
      console.log(`jóváhagyásra vár: ${c.adat.id} – ${vevo.name}, ${2 + i} db ${MONITOR}`)
    }
    console.log('A rendelés(ek) a portál „UCP-rendelések” oldalán, értékesítési vezetőként látszanak.')
  } finally {
    kapu.kill()
    execFileSync('docker', ['start', 'donki-ucp-gateway-1'], { stdio: 'ignore' })
    srv.close()
    await m.zar()
    await dbZar()
  }
}

main().catch((e) => {
  console.error(`A minta-rendelés nem készült el: ${e.message}`)
  process.exit(1)
})
