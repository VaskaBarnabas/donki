// Egyszerű, memóriabeli kéréskorlátozó (csúszó ablak) a drága vagy kívülről elérhető belépési pontokhoz: az asszisztens
// (minden üzenet modellfutás a helyi modellen) és a UCP-átjáró. Egy folyamaton belül érvényes – egy példányban futó
// portálhoz és átjáróhoz ez elég; több példánynál közös tárolóra (pl. Redis, Postgres) kell cserélni.
// Az állapot a globalThis-en van: a Next.js ugyanazt a modult több példányban is betöltheti, de a folyamat közös.

type Tar = Map<string, number[]>
const g = globalThis as { __donkiKorlat?: Map<string, Tar>; __donkiFolyamatban?: Map<string, number> }
const tarak = (g.__donkiKorlat ??= new Map())
const folyamatban = (g.__donkiFolyamatban ??= new Map())

/** A tárolt kulcsok felső korlátja korlátozónként (sok különböző kliens se fogyassza el a memóriát). */
const MAX_KULCS = 10_000

export type KorlatEredmeny = { ok: true } | { ok: false; ujraMp: number }

/**
 * Engedélyezett-e még egy kérés a `kulcs`-nak (pl. felhasználó vagy IP) a `nev` korlátozóban: legfeljebb `max` kérés
 * `ablakMs` alatt. Ha igen, a kérést be is számolja.
 */
export function korlat(nev: string, kulcs: string, max: number, ablakMs: number): KorlatEredmeny {
  if (!(max > 0)) return { ok: true }
  let tar = tarak.get(nev)
  if (!tar) tarak.set(nev, (tar = new Map()))
  const most = Date.now()
  const idok = (tar.get(kulcs) ?? []).filter((t: number) => t > most - ablakMs)
  if (idok.length >= max) {
    tar.set(kulcs, idok)
    return { ok: false, ujraMp: Math.max(1, Math.ceil((idok[0] + ablakMs - most) / 1000)) }
  }
  idok.push(most)
  tar.delete(kulcs) // a Map beszúrási sorrendje így a legutóbbi használat sorrendje
  tar.set(kulcs, idok)
  // a legrégebben használt kulcsok kiesnek (a Map elején vannak)
  while (tar.size > MAX_KULCS) tar.delete(tar.keys().next().value!)
  return { ok: true }
}

/**
 * Egyszerre legfeljebb `max` futás ugyanarra a kulcsra (pl. egy felhasználó egyszerre egy asszisztens-kérést). Ha a
 * keret tele van, `null`-t ad; különben a futás eredményét.
 */
export async function egyszerre<T>(kulcs: string, max: number, f: () => Promise<T>): Promise<T | null> {
  const n = folyamatban.get(kulcs) ?? 0
  if (n >= max) return null
  folyamatban.set(kulcs, n + 1)
  try {
    return await f()
  } finally {
    const m = (folyamatban.get(kulcs) ?? 1) - 1
    if (m <= 0) folyamatban.delete(kulcs)
    else folyamatban.set(kulcs, m)
  }
}
