// A szakdolgozat 1–6. ábrája SVG-ként, majd PNG-be (sharp).
const fs = require('fs')
const sharp = require('sharp')

const F = 'Helvetica, Arial, sans-serif'
const C = {
  ink: '#262626', line: '#4a4a4a', muted: '#6b6b6b',
  portal: '#e6edf7', agens: '#e7f2e7', mcp: '#fdf1dc', legacy: '#f1f1f1', kulso: '#ffffff', allapot: '#eef0f8',
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function Svg(w, h) {
  const el = []
  const o = {
    w, h, el,
    box(x, y, bw, bh, { fill = '#fff', stroke = C.line, dash = false, rx = 6, sw = 1.2 } = {}) {
      el.push(`<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ' stroke-dasharray="5 4"' : ''}/>`)
    },
    t(x, y, s, { size = 13, weight = 'normal', anchor = 'middle', fill = C.ink, italic = false } = {}) {
      el.push(`<text x="${x}" y="${y}" font-family="${F}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}"${italic ? ' font-style="italic"' : ''}>${esc(s)}</text>`)
    },
    // több sor függőlegesen középre igazítva a (x, cy) pont körül
    lines(x, cy, sorok, { size = 13, lh = 1.25, weight = 'normal', anchor = 'middle', fill = C.ink, italic = false, first } = {}) {
      const n = sorok.length, step = size * lh
      let y = cy - ((n - 1) * step) / 2 + size * 0.35
      sorok.forEach((s, i) => {
        o.t(x, y, s, { size, anchor, fill, italic, weight: i === 0 && first ? first : weight })
        y += step
      })
    },
    path(d, { dash = false, arrow = true, sw = 1.3, stroke = C.line } = {}) {
      el.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${sw}"${dash ? ' stroke-dasharray="5 4"' : ''}${arrow ? ' marker-end="url(#ny)"' : ''}/>`)
    },
    arrow(x1, y1, x2, y2, opt = {}) { o.path(`M${x1},${y1} L${x2},${y2}`, opt) },
    line(x1, y1, x2, y2, opt = {}) { o.path(`M${x1},${y1} L${x2},${y2}`, { ...opt, arrow: false }) },
    cyl(x, y, cw, ch, { fill = '#fff' } = {}) {
      const ry = 4
      el.push(`<path d="M${x},${y + ry} v${ch - 2 * ry} a${cw / 2},${ry} 0 0 0 ${cw},0 v${-(ch - 2 * ry)}" fill="${fill}" stroke="${C.line}" stroke-width="1"/>`)
      el.push(`<ellipse cx="${x + cw / 2}" cy="${y + ry}" rx="${cw / 2}" ry="${ry}" fill="${fill}" stroke="${C.line}" stroke-width="1"/>`)
    },
    circle(cx, cy, r, { fill = C.ink } = {}) { el.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${C.ink}" stroke-width="1.2"/>`) },
    raw(s) { el.push(s) },
    toString() {
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><marker id="ny" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.line}"/></marker></defs>
<rect width="${w}" height="${h}" fill="#ffffff"/>
${el.join('\n')}
</svg>`
    },
  }
  return o
}

// ---------- 1. ábra: a rendszer magas szintű architektúrája ----------
function abra1() {
  const s = Svg(814, 670)
  s.raw('<g transform="translate(14,0)">')
  // felső sor
  s.t(300, 22, 'Felhasználók a böngészőben', { size: 12, fill: C.muted })
  s.arrow(300, 30, 300, 54)
  s.box(20, 56, 560, 58, { fill: C.portal })
  s.lines(300, 85, ['Portál', 'Next.js · Supabase (bejelentkezés, szerepkörök, integrációs kulcsok)'], { size: 13, first: 'bold' })
  s.box(600, 56, 180, 58, { fill: C.kulso, dash: true })
  s.lines(690, 85, ['Külső vásárló ágensek', '(UCP-kliensek)'], { size: 12 })

  // ágensréteg, háttérfigyelő, UCP-átjáró
  s.box(20, 170, 360, 110, { fill: C.agens })
  s.t(200, 190, 'Ágensréteg (LangGraph)', { weight: 'bold' })
  const kis = [['front-desk'], ['szakágensek'], ['jóváhagyási', 'kapu']]
  kis.forEach((k, i) => { s.box(32 + i * 88, 202, 80, 40, { fill: '#fff', rx: 4 }); s.lines(72 + i * 88, 222, k, { size: 11.5 }) })
  s.box(296, 202, 74, 40, { fill: '#fff', rx: 4 }); s.lines(333, 222, ['Ollama', 'helyi modell'], { size: 11 })
  s.t(200, 266, 'kérés → szakágens → (jóváhagyás) → eszközhívás', { size: 11, fill: C.muted })
  s.box(395, 170, 185, 110, { fill: C.agens })
  s.lines(487, 214, ['Háttérfigyelő', 'szabályok, időzített', 'lekérdezések, jelzések'], { size: 12, first: 'bold' })
  s.box(600, 170, 180, 110, { fill: C.agens })
  s.lines(690, 214, ['UCP-átjáró', 'UCP kifelé, MCP befelé,', 'nyelvi modell nélkül'], { size: 12, first: 'bold' })

  s.arrow(200, 114, 200, 168)
  s.t(206, 146, 'kérések, jóváhagyások', { size: 11, anchor: 'start', fill: C.muted })
  s.arrow(487, 168, 487, 116)
  s.t(493, 146, 'jelzések', { size: 11, anchor: 'start', fill: C.muted })
  s.arrow(690, 114, 690, 168)

  // MCP-réteg
  s.box(20, 330, 760, 92, { fill: C.mcp })
  s.t(400, 350, 'MCP integrációs réteg (öt szakterületi szerver, szerepkör szerinti jogosultság)', { weight: 'bold' })
  ;['sales', 'orders', 'inventory', 'finance', 'support'].forEach((n, i) => {
    s.box(30 + i * 151, 362, 136, 46, { fill: '#fff', rx: 4 }); s.t(98 + i * 151, 390, n, { size: 13 })
  })
  s.arrow(200, 280, 200, 328); s.arrow(487, 280, 487, 328); s.arrow(690, 280, 690, 328)

  // legacy rendszerek
  const L = [
    [['CRM és', 'katalógus'], ['PostgREST']], [['Ajánlat-', 'kezelő'], ['JSON-RPC']], [['Rendelés-', 'kezelő'], ['HTTP + BPMN', '(Flowable)']],
    [['Raktár'], ['pgmq-', 'üzenetsor']], [['Számlázó'], ['szöveges', 'protokoll']], [['Fizetés'], ['REST']], [['Helpdesk'], ['SOAP']],
  ]
  L.forEach(([nev, prot], i) => {
    const x = 20 + i * 110
    s.box(x, 474, 100, 124, { fill: C.legacy })
    s.lines(x + 50, 500, nev, { size: 12.5, weight: 'bold' })
    s.lines(x + 50, 540, prot, { size: 11, fill: C.muted })
    s.cyl(x + 34, 562, 32, 26)
    s.arrow(x + 50, 422, x + 50, 472)
  })
  // a portál a bekötött interfészeken közvetlenül is olvas (bal oldali sín)
  s.path('M20,100 L8,100 L8,536 L18,536', { dash: true })
  s.raw(`<text transform="translate(2,318) rotate(-90)" font-family="${F}" font-size="11" fill="${C.muted}" text-anchor="middle">a portál a bekötött interfészeken</text>`)
  // külső szolgáltatások
  ;[[4, 'Számlázz.hu'], [5, 'Stripe']].forEach(([i, n]) => {
    const x = 20 + i * 110
    s.arrow(x + 50, 598, x + 50, 616)
    s.box(x, 618, 100, 34, { fill: C.kulso, dash: true })
    s.t(x + 50, 640, n, { size: 12, weight: 'bold' })
  })
  s.lines(680, 635, ['külső szolgáltatások,', 'teszt módban'], { size: 11, anchor: 'start', fill: C.muted, italic: true })
  s.lines(20, 635, ['A mintacég hét legacy rendszere,', 'mindegyik saját adatbázissal és interfésszel'], { size: 11, anchor: 'start', fill: C.muted, italic: true })
  s.raw('</g>')
  return s
}

// ---------- 2. ábra: a rendelés jóváhagyásának sorrendi ábrája ----------
function abra2() {
  const s = Svg(800, 610)
  const X = [70, 200, 335, 470, 600, 730]
  const fej = [['Hívó', '(portál vagy MCP)'], ['Rendeléskezelő', 'homlokzata'], ['Flowable', '(BPMN-folyamat)'], ['Rendeléskezelő', 'belső végpontja'], ['pgmq-sorok', '(parancs, válasz)'], ['Raktár', 'feldolgozója']]
  fej.forEach((f, i) => {
    s.box(X[i] - 60, 14, 120, 42, { fill: i === 2 ? C.mcp : i === 5 || i === 4 ? C.legacy : C.portal })
    s.lines(X[i], 35, f, { size: 11.5, first: 'bold' })
    s.line(X[i], 56, X[i], 595, { dash: true, stroke: '#9a9a9a', sw: 1 })
  })
  const msg = (i, j, y, cimke, { dash = false, sor2 } = {}) => {
    const dir = j > i ? 1 : -1
    s.arrow(X[i] + dir * 4, y, X[j] - dir * 4, y, { dash })
    const mx = (X[i] + X[j]) / 2
    if (sor2) { s.t(mx, y - 18, cimke, { size: 11 }); s.t(mx, y - 5, sor2, { size: 11 }) } else s.t(mx, y - 6, cimke, { size: 11 })
  }
  let y = 92
  msg(0, 1, y, 'rendelés jóváhagyása'); y += 40
  msg(1, 2, y, 'felhasználói feladat', { sor2: 'lezárása' }); y += 48
  msg(2, 3, y, 'HTTP-feladat', { sor2: '(foglalás)' }); y += 48
  msg(3, 4, y, 'FOGLAL parancs', { sor2: 'korrelációs azonosítóval' }); y += 48
  msg(5, 4, y, 'olvasás', { sor2: '5 másodpercenként' }); y += 22
  // feldolgozás a raktárban
  s.box(X[5] - 8, y, 16, 46, { fill: C.legacy, rx: 2 })
  s.lines(X[5] - 14, y + 23, ['foglalás', 'a készletből'], { size: 10.5, anchor: 'end', fill: C.muted })
  y += 72
  msg(5, 4, y, 'válasz a válaszsorra'); y += 48
  msg(3, 4, y, 'a saját azonosítójú', { sor2: 'válasz kiolvasása' }); y += 30
  msg(4, 3, y, 'válasz', { dash: true }); y += 44
  msg(3, 2, y, 'HTTP-válasz', { dash: true, sor2: '→ folyamatváltozó' }); y += 24
  // elágazás a folyamatban
  s.box(X[2] - 95, y, 190, 66, { fill: '#fff', dash: true, rx: 4 })
  s.t(X[2] - 88, y + 15, 'elágazás', { size: 11, anchor: 'start', weight: 'bold' })
  s.line(X[2] - 95, y + 36, X[2] + 95, y + 36, { dash: true, stroke: '#9a9a9a', sw: 1 })
  s.t(X[2], y + 30, '[van készlet] jóváhagyva', { size: 11 })
  s.t(X[2], y + 56, '[nincs készlet] készlethiány', { size: 11 })
  return s
}

// ---------- 3. ábra: a fő entitások rendszerenként ----------
function abra3() {
  const EW = 194, col = [20, 285, 550], GW = 230
  const E = (nev, ref) => ({ nev, ref, h: ref ? 40 : 26 })
  const G = [
    [['Katalógus', [E('kategória'), E('termék'), E('ügyfélcsoport-kedvezmény')], [[0, [1, 2]]]],
     ['CRM', [E('partner'), E('kapcsolattartó'), E('üzleti lehetőség'), E('aktivitás')], [[0, [1, 2, 3]]]],
     ['Helpdesk', [E('hibajegy', '→ partner (adószám), rendelés, termék'), E('csere')], [[0, [1]]]]],
    [['Ajánlatkezelő', [E('ajánlat', '→ partner'), E('ajánlattétel', '→ termék')], [[0, [1]]]],
     ['Rendeléskezelő', [E('rendelés', '→ partner, ajánlat, bizonylat'), E('rendeléstétel', '→ termék'), E('szállítmány'), E('folyamattörténet')], [[0, [1, 2, 3]]]],
     ['Raktár', [E('cikk'), E('foglalás', '→ rendelés'), E('mozgás')], [[0, [1, 2]]]]],
    [null,
     ['Számlázó', [E('vevő'), E('bizonylat', '→ rendelés'), E('bizonylattétel')], [[0, [1]], [1, [2]]]],
     ['Fizetés', [E('fizetés', '→ bizonylat')], []]],
  ]
  const gh = (g) => 36 + g[1].reduce((a, e) => a + e.h + 8, 0)
  const rowH = G.map((r) => Math.max(...r.filter(Boolean).map(gh)))
  const H = 20 + rowH.reduce((a, b) => a + b + 22, 0) + 4
  const s = Svg(800, H)
  let y0 = 20
  G.forEach((r, ri) => {
    r.forEach((g, ci) => {
      if (!g) return
      const [cim, ent, kapcs] = g, x = col[ci]
      s.box(x, y0, GW, gh(g), { fill: C.legacy, dash: true, rx: 8 })
      s.t(x + 12, y0 + 20, cim, { size: 12.5, weight: 'bold', anchor: 'start' })
      let ey = y0 + 30; const pos = []
      ent.forEach((e) => {
        const ex = x + 26
        s.box(ex, ey, EW, e.h, { fill: '#fff', rx: 3 })
        if (e.ref) { s.t(ex + EW / 2, ey + 16, e.nev, { size: 12 }); s.t(ex + EW / 2, ey + 32, e.ref, { size: 10.5, fill: C.muted, italic: true }) }
        else s.t(ex + EW / 2, ey + 17.5, e.nev, { size: 12 })
        pos.push({ x: ex, y: ey, h: e.h }); ey += e.h + 8
      })
      kapcs.forEach(([p, gy], k) => {
        const P = pos[p], rx = P.x - 8 - k * 6, py = P.y + Math.min(13, P.h / 2)
        const ys = gy.map((i) => pos[i].y + pos[i].h / 2)
        s.line(P.x, py, rx, py); s.line(rx, py, rx, Math.max(...ys)); ys.forEach((yy) => s.line(rx, yy, P.x, yy))
      })
    })
    y0 += rowH[ri] + 22
  })
  // jelmagyarázat a bal alsó üres helyen
  const ly = 20 + rowH[0] + 22 + rowH[1] + 22
  s.box(20, ly, GW, rowH[2], { fill: '#fff', rx: 8, stroke: '#bdbdbd' })
  s.t(32, ly + 20, 'Jelmagyarázat', { size: 12, weight: 'bold', anchor: 'start' })
  s.line(34, ly + 42, 64, ly + 42); s.lines(72, ly + 42, ['idegen kulcs', 'a rendszeren belül'], { size: 11, anchor: 'start' })
  s.t(34, ly + 80, '→ x', { size: 11, anchor: 'start', fill: C.muted, italic: true })
  s.lines(72, ly + 86, ['hivatkozás egy másik', 'rendszer elemére azonosító', 'szerint, idegen kulcs nélkül'], { size: 11, anchor: 'start' })
  return s
}

// ---------- 4. ábra: az ágensgráf ----------
function abra4() {
  const s = Svg(800, 440)
  const node = (x, y, w, h, sorok, fill = C.agens) => { s.box(x, y, w, h, { fill }); s.lines(x + w / 2, y + h / 2, sorok, { size: 12.5, first: 'bold' }) }
  const end = (cx, cy) => { s.circle(cx, cy, 11, { fill: '#fff' }); s.circle(cx, cy, 6.5) }
  // START
  s.circle(60, 62, 8); s.t(60, 40, 'START', { size: 11, fill: C.muted })
  node(160, 40, 150, 44, ['front-desk', 'útválasztó ágens'])
  s.arrow(68, 62, 158, 62)
  end(470, 62); s.t(470, 40, 'END', { size: 11, fill: C.muted })
  s.arrow(310, 62, 457, 62); s.t(384, 55, 'visszakérdezés', { size: 11 })
  node(160, 160, 150, 50, ['szakágens', 'a hat közül az egyik'])
  s.arrow(235, 84, 235, 158); s.t(242, 120, 'kiválasztott szakágens', { size: 11, anchor: 'start' }); s.t(242, 134, 'és önálló feladat', { size: 11, anchor: 'start' })
  node(380, 160, 170, 50, ['jóváhagyási kapu', 'megáll, ha a hívás ír'], C.mcp)
  s.arrow(310, 185, 378, 185); s.t(344, 178, 'eszközhívás', { size: 11 })
  node(380, 280, 170, 50, ['eszközök', 'MCP-hívás'], C.mcp)
  s.arrow(465, 210, 465, 278); s.t(472, 240, 'jóváhagyva vagy', { size: 11, anchor: 'start' }); s.t(472, 254, 'csak olvasó hívás', { size: 11, anchor: 'start' })
  s.path('M380,305 L270,305 L270,212'); s.t(326, 298, 'eredmény', { size: 11 })
  node(120, 280, 110, 44, ['válasz'])
  s.arrow(195, 210, 180, 278); s.t(120, 246, 'kész vagy', { size: 11, anchor: 'end' }); s.t(120, 260, 'lépéskorlát', { size: 11, anchor: 'end' })
  end(175, 380); s.arrow(175, 324, 175, 367); s.t(195, 384, 'END', { size: 11, fill: C.muted, anchor: 'start' })
  // szakágensek listája
  s.box(590, 120, 190, 210, { fill: '#fff', dash: true, rx: 8 })
  s.t(685, 144, 'Szakágensek', { weight: 'bold' })
  const lista = [['értékesítés'], ['rendelés'], ['raktár'], ['ügyfélszolgálat'], ['kivételkezelő', '(csak olvas)'], ['felhasználókezelés', '(csak rendszergazdának)']]
  let ly = 166
  lista.forEach((l) => { s.t(606, ly, '• ' + l[0], { size: 12, anchor: 'start' }); ly += 18; if (l[1]) { s.t(617, ly - 2, l[1], { size: 11, anchor: 'start', fill: C.muted }); ly += 16 } })
  return s
}

// ---------- 5. ábra: egy jelzés életciklusa ----------
function abra5() {
  const s = Svg(800, 470)
  const st = (x, y, w, h, cim, al) => { s.box(x, y, w, h, { fill: C.allapot, rx: 14 }); s.lines(x + w / 2, y + h / 2, [cim, ...al], { size: 12, first: 'bold' }) }
  // kiváltók
  s.box(20, 40, 170, 44, { fill: C.legacy }); s.lines(105, 62, ['esemény', 'a rendszer üzenetsorán'], { size: 12 })
  s.box(20, 110, 170, 44, { fill: C.legacy }); s.lines(105, 132, ['időzített lekérdezés', 'az MCP-rétegen át'], { size: 12 })
  // döntés
  const dx = 290, dy = 97
  s.raw(`<path d="M${dx - 62},${dy} L${dx},${dy - 36} L${dx + 62},${dy} L${dx},${dy + 36} z" fill="#fff" stroke="${C.line}" stroke-width="1.2"/>`)
  s.lines(dx, dy, ['szabály', 'illeszkedik?'], { size: 12 })
  s.path(`M190,62 L210,62 L210,${dy - 6} L${dx - 60},${dy - 2}`); s.path(`M190,132 L210,132 L210,${dy + 6} L${dx - 60},${dy + 2}`)
  s.arrow(dx, dy + 36, dx, dy + 76); s.t(dx + 6, dy + 60, 'nem', { size: 11, anchor: 'start' }); s.t(dx, dy + 92, 'nincs teendő', { size: 11, fill: C.muted })
  // nyitott állapotok csoportja
  s.box(420, 20, 245, 430, { fill: '#fff', dash: true, rx: 10 })
  s.t(542, 40, 'nyitott állapotok', { size: 11, fill: C.muted, italic: true })
  st(440, 58, 170, 66, 'Elemzés folyamatban', ['új jelzés', 'sablonszöveggel'])
  s.arrow(dx + 62, dy, 438, dy - 6); s.t(386, dy - 12, 'igen', { size: 11 })
  st(440, 208, 170, 66, 'Nyitott', ['a szerepkör látja', 'a portálon'])
  s.arrow(525, 124, 525, 206); s.lines(533, 165, ['elemzés a modellel', '(magyarázat,', 'javaslat)'], { size: 11, anchor: 'start' })
  st(440, 360, 170, 66, 'Megoldás folyamatban', ['beszélgetés az ágens', 'javasolta kéréssel'])
  s.arrow(525, 274, 525, 358); s.lines(533, 316, ['„Megoldás az', 'asszisztensben”', 'gomb'], { size: 11, anchor: 'start' })
  // lezárt állapotok
  const zar = (y, cim, al) => { s.box(680, y, 112, 66, { fill: '#fff', rx: 14, sw: 2.2 }); s.lines(736, y + 33, [cim, ...al], { size: 12, first: 'bold' }) }
  zar(110, 'Megoldva', ['magától, ha a', 'helyzet megszűnik'])
  zar(300, 'Elvetve', ['kézzel,', 'indoklással'])
  s.arrow(665, 160, 678, 143); s.arrow(665, 300, 678, 333)
  return s
}

// ---------- 6. ábra: egy külső UCP-rendelés útja ----------
function abra6() {
  const s = Svg(800, 600)
  const X = [90, 330, 560, 720]
  const fej = [['Külső vásárló ágens', '(UCP-platform)'], ['UCP-átjáró', 'nyelvi modell nélkül'], ['MCP-réteg', '(ucp szerepkör)'], ['Portál', 'értékesítési vezető']]
  const szin = [C.kulso, C.agens, C.mcp, C.portal]
  fej.forEach((f, i) => {
    s.box(X[i] - 72, 14, 144, 42, { fill: szin[i], dash: i === 0 })
    s.lines(X[i], 35, f, { size: 11.5, first: 'bold' })
    s.line(X[i], 56, X[i], 585, { dash: true, stroke: '#9a9a9a', sw: 1 })
  })
  const msg = (i, j, y, a, b, dash = false) => {
    const dir = j > i ? 1 : -1
    s.arrow(X[i] + dir * 4, y, X[j] - dir * 4, y, { dash })
    const mx = (X[i] + X[j]) / 2
    if (b) { s.t(mx, y - 18, a, { size: 11 }); s.t(mx, y - 5, b, { size: 11 }) } else s.t(mx, y - 6, a, { size: 11 })
  }
  let y = 98
  msg(0, 1, y, 'checkout létrehozása', '(aláírt kérés, platformprofil)'); y += 46
  msg(1, 2, y, 'termék, készlet, vevő azonosítása', '(kapcsolattartói e-mail)'); y += 46
  msg(1, 2, y, 'ajánlat (create_quote)', 'ügyfélcsoport szerinti árral'); y += 46
  msg(1, 0, y, 'kész a lezárásra,', 'összegek ÁFÁ-val', true); y += 46
  msg(0, 1, y, 'lezárás', 'díjbekérős fizetéssel'); y += 34
  msg(1, 0, y, 'feldolgozás alatt', null, true); y += 40
  msg(1, 3, y, 'jóváhagyásra vár', '(UCP-rendelések oldal)'); y += 16
  // döntés a portálon
  s.box(X[3] - 70, y, 140, 46, { fill: '#fff', dash: true, rx: 4 })
  s.t(X[3] - 62, y + 15, 'emberi döntés', { size: 11, anchor: 'start', weight: 'bold' })
  s.t(X[3], y + 34, 'jóváhagyom / elutasítom', { size: 11 })
  y += 76
  msg(3, 1, y, 'döntés', null, true); y += 46
  msg(1, 2, y, '[jóváhagyva] ajánlat elfogadása', '(accept_quote) → rendelés'); y += 46
  msg(1, 0, y, 'aláírt rendelés-webhook', '(completed, rendelésszám)'); y += 26
  s.raw(`<rect x="${X[1] - 66}" y="${y - 9}" width="530" height="18" fill="#ffffff"/>`)
  s.t(X[1] - 60, y + 4, '[elutasítva] a checkout megszakad, az indok a vásárlóhoz kerül, rendelés nem jön létre', { size: 10.5, anchor: 'start', fill: C.muted, italic: true })
  return s
}

const abrak = { abra1, abra2, abra3, abra4, abra5, abra6 }
;(async () => {
  for (const [n, f] of Object.entries(abrak)) {
    const svg = f().toString()
    fs.writeFileSync(require("path").join(__dirname, `${n}.svg`), svg)
    const i = await sharp(Buffer.from(svg), { density: 288 }).flatten({ background: '#ffffff' }).png().toFile(require("path").join(__dirname, `${n}.png`))
    console.log(n, i.width, i.height)
  }
})()
