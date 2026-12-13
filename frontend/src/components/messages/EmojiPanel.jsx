import { useEffect, useRef, useState } from 'react';

import { t as tt } from '../../i18n';
const GROUPS = [
  { id: 'sik', get label() { return tt('emo.sik'); }, icon: '🕘', list: ['😀', '😂', '🥹', '😊', '😍', '🥰', '😎', '🤔', '😅', '😢', '😮', '👍', '👏', '🙏', '🔥', '🎉', '❤️', '✅', '👋', '🤝', '💯', '🚀', '💡', '⭐'] },
  { id: 'yuz', get label() { return tt('emo.yuz'); }, icon: '😊', list: ['😀', '😃', '😄', '😁', '😆', '🥹', '😅', '🤣', '😂', '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😋', '😛', '😜', '🤪', '🤗', '🤭', '🤫', '🤔', '🫡', '🤐', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '😌', '😔', '😪', '😴', '😷', '🤒', '🥳', '😎', '🤓', '🧐', '😕', '😟', '🙁', '😮', '😯', '😲', '😳', '🥺', '😢', '😭', '😱', '😖', '😣', '😩', '😫', '🥱', '😤', '😡', '🤯', '🥶', '🥵', '😈'] },
  { id: 'el', get label() { return tt('emo.el'); }, icon: '👋', list: ['👋', '🤚', '✋', '🖐️', '👌', '🤌', '✌️', '🤞', '🫶', '🤟', '🤘', '👈', '👉', '👆', '👇', '☝️', '👍', '👎', '✊', '👊', '👏', '🙌', '👐', '🤝', '🙏', '✍️', '💪', '🫵'] },
  { id: 'kalp', get label() { return tt('emo.kalp'); }, icon: '❤️', list: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🤎', '🖤', '🤍', '❤️‍🔥', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💯', '✨', '⭐', '🌟', '💫', '🔥', '🎉'] },
  { id: 'okul', get label() { return tt('emo.okul'); }, icon: '🎓', list: ['🎓', '📚', '📖', '📝', '✏️', '🖊️', '📐', '📏', '🧮', '🔬', '🧪', '🧬', '🔭', '💻', '⌨️', '🖥️', '📊', '📈', '🗂️', '📅', '⏰', '☕', '🍵', '🥪', '🏛️', '🕌', '🏫', '🚌', '🚇', '⛴️', '🏆', '🥇', '🎤', '🎭', '🎨', '⚽', '🏀', '🎮', '🎧', '🎸'] },
  { id: 'nesne', get label() { return tt('emo.nesne'); }, icon: '💡', list: ['💡', '📌', '📎', '🔗', '📣', '🔔', '✅', '☑️', '❌', '⚠️', '❓', '❗', '➡️', '⬆️', '🆗', '🆕', '🔝', '⏳', '🎯', '🧩', '🛠️', '⚙️', '🔒', '🔑', '🌍', '🌙', '☀️', '🌧️', '❄️', '🌸', '🍀', '🇹🇷'] },
];

/** Kategorili emoji paneli. onPick(emoji) */
export default function EmojiPanel({ onPick, onClose }) {
  const [group, setGroup] = useState('sik');
  const ref = useRef(null);
  useEffect(() => {
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('[data-emoji-toggle]')) onClose?.(); };
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [onClose]);
  const cur = GROUPS.find((g) => g.id === group) || GROUPS[0];
  return (
    <div className="dm-emoji" ref={ref} role="dialog" aria-label={tt('emo.pick')}>
      <div className="dm-emoji__tabs" role="tablist" aria-label={tt('emo.groups')}>
        {GROUPS.map((g) => (
          <button key={g.id} type="button" role="tab" aria-selected={group === g.id} title={g.label} aria-label={g.label}
            className={group === g.id ? 'is-on' : ''} onClick={() => setGroup(g.id)}>{g.icon}</button>
        ))}
      </div>
      <p className="dm-emoji__title">{cur.label}</p>
      <div className="dm-emoji__grid" key={cur.id}>
        {cur.list.map((em, i) => (
          <button key={`${em}${i}`} type="button" onClick={() => onPick(em)} aria-label={em} style={{ '--i': i }}>{em}</button>
        ))}
      </div>
    </div>
  );
}
