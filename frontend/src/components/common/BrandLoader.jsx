/**
 * Markalı yükleme göstergesi — sitedeki TÜM tam ekran bekleme yerlerinde aynı bileşen
 * (işlem perdesi BusyHost, oturum açılışı, çıkış, giriş/paylaşma/kaydetme/yükleme).
 *
 * Tasarım: kusursuz bir daire (okulun kırmızı diski) içinde beyaz amblem; dönen şey YALNIZCA
 * çevresindeki ince degrade halkadır (logo dönmez), arkada hafifçe nefes alan bir ışıma.
 *
 * Neden ayrı bir amblem çizimi? Sol üstteki ana logo (FsmvuLogo › LogoMark) 131×132'lik bir viewBox
 * kullanıyor ama çizimin kendisi bu kutunun ortasında değil (merkez ≈ 74.6, 75.0; kutunun merkezi 65.5, 66):
 * daire/kare içine konunca ~%7 sağa-aşağı kayık ve "yamuk" görünüyordu. Burada aynı yollar, ölçülen
 * sınır kutusunun TAM ortasına göre kare bir viewBox ile çizilir → her boyutta tam ortalı.
 * Disk ve halka boyutları çift piksele yuvarlanır → yüksek DPI'de bile yarım piksel kayması olmaz.
 */
const EMBLEM = [
  'M65 40 L37 67 Q31 73 31 78 Q31 81 35 85 L69 118 Q78 123 84 115 Q87 111 86 103 L62 78 L67 70 L66 62 L64 61 L49 78 L77 106 L76 110 L42 78 L66 52 L68 44 Z',
  'M75 30 Q71 34 72 37 Q72 40 74 42 L116 83 Q120 80 117 72 Z',
  'M74 50 Q71 55 72 60 L106 93 Q110 90 108 86 L106 81 Z',
  'M73 70 Q70 75 73 82 L96 103 Q100 99 97 93 Z',
];
// Ölçülen sınır kutusu: x 31…118.3, y 30…119.9 → merkez (74.64, 74.96). Kenar 92 birimlik kare (çizgi payı dahil).
const VIEWBOX = '28.64 28.96 92 92';

const even = (n) => Math.max(2, Math.round(n / 2) * 2);

export function Emblem({ size = 40, color = '#fff' }) {
  return (
    <svg width={size} height={size} viewBox={VIEWBOX} aria-hidden="true" focusable="false" className="bl__emblem">
      <g fill={color} stroke={color} strokeWidth="1" strokeLinejoin="round" strokeLinecap="round">
        {EMBLEM.map((d) => <path key={d.slice(0, 12)} d={d} />)}
      </g>
    </svg>
  );
}

export default function BrandLoader({ size = 96, label, className = '' }) {
  const box = even(size);
  const disc = even(box * 0.64);
  const mark = even(disc * 0.6);
  const ring = Math.max(3, Math.round(box * 0.045));
  return (
    <span
      className={`bl ${className}`}
      style={{ '--bl': `${box}px`, '--bl-disc': `${disc}px`, '--bl-w': `${ring}px` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : 'true'}
    >
      <span className="bl__glow" />
      <span className="bl__track" />
      <span className="bl__ring" />
      <span className="bl__disc"><Emblem size={mark} /></span>
    </span>
  );
}
