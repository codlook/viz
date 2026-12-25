// Development-only mock backend served by scripts/serve.js: a REST API with page / offset /
// cursor pagination, server-side sort, filter and search, auth checks, a flaky endpoint and a
// slow endpoint; a tiny GraphQL endpoint (query + mutation + Relay connection); a WebSocket
// price stream. Data is generated deterministically so screenshots and benchmarks repeat.

const REGIONS = [
  "Marmara",
  "Ege",
  "İç Anadolu",
  "Akdeniz",
  "Karadeniz",
  "Güneydoğu",
  "Doğu Anadolu",
];
const CITIES = [
  "İstanbul",
  "İzmir",
  "Ankara",
  "Antalya",
  "Trabzon",
  "Gaziantep",
  "Erzurum",
  "Bursa",
  "Adana",
  "Konya",
];
const CATEGORIES = ["Elektronik", "Gıda", "Tekstil", "Kozmetik", "Mobilya"];
const CHANNELS = ["Mağaza", "Web", "Bayi"];

/** @param {number} seed */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** @typedef {{ id: number, date: string, region: string, city: string, category: string, channel: string, amount: number, qty: number, customer: string }} Sale */

/** @returns {Sale[]} */
function makeSales() {
  const r = rng(42);
  /** @type {Sale[]} */
  const out = [];
  const start = Date.UTC(2026, 0, 1);
  for (let i = 1; i <= 2400; i++) {
    const day = Math.floor(r() * 365);
    const d = new Date(start + day * 86400000);
    out.push({
      id: i,
      date: d.toISOString().slice(0, 10),
      region: REGIONS[Math.floor(r() * REGIONS.length)],
      city: CITIES[Math.floor(r() * CITIES.length)],
      category: CATEGORIES[Math.floor(r() * CATEGORIES.length)],
      channel: CHANNELS[Math.floor(r() * CHANNELS.length)],
      amount: Math.round((50 + r() * 4950) * 100) / 100,
      qty: 1 + Math.floor(r() * 20),
      customer: `Müşteri ${1 + Math.floor(r() * 400)}`,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

export const SALES = makeSales();
/** @type {{ id: number, text: string, at: string }[]} */
const NOTES = [];
/** Per-key hit counters for /api/flaky, so each test run (own `key`) starts fresh. */
const FLAKY_HITS = new Map();

/** @param {unknown} body @param {ResponseInit} [init] */
const json = (body, init = {}) =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...(init.headers ?? {}),
    },
  });

/**
 * Applies filters, search and sort from query params.
 * @param {URLSearchParams} q
 */
function queryRows(q) {
  let rows = SALES;
  for (const f of ["region", "city", "category", "channel"]) {
    const v = q.get(f);
    if (v) rows = rows.filter((s) => /** @type {any} */ (s)[f] === v);
  }
  const start = q.get("start");
  const end = q.get("end");
  if (start) rows = rows.filter((s) => s.date >= start);
  if (end) rows = rows.filter((s) => s.date <= end);
  const min = q.get("minAmount");
  if (min) rows = rows.filter((s) => s.amount >= Number(min));
  const search = q.get("q");
  if (search) {
    const needle = search.toLocaleLowerCase("tr-TR");
    rows = rows.filter((s) =>
      Object.values(s).some((v) => String(v).toLocaleLowerCase("tr-TR").includes(needle))
    );
  }
  const sort = q.get("sort");
  if (sort) {
    const keys = sort.split(",").map((s) => {
      const [field, dir] = s.includes(":")
        ? s.split(":")
        : s.startsWith("-")
        ? [s.slice(1), "desc"]
        : [s, "asc"];
      return { field, desc: dir === "desc" };
    });
    rows = [...rows].sort((a, b) => {
      for (const k of keys) {
        const av = /** @type {any} */ (a)[k.field];
        const bv = /** @type {any} */ (b)[k.field];
        const c = typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), "tr-TR");
        if (c) return k.desc ? -c : c;
      }
      return 0;
    });
  }
  return rows;
}

/**
 * @param {Request} req
 * @param {URL} url
 * @returns {Promise<Response>|Response|null}
 */
