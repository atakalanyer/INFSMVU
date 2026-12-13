/**
 * Okula özel ORİJİNAL çizimler (satır içi SVG; tema renklerini CSS değişkenlerinden alır):
 *   --art-a: ana çizgi, --art-b: vurgu, --art-c: yumuşak dolgu, --art-d: ikinci vurgu
 * Kullanım: <PageArt kind="projects" tone="light|dark" motto="…" />
 * Dekoratiftir (aria-hidden); motto metni ekran okuyucuya açıktır.
 */
const A = 'var(--art-a)'; const B = 'var(--art-b)'; const C = 'var(--art-c)'; const D = 'var(--art-d)';
const sw = { fill: 'none', stroke: A, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' };

function Sparkle({ x, y, s = 1, d = 0 }) {
  return (
    <path className="art-twinkle" style={{ animationDelay: `${d}s` }} transform={`translate(${x} ${y}) scale(${s})`}
      d="M0-7C1-2 2-1 7 0 2 1 1 2 0 7-1 2-2 1-7 0-2-1-1-2 0-7Z" fill={B} />
  );
}

/** Kampüs silüeti: kubbe ve minareler (İstanbul / Fatih), Haliç köprüsü, fakülte binası. */
export function CampusArt() {
  return (
    <svg viewBox="0 0 240 150">
      <circle cx="186" cy="40" r="18" fill={D} opacity=".55" />
      <g className="art-float">
        <path d="M18 120h204" {...sw} />
        {/* fakülte binası */}
        <rect x="128" y="74" width="74" height="46" rx="3" fill={C} stroke={A} strokeWidth="2.4" />
        <path d="M122 76l43-22 43 22z" fill={C} stroke={A} strokeWidth="2.4" strokeLinejoin="round" />
        {[138, 152, 166, 180, 192].map((x) => <path key={x} d={`M${x} 84v30`} {...sw} />)}
        {/* kubbe ve minareler */}
        <path d="M44 120V96a26 26 0 0 1 52 0v24" fill={C} stroke={A} strokeWidth="2.4" />
        <path d="M58 82a12 12 0 0 1 24 0" {...sw} />
        <path d="M70 62v8" {...sw} />
        <path d="M34 120V70l3-10 3 10v50M100 120V70l3-10 3 10v50" fill={C} stroke={A} strokeWidth="2.2" strokeLinejoin="round" />
        {/* Haliç köprüsü */}
        <path d="M18 132c10-10 20-10 30 0s20 10 30 0 20-10 30 0 20 10 30 0 20-10 30 0 20 10 30 0" fill="none" stroke={B} strokeWidth="2.4" strokeLinecap="round" opacity=".8" />
      </g>
      <path className="art-bird" d="M150 26q4-4 8 0q4-4 8 0" {...sw} strokeWidth="1.8" />
      <Sparkle x={30} y={36} d={0.3} /><Sparkle x={118} y={28} s={0.7} d={1.1} />
    </svg>
  );
}

/** Projeler: ampul + dişli + roket izi. */
export function ProjectsArt() {
  return (
    <svg viewBox="0 0 240 150">
      <path d="M30 128c40-6 70-34 96-72" fill="none" stroke={B} strokeWidth="2.4" strokeDasharray="4 7" strokeLinecap="round" opacity=".7" />
      <g className="art-float">
        <path d="M150 30a30 30 0 0 1 18 54c-4 3-6 8-6 12v6h-24v-6c0-4-2-9-6-12a30 30 0 0 1 18-54z" fill={C} stroke={A} strokeWidth="2.4" />
        <path d="M140 112h20M142 120h16" {...sw} />
        <circle cx="150" cy="60" r="9" fill="none" stroke={B} strokeWidth="2.4" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((r) => <path key={r} d="M150 47v-4" transform={`rotate(${r} 150 60)`} stroke={B} strokeWidth="2.4" strokeLinecap="round" />)}
      </g>
      <g className="art-rocket">
        <path d="M118 52l14-14c6-6 16-6 16-6s0 10-6 16l-14 14z" fill={D} stroke={A} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M118 52l-8 2 6-10zM128 62l-2 8 10-6z" fill={B} />
      </g>
      <Sparkle x={200} y={34} d={0.2} /><Sparkle x={206} y={96} s={0.6} d={0.9} /><Sparkle x={96} y={40} s={0.7} d={1.6} />
    </svg>
  );
}

