import React, { useRef } from 'react';
import { PanResponder, Platform, Pressable, View } from 'react-native';
import { Text } from './T';
import { Overlay, TEXT_BGS, dragPosition, filterOf } from '../lib/storyFx';
import { PollResult } from '../lib/stories';

export type Interactive = {
  mine: boolean; results: Record<number, PollResult>;
  onVote: (idx: number, choice: number) => void; onMention: (uid: string) => void; onQuestion: (q: string) => void;
};
export type Editable = { selected: string | null; onSelect: (id: string) => void; onMove: (id: string, x: number, y: number) => void; onDragState?: (dragging: boolean) => void };

const FONT: Record<string, any> = {
  sans: {}, modern: { fontWeight: '600', letterSpacing: 0.5 }, bold: { fontWeight: '900' }, serif: { fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }) },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) }, hand: { fontStyle: 'italic', fontWeight: '600' },
  neon: { fontWeight: '800', textShadowColor: '#fff', textShadowRadius: 8 },
};
const isDark = (h: string) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 140; };
const pad2 = (n: number) => String(n).padStart(2, '0');

function Body({ o, W, it, editing }: { o: Overlay; W: number; it?: Interactive; editing?: boolean }) {
  const fs = ((o.size || 6) / 100) * W;
  switch (o.k) {
    case 'text': {
      if (editing && !String(o.text).trim()) return <Text style={{ fontSize: ((o.size || 6) / 100) * W, color: '#ffffffaa' }}>Metin</Text>;
      const bg = o.bg === 'dark' ? '#000000b3' : o.bg === 'light' ? '#ffffffe6' : o.bg === 'color' ? o.color : 'transparent';
      const color = o.bg === 'light' ? '#111827' : o.bg === 'color' ? (isDark(o.color) ? '#fff' : '#111827') : o.color;
      return <Text style={[{ fontSize: fs, color, backgroundColor: bg, textAlign: o.align, paddingHorizontal: o.bg === 'none' ? 0 : fs * 0.4, paddingVertical: o.bg === 'none' ? 0 : fs * 0.15, borderRadius: fs * 0.3, overflow: 'hidden', maxWidth: W * 0.9 }, FONT[o.font] || {}, o.bg === 'none' ? { textShadowColor: '#0008', textShadowRadius: 4 } : null]}>{o.text}</Text>;
    }
    case 'emoji': return <Text style={{ fontSize: fs }}>{o.e}</Text>;
    case 'mention':
      return <Pressable disabled={!it} onPress={() => it?.onMention(o.uid)}><Text style={{ fontSize: fs, color: '#fff', fontWeight: '800', backgroundColor: '#000a', paddingHorizontal: fs * 0.5, paddingVertical: fs * 0.2, borderRadius: fs, overflow: 'hidden' }}>@{o.name}</Text></Pressable>;
    case 'location': {
      const lower = String(o.variant).endsWith('Lower'); const colorV = String(o.variant).startsWith('color');
      const txt = lower ? o.text : String(o.text).toLocaleUpperCase('tr-TR');
      return <Text style={{ fontSize: fs, fontWeight: '800', color: colorV ? '#e1306c' : '#111827', backgroundColor: '#ffffffee', paddingHorizontal: fs * 0.6, paddingVertical: fs * 0.25, borderRadius: fs * 0.5, overflow: 'hidden' }}>📍 {txt}</Text>;
    }
    case 'clock': {
      const d = new Date(o.t || Date.now());
      return <Text style={{ fontSize: fs, fontWeight: '800', color: '#fff', textShadowColor: '#0009', textShadowRadius: 6 }}>{o.v === 'date' ? `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}` : `${pad2(d.getHours())}:${pad2(d.getMinutes())}`}</Text>;
    }
    case 'countdown': {
      const left = Math.max(0, (o.at || 0) - Date.now());
      const days = Math.floor(left / 864e5), hours = Math.floor((left % 864e5) / 36e5), mins = Math.floor((left % 36e5) / 6e4);
      return (
        <View style={{ backgroundColor: '#fff', borderRadius: fs, padding: fs * 0.8, alignItems: 'center', minWidth: W * 0.5 }}>
          <Text style={{ fontSize: fs, fontWeight: '800', color: '#111827' }}>{o.q}</Text>
          <Text style={{ fontSize: fs * 1.3, fontWeight: '900', color: '#e1306c' }}>{left <= 0 ? '🎉' : `${days}g ${pad2(hours)}s ${pad2(mins)}d`}</Text>
        </View>
      );
    }
    case 'poll': {
      const r = it?.results[o.idx]; const showRes = !!it && (it.mine || r?.my != null);
      const pct = [r?.p0 ?? 0, r?.p1 ?? 0];
      return (
        <View style={{ backgroundColor: '#fff', borderRadius: fs, padding: fs * 0.7, width: W * 0.7, gap: fs * 0.4 }}>
          {o.q ? <Text style={{ fontSize: fs, fontWeight: '800', color: '#111827', textAlign: 'center' }}>{o.q}</Text> : null}
          <View style={{ flexDirection: 'row', gap: fs * 0.4 }}>
            {[o.a, o.b].map((label, i) => (
              <Pressable key={i} disabled={!it || it.mine || r?.my != null} onPress={() => it?.onVote(o.idx, i)} style={{ flex: 1, backgroundColor: r?.my === i ? '#e1306c' : '#f1f3f5', borderRadius: fs * 0.6, padding: fs * 0.5, alignItems: 'center' }}>
                <Text style={{ fontSize: fs * 0.9, fontWeight: '700', color: r?.my === i ? '#fff' : '#111827' }} numberOfLines={2}>{label}</Text>
                {showRes ? <Text style={{ fontSize: fs * 0.8, color: r?.my === i ? '#fff' : '#6b7280' }}>{pct[i]}%</Text> : null}
              </Pressable>
            ))}
          </View>
        </View>
      );
    }
    case 'question':
      return (
        <Pressable disabled={!it || it.mine} onPress={() => it?.onQuestion(o.q)} style={{ backgroundColor: '#fff', borderRadius: fs, padding: fs * 0.7, width: W * 0.7, alignItems: 'center', gap: fs * 0.3 }}>
          <Text style={{ fontSize: fs, fontWeight: '800', color: '#111827', textAlign: 'center' }}>{o.q}</Text>
          {it && !it.mine ? <Text style={{ fontSize: fs * 0.8, color: '#6b7280', backgroundColor: '#f1f3f5', paddingHorizontal: fs, paddingVertical: fs * 0.3, borderRadius: fs, overflow: 'hidden' }}>Yanıtla…</Text> : null}
        </Pressable>
      );
    case 'slider': {
      const r = it?.results[o.idx]; const val = r?.my ?? null; const avg = r?.avg;
      return (
        <View style={{ backgroundColor: '#fff', borderRadius: fs, padding: fs * 0.7, width: W * 0.7, gap: fs * 0.4 }}>
          {o.q ? <Text style={{ fontSize: fs, fontWeight: '800', color: '#111827', textAlign: 'center' }}>{o.q}</Text> : null}
          <Pressable disabled={!it || it.mine || val != null} onPress={(e) => it?.onVote(o.idx, Math.max(0, Math.min(100, (e.nativeEvent.locationX / (W * 0.7 - fs * 1.4)) * 100)))} style={{ height: fs * 1.6, justifyContent: 'center' }}>
            <View style={{ height: fs * 0.5, borderRadius: fs, backgroundColor: '#e5e7eb' }}>
              <View style={{ height: '100%', borderRadius: fs, backgroundColor: '#e1306c', width: `${val ?? (it?.mine ? avg ?? 0 : 0)}%` }} />
            </View>
            <Text style={{ position: 'absolute', left: `${Math.max(0, Math.min(92, val ?? (it?.mine ? avg ?? 0 : 0)))}%`, fontSize: fs * 1.2 }}>{o.e}</Text>
          </Pressable>
          {it?.mine && r?.n ? <Text style={{ fontSize: fs * 0.8, color: '#6b7280', textAlign: 'center' }}>Ortalama {avg} · {r.n} yanıt</Text> : null}
        </View>
      );
    }
    default: return null; // 'draw' / 'crop' are web-only (need SVG / video transform)
  }
}

