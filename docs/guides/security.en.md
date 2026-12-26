# Security

Codlook Chart is designed to work with untrusted data and partially trusted JSON definitions. This page
describes the threat model, the defenses, and the points that remain your responsibility during
integration. The policy below is loaded directly from the repository's `SECURITY.md` file.

```cc-include ../../SECURITY.md
```

## Defenses in detail

### No code execution

`{{ }}` templates and `expr` fields run on the library's own tokenizer/parser/evaluator trio.
`eval`, `new Function`, `with` and dynamic `import()` are not used; the library runs under a strict
CSP without `unsafe-eval`. The expression scope is limited to row fields, `rows`, `totals`,
`filters`, `params`, `theme` and the whitelisted functions. Member access goes through `safeGet`;
the `__proto__`, `constructor`, `prototype` keys and the prototype chain cannot be read.

```js
evaluate("constructor.constructor('return 1')()", {}); // EXPRESSION_RUNTIME: unsafe key
```

### Prototype pollution

`prepareSpecSync` scans the definition and all nested objects with `assertNoPollution`; if a
dangerous key is found it throws `UNSAFE_KEY`. Component updates and Designer edits pass through the
`isSafeKey` check; even path-based updates cannot produce a dangerous key.

### HTML and XSS

- All data values are written with `textContent`; the only places using `innerHTML` are the `html`
  component and HTML columns, and those pass through the `sanitizeHtml`/`sanitizeToFragment`
  whitelist: everything outside the allowed tags and attributes is dropped, `on*` attributes are
  removed, and `href`/`src` accept only `http(s)`, `mailto`, `tel`, relative and (optionally)
  `data:image`.
- This portal's markdown renderer does not interpret HTML either: raw HTML appears as text.

### URLs

`isSafeUrl` and `assertRequestUrl`: data source URLs are limited to `http(s)`/`ws(s)`;
`javascript:`, `file:`, `data:` (except images) are rejected (`UNSAFE_URL`). Relative paths are
resolved against `baseUrl`.

### Credentials

A JSON definition may come from a server, be exported, or be written to `localStorage`; therefore it
**must not contain secrets**. Authentication providers are given with `render(..., { auth })`; the
spec carries only the provider name. If an adapter sees a `token`, `key` or `password` field in the
spec, it stops with `SCHEMA_INVALID` without sending the request.

### Vendor integrity

Third-party libraries live under `vendor/`, locked by the SHA-256 digests in `MANIFEST.lock.json`;
`deno task vendor:verify` runs in CI and stops on any mismatch. Not a single file is loaded from a
CDN.

## Your responsibility

| Topic                 | Recommendation                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Source of definitions | Validate user-written JSON on the server too with `validate()`, and allow only the keys you expect                            |
| API authorization     | The library sends requests from the browser; access control is on the server. Enforce row-level security with server filters  |
| SSRF                  | If you use a server-side proxy, apply a target URL allowlist                                                                  |
| CSP                   | `script-src 'self'`, `style-src 'self' 'nonce-…'` (+ `setStyleNonce`), `connect-src` your API domains, `img-src` tile servers |
| Exported files        | PDF/Excel contents carry the data as is; permission to download is your application's decision                                |
| Designer drafts       | Written to `localStorage` via `storage`; on shared devices choose `mode: "session"` or `"none"`                               |

## Security tests

The `tests/security/` suite covers the following:

- **XSS corpus** (`xss.browser.test.js`): 43 payloads (event attributes,
  `javascript:`/`data:text/html` URLs, SVG/MathML, `srcdoc`, `<base>`/`<meta>`, split tags, template
  escapes) are run with a canary; they are passed through the sanitizer,
  `text`/`html`/`stat`/`table`, chart tooltips, the report DOM and HTML export, and dashboard
  filters/titles. The result is evaluated as DOM (no dangerous tags/attributes, canary 0 times).
- **Expressions** (`expressions.test.js`): JavaScript constructs yield a parse error or unknown
  function; prototype chain and global lookups are `null`; 20,000 parentheses and a 5,000-term chain
  are bounded with `EXPRESSION_SYNTAX` (no `RangeError`).
- **URLs** (`urls.test.js`): all dangerous schemes, data URLs including `svg+xml`, `blob:`/`about:`.
- **Prototype pollution** (`pollution.test.js`): `__proto__`/`constructor`/`prototype` keys in the
  spec, in data, and in `compute`/`group`/`aggregate` outputs; verified with a canary.
- **Malformed input** (`malformed.test.js`): `null`, arrays, BOM, wrong types, unknown version, deep
  nesting; the input is not mutated.
- **Dependencies**: `deno task audit` queries the OSV database for the vendor packages (PHASE 11
  run: 7 packages, no known vulnerabilities).

Vulnerabilities found by these tests and closed in PHASE 11: unescaped data name in chart tooltips,
acceptance of `data:image/svg+xml`, non-integer `version`, deep-expression `RangeError`, polluted
key in `aggregate` output. To report a vulnerability, follow the policy above.
