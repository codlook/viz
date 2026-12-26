// Codlook VIZ Core Engine public API.

export { CodlookVizError, ErrorCodes, toCodlookVizError } from "./errors.js";
export {
  assertNoPollution,
  cloneJson,
  getPath,
  isPlainObject,
  isSafeKey,
  safeGet,
  splitPath,
} from "./safe.js";
export { applyDefaults, assertValid, jsonType, validate } from "./schema.js";
export { Emitter } from "./events.js";
export {
  DEFAULT_LOCALE,
  formatDatePattern,
  formatValue,
  isDecimalLike,
  normalizeFormat,
  parseNumber,
  signClass,
  toDate,
} from "./format.js";
export * from "./expression/index.js";
export * from "./data/index.js";
export {
  clear,
  download,
  el,
  ensureStyles,
  observeResize,
  resolveElement,
  setStyleNonce,
} from "./dom.js";
export { assertRequestUrl, isSafeUrl, sanitizeHtml, sanitizeToFragment } from "./sanitize.js";
export {
  loadVendor,
  loadVendorScript,
  loadVendorStyle,
  setVendorBase,
  vendorUrl,
} from "./vendor.js";
export {
  applyTheme,
  darkTheme,
  getTheme,
  lightTheme,
  listThemes,
  registerTheme,
  resolveTheme,
  themeToCssVars,
} from "./theme.js";
export {
  hasComponent,
  hasDataSource,
  listComponents,
  registerComponent,
  registerDataSource,
  registerLazyComponent,
  registerLazyDataSource,
  resolveComponent,
  resolveDataSource,
} from "./registry.js";
export { CURRENT_SPEC_VERSION, migrate, registerMigration } from "./migrate.js";
export { clearCaches, registerCacheClearer } from "./cache.js";
export { joinShared, startShared } from "./shared.js";
export { RenderContext } from "./context.js";
export {
  addLanguage,
  defineMessages,
  FALLBACK_LANG,
  interpolate,
  languages,
  messageModules,
  missingKeys,
  SOURCE_LANG,
  translate,
  translator,
  uiLang,
} from "./i18n.js";
export { Component } from "./component.js";
export {
  BASE_SCHEMA,
  Handle,
  isVisible,
  mountChild,
  prepareSpec,
  prepareSpecSync,
  render,
} from "./render.js";

import { registerComponent } from "./registry.js";
import statDefinition from "./components/stat.js";
import { htmlDefinition, textDefinition } from "./components/text.js";
import { columnDefinition, rowDefinition } from "./components/container.js";

registerComponent("stat", statDefinition);
registerComponent("text", textDefinition);
registerComponent("html", htmlDefinition);
registerComponent("row", rowDefinition);
registerComponent("column", columnDefinition);

export const VERSION = "0.2.0";
