import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { NextConfig } from "next";

// A portál csak felület: a legacy végpontok a független rendszerek saját konténereiben futnak, így a portál
// leállítása vagy cseréje egyik rendszert sem érinti.
// output: 'standalone' – a portál konténerképe a minimális server.js-sel fut (portal/Dockerfile).
// A cacheComponents ki van kapcsolva (a starter alapbeállítása volt; a meglévő oldalak dinamikus adatelérésre épülnek).

// A portál natívan fut (npm run dev). A generált .env.stack-ből CSAK az integrációs titkosító kulcsot veszi át – a
// rendszerek titkait (JWT, adatbázis-jelszó, API-kulcs) nem: a rendszereket a bekötött integrációkon éri el.
// Konténerben ez a fájl nincs (.dockerignore) – ott a compose adja a változókat.
if (existsSync(".env.stack")) {
  const stack = parseEnv(readFileSync(".env.stack", "utf8"));
  process.env.PORTAL_INTEGRACIO_KEY ??= stack.PORTAL_INTEGRACIO_KEY;
}

// Biztonsági fejlécek minden válaszon. A CSP nonce nélküli (a Next.js útmutató „Without Nonces” változata): a nonce-hoz
// minden oldalnak dinamikusan kellene renderelődnie, és a next-themes inline szkriptjét is át kellene állítani. Így a
// szkriptekhez 'unsafe-inline' kell, de a külső szkriptforrás, a beágyazás (clickjacking), a <base> és az űrlapcél
// eltérítése tiltott, a böngésző pedig csak a saját szerverhez és a Supabase-hez (bejelentkezés) kapcsolódhat.
const fejlesztes = process.env.NODE_ENV === "development";
const supabase = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "";
  }
})();
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${fejlesztes ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self' data:",
  `connect-src 'self'${supabase ? ` ${supabase} ${supabase.replace(/^http/, "ws")}` : ""}${fejlesztes ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const biztonsagiFejlecek = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // HSTS: a böngésző csak HTTPS-en fogadja el (élesben a TLS-t végző proxy mögött); http://localhost-on hatástalan
  ...(fejlesztes ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  async headers() {
    return [{ source: "/(.*)", headers: biztonsagiFejlecek }];
  },
};

export default nextConfig;