export function handleMock(req, url) {
  const p = url.pathname;
  const q = url.searchParams;
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });

  if (p === "/api/sales") {
    const rows = queryRows(q);
    const pageSize = Math.min(500, Math.max(1, Number(q.get("pageSize") ?? 50)));
    const page = Math.max(1, Number(q.get("page") ?? 1));
    const items = rows.slice((page - 1) * pageSize, page * pageSize);
    return json({
      data: {
        items,
        total: rows.length,
        page,
        pageSize,
        pageCount: Math.ceil(rows.length / pageSize),
      },
    });
  }
  if (p === "/api/sales/offset") {
    const rows = queryRows(q);
    const offset = Math.max(0, Number(q.get("offset") ?? 0));
    const limit = Math.min(500, Math.max(1, Number(q.get("limit") ?? 50)));
    return json(rows.slice(offset, offset + limit));
  }
  if (p === "/api/sales/cursor") {
    const rows = queryRows(q);
    const limit = Math.min(500, Math.max(1, Number(q.get("limit") ?? 50)));
    const after = q.get("cursor");
    const startIdx = after ? rows.findIndex((s) => String(s.id) === after) + 1 : 0;
    const items = rows.slice(startIdx, startIdx + limit);
    const last = items[items.length - 1];
    return json({
      items,
      nextCursor: startIdx + limit < rows.length && last ? String(last.id) : null,
    });
  }
  if (p === "/api/sales/summary") {
    const rows = queryRows(q);
    const by = q.get("by") ?? "region";
    /** @type {Map<string, { key: string, amount: number, qty: number, count: number }>} */
    const groups = new Map();
    for (const s of rows) {
      const k = String(/** @type {any} */ (s)[by] ?? "");
      const g = groups.get(k) ?? { key: k, amount: 0, qty: 0, count: 0 };
      g.amount = Math.round((g.amount + s.amount) * 100) / 100;
      g.qty += s.qty;
      g.count++;
      groups.set(k, g);
    }
    const out = [...groups.values()].sort((a, b) => a.key.localeCompare(b.key, "tr-TR"));
    return json({
      data: out.map((g) => ({ [by]: g.key, amount: g.amount, qty: g.qty, count: g.count })),
    });
  }
  if (p === "/api/secure/sales") {
    const auth = req.headers.get("authorization") ?? "";
    const key = req.headers.get("x-api-key") ?? q.get("api_key") ?? "";
    if (auth !== "Bearer demo-token" && key !== "demo-key") {
      return json({ error: "unauthorized", hint: "Bearer demo-token veya X-API-Key: demo-key" }, {
        status: 401,
      });
    }
    return json({ data: { items: queryRows(q).slice(0, 10), total: 10 } });
  }
  if (p === "/api/flaky") {
    const flakyKey = q.get("key") ?? "";
    const flakyHits = (FLAKY_HITS.get(flakyKey) ?? 0) + 1;
    FLAKY_HITS.set(flakyKey, flakyHits);
    const failEvery = Math.max(2, Number(q.get("every") ?? 3));
    if (flakyHits % failEvery !== 0) {
      return json({ error: "temporarily unavailable", attempt: flakyHits }, {
        status: 503,
        headers: { "retry-after": "0" },
      });
    }
    return json({ data: { items: SALES.slice(0, 5), total: 5, attempt: flakyHits } });
  }
  if (p === "/api/slow") {
    const ms = Math.min(10000, Number(q.get("ms") ?? 2000));
    return new Promise((resolve) =>
      setTimeout(
        () => resolve(json({ data: { items: SALES.slice(0, 3), total: 3, waited: ms } })),
        ms,
      )
    );
  }
  if (p === "/api/sales.csv") {
    const rows = queryRows(q).slice(0, Number(q.get("limit") ?? 100));
    const head = "id;date;region;city;amount;qty";
    const body = rows.map((s) => [s.id, s.date, s.region, s.city, s.amount, s.qty].join(";")).join(
      "\n",
    );
    return new Response(`${head}\n${body}\n`, {
      headers: { "content-type": "text/csv; charset=utf-8" },
    });
  }
  if (p === "/api/notes" && req.method === "POST") {
    return req.json().then((body) => {
      const note = {
        id: NOTES.length + 1,
        text: String(body?.text ?? ""),
        at: new Date().toISOString(),
      };
      NOTES.push(note);
      return json({ data: note }, { status: 201 });
    });
  }
  if (p === "/api/notes") return json({ data: NOTES });
  if (p === "/graphql" && req.method === "POST") return req.json().then((body) => graphql(body));
  if (p === "/ws/ticks") return ticks(req);
  return null;
}

/* ------------------------------------- GraphQL -------------------------------------- */

/**
 * Minimal resolver set; the "parser" only looks at the root field names used by the examples.
 * @param {{ query?: string, variables?: Record<string, unknown>, operationName?: string }} body
 */
