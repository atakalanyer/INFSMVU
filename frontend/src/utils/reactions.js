import { t } from '../i18n';
/**
 * Gönderi tepkileri (LinkedIn'deki altı tepki). Emoji her cihazda aynı görünür, ek dosya gerektirmez.
 * id'ler veritabanındaki post_likes.kind değerleriyle aynıdır (ek-10).
 */
const rx = (id, emoji, color) => ({
  id, emoji, color,
  // Etiketler okunduğu anda seçili dilde üretilir (getter)
  get label() { return t(`rx.${id}`); },
  get past() { return t(`rx.${id}.past`); },
});
export const REACTIONS = [
  rx('like', '❤️', '#e0245e'),
  rx('celebrate', '👏', '#44712e'),
  rx('support', '🤝', '#715e86'),
  rx('love', '😍', '#df704d'),
  rx('insightful', '💡', '#c37d16'),
  rx('funny', '😂', '#1a707e'),
];

export const REACTION_IDS = REACTIONS.map((r) => r.id);
export const reactionOf = (id) => REACTIONS.find((r) => r.id === id) || REACTIONS[0];

/** En çok verilen 3 tepki türü (özet satırı için). */
export function topReactions(counts) {
  return Object.entries(counts || {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => reactionOf(id));
}