/** Etkinlikler: takvim yaprağı + bilet + konfeti. */
export function EventsArt() {
  return (
    <svg viewBox="0 0 240 150">
      <g className="art-float">
        <rect x="118" y="34" width="78" height="80" rx="10" fill={C} stroke={A} strokeWidth="2.4" />
        <path d="M118 54h78" {...sw} />
        <path d="M136 28v14M178 28v14" {...sw} />
        <path d="M157 66l5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z" fill={B} />
      </g>
      <g className="art-tilt">
        <path d="M60 98l40-22 12 22c-4 3-5 8-2 12l-40 22-12-22c4-3 5-8 2-12z" fill={D} stroke={A} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M78 104l14-8" {...sw} />
      </g>
      {[[44, 40, B], [70, 26, D], [96, 50, B], [210, 40, D], [214, 118, B]].map(([x, y, c], i) => (
        <rect key={i} className="art-twinkle" style={{ animationDelay: `${i * 0.35}s` }} x={x} y={y} width="7" height="7" rx="1.5" fill={c} transform={`rotate(${i * 25} ${x} ${y})`} />
      ))}
    </svg>
  );
}

/** Kulüpler: flama dizisi + topluluk. */
export function ClubsArt() {
  return (
    <svg viewBox="0 0 240 150">
      <path d="M20 30q100 34 200 0" fill="none" stroke={A} strokeWidth="2" />
      {[[40, B], [80, D], [120, B], [160, D], [200, B]].map(([x, c], i) => {
        const y = 30 + Math.sin((x / 220) * Math.PI) * 15;
        return <path key={x} className="art-sway" style={{ animationDelay: `${i * 0.2}s` }} d={`M${x - 10} ${y}h20l-10 22z`} fill={c} opacity=".9" />;
      })}
      <g className="art-float">
        {[[90, 108, 18], [130, 100, 22], [170, 108, 18]].map(([x, y, r]) => (
          <g key={x}>
            <circle cx={x} cy={y - r - 6} r={r * 0.55} fill={C} stroke={A} strokeWidth="2.4" />
            <path d={`M${x - r} ${y + 22}a${r} ${r} 0 0 1 ${r * 2} 0`} fill={C} stroke={A} strokeWidth="2.4" />
          </g>
        ))}
      </g>
      <Sparkle x={34} y={110} s={0.8} d={0.5} /><Sparkle x={214} y={96} s={0.7} d={1.2} />
    </svg>
  );
}

/** Mesajlar: iki baloncuk + kâğıt uçak. */
export function MessagesArt() {
  return (
    <svg viewBox="0 0 240 150">
      <g className="art-float">
        <path d="M40 40h92a12 12 0 0 1 12 12v34a12 12 0 0 1-12 12H76l-20 16v-16H40a12 12 0 0 1-12-12V52a12 12 0 0 1 12-12z" fill={C} stroke={A} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M48 62h70M48 76h46" {...sw} />
        <path d="M150 74h56a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10h-8v14l-16-14h-32a10 10 0 0 1-10-10V84a10 10 0 0 1 10-10z" fill={D} stroke={A} strokeWidth="2.2" strokeLinejoin="round" opacity=".9" />
      </g>
      <g className="art-plane">
        <path d="M168 26l44-12-14 40-10-14z" fill={B} stroke={A} strokeWidth="2" strokeLinejoin="round" />
        <path d="M188 40l-8 12" {...sw} strokeWidth="2" />
      </g>
      <path d="M120 30c16-10 30-12 44-8" fill="none" stroke={B} strokeWidth="2" strokeDasharray="3 6" strokeLinecap="round" />
    </svg>
  );
}

/** Kişiler: bağlantı ağı. */
export function PeopleArt() {
  const N = [[60, 50], [120, 34], [180, 56], [92, 104], [156, 108], [210, 104], [36, 104]];
  const E = [[0, 1], [1, 2], [0, 3], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 5]];
  return (
    <svg viewBox="0 0 240 150">
      {E.map(([a, b]) => <path key={`${a}-${b}`} d={`M${N[a][0]} ${N[a][1]}L${N[b][0]} ${N[b][1]}`} stroke={A} strokeWidth="2" opacity=".55" />)}
      <g className="art-float">
        {N.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={i === 1 ? 15 : 11} fill={i % 3 === 0 ? D : i % 3 === 1 ? B : C} stroke={A} strokeWidth="2.2" />
            <circle cx={x} cy={y - 2} r={i === 1 ? 4.5 : 3.2} fill={A} opacity=".7" />
          </g>
        ))}
      </g>
      <Sparkle x={150} y={22} s={0.7} d={0.4} />
    </svg>
  );
}

