// Veritabanı yedeği: tüm tabloları JSON ve CSV olarak "yedek/<tarih>" klasörüne indirir.
// Çalıştırma (frontend klasöründe):   node --env-file=.env scripts/yedek-al.mjs
// Gerekli .env satırları: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// DİKKAT: Yedekte kişisel veriler vardır. "yedek" klasörünü GitHub'a koyma, başkasına verme.
import { mkdirSync, writeFileSync } from 'node:fs';

const URL_ = (process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!URL_ || !KEY) {
  console.error('HATA: .env içinde VITE_SUPABASE_URL ve SUPABASE_SERVICE_ROLE_KEY olmalı.');
  process.exit(1);
}
const H = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const day = new Date().toISOString().slice(0, 10);
const dir = `yedek/${day}`;
mkdirSync(dir, { recursive: true });

const csvCell = (v) => {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows) => {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
};

const spec = await (await fetch(`${URL_}/rest/v1/`, { headers: H })).json();
const tables = Object.keys(spec.paths || {}).filter((p) => p !== '/' && !p.startsWith('/rpc/')).map((p) => p.slice(1));
if (!tables.length) { console.error('Tablo listesi alınamadı. Anahtar doğru mu?'); process.exit(1); }

let total = 0;
for (const t of tables) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${URL_}/rest/v1/${t}?select=*`, { headers: { ...H, Range: `${from}-${from + 999}`, 'Range-Unit': 'items' } });
    if (!res.ok) { console.warn(`  ! ${t}: atlandı (${res.status})`); break; }
    const part = await res.json();
    rows.push(...part);
    if (part.length < 1000) break;
  }
  writeFileSync(`${dir}/${t}.json`, JSON.stringify(rows, null, 1));
  writeFileSync(`${dir}/${t}.csv`, `﻿${toCsv(rows)}`);
  total += rows.length;
  console.log(`  ✓ ${t}: ${rows.length} satır`);
}
console.log(`\nBitti: ${tables.length} tablo, ${total} satır → ${dir}`);
console.log('Not: Yüklenen fotoğraf/videolar (Storage) bu yedeğe dahil değildir.');
