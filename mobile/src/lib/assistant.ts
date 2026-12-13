import { fetch as streamFetch } from 'expo/fetch';
import { supabase } from './supabase';
import { API_URL } from './config';
import { getLang } from '../i18n';

export type AstEvent = { t?: string; son?: boolean; kalan?: number; engel?: boolean; hata?: boolean };

/** Splits an SSE buffer into complete `data:` events (same wire format as netlify/functions/asistan.mjs). */
export function parseSse(buffer: string): { events: AstEvent[]; rest: string } {
  const events: AstEvent[] = [];
  let buf = buffer;
  let i: number;
  while ((i = buf.indexOf('\n\n')) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 2);
    if (!line.startsWith('data:')) continue;
    try { events.push(JSON.parse(line.slice(5))); } catch { /* skip malformed */ }
  }
  return { events, rest: buf };
}

export class AssistantError extends Error {
  kod?: string; status: number;
  constructor(message: string, status: number, kod?: string) { super(message); this.status = status; this.kod = kod; }
}

export type AstTurn = { role: 'user' | 'model'; text: string };

/** Streams the answer from the existing /api/asistan Netlify function (Gemini runs server-side; the key never reaches the app). */
export async function askAssistant(message: string, history: AstTurn[], onText: (chunk: string) => void, signal?: AbortSignal) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AssistantError('Giriş yapmalısın.', 401, 'oturum');
  const res = await streamFetch(`${API_URL}/api/asistan`, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message, history: history.slice(-6), lang: getLang() }),
  });
  const ctype = res.headers.get('content-type') || '';
  if (!res.ok || !res.body || !ctype.includes('event-stream')) {
    let info: any = {};
    try { info = await res.json(); } catch { /* ignore */ }
    throw new AssistantError(info.mesaj || 'Yapay zekâ şu an cevap veremiyor.', res.status, info.kod);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let blocked = false; let failed = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const { events, rest } = parseSse(buf);
    buf = rest;
    for (const ev of events) {
      if (ev.t) onText(ev.t);
      if (ev.engel) blocked = true;
      if (ev.hata) failed = true;
    }
  }
  return { blocked, failed };
}
