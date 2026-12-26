// Examples that talk to the development mock API (scripts/mock-api.js, served by `deno task serve`)
// import this helper. On static hosting (GitHub Pages, a CDN) the endpoints do not exist; instead
// of a page full of error boxes the visitor sees one banner that says how to run the example.
import { initLang } from "../../docs/assets/i18n.js";

/** @returns {Promise<boolean>} true when the mock API answers */
export async function requireMockApi() {
  let ok = false;
  try {
    const res = await fetch("/api/sales?limit=1", { headers: { accept: "application/json" } });
    ok = res.ok && (res.headers.get("content-type") ?? "").includes("json");
  } catch {
    ok = false;
  }
  if (ok) return true;
  const { t } = await initLang();
  const banner = document.createElement("div");
  banner.setAttribute("role", "status");
  banner.style.cssText =
    "margin:0;padding:12px 24px;background:#fef3c7;color:#78350f;border-bottom:1px solid #f59e0b;font:14px/1.5 system-ui,sans-serif";
  banner.innerHTML =
    t("Bu örnek, depoyla gelen sahte REST/GraphQL/WebSocket API'sini kullanır ve burada o API yok. Depoyu klonlayıp <code>deno task serve</code> ile çalıştırın; diğer örnekler statik olarak çalışır: ") +
    `<a href="charts.html">${t("grafikler")}</a>, ` +
    `<a href="datagrid.html">${t("tablo")}</a>, ` +
    `<a href="finance.html">${t("finans")}</a>, ` +
    `<a href="reports.html">${t("raporlar")}</a>, ` +
    `<a href="maps.html">${t("haritalar")}</a>.`;
  document.body.prepend(banner);
  return false;
}
