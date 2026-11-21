// Statikus leíró tartalom a nyitóoldalhoz: a modulok, a rajtuk átfutó order-to-cash folyamat és a szándékos
// heterogenitás (minden modul a saját „korának” interfészével, azonosító- és pénzformátumával).

export type ModuleInfo = {
  name: string;
  description: string;
  protocol: string;
  endpoint: string;
  idExample: string;
  href: string;
};

export const MODULES: ModuleInfo[] = [
  {
    name: "CRM törzs",
    href: "/crm",
    description: "Partnerek, kapcsolattartók, értékesítési lehetőségek és tevékenységek.",
    protocol: "PostgREST",
    endpoint: "/rest/v1 · Accept-Profile: crm",
    idExample: "UUID",
  },
  {
    name: "Termékkatalógus",
    href: "/catalog",
    description: "Termékek, kategóriák és ügyfélcsoport-kedvezmények, árlekérdező függvénnyel.",
    protocol: "PostgREST + RPC",
    endpoint: "/rest/v1/rpc/price_for",
    idExample: "TK-00042",
  },
  {
    name: "Raktár",
    href: "/inventory",
    description: "Készlet, foglalások és mozgások. Csak üzenetsoron keresztül szól.",
    protocol: "pgmq üzenetsor",
    endpoint: "inventory_commands → inventory_replies",
    idExample: "4711",
  },
  {
    name: "Ajánlatmotor",
    href: "/quotes",
    description: "Ajánlatkészítés, árazás és kedvezmény-jóváhagyás.",
    protocol: "JSON-RPC 2.0",
    endpoint: "POST /api/legacy/quote-rpc",
    idExample: "AJ-2026-0042",
  },
  {
    name: "Számlázás",
    href: "/billing",
    description: "Vevők, számlák, díjbekérők, sztornó és szimulált NAV-adatszolgáltatás.",
    protocol: "Egyedi szöveges protokoll",
    endpoint: "POST /api/legacy/billing (text/plain)",
    idExample: "SZ-2026-000187",
  },
  {
    name: "Rendelések",
    href: "/orders",
    description: "A rendelés életciklusát BPMN folyamat futtatja, előtte régi stílusú HTTP homlokzat.",
    protocol: "Flowable BPMN + HTTP",
    endpoint: "/api/legacy/orders/…",
    idExample: "RND-100045",
  },
  {
    name: "Fizetés",
    href: "/payments",
    description: "Stripe Checkout fizetési linkek és webhook-feldolgozás.",
    protocol: "REST + webhook",
    endpoint: "/api/legacy/payments",
    idExample: "cs_test_…",
  },
  {
    name: "Ügyfélszolgálat",
    href: "/support",
    description: "Hibajegyek, garanciaellenőrzés és RMA.",
    protocol: "SOAP 1.1",
    endpoint: "POST /api/legacy/support/soap (+ ?wsdl)",
    idExample: "HJ-000321",
  },
];

export const ORDER_TO_CASH = [
  "Ajánlat",
  "Jóváhagyás",
  "Rendelés",
  "Készletfoglalás",
  "Szállítás",
  "Számla",
  "Fizetés",
  "Lezárás",
];

export const HETEROGENEITY = [
  {
    title: "Azonosítók",
    examples: ["UUID", "TK-00042", "AJ-2026-0042", "RND-100045", "4711", "VEVO-1023"],
  },
  {
    title: "Dátumok",
    examples: ["ISO 8601", "YYYY-MM-DD", "Unix epoch", "YYYY.MM.DD", "xsd:dateTime"],
  },
  {
    title: "Pénzösszegek",
    examples: ["numeric(14,2)", "egész forint", "fillér", "38100,00"],
  },
  {
    title: "Hibák",
    examples: ["-32010", "ERR|E107|…", '{"success":false}', "SOAP Fault HD-404"],
  },
];
