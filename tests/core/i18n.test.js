// Library UI translation helper (src/core/i18n.js).
import { assert, test } from "../harness.js";
import {
  addLanguage,
  defineMessages,
  interpolate,
  languages,
  messageModules,
  missingKeys,
  translate,
  translator,
  uiLang,
} from "../../src/core/i18n.js";

const DICT = {
  tr: { records: "{n} kayıt", search: "Ara…", onlyTr: "Sadece Türkçe" },
  en: { records: "{n} records", search: "Search…", onlyEn: "English only" },
};

test("i18n: locale → UI language, Turkish only for tr-* locales", () => {
  assert.equal(uiLang("tr-TR"), "tr");
  assert.equal(uiLang("tr"), "tr");
  assert.equal(uiLang("TR_tr"), "tr");
  assert.equal(uiLang("en-US"), "en");
  assert.equal(uiLang("de-DE"), "en");
  assert.equal(uiLang(undefined), "en");
  assert.equal(uiLang("trk"), "en", "no prefix match on other languages");
  assert.equal(uiLang("de-AT", ["tr", "en", "de"]), "de", "any offered language by prefix");
  assert.equal(uiLang("pt_BR", ["tr", "pt"]), "pt");
  assert.equal(uiLang("fr", ["tr", "de"]), "tr", "no English offered → the source language");
});

test("i18n: interpolate fills named and positional placeholders", () => {
  assert.equal(interpolate("{a} ve {b}", { a: 1, b: "x" }), "1 ve x");
  assert.equal(interpolate("{0} / {1}", [3, 4]), "3 / 4");
  assert.equal(interpolate("{0} / {1}", [3]), "3 / {1}", "unfilled stays visible");
  assert.equal(interpolate("{{ tpl }} {n}", { n: 2 }), "{{ tpl }} 2", "template syntax untouched");
});

test("i18n: addLanguage extends registered dictionaries, before or after they load", () => {
  addLanguage("de", { "test-late": { hello: "Hallo" } });
  const late = defineMessages("test-late", {
    tr: { hello: "Merhaba", bye: "Güle güle" },
    en: { hello: "Hello", bye: "Bye" },
  });
  assert.equal(translate(late, "de-DE", "hello"), "Hallo", "merged when the module registers");
  assert.equal(translate(late, "de-DE", "bye"), "Bye", "missing keys fall back to English");
  assert.equal(translate(late, "tr-TR", "hello"), "Merhaba");
  const early = defineMessages("test-early", { tr: { x: "x-tr" }, en: { x: "x-en" } });
  addLanguage("de-CH", { "test-early": { x: "x-de" } });
  assert.equal(translate(early, "de", "x"), "x-de", "region dropped from the code");
  assert.ok(messageModules().includes("test-early"));
  defineMessages("test-none", { tr: { y: "y" }, en: { y: "y" } });
  assert.ok(!languages().includes("de"), "a language counts only once every module has it");
  assert.ok(languages().includes("en"));
  assert.deepEqual(missingKeys(late).de, ["bye"]);
});

test("i18n: translate fills placeholders and falls back to Turkish, then the key", () => {
  assert.equal(translate(DICT, "tr-TR", "records", { n: 12 }), "12 kayıt");
  assert.equal(translate(DICT, "en-US", "records", { n: 12 }), "12 records");
  assert.equal(translate(DICT, "en-US", "onlyTr"), "Sadece Türkçe");
  assert.equal(translate(DICT, "en-US", "nope"), "nope");
  assert.equal(translate(DICT, "en-US", "records", {}), "{n} records", "unfilled stays visible");
  const t = translator(DICT, "tr-TR");
  assert.equal(t("search"), "Ara…");
});

test("i18n: missingKeys reports both directions", () => {
  assert.deepEqual(missingKeys(DICT), { en: ["onlyTr"], tr: ["onlyEn"] });
  assert.deepEqual(missingKeys({ tr: { a: "x" }, en: { a: "y" } }), { en: [], tr: [] });
});
