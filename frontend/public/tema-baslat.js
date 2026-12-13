/* Tema, vurgu rengi, dil yönü ve menü genişliği: sayfa çizilmeden önce uygulanır (yanıp sönmeyi önler).
   Ayrı dosyadır; böylece CSP satır içi betiğe izin vermek zorunda kalmaz. */
(function () {
  var r = document.documentElement;
  try {
    var d = localStorage.getItem('fsmvu_theme') === 'dark';
    // Yalnızca iki tema var: eski 'system' vb. değerler açık temaya düşer.
    if (!d && localStorage.getItem('fsmvu_theme') !== 'light') localStorage.setItem('fsmvu_theme', 'light');
    r.setAttribute('data-theme', d ? 'dark' : 'light');
    r.style.colorScheme = d ? 'dark' : 'light';
    r.setAttribute('data-vurgu', localStorage.getItem('vurgu') || 'bordo');
    var dil = localStorage.getItem('dil') || 'tr';
    if (dil === 'en' || dil === 'ar') { r.setAttribute('lang', dil); r.setAttribute('dir', dil === 'ar' ? 'rtl' : 'ltr'); }
    var dar = localStorage.getItem('ui:menu-dar') === '1' || (window.matchMedia && window.matchMedia('(max-width: 1100px)').matches);
    r.setAttribute('data-menu', dar ? 'dar' : 'genis');
    if (localStorage.getItem('hareket') === 'az') r.setAttribute('data-hareket', 'az');
  } catch (e) {}
})();
