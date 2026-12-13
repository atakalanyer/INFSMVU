import { useEffect, useState } from 'react';

import { t } from '../../i18n';
/**
 * FSMVÜ asistan maskotu: orijinal, okul renklerinde SVG robot.
 *  - Göz kırpar, ara sıra el sallar, üzerine gelince gözleri gülümser, anteni parlar.
 *  - wave=true iken bir kez el sallar. "Hareketi azalt" açıksa durağan.
 */
export default function RobotMascot({ open = false, wave = false }) {
  const [waving, setWaving] = useState(false);
  // Ara sıra (yaklaşık 18 sn'de bir) el salla
  useEffect(() => {
    let t;
    const loop = () => {
      t = setTimeout(() => { setWaving(true); setTimeout(() => setWaving(false), 1600); loop(); }, 16000 + Math.random() * 6000);
    };
    loop();
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!wave) return undefined;
    setWaving(true);
    const t = setTimeout(() => setWaving(false), 1800);
    return () => clearTimeout(t);
  }, [wave]);

  return (
    <svg className={`robot ${waving ? 'is-waving' : ''} ${open ? 'is-open' : ''}`} viewBox="0 0 80 84" aria-hidden="true">
      <defs>
        <linearGradient id="rbHead" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a4680" /><stop offset="1" stopColor="#17294f" />
        </linearGradient>
        <linearGradient id="rbBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9475b" /><stop offset="1" stopColor="#9b1c31" />
        </linearGradient>
        <radialGradient id="rbGlow"><stop offset="0" stopColor="#ffd9df" /><stop offset="1" stopColor="#e1435f" /></radialGradient>
      </defs>
      {/* gövde ve kollar */}
      <g className="robot__arm robot__arm--l"><rect x="12" y="60" width="10" height="17" rx="5" fill="#9b1c31" /></g>
      <g className="robot__arm robot__arm--r"><rect x="58" y="60" width="10" height="17" rx="5" fill="#9b1c31" /><circle cx="63" cy="77" r="4" fill="#f6c95e" /></g>
      <rect x="20" y="56" width="40" height="24" rx="11" fill="url(#rbBody)" />
      <path d="M40 62l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#f6c95e" />
      {/* boyun */}
      <rect x="34" y="51" width="12" height="7" rx="3" fill="#0f1d3a" />
      {/* anten */}
      <path d="M40 14V7" stroke="#17294f" strokeWidth="3" strokeLinecap="round" />
      <circle className="robot__bulb" cx="40" cy="6" r="4.2" fill="url(#rbGlow)" />
      {/* kulaklar */}
      <rect x="6" y="26" width="8" height="15" rx="3.5" fill="#f6c95e" />
      <rect x="66" y="26" width="8" height="15" rx="3.5" fill="#f6c95e" />
      {/* kafa */}
      <rect x="12" y="13" width="56" height="40" rx="17" fill="url(#rbHead)" />
      <rect x="12" y="13" width="56" height="40" rx="17" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="1.5" />
      {/* ekran yüz */}
      <rect x="19" y="21" width="42" height="25" rx="11" fill="#0b1530" />
      <g className="robot__eyes">
        <ellipse className="robot__eye" cx="32" cy="32" rx="4" ry="5" fill="#9ee7ff" />
        <ellipse className="robot__eye" cx="48" cy="32" rx="4" ry="5" fill="#9ee7ff" />
      </g>
      <g className="robot__happy" fill="none" stroke="#9ee7ff" strokeWidth="2.6" strokeLinecap="round">
        <path d="M28 33q4-5 8 0M44 33q4-5 8 0" />
      </g>
      <path className="robot__mouth" d="M35 40q5 3.4 10 0" fill="none" stroke="#9ee7ff" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="24.5" cy="40" r="2.6" fill="#e1435f" opacity=".55" />
      <circle cx="55.5" cy="40" r="2.6" fill="#e1435f" opacity=".55" />
      {/* parlama */}
      <path d="M20 24q4-6 12-7" stroke="rgba(255,255,255,.35)" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Günün saatine göre selam (İstanbul). */
export function greetingFor(name = '') {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hour12: false }).format(new Date()));
  const g = h >= 5 && h < 11 ? t('greet.morning') : h < 17 ? t('greet.day') : h < 22 ? t('greet.evening') : t('greet.night');
  const first = String(name).replace(/^(Prof\.|Doç\.|Dr\.|Öğr\.|Üyesi)\s*/gi, '').split(' ')[0]; // i18n-yok
  return first ? `${g}, ${first}!` : `${g}!`;
}
