// Bellekte sahte Supabase istemcisi (yalnız geri bildirim zincirinin kullandığı API'ler)
import crypto from 'node:crypto';
export const db = globalThis.__fakeDb || (globalThis.__fakeDb = {
  tables: { fsm_geri_bildirim: [], email_log: [], fsm_eposta_gunlugu: [], profiles: [] },
  storage: {}, users: {}, noGunluk: false,
});
class Q {
  constructor(t) { this.t = t; this.f = []; this.op = 'select'; this.opts = {}; this.lim = null; this.ord = null; this.single = false; }
  select(cols, o = {}) { if (this.op === 'select') this.opts = o; return this; }
  insert(v) { this.op = 'insert'; this.val = v; return this; }
  update(v) { this.op = 'update'; this.val = v; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(k, v) { this.f.push((r) => r[k] === v); return this; }
  in(k, v) { this.f.push((r) => v.includes(r[k])); return this; }
  lt(k, v) { this.f.push((r) => r[k] < v); return this; }
  gte(k, v) { this.f.push((r) => r[k] >= v); return this; }
  order(k, o = {}) { this.ord = [k, o.ascending !== false]; return this; }
  limit(n) { this.lim = n; return this; }
  maybeSingle() { this.single = true; return this; }
  run() {
    if (this.t === 'fsm_eposta_gunlugu' && db.noGunluk) return { data: null, error: { message: 'relation "fsm_eposta_gunlugu" does not exist' } };
    const tab = db.tables[this.t] || (db.tables[this.t] = []);
    if (this.op === 'insert') { const rows = [].concat(this.val).map((r) => ({ id: tab.length + 1, created_at: new Date().toISOString(), ...r })); tab.push(...rows); return { data: null, error: null }; }
    let rows = tab.filter((r) => this.f.every((fn) => fn(r)));
    if (this.op === 'update') { rows.forEach((r) => Object.assign(r, this.val)); return { data: null, error: null }; }
    if (this.op === 'delete') { db.tables[this.t] = tab.filter((r) => !rows.includes(r)); return { data: null, error: null }; }
    if (this.ord) { const [k, asc] = this.ord; rows = [...rows].sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (asc ? 1 : -1)); }
    if (this.lim) rows = rows.slice(0, this.lim);
    if (this.opts.head) return { data: null, count: rows.length, error: null };
    if (this.single) return { data: rows[0] ? { ...rows[0] } : null, error: null };
    return { data: rows.map((r) => ({ ...r })), error: null };
  }
  then(res, rej) { try { res(this.run()); } catch (e) { rej(e); } }
}
export function createClient() {
  return {
    auth: {
      getUser: async (tok) => (db.users[tok] ? { data: { user: { id: db.users[tok] } }, error: null } : { data: null, error: { message: 'bad jwt' } }),
    },
    storage: { from: () => ({
      upload: async (p, buf) => { db.storage[p] = buf; return { error: null }; },
      remove: async (ps) => { ps.forEach((p) => delete db.storage[p]); return { error: null }; },
      createSignedUrls: async (ps) => ({ data: ps.map((p) => ({ signedUrl: `https://sahte.supabase.co/storage/v1/sign/feedback/${p}?token=x` })) }),
    }) },
    from: (t) => new Q(t),
    rpc: async (fn, p) => {
      if (fn !== 'fsm_gb_sunucu_ekle') return { data: null, error: { message: 'unknown rpc' } };
      const msg = p.p_mesaj ? p.p_mesaj.trim() : null;
      if (msg && msg.length < 3) return { data: null, error: { message: 'Mesaj en az 3 karakter olmalı.' } };
      if (msg && /küfür/i.test(msg)) return { data: null, error: { message: 'Mesajında uygunsuz ifadeler var. Lütfen saygılı bir dille yeniden yaz.' } };
      const pay = !!p.p_adimi_paylas;
      const prof = db.tables.profiles.find((x) => x.id === p.p_uid);
      const id = crypto.randomUUID();
      db.tables.fsm_geri_bildirim.push({ id, created_at: new Date(Date.now() + db.tables.fsm_geri_bildirim.length).toISOString(), kategori: p.p_kategori, puan: p.p_puan, mesaj: msg,
        adimi_paylas: pay, user_id: pay ? p.p_uid : null, ad: pay ? prof?.name : null, bolum: pay ? [prof?.department, prof?.faculty].filter(Boolean).join(' · ') : null,
        yanit_istiyor: pay && !!p.p_yanit_istiyor, arastirma_izni: !!p.p_arastirma, gorseller: p.p_gorseller, durum: 'yeni', eposta_durum: 'bekliyor', eposta_deneme: 0 });
      return { data: id, error: null };
    },
  };
}
