---
tags: [codlook-viz]
max_turns: 30
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]
---

Projemde Codlook VIZ kütüphanesi var (depo kökü bu klasör; dev sunucu http://localhost:4173
çalışıyor ve mock API'si de orada). Satış verisi /api/secure/sales adresinden geliyor, cevap {
"data": { "items": [...], "total": n } } şeklinde; satır alanları: date (ISO), region, city,
category, channel, amount, qty, customer. Endpoint Bearer token istiyor, token: demo-token.

Bana bölge ve kanal filtresi olan bir satış dashboard'u yap: üstte toplam ciro ve toplam adet KPI
kartları, aylık ciro çizgi grafiği, kategoriye göre donut, altta bölgeye göre gruplanmış tablo.
Dashboard spec'ini dashboard.json, çalışan sayfayı da dashboard.html olarak kaydet; sayfa
kütüphaneyi http://localhost:4173/src/index.js adresinden import etsin ve tarayıcıda açınca
gerçekten çalışsın.