/** Vitrin: kupa + defne. */
export function ShowcaseArt() {
  return (
    <svg viewBox="0 0 240 150">
      <g className="art-float">
        <path d="M100 30h60v26a30 30 0 0 1-60 0z" fill={D} stroke={A} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M100 38H86a14 14 0 0 0 16 24M160 38h14a14 14 0 0 1-16 24" {...sw} />
        <path d="M130 86v14M112 118h36l-4-18h-28z" fill={C} stroke={A} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M122 50l8-8 8 8-8 8z" fill={B} />
      </g>
      <path d="M78 120c-14-12-18-34-10-52M182 120c14-12 18-34 10-52" fill="none" stroke={B} strokeWidth="2.4" strokeLinecap="round" />
      {[[70, 96], [66, 80], [190, 96], [194, 80]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="7" ry="3.5" fill={B} transform={`rotate(${i < 2 ? -40 : 40} ${x} ${y})`} />)}
      <Sparkle x={52} y={34} d={0.2} /><Sparkle x={204} y={30} s={0.8} d={1} />
    </svg>
  );
}

/** Geri bildirim: kalpli baloncuk + yıldızlar. */
export function FeedbackArt() {
  return (
    <svg viewBox="0 0 240 150">
      <g className="art-float">
        <path d="M70 32h100a14 14 0 0 1 14 14v40a14 14 0 0 1-14 14h-54l-24 20v-20H70a14 14 0 0 1-14-14V46a14 14 0 0 1 14-14z" fill={C} stroke={A} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M120 82s-20-12-20-24a10 10 0 0 1 20-4 10 10 0 0 1 20 4c0 12-20 24-20 24z" fill={B} />
      </g>
      {[56, 86, 116, 146, 176].map((x, i) => (
        <path key={x} className="art-twinkle" style={{ animationDelay: `${i * 0.25}s` }} transform={`translate(${x + 8} 132) scale(.7)`} d="M0-12l3.5 7.5 8 1-6 5.5 1.6 8L0 6l-7.1 4 1.6-8-6-5.5 8-1z" fill={i < 4 ? D : 'none'} stroke={A} strokeWidth="2" />
      ))}
    </svg>
  );
}

/** Kitap + kep (boş durumlar, genel). */
export function BookArt() {
  return (
    <svg viewBox="0 0 240 150">
      <g className="art-float">
        <path d="M40 104c26-10 54-10 80 4 26-14 54-14 80-4V48c-26-10-54-10-80 4-26-14-54-14-80-4z" fill={C} stroke={A} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M120 52v56" {...sw} />
        <path d="M120 22l40 14-40 14-40-14z" fill={D} stroke={A} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M156 37v16" stroke={B} strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="156" cy="56" r="3.5" fill={B} />
      </g>
      <Sparkle x={58} y={30} d={0.3} /><Sparkle x={196} y={26} s={0.8} d={1.2} /><Sparkle x={208} y={120} s={0.6} d={0.7} />
    </svg>
  );
}

/** Ayarlar / bildirimler: zil + anahtarlar. */
export function SettingsArt() {
  return (
    <svg viewBox="0 0 240 150">
      <g className="art-bell">
        <path d="M120 26c-18 0-30 14-30 32v20l-10 14h80l-10-14V58c0-18-12-32-30-32z" fill={D} stroke={A} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M110 96a10 10 0 0 0 20 0" {...sw} />
      </g>
      {[[40, 118, true], [150, 118, false]].map(([x, y, on]) => (
        <g key={x}>
          <rect x={x} y={y - 12} width="48" height="24" rx="12" fill={on ? B : C} stroke={A} strokeWidth="2.2" />
          <circle cx={on ? x + 36 : x + 12} cy={y} r="8" fill="#fff" stroke={A} strokeWidth="2" />
        </g>
      ))}
      <Sparkle x={168} y={34} d={0.4} /><Sparkle x={70} y={40} s={0.7} d={1} />
    </svg>
  );
}

/** Etiket sayfası: büyük #. */
export function TagArt() {
  return (
    <svg viewBox="0 0 240 150">
      <g className="art-float">
        <path d="M108 30l-14 90M146 30l-14 90M80 62h86M74 92h86" fill="none" stroke={A} strokeWidth="9" strokeLinecap="round" />
        <path d="M108 30l-14 90M146 30l-14 90M80 62h86M74 92h86" fill="none" stroke={C} strokeWidth="4" strokeLinecap="round" />
      </g>
      <Sparkle x={184} y={40} d={0.2} /><Sparkle x={56} y={110} s={0.8} d={0.9} />
    </svg>
  );
}

const ART = {
  campus: CampusArt, projects: ProjectsArt, events: EventsArt, clubs: ClubsArt, messages: MessagesArt,
  people: PeopleArt, showcase: ShowcaseArt, feedback: FeedbackArt, book: BookArt, settings: SettingsArt, tag: TagArt,
};

export default function PageArt({ kind = 'campus', tone = 'light', motto = '', className = '' }) {
  const Art = ART[kind] || CampusArt;
  return (
    <>
      <div className={`page-art page-art--${tone} ${className}`} aria-hidden="true"><Art /></div>
      {motto && <p className={`page-motto page-motto--${tone}`}><span aria-hidden="true">✦</span> {motto}</p>}
    </>
  );
}
