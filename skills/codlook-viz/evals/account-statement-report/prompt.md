---
tags: [codlook-viz]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Ekteki statement-data.json dosyasında bir müşterinin cari hesap hareketleri var (date, doc,
description, debit, credit). Codlook VIZ ile "Cari Hesap Ekstresi" raporu hazırla: şirket Örnek
Yazılım A.Ş. (Ankara), müşteri Acme Ltd., dönem 2026-01-01 ile 2026-03-31 arası. Üstte toplam borç,
toplam alacak ve bakiye KPI'ları; aylık borç-alacak sütun grafiği; yeni sayfada başlayan hareket
tablosu (tarih, belge, açıklama, borç, alacak; borç ve alacak toplamlı, sıfırlar boş görünsün);
altbilgide tarih ve "Sayfa x / y". Rapor PDF ve Excel'e aktarılabilsin. Spec'i statement.json olarak
kaydet; veriyi spec içine göm.

Input files: statement-data.json
