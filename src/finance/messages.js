// Default labels produced by the finance helpers (receivables aging buckets).

import { defineMessages } from "../core/i18n.js";

export const MESSAGES = defineMessages("finance", {
  tr: {
    notDue: "Vadesi gelmemiş",
    daysRange: "{from}-{to} gün",
    daysOver: "{from}+ gün",
  },
  en: {
    notDue: "Not due",
    daysRange: "{from}-{to} days",
    daysOver: "{from}+ days",
  },
});
