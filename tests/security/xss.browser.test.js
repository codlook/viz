// Security: XSS corpus pushed through every place user data or user HTML reaches the DOM.
// A canary (`__xss()`) counts executions; any hit is a failure.
import { assert, test } from "../harness.js";
import { render, sanitizeHtml } from "../../src/index.js";

const tick = (/** @type {number} */ ms = 30) => new Promise((r) => setTimeout(r, ms));
const g = /** @type {any} */ (globalThis);

const PAYLOADS = [
  `<script>__xss()</script>`,
  `<img src=x onerror="__xss()">`,
  `<img src="x" onerror=__xss() //>`,
  `<IMG SRC=JaVaScRiPt:__xss()>`,
  `<svg onload=__xss()>`,
  `<svg><script>__xss()</script></svg>`,
  `<svg><animate onbegin=__xss() attributeName=x dur=1s>`,
  `<math><mi xlink:href="javascript:__xss()">x</mi></math>`,
  `<iframe src="javascript:__xss()"></iframe>`,
  `<iframe srcdoc="<script>parent.__xss()</script>"></iframe>`,
  `<object data="javascript:__xss()"></object>`,
  `<embed src="javascript:__xss()">`,
  `<details open ontoggle=__xss()>`,
  `<video><source onerror=__xss()></video>`,
  `<audio src=x onerror=__xss()>`,
  `<body onload=__xss()>`,
  `<marquee onstart=__xss()>`,
  `<input onfocus=__xss() autofocus>`,
  `<select onfocus=__xss() autofocus>`,
  `<textarea onfocus=__xss() autofocus>`,
  `<a href="javascript:__xss()">x</a>`,
  `<a href="&#106;avascript:__xss()">x</a>`,
  `<a href="javascript&colon;__xss()">x</a>`,
  `<a href="jav&#x09;ascript:__xss()">x</a>`,
  `<a href="data:text/html,<script>__xss()</script>">x</a>`,
  `<a href=# onclick=__xss()>x</a>`,
  `<form action="javascript:__xss()"><button>x</button></form>`,
  `<div style="background:url(javascript:__xss())">x</div>`,
  `<style>@import 'javascript:__xss()';</style>`,
  `<link rel=stylesheet href="javascript:__xss()">`,
  `<meta http-equiv="refresh" content="0;url=javascript:__xss()">`,
  `<base href="javascript:__xss()//">`,
  `<noscript><p title="</noscript><img src=x onerror=__xss()>">`,
  `<<script>script>__xss()<</script>/script>`,
  `<scr<script>ipt>__xss()</script>`,
  `<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9X194c3MoKT48L3N2Zz4=">`,
  `<img srcset="x" onerror=__xss()>`,
  `<xss onpointerover=__xss()>hover</xss>`,
  `<table background="javascript:__xss()"><tr><td>x</td></tr></table>`,
  `<template><img src=x onerror=__xss()></template>`,
  `"><img src=x onerror=__xss()>`,
  `'-__xss()-'`,
  `{{ constructor.constructor('__xss()')() }}`,
];

function armCanary() {
  g.__xssHits = 0;
  g.__xss = () => {
    g.__xssHits++;
  };
}

/** @param {Element} root */
function dangerousNodes(root) {
  /** @type {string[]} */
  const out = [];
  for (const el of root.querySelectorAll("*")) {
    const tag = el.tagName.toLowerCase();
    // The dashboard's own filter controls are library markup, not injected content.
    if (/^(select|input)$/.test(tag) && el.closest(".cv-dash-filter")) continue;
    if (
      [
        "script",
        "iframe",
        "object",
        "embed",
        "svg",
        "math",
        "style",
        "link",
        "meta",
        "base",
        "form",
        "input",
        "textarea",
        "select",
        "template",
        "video",
        "audio",
      ].includes(tag)
    ) {
      out.push(`<${tag}>`);
    }
    for (const a of el.attributes) {
      if (/^on/i.test(a.name)) out.push(`${tag}[${a.name}]`);
      if (
        /^(href|src|action|data|srcset|background|formaction)$/i.test(a.name) &&
        /^\s*(javascript|vbscript|data:text)/i.test(a.value)
      ) {
        out.push(`${tag}[${a.name}=${a.value.slice(0, 30)}]`);
      }
    }
  }
  return out;
}

test.browser("security: sanitizeHtml neutralises the whole XSS corpus and keeps benign markup", async () => {
  armCanary();
  const box = document.createElement("div");
  document.body.append(box);
  for (const p of PAYLOADS) {
    const clean = sanitizeHtml(`<p>before</p>${p}<b>after</b>`);
    // Judge the result as DOM, not as text: an escaped payload inside a title attribute still
    // contains the letters "onerror=" but cannot run.
    const probe = document.createElement("div");
    probe.append(/** @type {any} */ (document.createRange().createContextualFragment(clean)));
    box.append(probe);
    assert.deepEqual(dangerousNodes(probe), [], `unsafe DOM for: ${p} → ${clean}`);
    assert.ok(!/javascript:/i.test(clean), `javascript: survived: ${p} → ${clean}`);
    // Tags the HTML parser treats as containers/raw text swallow the following sibling before
    // the sanitizer ever sees it (select, textarea, script…); that is parser behaviour, not loss.
    const swallows =
      /^<(select|textarea|iframe|object|embed|template|svg|math|form|style|script|input|button|video|audio|noscript|xmp)\b/i
        .test(p) || p.startsWith("<<") || p.startsWith("<scr<");
    if (!swallows) assert.ok(clean.includes("<b>after</b>"), `benign markup kept for ${p}`);
    assert.ok(clean.includes("<p>before</p>"), `preceding markup kept for ${p}`);
  }
  const benign = sanitizeHtml(
    `<h2 id="t" class="x">Başlık</h2><p>Metin <a href="https://example.com" target="_blank">bağlantı</a> <img src="/logo.png" alt="logo"></p><table><tr><td colspan="2">x</td></tr></table>`,
  );
  assert.ok(
    benign.includes(`<a href="https://example.com" target="_blank" rel="noopener noreferrer">`),
    benign,
  );
  assert.ok(benign.includes(`<img src="/logo.png" alt="logo">`), benign);
  assert.ok(benign.includes(`colspan="2"`), benign);
  await tick(200);
  assert.equal(g.__xssHits, 0, "canary fired from sanitized HTML");
  assert.deepEqual(dangerousNodes(box), []);
  box.remove();
});

