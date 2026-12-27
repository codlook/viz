---
tags: [codlook-viz]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Elimde satış satırları var: date (ISO tarih), region, customer, amount. Codlook VIZ ile şöyle bir
pivot tablo spec'i istiyorum: bölgeler satırlarda, aylar sütunlarda, hücrelerde toplam ciro; satır
ve sütun toplamları açık; para TRY biçiminde gösterilsin; 1000 TL'nin altındaki satırlar hesaba
katılmasın; ayrıca bölge başına tekil müşteri sayısı da ikinci bir değer olarak görünsün. Deneme
için içine 8-10 satırlık örnek veri koy ve pivot.json olarak kaydet.
