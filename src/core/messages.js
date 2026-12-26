// The few UI strings the core itself renders; modules keep their own dictionaries.
import { defineMessages } from "./i18n.js";

export const CORE_MESSAGES = defineMessages("core", {
  tr: { loading: "Yükleniyor…", yes: "Evet", no: "Hayır", total: "Toplam" },
  en: { loading: "Loading…", yes: "Yes", no: "No", total: "Total" },
});
