import { assert, test } from "../harness.js";
import {
  blocksText,
  inlineText,
  parseInline,
  parseMarkdown,
  slugify,
} from "../../docs/assets/markdown.js";

test("markdown: headings, slugs, paragraphs, hr", () => {
  const { blocks, headings } = parseMarkdown(
    "# Başlık\n\nMetin *vurgu* ve **kalın**.\n\n---\n\n## Alt Başlık\n## Alt Başlık\n### Üçüncü ###",
  );
  assert.deepEqual(headings.map((h) => [h.level, h.id]), [[1, "başlık"], [2, "alt-başlık"], [
    2,
    "alt-başlık-2",
  ], [3, "üçüncü"]]);
  assert.equal(blocks[0].type, "heading");
  const p = /** @type {any} */ (blocks[1]);
  assert.equal(p.type, "paragraph");
  assert.deepEqual(p.children.map((/** @type {any} */ c) => c.type), [
    "text",
    "em",
    "text",
    "strong",
    "text",
  ]);
  assert.equal(blocks[2].type, "hr");
  assert.equal(slugify("JSON Yapılandırması (v1)"), "json-yapılandırması-v1");
});

test("markdown: fenced code keeps language, meta and verbatim body", () => {
  const { blocks } = parseMarkdown(
    '```json live height=300\n{\n  "a": 1\n}\n```\n\n```\nplain\n```',
  );
  const code = /** @type {any} */ (blocks[0]);
  assert.equal(code.lang, "json");
  assert.equal(code.meta, "live height=300");
  assert.equal(code.text, '{\n  "a": 1\n}');
  assert.equal(/** @type {any} */ (blocks[1]).lang, "");
});

test("markdown: nested lists, ordered start and task items", () => {
  const src =
    "- bir\n- iki\n  - iki.a\n  - iki.b\n- üç\n\n3. üç\n4. dört\n\n- [x] yapıldı\n- [ ] bekliyor";
  const { blocks } = parseMarkdown(src);
  const ul = /** @type {any} */ (blocks[0]);
  assert.equal(ul.type, "list");
  assert.equal(ul.ordered, false);
  assert.equal(ul.items.length, 3);
  assert.equal(ul.items[1].children[1].type, "list");
  assert.equal(ul.items[1].children[1].items.length, 2);
  const ol = /** @type {any} */ (blocks[1]);
  assert.equal(ol.ordered, true);
  assert.equal(ol.start, 3);
  const tasks = /** @type {any} */ (blocks[2]);
  assert.deepEqual(tasks.items.map((/** @type {any} */ i) => i.checked), [true, false]);
});

test("markdown: tables with alignment, escaped pipes and inline code", () => {
  const { blocks } = parseMarkdown("| A | B |\n|:--|--:|\n| `x \\| y` | **b** |\n| 1 | 2 |");
  const t = /** @type {any} */ (blocks[0]);
  assert.equal(t.type, "table");
  assert.deepEqual(t.aligns, ["left", "right"]);
  assert.equal(t.rows.length, 2);
  assert.equal(t.rows[0][0][0].type, "code");
  assert.equal(t.rows[0][0][0].text, "x | y");
});

test("markdown: blockquotes and raw html stay text", () => {
  const { blocks } = parseMarkdown(
    "> **Not:** dikkat\n> ikinci satır\n\n<script>alert(1)</script> düz metin",
  );
  const q = /** @type {any} */ (blocks[0]);
  assert.equal(q.type, "blockquote");
  assert.equal(q.children[0].type, "paragraph");
  const p = /** @type {any} */ (blocks[1]);
  assert.equal(p.type, "paragraph");
  assert.equal(inlineText(p.children), "<script>alert(1)</script> düz metin");
});

test("markdown: inline links, images, autolinks, code spans and escapes", () => {
  const nodes = parseInline(
    'Bak [şuraya](#/charts "başlık") ve ![alt](img.png), <https://x.y>, `a*b*c`, \\*yıldız\\*',
  );
  const link = /** @type {any} */ (nodes.find((n) => n.type === "link"));
  assert.equal(link.href, "#/charts");
  assert.equal(link.title, "başlık");
  assert.equal(/** @type {any} */ (nodes.find((n) => n.type === "image")).src, "img.png");
  const auto = /** @type {any} */ (nodes.filter((n) => n.type === "link")[1]);
  assert.equal(auto.href, "https://x.y");
  assert.equal(/** @type {any} */ (nodes.find((n) => n.type === "code")).text, "a*b*c");
  assert.ok(inlineText(nodes).includes("*yıldız*"));
  assert.equal(blocksText(parseMarkdown("# A\n\ntext\n\n- l1").blocks), "A\ntext\nl1");
});
