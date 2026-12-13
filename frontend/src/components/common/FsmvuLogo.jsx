/**
 * FSMVÜ Logo - Yeniden çizilmiş SVG
 */
export function LogoMark({ size = 56, light = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 131 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="FSMVÜ Logo"
      className="fsmvu-logo__svg"
      style={{
        display: 'block',
        width: size,
        height: size,
        flex: 'none'
      }}
    >
      <g
        fill="#EF3047"
        stroke="#EF3047"
        strokeWidth="1"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Ana dış amblem */}
        <path d="
          M65 40
          L37 67
          Q31 73 31 78
          Q31 81 35 85
          L69 118
          Q78 123 84 115
          Q87 111 86 103
          L62 78
          L67 70
          L66 62
          L64 61
          L49 78
          L77 106
          L76 110
          L42 78
          L66 52
          L68 44
          Z
        "/>

        {/* Üst şerit */}
        <path d="
          M75 30
          Q71 34 72 37
          Q72 40 74 42
          L116 83
          Q120 80 117 72
          Z
        "/>

        {/* Orta şerit */}
        <path d="
          M74 50
          Q71 55 72 60
          L106 93
          Q110 90 108 86
          L106 81
          Z
        "/>

        {/* Alt şerit */}
        <path d="
          M73 70
          Q70 75 73 82
          L96 103
          Q100 99 97 93
          Z
        "/>
      </g>
    </svg>
  );
}

/**
 * Marka bloğu: amblem (LogoMark — değişmedi) + okul levhasındaki tipografi:
 *   FATİH SULTAN MEHMET (kalın, büyük harf) / VAKIF ÜNİVERSİTESİ / —— 1471 —— · "SOSYAL AĞ" etiketi.
 * Dar ekranda (telefon) sadeleşir: amblem + "FSMVÜ" + "SOSYAL AĞ". Stiller: styles/finish.css (.fsm-lockup).
 * Okulun resmî adı her dilde AYNEN yazılır (özel ad; lang="tr", translate="no").
 * `light`: koyu zemin üstünde (giriş sayfası tanıtım alanı) krem/altın tonlar.
 */
export default function FsmvuLogo({ size = 56, showText = true, light = false, compact = false }) {
  return (
    <span className={`fsm-lockup ${light ? 'fsm-lockup--light' : ''} ${compact ? 'fsm-lockup--compact' : ''}`} lang="tr" translate="no">
      <LogoMark size={size} light={light} />
      {showText && (
        <>
          <span className="fsm-lockup__text">
            <span className="fsm-lockup__name">FATİH SULTAN MEHMET</span>
            <span className="fsm-lockup__uni">VAKIF ÜNİVERSİTESİ</span>
            <span className="fsm-lockup__year" aria-hidden="true"><i />1471<i /></span>
            <span className="fsm-lockup__tag">SOSYAL AĞ</span>
          </span>
          <span className="fsm-lockup__short" aria-hidden="true"><b>FSMVÜ</b><small>SOSYAL AĞ</small></span>
        </>
      )}
    </span>
  );
}