function Item({ o, W, H, it, ed }: { o: Overlay; W: number; H: number; it?: Interactive; ed?: Editable }) {
  // The PanResponder is created ONCE per item and reads the latest props through refs. (Re-creating it on every render, as before,
  // dropped the gesture after the first move because the state update re-rendered the item mid-drag.)
  const latest = useRef({ o, W, H, ed });
  latest.current = { o, W, H, ed };
  const start = useRef({ x: o.x, y: o.y });
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => !!latest.current.ed,
    onMoveShouldSetPanResponder: () => !!latest.current.ed,
    onPanResponderTerminationRequest: () => false, // a parent ScrollView must not steal the drag
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => { const c = latest.current; start.current = { x: c.o.x, y: c.o.y }; c.ed?.onSelect(c.o.id); c.ed?.onDragState?.(true); },
    onPanResponderMove: (_, g) => { const c = latest.current; const p = dragPosition(start.current, g.dx, g.dy, c.W, c.H); c.ed?.onMove(c.o.id, p.x, p.y); },
    onPanResponderRelease: () => latest.current.ed?.onDragState?.(false),
    onPanResponderTerminate: () => latest.current.ed?.onDragState?.(false),
  })).current;
  if (o.k === 'draw' || o.k === 'crop') return null;
  const sel = ed?.selected === o.id;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: (o.x / 100) * W, top: (o.y / 100) * H, width: 0, height: 0 }}>
      <View pointerEvents="box-none" style={{ position: 'absolute', width: W, height: H * 0.5, left: -W / 2, top: -H * 0.25, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${o.rot || 0}deg` }] }}>
        <View {...(ed ? pan.panHandlers : {})} collapsable={false} style={ed ? { minWidth: 44, minHeight: 36, padding: 4, alignItems: 'center', justifyContent: 'center', ...(sel ? { borderWidth: 1.5, borderColor: '#fff', borderStyle: 'dashed', borderRadius: 8 } : null) } : undefined}>
          <Body o={o} W={W} it={ed ? undefined : it} editing={!!ed} />
        </View>
      </View>
    </View>
  );
}

/** Draws story stickers over the media. W/H = frame size in px; positions are % of it (same model as the web's overlays). */
export function StoryOverlayLayer({ overlays, W, H, interactive, editable, filter }: { overlays: Overlay[]; W: number; H: number; interactive?: Interactive; editable?: Editable; filter?: string }) {
  const f = filterOf(filter || 'none');
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, width: W, height: H }}>
      {f.alpha > 0 ? <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: f.tint, opacity: f.alpha }} /> : null}
      {overlays.map((o) => <Item key={o.id} o={o} W={W} H={H} it={interactive} ed={editable} />)}
    </View>
  );
}
void TEXT_BGS;