function graphql(body) {
  const doc = String(body?.query ?? "");
  const vars = body?.variables ?? {};
  /** @type {Record<string, unknown>} */
  const data = {};
  /** @type {{ message: string, path?: string[] }[]} */
  const errors = [];
  if (/^\s*mutation\b/.test(doc) || /\baddNote\s*\(/.test(doc)) {
    const text = String(vars.text ?? (doc.match(/text:\s*"([^"]*)"/) ?? [])[1] ?? "");
    if (!text.trim()) errors.push({ message: "text is required", path: ["addNote"] });
    else {
      const note = { id: NOTES.length + 1, text, at: new Date().toISOString() };
      NOTES.push(note);
      data.addNote = note;
    }
    return json(errors.length ? { data: null, errors } : { data });
  }
  if (/\bregions\b/.test(doc)) {
    const year = typeof vars.year === "number" ? vars.year : null;
    /** @type {Map<string, { region: string, total: number, count: number }>} */
    const m = new Map();
    for (const s of SALES) {
      if (year && !s.date.startsWith(String(year))) continue;
      const g = m.get(s.region) ?? { region: s.region, total: 0, count: 0 };
      g.total = Math.round((g.total + s.amount) * 100) / 100;
      g.count++;
      m.set(s.region, g);
    }
    data.regions = [...m.values()].sort((a, b) => b.total - a.total);
  }
  if (/\bsales\s*\(/.test(doc) || /\bsales\s*\{/.test(doc)) {
    const first = Math.min(500, Math.max(1, Number(vars.first ?? 20)));
    const after = typeof vars.after === "string" && vars.after ? Number(after64(vars.after)) : 0;
    const region = typeof vars.region === "string" && vars.region ? vars.region : null;
    const rows = region ? SALES.filter((s) => s.region === region) : SALES;
    const slice = rows.slice(after, after + first);
    data.sales = {
      totalCount: rows.length,
      edges: slice.map((s, i) => ({
        cursor: to64(String(after + i + 1)),
        node: { ...s, customer: { name: s.customer, city: s.city } },
      })),
      pageInfo: {
        endCursor: slice.length ? to64(String(after + slice.length)) : null,
        hasNextPage: after + slice.length < rows.length,
      },
    };
  }
  if (/\bnotes\b/.test(doc)) data.notes = NOTES;
  if (/\bbroken\b/.test(doc)) {
    errors.push({ message: 'Cannot query field "broken"', path: ["broken"] });
  }
  if (!Object.keys(data).length && !errors.length) {
    errors.push({ message: "Unknown query; mock supports regions, sales, notes, addNote" });
  }
  return json(errors.length ? { data: Object.keys(data).length ? data : null, errors } : { data });
}
/** @param {string} s */
const to64 = (s) => btoa(s);
/** @param {string} s */
const after64 = (s) => {
  try {
    return atob(s);
  } catch {
    return "0";
  }
};

/* ------------------------------------- WebSocket ------------------------------------ */

const SYMBOLS = ["THYAO", "ASELS", "GARAN", "EREGL", "SISE", "KCHOL", "BIMAS", "AKBNK"];

/** @param {Request} req */
function ticks(req) {
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") {
    return json({ error: "websocket upgrade required" }, { status: 426 });
  }
  const { socket, response } = Deno.upgradeWebSocket(req);
  const r = rng(Date.now() >>> 0);
  const prices = Object.fromEntries(SYMBOLS.map((s, i) => [s, 50 + i * 17.5]));
  /** @type {string[]} */
  let subscribed = SYMBOLS;
  /** @type {number|null} */
  let timer = null;
  socket.onopen = () => {
    timer = setInterval(() => {
      const batch = subscribed.filter(() => r() < 0.6).map((symbol) => {
        const change = (r() - 0.5) * 2;
        prices[symbol] = Math.max(1, Math.round((prices[symbol] + change) * 100) / 100);
        return {
          event: "tick",
          symbol,
          price: prices[symbol],
          change: Math.round(change * 100) / 100,
          volume: Math.floor(r() * 5000),
          at: new Date().toISOString(),
        };
      });
      if (batch.length && socket.readyState === 1) {
        socket.send(JSON.stringify({ event: "tick", items: batch }));
      }
    }, 500);
  };
  socket.onmessage = (e) => {
    try {
      const msg = JSON.parse(String(e.data));
      if (Array.isArray(msg?.subscribe)) {
        subscribed = SYMBOLS.filter((s) => msg.subscribe.includes(s));
      }
    } catch {
      socket.send(JSON.stringify({ event: "error", message: "invalid JSON" }));
    }
  };
  socket.onclose = () => {
    if (timer !== null) clearInterval(timer);
  };
  socket.onerror = () => {
    if (timer !== null) clearInterval(timer);
  };
  return response;
}
