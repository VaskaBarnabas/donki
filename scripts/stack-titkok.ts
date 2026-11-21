/**
 * A konténeres rendszer belső titkainak generálása a git-ből kizárt .env.stack fájlba:
 * rendszerenként adatbázis-jelszó, PostgREST-belépő és JWT-titok, valamint a Flowable adatbázis-jelszava és a
 * számlázó PDF-linkjeinek aláíró kulcsa, és a más rendszereknek kiadott API-kulcsok (CRM, raktár, a háttérfigyelő sor-kulcsai). A külső kulcsok (Stripe, SzámlaBridge, legacy kulcsok) a .env.local-ban maradnak.
 * A meglévő értékeket nem írja felül (a már létrehozott adatbázisok jelszava nem változhat).
 * Futtatás: npm run stack:secrets
 */
import { generateKeyPairSync, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { jwtAlair } from '../lib/rendszer/jwt'

const FAJL = '.env.stack'
const RENDSZEREK = ['CRM', 'QUOTE', 'ORDERS', 'INVENTORY', 'BILLING', 'PAYMENTS', 'SUPPORT', 'MCP']
const titok = (n = 32) => randomBytes(n).toString('base64url')

const meglevo = new Map<string, string>()
if (existsSync(FAJL)) {
  for (const sor of readFileSync(FAJL, 'utf8').split('\n')) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(sor)
    if (m) meglevo.set(m[1], m[2])
  }
}

const kell: [string, () => string][] = [
  ...RENDSZEREK.flatMap((r) => [
    [`${r}_DB_PASSWORD`, () => titok(24)] as [string, () => string],
    [`${r}_AUTHENTICATOR_PASSWORD`, () => titok(24)] as [string, () => string],
    [`${r}_JWT_SECRET`, () => titok(48)] as [string, () => string],
  ]),
  ['FLOWABLE_DB_PASSWORD', () => titok(24)],
  // az ágens réteg saját adatbázisa (az ágens natívan fut, közvetlen Postgres-kapcsolattal)
  ['AGENS_DB_PASSWORD', () => titok(24)],
  // legkisebb jogosultság az agens-db-ben (systems/agens/db/15_szerepkorok.sh): a portál/ágens és a UCP-átjáró belépője
  ['AGENS_APP_DB_PASSWORD', () => titok(24)],
  ['UCP_DB_PASSWORD', () => titok(24)],
  ['TARHELY_LINK_SECRET', () => titok(32)],
  // a portál integrációs kulcsainak titkosító kulcsa (AES-256: pontosan 32 bájt)
  ['PORTAL_INTEGRACIO_KEY', () => randomBytes(32).toString('base64url')],
  // a UCP-átjáró aláíró kulcsa (Ed25519, PKCS#8 PEM base64-ben); a nyilvános fele a /.well-known/ucp profilban
  ['UCP_ALAIRO_KULCS', () => Buffer.from(generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }) as string).toString('base64')],
]

let uj = 0
for (const [nev, gen] of kell) {
  if (!meglevo.has(nev)) {
    meglevo.set(nev, gen())
    uj++
  }
}
// MCP hozzáférési tokenek szerepkörönként (token:szerepkör:kliens) – csak ha a .env.local nem ad meg sajátot
const localMcp = existsSync('.env.local') && /^MCP_TOKENS=.+/m.test(readFileSync('.env.local', 'utf8'))
if (localMcp) meglevo.delete('MCP_TOKENS')
else if (!meglevo.has('MCP_TOKENS')) {
  meglevo.set('MCP_TOKENS', ['viewer', 'sales', 'logistics', 'finance', 'sales_manager', 'admin'].map((r) => `${titok(24)}:${r}:demo-${r}`).join(','))
  uj++
}
// a háttérfigyelő csak olvasó tokenje – a meglévő tokenek mellé, ha még nincs
// a UCP-átjáró szerepköre (olvasás + a vásárlás írásai), a monitorhoz hasonlóan a meglévők mellé
if (meglevo.has('MCP_TOKENS') && !meglevo.get('MCP_TOKENS')!.split(',').some((t) => t.split(':')[1] === 'ucp')) {
  meglevo.set('MCP_TOKENS', `${meglevo.get('MCP_TOKENS')},${titok(24)}:ucp:ucp-atjaro`)
}
if (meglevo.has('MCP_TOKENS') && !meglevo.get('MCP_TOKENS')!.split(',').some((t) => t.split(':')[1] === 'monitor')) {
  meglevo.set('MCP_TOKENS', `${meglevo.get('MCP_TOKENS')},${titok(24)}:monitor:figyelo`)
  uj++
}

// A UCP-átjáró csak a saját (ucp) tokenjét kapja, nem a teljes listát (benne az admin tokennel) – mindig újra előállítva
const tokenLista = localMcp ? (/^MCP_TOKENS=(.*)$/m.exec(readFileSync('.env.local', 'utf8'))?.[1] ?? '') : (meglevo.get('MCP_TOKENS') ?? '')
const ucpTokenek = tokenLista.split(',').map((t) => t.trim()).filter((t) => t.split(':')[1] === 'ucp')
if (ucpTokenek.length) meglevo.set('UCP_MCP_TOKENS', ucpTokenek.join(','))
else console.log('FIGYELEM: nincs ucp szerepkörű MCP token – vegyél fel egyet a .env.local MCP_TOKENS-ébe (token:ucp:ucp-atjaro)')

// A más rendszereknek kiadott API-kulcsok (lejárat nélküli JWT-k) a rendszer titkából – mindig újra előállítva
meglevo.set('CRM_API_KEY', jwtAlair({ role: 'service_role', iss: 'crm' }, meglevo.get('CRM_JWT_SECRET')!))
meglevo.set('INVENTORY_API_KEY', jwtAlair({ role: 'sor_kliens', iss: 'inventory' }, meglevo.get('INVENTORY_JWT_SECRET')!))
// a háttérfigyelő sor-kulcsai: csak az eseménysort érik el (sor_kliens), a rendszer adatait nem
meglevo.set('ORDERS_SOR_KEY', jwtAlair({ role: 'sor_kliens', iss: 'orders' }, meglevo.get('ORDERS_JWT_SECRET')!))
meglevo.set('PAYMENTS_SOR_KEY', jwtAlair({ role: 'sor_kliens', iss: 'payments' }, meglevo.get('PAYMENTS_JWT_SECRET')!))
// a régi, közvetlen portál admin-kulcsok törlése egy korábbi .env.stack-ből: a portál a bekötött integrációkon
// dolgozik, a környezetében nem lehet rendszerkulcs
for (const r of ['ORDERS', 'BILLING', 'PAYMENTS', 'INVENTORY']) meglevo.delete(`${r}_ADMIN_KEY`)

writeFileSync(FAJL, `# Generált belső titkok – NE commitold, NE módosítsd kézzel (npm run stack:secrets)\n${[...meglevo].map(([k, v]) => `${k}=${v}`).join('\n')}\n`, { mode: 0o600 })
console.log(`${FAJL}: ${uj} új, ${meglevo.size - uj} meglévő érték (a tartalmát nem írom ki)`)
