// Generates src/lib/emojiData.ts from the web EmojiPanel (same groups/emoji). Run: node scripts/gen-emoji.mjs
import fs from 'node:fs';
const src = fs.readFileSync('../frontend/src/components/messages/EmojiPanel.jsx', 'utf8');
const groups = [...src.matchAll(/\{ id: '([^']+)', get label\(\) \{ return tt\('emo\.[^']+'\); \}, icon: '([^']+)', list: \[([^\]]*)\] \}/g)]
  .map((m) => ({ id: m[1], icon: m[2], list: [...m[3].matchAll(/'([^']+)'/g)].map((x) => x[1]) }));
const labels = { sik: 'Sık kullanılan', yuz: 'Yüzler', el: 'El hareketleri', kalp: 'Kalpler', okul: 'Okul ve kampüs', nesne: 'Semboller' };
fs.writeFileSync('src/lib/emojiData.ts', `// GENERATED from frontend/src/components/messages/EmojiPanel.jsx (scripts/gen-emoji.mjs)\nexport const EMOJI_GROUPS: { id: string; label: string; icon: string; list: string[] }[] = ${JSON.stringify(groups.map((g) => ({ ...g, label: labels[g.id] })), null, 1)};\n`);
console.log(groups.map((g) => `${g.id}:${g.list.length}`).join(' '));