test.browser("security: data values reach text, stat, table, chart tooltip and report as text only", async () => {
  armCanary();
  const box = document.createElement("div");
  box.style.width = "800px";
  document.body.append(box);
  const rows = PAYLOADS.map((p, i) => ({ name: p, amount: 100 + i, note: p }));
  const specs = [
    { type: "text", text: "{{ rows[0].name }} / {{ count }}", data: rows },
    { type: "html", html: "<div>{{ rows[1].name }}</div>" + PAYLOADS[1], data: rows },
    { type: "stat", label: PAYLOADS[1], field: "name", fn: "first", format: "text", data: rows },
    {
      type: "table",
      data: rows,
      height: 300,
      columns: [{ field: "name", header: PAYLOADS[4] }, {
        field: "amount",
        header: "Tutar",
        type: "number",
      }],
      groupBy: "note",
    },
    {
      type: "chart",
      chart: "pie",
      nameField: "name",
      valueField: "amount",
      data: rows.slice(0, 6),
      animation: false,
      title: PAYLOADS[1],
      height: 260,
    },
    {
      type: "chart",
      chart: "bar",
      xField: "name",
      yField: "amount",
      data: rows.slice(0, 6),
      animation: false,
      height: 220,
      labels: true,
    },
    {
      type: "report",
      title: PAYLOADS[1],
      subtitle: PAYLOADS[4],
      company: { name: PAYLOADS[20] },
      showToolbar: false,
      data: rows.slice(0, 5),
      components: [{ type: "text", text: "{{ rows[0].name }}" }, {
        type: "table",
        columns: [{ field: "name", header: "Ad" }],
      }],
    },
    {
      type: "dashboard",
      toolbar: false,
      data: rows.slice(0, 5),
      filters: [{ field: "name", label: PAYLOADS[1], type: "select" }],
      widgets: [{
        id: "a",
        x: 0,
        y: 0,
        w: 6,
        h: 3,
        title: PAYLOADS[4],
        component: { type: "stat", field: "amount", fn: "sum", label: PAYLOADS[6] },
      }],
    },
  ];
  /** @type {import("../../src/core/render.js").Handle[]} */
  const handles = [];
  for (const spec of specs) {
    const host = document.createElement("div");
    box.append(host);
    const h = render(host, /** @type {any} */ (spec), {
      onError: (e) => assert.ok(false, `${spec.type}: ${e.message}`),
    });
    handles.push(h);
    await h.ready;
  }
  // Show a pie tooltip (HTML render mode) for a hostile category name.
  const pie = /** @type {any} */ (handles[4].instance);
  pie.chart.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: 1 });
  await tick(150);
  const tip = box.querySelector(".cv-chart div[style*='position: absolute']");
  assert.ok(tip, "tooltip element exists");
  assert.ok(
    /** @type {HTMLElement} */ (tip).textContent?.includes("<img"),
    "tooltip shows the payload as text",
  );
  // Report HTML export escapes everything.
  const html = await /** @type {Blob} */ (await handles[6].export("html")).text();
  const exported = new DOMParser().parseFromString(html, "text/html");
  assert.deepEqual(dangerousNodes(exported.body), [], "report html export has no live payload");
  assert.ok(exported.body.textContent?.includes("<img src=x onerror"), "payload present as text");
  await tick(250);
  assert.equal(g.__xssHits, 0, "canary fired from component rendering");
  assert.deepEqual(
    dangerousNodes(box).filter((d) => d !== "<svg>"),
    [],
    "dangerous nodes in rendered output",
  );
  // Rendered text is the literal payload.
  assert.ok(
    box.querySelector(".cv-text")?.textContent?.includes("<script>__xss()</script>"),
    "text component shows payload literally",
  );
  for (const h of handles) h.destroy();
  box.remove();
});

test.browser("security: template expressions cannot escape into JavaScript", async () => {
  armCanary();
  const host = document.createElement("div");
  document.body.append(host);
  const h = render(host, {
    type: "text",
    text: "{{ constructor.constructor('__xss()')() }} {{ row.__proto__ }} {{ name }}",
    data: [{ name: "ok" }],
  }, { onError: () => {} });
  await h.ready.catch(() => {});
  await tick(50);
  assert.equal(g.__xssHits, 0);
  const text = host.textContent ?? "";
  assert.ok(
    text.includes("ok") || host.querySelector(".cv-error"),
    "renders or reports an error, never executes",
  );
  h.destroy();
  host.remove();
});
