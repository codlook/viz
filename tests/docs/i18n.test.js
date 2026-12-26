// Site translations (docs/i18n/<code>.json) and the extractor behind `deno task i18n`: every
// language the site offers has a complete dictionary, and the source strings are read from the
// pages the way the browser reads them.
import { assert, test } from "../harness.js";
import {
  collectSources,
  compare,
  decodeEntities,
  extractCalls,
  extractMarkup,
  readDictionary,
  readStringExpr,
  translatedLanguages,
} from "../../scripts/i18n.js";
import { LANGUAGES, matchLang, SOURCE_LANG } from "../../docs/assets/i18n.js";

test("i18n: LANGUAGES is well formed and the browser match prefers the visitor's order", () => {
  assert.ok(LANGUAGES.length >= 2);
  assert.equal(LANGUAGES[0].code, SOURCE_LANG, "the source language comes first");
  for (const l of LANGUAGES) {
    assert.match(l.code, /^[a-z]{2,3}$/);
    assert.ok(l.name.trim(), `${l.code}: name`);
    assert.match(l.locale, new RegExp(`^${l.code}(-[A-Z]{2})?$`));
  }
  assert.equal(new Set(LANGUAGES.map((l) => l.code)).size, LANGUAGES.length, "unique codes");
  assert.equal(matchLang(["fr-FR", "tr"]), "tr");
  assert.equal(matchLang(["EN-gb"]), "en");
  assert.equal(matchLang([]), "en");
});

test("i18n: string literals, concatenations and template expressions become sources", () => {
  const lit = (/** @type {string} */ s) => readStringExpr(s, 0);
  assert.deepEqual(lit(`"a \\"b\\" c"`), { text: 'a "b" c', exprs: [], end: 11 });
  assert.deepEqual(lit(`'x' +\n "y"`), { text: "xy", exprs: [], end: 10 });
  assert.deepEqual(lit("`${n} satır, ${e.rows.length} alan, ${n}`"), {
    text: "{0} satır, {1} alan, {0}",
    exprs: ["n", "e.rows.length"],
    end: 41,
  });
  assert.deepEqual(lit(`"<scr\\u0069pt>"`), { text: "<script>", exprs: [], end: 15 });
  assert.equal(lit("name"), null, "not a literal");
  assert.equal(lit(`"a" + name`), null, "a literal joined with a variable is dynamic");
});

test("i18n: markup and call extraction match the runtime keys", () => {
  const html = `<title data-i18n>Bir &amp; iki</title>
<p data-i18n="html">Ayrıntı: <code>x</code> ve <a href="#">y</a></p>
<img alt="Resim" data-i18n="alt" src="x.png" />
<input placeholder="Ara…" title="İpucu" data-i18n="placeholder title" />
<script>
  const a = t("Merhaba");
  const b = t(\`\${n} kayıt\`, [n]);
  const c = t(label);
  const d = translate(lang, "Kaynak");
</script>`;
  assert.deepEqual(extractMarkup(html, "f.html").map((f) => [f.kind, f.source]), [
    ["text", "Bir & iki"],
    ["html", "Ayrıntı: x ve y"],
    ["attr", "Resim"],
    ["attr", "Ara…"],
    ["attr", "İpucu"],
  ]);
  assert.deepEqual(extractCalls(html, "f.html").map((f) => f.source), [
    "Merhaba",
    "{0} kayıt",
    "Kaynak",
  ]);
  assert.equal(decodeEntities("&lt;a&gt; &#39;q&#x27; &nbsp;x"), "<a> 'q' \u00a0x");
  // text mode refuses nested markup
  assert.throws(() => extractMarkup(`<p data-i18n>a <b>b</b></p>`, "f.html"), /child elements/);
  assert.throws(() => extractMarkup(`<img data-i18n="alt" />`, "f.html"), /no alt attribute/);
});

test("i18n: every offered language has a complete dictionary", async () => {
  if (typeof Deno === "undefined") return;
  const sources = await collectSources();
  assert.ok(sources.size > 500, `${sources.size} site sources`);
  for (const lang of translatedLanguages()) {
    const dict = await readDictionary(lang);
    const { missing, empty, unused } = compare(dict, sources);
    const show = (/** @type {string[]} */ list) => list.slice(0, 5).map((s) => JSON.stringify(s));
    assert.deepEqual(
      missing,
      [],
      `${lang}: missing ${show(missing)} (run: deno task i18n --write)`,
    );
    assert.deepEqual(empty, [], `${lang}: untranslated ${show(empty)}`);
    assert.deepEqual(unused, [], `${lang}: unused ${show(unused)} (run: deno task i18n --write)`);
    for (const [source, text] of Object.entries(dict)) {
      const holes = (/** @type {string} */ s) => (s.match(/\{\d+\}/g) ?? []).sort();
      assert.deepEqual(
        holes(text),
        holes(source),
        `${lang}: placeholders of ${JSON.stringify(source)}`,
      );
    }
  }
});
