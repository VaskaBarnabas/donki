// Eszköz-regisztráló segéd: jogosultság, idempotencia, naplózás, egységes hiba és progress egy helyen,
// hogy a szerverek eszközei csak az üzleti logikát tartalmazzák.

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js'
import type { CallToolResult, ServerNotification, ServerRequest, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { hibaEredmeny, McpHiba, vartlanHiba } from './hiba'
import { eredmenyMentese, korabbiEredmeny } from './idempotencia'
import { RISK_META, ROLES, type Risk, type Role } from './kanonikus'
import { bemenetKivonat, naploz } from './naplo'

type Extra = RequestHandlerExtra<ServerRequest, ServerNotification>

export type Hivo = { clientId: string; role: Role; transport: 'http' | 'stdio' }

export type EszkozKontextus = {
  hivo: Hivo
  /** progress értesítés a kliensnek (ha kért ilyet) – hosszú műveleteknél */
  progress: (progress: number, total?: number, message?: string) => Promise<void>
  signal: AbortSignal
}

/** A hívó azonosítása: HTTP-n a token (req.auth), stdio-n a környezet (MCP_STDIO_ROLE, alapból viewer). */
export function hivoAzonositas(extra: Extra): Hivo {
  const auth = extra.authInfo
  if (auth) {
    const role = (ROLES as readonly string[]).includes(auth.scopes[0]) ? (auth.scopes[0] as Role) : 'viewer'
    return { clientId: auth.clientId, role, transport: 'http' }
  }
  const role = process.env.MCP_STDIO_ROLE ?? 'viewer'
  return {
    clientId: process.env.MCP_STDIO_CLIENT ?? 'stdio',
    role: (ROLES as readonly string[]).includes(role) ? (role as Role) : 'viewer',
    transport: 'stdio',
  }
}

/** Az ágensfutás azonosítója a kérés fejlécéből (a tool-napló így a futáshoz köthető), csak érvényes UUID-ként. */
export function agensFutas(extra: Extra): string | null {
  const h = extra.requestInfo?.headers?.['x-agens-futas']
  const v = Array.isArray(h) ? h[0] : h
  return typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null
}

/**
 * A UCP-átjáró szerepköre: minden olvasó eszköz, és csak a vásárlás két írása (ajánlat, elfogadás). Az elfogadást
 * a portálon ember hagyja jóvá, az átjáró csak utána hívja az accept_quote-ot. A díjbekérő és a fizetési link a cég meglévő
 * folyamatából jön (a kiszállítás után), a UCP-átjáró ezeket csak olvassa.
 */
export const UCP_IRASOK: readonly string[] = ['create_quote', 'accept_quote']

export function jogosult(hivo: Hivo, roles: readonly Role[], risk: Risk, eszkoz?: string): boolean {
  if (hivo.role === 'monitor') return risk === 'read'
  if (hivo.role === 'ucp') return risk === 'read' || (!!eszkoz && UCP_IRASOK.includes(eszkoz))
  return hivo.role === 'admin' || roles.includes(hivo.role)
}

export function szerepkorHiba(roles: readonly Role[]): McpHiba {
  return new McpHiba('FORBIDDEN', `Ehhez a művelethez nincs jogosultságod (szükséges szerepkör: ${roles.join(', ')}).`, {
    details: { requiredRoles: roles },
  })
}

type Shape = z.ZodRawShape

export type EszkozDef<I extends Shape, O extends Shape> = {
  /** angol, pont nélküli név (modellfüggetlenség) */
  name: string
  /** magyar megjelenítendő név */
  title: string
  /** angol, rövid leírás a modellnek */
  description: string
  input: I
  output: O
  annotations: ToolAnnotations
  /** kockázati osztály – az ágens jóváhagyási kapuja ebből dönt (_meta["donki/risk"]): ami nem read, az emberi jóváhagyást kér */
  risk: Risk
  roles: readonly Role[]
  /** rövid magyar összefoglaló a strukturált eredmény mellé */
  summary: (out: z.infer<z.ZodObject<O>>) => string
  run: (args: z.infer<z.ZodObject<I>>, ctx: EszkozKontextus) => Promise<z.infer<z.ZodObject<O>>>
}

export function eszkoz<I extends Shape, O extends Shape>(server: McpServer, szerverNev: string, def: EszkozDef<I, O>) {
  const callback = async (args: z.infer<z.ZodObject<I>>, extra: Extra): Promise<CallToolResult> => {
    const kezdet = Date.now()
    const hivo = hivoAzonositas(extra)
    let eredmeny: CallToolResult
    let hibakod: string | null = null

    try {
      if (!jogosult(hivo, def.roles, def.risk, def.name)) throw szerepkorHiba(def.roles)

      const kulcs =
        typeof (args as Record<string, unknown>).idempotencyKey === 'string'
          ? { server: szerverNev, tool: def.name, client_id: hivo.clientId, idempotency_key: String((args as Record<string, unknown>).idempotencyKey) }
          : null
      const korabbi = kulcs ? await korabbiEredmeny(kulcs) : null

      if (korabbi) {
        eredmeny = korabbi as CallToolResult
      } else {
        const ctx: EszkozKontextus = {
          hivo,
          signal: extra.signal,
          progress: async (progress, total, message) => {
            const token = extra._meta?.progressToken
            if (token === undefined) return
            await extra.sendNotification({
              method: 'notifications/progress',
              params: { progressToken: token, progress, ...(total !== undefined ? { total } : {}), ...(message ? { message } : {}) },
            })
          },
        }
        const out = await def.run(args, ctx)
        eredmeny = { content: [{ type: 'text', text: def.summary(out) }], structuredContent: out as Record<string, unknown> }
        if (kulcs) await eredmenyMentese(kulcs, eredmeny as Record<string, unknown>)
      }
    } catch (e) {
      const hiba = e instanceof McpHiba ? e : vartlanHiba(e, szerverNev)
      hibakod = hiba.code
      eredmeny = hibaEredmeny(hiba)
    }

    await naploz({
      server: szerverNev,
      tool: def.name,
      client_id: hivo.clientId,
      role: hivo.role,
      transport: hivo.transport,
      input_summary: bemenetKivonat(args as Record<string, unknown>),
      ok: hibakod === null,
      error_code: hibakod,
      duration_ms: Date.now() - kezdet,
      response_bytes: Buffer.byteLength(JSON.stringify(eredmeny)),
      agent_run_id: agensFutas(extra),
    })
    return eredmeny
  }

  server.registerTool(
    def.name,
    {
      title: def.title,
      description: def.description,
      inputSchema: def.input,
      outputSchema: def.output,
      annotations: def.annotations,
      _meta: { [RISK_META]: def.risk },
    },
    callback as never
  )
}
