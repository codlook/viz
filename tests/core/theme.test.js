import { assert, test } from "../harness.js";
import {
  getTheme,
  listThemes,
  registerTheme,
  resolveTheme,
  themeToCssVars,
} from "../../src/core/theme.js";

test("themes resolve with inheritance and produce CSS variables", () => {
  assert.ok(listThemes().includes("light") && listThemes().includes("dark"));
  registerTheme("brand", { extends: "dark", colors: { primary: "#ff0000" } });
  const t = resolveTheme("brand");
  assert.equal(t.colors?.primary, "#ff0000");
  assert.equal(
    t.colors?.background,
    getTheme("dark")?.colors?.background,
    "extends dark inherits dark background",
  );
  assert.equal(t.mode, "dark");
  const d = resolveTheme({ mode: "dark", colors: { primary: "#0f0" } });
  assert.equal(d.colors?.background, getTheme("dark")?.colors?.background);
  const vars = themeToCssVars(resolveTheme("light"));
  assert.equal(vars["--cv-color-primary"], "#2563eb");
  assert.equal(vars["--cv-chart-palette-0"], "#2563eb");
  assert.ok(vars["--cv-font-font-family"].includes("system-ui"));
  assert.throws(() => resolveTheme("nope"), "Unknown theme");
});
