// Security: URL validation used for links, images, tiles, GeoJSON and data sources.
import { assert, test } from "../harness.js";
import { assertRequestUrl, CodlookChartError, ErrorCodes, isSafeUrl } from "../../src/index.js";

const DANGEROUS = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "  javascript:alert(1)",
  "\tjavascript:alert(1)",
  "javascript\u003aalert(1)",
  "vbscript:msgbox(1)",
  "file:///etc/passwd",
  "data:text/html,<script>alert(1)</script>",
  "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
  "data:image/svg+xml,<svg onload=alert(1)>",
  "data:application/javascript,alert(1)",
  "blob:https://example.com/uuid",
  "chrome://settings",
  "about:blank",
  "ftp://example.com/x",
  "ws://example.com/socket",
  "jar:http://x!/",
  "view-source:http://x",
];

test("security: dangerous schemes are rejected for href/src", () => {
  for (const url of DANGEROUS) {
    assert.equal(isSafeUrl(url), false, `isSafeUrl(${JSON.stringify(url)})`);
    assert.equal(isSafeUrl(url, { allowDataImage: true }), false, `allowDataImage ${url}`);
  }
});

test("security: only base64 raster data images pass with allowDataImage", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";
  assert.equal(isSafeUrl(png), false, "data images are opt-in");
  assert.equal(isSafeUrl(png, { allowDataImage: true }), true);
  assert.equal(isSafeUrl("data:image/jpeg;base64,/9j/4AAQ", { allowDataImage: true }), true);
  // SVG can carry scripts: never allowed, even base64 encoded.
  assert.equal(isSafeUrl("data:image/svg+xml;base64,PHN2Zz4=", { allowDataImage: true }), false);
  assert.equal(isSafeUrl("data:image/png,rawbytes", { allowDataImage: true }), false);
  assert.equal(
    isSafeUrl("data:image/png;charset=utf-8;base64,abc", { allowDataImage: true }),
    false,
  );
});

test("security: safe forms are accepted", () => {
  for (
    const url of [
      "https://example.com/a?b=1#c",
      "http://localhost:4173/x",
      "/api/sales",
      "./relative.png",
      "../up.png",
      "mailto:info@example.com",
      "tel:+905551112233",
      "image.png",
      "#anchor",
      "?q=1",
    ]
  ) {
    assert.equal(isSafeUrl(url), true, url);
  }
});

test("security: request URLs allow only http(s) and relative paths", () => {
  for (const url of [...DANGEROUS, "mailto:a@b.c", "tel:1", "wss://x", "ws://x"]) {
    const err = /** @type {any} */ (assert.throws(
      () => assertRequestUrl(url, "$.datasource.url"),
      CodlookChartError,
    ));
    assert.equal(err.code, ErrorCodes.UNSAFE_URL, `assertRequestUrl(${JSON.stringify(url)})`);
    assert.equal(err.path, "$.datasource.url");
  }
  for (
    const url of [
      "https://api.example.com/sales",
      "/api/sales",
      "api/sales?x=1",
      "//cdn.example.com/x",
    ]
  ) {
    assertRequestUrl(url);
  }
  assert.throws(() => assertRequestUrl(""), CodlookChartError);
  assert.throws(() => assertRequestUrl("   "), CodlookChartError);
});

test("security: lookalike schemes do not bypass the check", () => {
  // Cyrillic "а" in "jаvascript": not a valid scheme, so the URL is a relative path – harmless
  // but must not be mistaken for an allowed absolute URL either.
  const lookalike = "j\u0430vascript:alert(1)";
  assert.equal(isSafeUrl(lookalike), true, "parsed as relative path (no scheme)");
  assert.equal(/^[a-z][a-z0-9+.-]*:/i.test(lookalike), false, "indeed not a scheme");
  // Scheme with embedded newline/NUL.
  assert.equal(isSafeUrl("java\nscript:alert(1)"), true, "newline breaks the scheme → relative");
  assert.equal(isSafeUrl("javascript\u0000:alert(1)"), true, "NUL breaks the scheme → relative");
});
