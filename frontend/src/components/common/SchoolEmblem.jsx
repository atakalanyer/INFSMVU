import { useId } from 'react';

/**
 * Okul amblemi — kampüsteki ışıklı levha fotoğrafından (2026-12-04) referans alınarak TEMİZ VEKTÖR olarak yeniden çizildi.
 * Geometri: tümü 45° bantlar; sol tarafta tek parça kıvrımlı (menderes) şerit, sağda üç paralel şerit.
 * Kesimler: sol uçlar dikey, sivri köşeler yuvarlatılmış (levhadaki gibi). Fotoğraf siteye KONMADI.
 * (Üst çubuktaki küçük logo `LogoMark` olduğu gibi kalır; bu bileşen karşılama ekranında ve büyük marka alanlarında kullanılır.)
 */
export const EMBLEM_VIEWBOX = '24 8 760 772';
export const EMBLEM_PATHS = [
  // Kıvrımlı şerit (dış kol → sol köşe → alt U dönüşü → iç köşeli kol)
  'M335 190V147Q335 85 291.2 128.8L47.9 372.1Q9 411 47.9 449.9L346.5 748.5A96.5 96.5 0 0 0 483 612L277 406 335 348V305Q335 243 291.2 286.8L189.7 388.3Q172 406 189.7 423.7L430.5 664.5A22.3 22.3 0 0 1 399 696L119 416Q114 411 119 406Z',
  // Üç paralel şerit (üstten alta)
  'M365 95V52Q365-10 408.8 33.8L767.5 392.5C781.5 406.5 772 445 740 470Z',
  'M365 263V220Q365 158 408.8 201.8L683.5 476.5C697.5 490.5 686 529 656 554Z',
  'M365 431V388Q365 326 408.8 369.8L599.5 560.5C613.5 574.5 602 613 572 638Z',
];

/**
 * @param {number|string} size  genişlik/yükseklik (px ya da CSS değeri)
 * @param {'gold'|'current'|'brand'} tone  altın degrade (karşılama), currentColor ya da okul kırmızısı
 * @param {boolean} draw  karşılama ekranındaki "çizilerek gelme" sınıflarını ekler
 */
export default function SchoolEmblem({ size = 64, tone = 'gold', draw = false, title, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const fill = tone === 'gold' ? `url(#em-g-${uid})` : tone === 'brand' ? 'var(--brand, #a3162f)' : 'currentColor';
  return (
    <svg
      className={`school-emblem ${draw ? 'school-emblem--draw' : ''} ${className}`}
      viewBox={EMBLEM_VIEWBOX}
      width={size}
      height={size}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      {tone === 'gold' && (
        <defs>
          <linearGradient id={`em-g-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff1c4" />
            <stop offset=".45" stopColor="#f2cf78" />
            <stop offset="1" stopColor="#c9963a" />
          </linearGradient>
        </defs>
      )}
      {EMBLEM_PATHS.map((d, i) => (
        <path key={i} d={d} fill={fill} pathLength="1" style={draw ? { '--i': i } : undefined} />
      ))}
    </svg>
  );
}
