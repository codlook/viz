import { assert, test } from "../harness.js";
import { assertRequestUrl, isSafeUrl, sanitizeHtml } from "../../src/core/sanitize.js";

test("isSafeUrl and assertRequestUrl", () => {
  assert.equal(isSafeUrl("https://example.com"), true);
  assert.equal(isSafeUrl("/api/x"), true);
  assert.equal(isSafeUrl("javascript:alert(1)"), false);
  assert.equal(isSafeUrl(" JAVASCRIPT:alert(1)"), false);
  assert.equal(isSafeUrl("data:text/html,x"), false);
  assert.equal(isSafeUrl("data:image/png;base64,AAAA", { allowDataImage: true }), true);
  assert.equal(isSafeUrl("data:image/png;base64,AAAA"), false);
  assert.equal(isSafeUrl("vbscript:x"), false);
  assert.equal(isSafeUrl("mailto:a@b.c"), true);
  assert.throws(() => assertRequestUrl("file:///etc/passwd"), "UNSAFE_URL");
  assert.throws(() => assertRequestUrl("ftp://x"), "UNSAFE_URL");
  assertRequestUrl("https://api.example.com/x");
  assertRequestUrl("/relative");
});

test.browser("sanitizeHtml strips scripts, handlers and unsafe URLs", () => {
  const dirty =
    `<p onclick="x()">Hi <b>there</b><script>alert(1)</script><a href="javascript:alert(1)">bad</a><a href="https://ok.com" target="_blank">ok</a><img src="x" onerror="alert(1)"><iframe src="x"></iframe><custom>kept text</custom><style>p{}</style></p>`;
  const clean = sanitizeHtml(dirty);
  assert.equal(clean.includes("<script"), false);
  assert.equal(clean.includes("onclick"), false);
  assert.equal(clean.includes("onerror"), false);
  assert.equal(clean.includes("javascript:"), false);
  assert.equal(clean.includes("<iframe"), false);
  assert.equal(clean.includes("<style"), false);
  assert.ok(clean.includes("<b>there</b>"));
  assert.ok(clean.includes("kept text"));
  assert.ok(clean.includes('rel="noopener noreferrer"'));
  assert.ok(clean.includes('href="https://ok.com"'));
  assert.ok(clean.includes("<img"));
  assert.equal(sanitizeHtml("<svg onload=alert(1)><circle/></svg>text"), "text");
  assert.equal(sanitizeHtml('<img src="data:image/png;base64,AA">').includes("src"), false);
  assert.ok(
    sanitizeHtml('<img src="data:image/png;base64,AA">', { allowDataImage: true }).includes("src"),
  );
});
