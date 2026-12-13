import { SKILLS, PROJECT_STATUSES } from './mockData';

/**
 * Takım arkadaşı asistanının "beyni": kural tabanlı, ücretsiz, internet gerektirmez.
 * Kullanıcının yazdığı cümleyi sınıflandırır (kişi arama, proje/etkinlik arama, sayfaya yönlendirme,
 * sık sorulan sorular, sohbet) ve gösterilecek cevabı üretir.
 */

// Türkçe karakterleri sadeleştirip küçük harfe çevirir (karşılaştırma için).
export const norm = (s) =>
  String(s || '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const has = (t, re) => re.test(t);

/* ------------------------------------------------------------------ */
/* Yetenek çıkarımı                                                    */
/* ------------------------------------------------------------------ */

// Konuşma dilindeki ifadeler → kabul edilen yetenek adları (herhangi biri yeterli).
const ALIASES = [
  [/\b(tasarimci|tasarim|arayuz|ui|ux|figma)\b/, ['UI/UX Tasarım', 'Figma', 'Grafik Tasarım']],
  [/\b(grafik|logo|afis|illustrator|photoshop)\b/, ['Grafik Tasarım', 'Photoshop', 'Illustrator']],
  [/\b(mobil|android|ios|flutter)\b/, ['Mobil Yazılım']],
  [/\b(web|internet sitesi)\b/, ['Frontend', 'React', 'JavaScript', 'HTML', 'CSS']],
  [/\bfront ?end\b/, ['Frontend']],
  [/\bback ?end\b/, ['Backend']],
  [/\b(sunucu|api|veritabani)\b/, ['Backend', 'SQL']],
  [/\b(yapay zeka|ai|makine ogrenmesi|derin ogrenme)\b/, ['Yapay Zekâ']],
  [/\b(veri|data|analiz)\b/, ['Veri Analizi', 'İstatistik (SPSS)']],
  [/\b(siber|guvenlik|hacker)\b/, ['Siber Güvenlik']],
  [/\b(yazilimci|yazilim|kodlama|programci|developer|gelistirici|kod)\b/, ['Frontend', 'Backend', 'Mobil Yazılım', 'Python', 'Java', 'C#']],
  [/\b(yazar|makale|rapor|dokuman|yazim)\b/, ['Teknik Yazarlık', 'Makale Yazımı']],
  [/\b(yonetim|yonetici|koordinasyon|lider)\b/, ['Proje Yönetimi']],
  [/\b(gomulu|arduino|elektronik|devre)\b/, ['Gömülü Sistemler', 'Arduino', 'Devre Tasarımı']],
  [/\b(goruntu isleme)\b/, ['Görüntü İşleme']],
  [/\b(video|kurgu|fotograf|montaj)\b/, ['Fotoğraf & Video Kurgu']],
  [/\b(sunum)\b/, ['Sunum Hazırlama']],
  [/\b(sosyal medya|icerik)\b/, ['Sosyal Medya & İçerik']],
  [/\b(organizasyon)\b/, ['Etkinlik Organizasyonu']],
  [/\b(hukuk|dava|sozlesme)\b/, ['Hukuki Araştırma']],
  [/\b(cad|autocad|solidworks|3d|prototip|maket)\b/, ['AutoCAD', 'SolidWorks', '3D Baskı & Prototipleme']],
];

// Tam eşleşme yoksa "yakın alan" olarak bakılacak yetenekler.
const RELATED = {
  Frontend: ['React', 'HTML', 'CSS', 'JavaScript', 'UI/UX Tasarım'],
  Backend: ['SQL', 'Python', 'Java', 'C#', 'PHP', 'DevOps'],
  'Mobil Yazılım': ['Frontend', 'Unity', 'UI/UX Tasarım'],
  'UI/UX Tasarım': ['Figma', 'Grafik Tasarım', 'Frontend'],
  'Grafik Tasarım': ['Photoshop', 'Illustrator', 'UI/UX Tasarım'],
  'Veri Analizi': ['Python', 'SQL', 'Yapay Zekâ', 'İstatistik (SPSS)'],
  'Yapay Zekâ': ['Python', 'Veri Analizi', 'Görüntü İşleme'],
};

/** Cümleden yetenek grupları çıkarır. Her grup bir "aranan özellik"tir; gruptaki herhangi bir yetenek yeterlidir. */
export function extractGroups(text) {
  const t = norm(text);
  const tokens = new Set(t.split(/[^a-z0-9#+]+/).filter(Boolean));
  const groups = [];

  ALIASES.forEach(([re, alts]) => {
    if (re.test(t)) groups.push(alts.filter((s) => SKILLS.includes(s)));
  });
  SKILLS.forEach((skill) => {
    const n = norm(skill);
    if (n === 'git') return; // "git" fiiliyle karışır
    const hit = n.length <= 4 ? tokens.has(n) : t.includes(n);
    if (hit) groups.push([skill]);
  });

  // Aynı olanları ve başka bir grubun kapsadığı (daha geniş) grupları ele.
  const uniq = [];
  groups
    .filter((g) => g.length)
    .forEach((g) => {
      if (!uniq.some((u) => u.length === g.length && u.every((s) => g.includes(s)))) uniq.push(g);
    });
  return uniq.filter((g) => !uniq.some((o) => o !== g && o.length < g.length && o.every((s) => g.includes(s))));
}

export const groupLabel = (g) => g[0];
export const extractSkills = (text) => [...new Set(extractGroups(text).flat())];

/* ------------------------------------------------------------------ */
/* Kişi arama                                                          */
/* ------------------------------------------------------------------ */

export function matchPeople(groups, pool, selfId) {
  const rows = pool
    .filter((u) => u.id !== selfId && Array.isArray(u.skills) && u.skills.length)
    .map((u) => {
      const matchedGroups = groups.filter((g) => g.some((s) => u.skills.includes(s)));
      const have = [...new Set(groups.flat().filter((s) => u.skills.includes(s)))];
      return { user: u, score: matchedGroups.length, have, full: matchedGroups.length === groups.length };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || b.have.length - a.have.length || a.user.name.localeCompare(b.user.name, 'tr'));
  return { full: rows.filter((r) => r.full), partial: rows.filter((r) => !r.full) };
}

function peopleAnswer(q, t, ctx, offset = 0) {
  let groups = extractGroups(q);
  if (!groups.length) return null;
  const strict = has(t, /\b(sadece|yalnizca|yalniz|sirf)\b/);
  const anyMode = has(t, /\b(veya)\b|\bya da\b/);
  const labels = groups.map(groupLabel).join(' + ');
  let { full, partial } = matchPeople(groups, ctx.pool, ctx.user.id);
  if (anyMode) {
    full = [...full, ...partial];
    partial = [];
  }
  const memory = { kind: 'people', q, offset: offset + 5 };

  let text;
  let rows;
  if (full.length) {
    rows = strict || !partial.length ? full : [...full, ...partial];
    text =
      groups.length === 1
        ? `${labels} bilen ${full.length} kişi var:`
        : `${labels} yeteneklerinin hepsine sahip ${full.length} kişi var${partial.length && !strict ? `, ayrıca bir kısmına sahip ${partial.length} kişi daha` : ''}:`;
  } else if (partial.length && !strict) {
    rows = partial;
    text = `${labels} yeteneklerinin hepsine birden sahip kimse yok, ama bir kısmını bilenler var:`;
  } else {
    // Yakın alanlara bak.
    const near = [...new Set(groups.flatMap((g) => g.flatMap((s) => RELATED[s] || [])))];
    const relRes = near.length ? matchPeople([near], ctx.pool, ctx.user.id) : { full: [], partial: [] };
    if (relRes.full.length) {
      rows = relRes.full.map((r) => ({ ...r, near: true }));
      text = `Sitede ${labels} bilen kimse yok. Yakın alanlara (${near.slice(0, 4).join(', ')}) sahip olanlar:`;
    } else {
      return {
        text: `Sitede ${labels} bilen kimse yok. Yetenekler kişilerin profilinden geliyor; arkadaşların profiline yeteneklerini eklediğinde burada çıkar. İstersen ilan açıp takım arkadaşı çağırabilirsin.`,
        actions: [{ label: 'İlan aç', to: '/yeni-proje' }],
      };
    }
  }
  const shown = rows.slice(offset, offset + 5);
  if (!shown.length) return { text: 'Başka uygun kişi kalmadı. Farklı bir yetenek yazarak tekrar deneyebilirsin.' };
  const rest = rows.length - offset - shown.length;
  return {
    text: offset ? 'Devamı:' : text,
    people: shown,
    note: rest > 0 ? `${rest} kişi daha var — “daha fazla” yaz.` : undefined,
    memory,
  };
}

/* ------------------------------------------------------------------ */
/* Proje ve etkinlik arama                                             */
/* ------------------------------------------------------------------ */

const STOP = new Set(
  'bir bu su ve ile icin var mi mu midir neler nelerdir hangi hangileri bana bul goster getir ariyorum aramak istiyorum lazim proje projeler projesi ilan ilanlar etkinlik etkinlikler yaklasan olan olanlar takim sadece daha ya da veya biraz bazi hepsi tum cok en ne nerede nasil kim kimler'.split(' ')
);

function projectAnswer(q, t, ctx) {
  const groups = extractGroups(q);
  const typeRe = [
    [/teknofest/, 'TEKNOFEST'],
    [/bitirme/, 'Bitirme Projesi'],
    [/(akademik|kongre)/, 'Akademik/Kongre Çalışması'],
    [/girisim/, 'Bağımsız Girişim'],
  ];
  const type = typeRe.find(([re]) => re.test(t))?.[1];
  const recruiting = has(t, /(takim ariyor|takim arayan|ariyor|aranan|acik|katil|basvur)/);
  const words = t.split(/[^a-z0-9#+]+/).filter((w) => w.length > 3 && !STOP.has(w) && !typeRe.some(([re]) => re.test(w)));

  const scored = ctx.posts
    .map((p) => {
      const skillPool = [...(p.tags || []), ...(p.lookingFor || []).flatMap((r) => r.skills || [])];
      const hay = norm([p.title, p.summary, p.type, p.department, ...(p.technologies || []), ...skillPool].join(' '));
      let score = 0;
      groups.forEach((g) => {
        if (g.some((s) => skillPool.includes(s))) score += 2;
      });
      words.forEach((w) => {
        if (hay.includes(w)) score += 1;
      });
      return { p, score };
    })
    .filter(({ p, score }) => {
      if (type && p.type !== type) return false;
      if (recruiting && p.status !== PROJECT_STATUSES.RECRUITING) return false;
      return groups.length || words.length ? score > 0 : true;
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map(({ p }) => p);

  if (!scored.length) {
    return {
      text: 'Bu aramaya uyan proje bulamadım. Keşfet sayfasında filtreleyerek bakabilir ya da kendi ilanını açabilirsin.',
      actions: [
        { label: 'Keşfet', to: '/kesfet' },
        { label: 'İlan aç', to: '/yeni-proje' },
      ],
    };
  }
  return { text: `${scored.length} proje buldum:`, projects: scored, actions: [{ label: 'Hepsini Keşfet’te gör', to: '/kesfet' }] };
}

function eventAnswer(q, t, ctx) {
  const words = t.split(/[^a-z0-9#+]+/).filter((w) => w.length > 3 && !STOP.has(w));
  let list = ctx.events;
  if (words.length) {
    const f = list.filter((e) => {
      const hay = norm([e.title, e.club, e.category, e.location, e.campus, e.type, e.description].join(' '));
      return words.some((w) => hay.includes(w));
    });
    if (f.length) list = f;
  }
  list = list.slice(0, 4);
  if (!list.length) return { text: 'Şu an listelenmiş etkinlik yok.', actions: [{ label: 'Etkinlikler', to: '/etkinlikler' }] };
  return { text: 'Etkinlikler:', events: list, actions: [{ label: 'Tüm etkinlikler', to: '/etkinlikler' }] };
}

/* ------------------------------------------------------------------ */
/* Sayfa yönlendirme ve sık sorulan sorular                            */
/* ------------------------------------------------------------------ */

function navAnswer(t, ctx) {
  const isClubRep = ctx.user.role === 'club_rep';
  const rules = [
    [/(profil(imi|i)? (duzenle|guncelle|degistir)|bilgilerimi (duzenle|guncelle|degistir)|yetenek(lerimi)? (ekle|guncelle)|biyografi|fotograf(imi)? (degistir|ekle|yukle))/, {
      to: '/profil',
      text: 'Seni profiline götürdüm. Orada **“Profili Düzenle”** butonuna basarak adını, bölümünü, biyografini ve yeteneklerini güncelleyebilirsin. Yeteneklerini eklemek, asistanın seni takım arayanlara önermesini sağlar.',
    }],
    [/(hesab(imi|i)? sil|hesap silme|kaydimi sil)/, {
      text: 'Hesabını silmek için sağ üstteki profil resmine tıkla ve **“Hesabımı Sil ve Çık”** seçeneğini seç. Bu işlem hesabını ve paylaştığın her şeyi kalıcı siler, bu yüzden senin yerine ben yapmıyorum.',
    }],
    [/(cikis|oturumu kapat|oturum kapat)/, {
      text: 'Çıkmak için sağ üstteki profil resmine tıkla ve **“Çıkış Yap”** de. Hesabın silinmez, sonra aynı bilgilerle girebilirsin.',
    }],
    [/(parola|sifre)/, {
      text: 'Parolanı unuttuysan önce çıkış yap, giriş ekranında parola alanının altındaki **“Parolamı unuttum”** bağlantısına tıkla. E-postana kod gelir, kodu girince yeni parola belirlersin.',
    }],
    [/(yeni proje|proje paylas|proje ekle|proje olustur|ilan (ac|ver|olustur|ekle)|yeni ilan)/, {
      to: '/yeni-proje',
      text: 'Seni ilan oluşturma sayfasına götürdüm. Başlık, kısa özet, açıklama, hedef ve aradığın rolleri doldurup paylaşabilirsin.',
    }],
    [/(kulup panel|kulup yonet|temsilci panel|basvurulari (gor|incele)|duyuru (yap|ekle|olustur))/, isClubRep
      ? { to: '/kulup-paneli', text: 'Seni Kulüp Paneli’ne götürdüm. Burada kulüp adını belirleyebilir, etkinlik ve duyuru oluşturabilir, gelen başvuruları görebilirsin.' }
      : { text: 'Kulüp Paneli yalnızca **Kulüp Temsilcisi** hesaplarında görünür. Temsilci olarak kayıt olursan etkinlik açabilir ve başvuruları yönetebilirsin.' }],
    [/(etkinlik(ler)?(e| sayfasi)? (git|ac|goster)|etkinlikler (nerede|sayfasi)|etkinlik sayfasi)/, { to: '/etkinlikler', text: 'Seni Etkinlikler sayfasına götürdüm.' }],
    [/(kesfet|projeleri incele|proje ara)/, { to: '/kesfet', text: 'Seni Keşfet sayfasına götürdüm. Yetenek, tür ve duruma göre projeleri filtreleyebilirsin.' }],
    [/(ana sayfa|anasayfa|akis(a| sayfasi)?\b)/, { to: '/', text: 'Seni ana akışa götürdüm.' }],
    [/(^| )profil(im|ime|e)?( git| ac| nerede| sayfasi)?$/, { to: '/profil', text: 'Seni profiline götürdüm.' }],
  ];
  for (const [re, res] of rules) {
    if (re.test(t)) {
      const { to, text } = res;
      return { text, navigate: to, actions: to ? [{ label: 'Sayfaya git', to }] : undefined };
    }
  }
  return null;
}

function faqAnswer(t) {
  const faq = [
    [/(kod|dogrulama).*(gelmiyor|gelmedi|ulasmadi|yok)|(gelmiyor|gelmedi).*(kod|dogrulama)/, 'Doğrulama kodu birkaç saniye içinde e-postana gelir. Gelmediyse **Spam/Gereksiz** klasörüne bak, 45 saniye bekleyip **“Kodu yeniden gönder”** de ve e-postanın doğru yazıldığından emin ol (örn. ad.soyad@stu.fsm.edu.tr).'],
    [/(kulube|kulup).*(uye|basvur|katil)|(uye|basvur).*(kulup)/, 'Kulüp üyeliği için **Etkinlikler** sayfasında, kulüp temsilcisinin açtığı etkinlik kartındaki **üyelik başvurusu** butonunu kullan. Başvurun kulüp temsilcisinin panelinde görünür.'],
    [/(etkinlige|etkinlik).*(kayit|katil|basvur)|(kayit).*(etkinlik)/, 'Etkinliğe katılmak için **Etkinlikler** sayfasında etkinlik kartındaki **kayıt** butonuna bas. Kayıt olanlar kulüp temsilcisinin panelinde listelenir.'],
    [/(takima|projeye).*(katil|basvur)|(nasil).*(basvur)/, 'Bir projeye katılmak için ilanı aç, aradıkları roller bölümünden sana uyan rolü seç ve başvur ya da iletişim mesajı gönder. İlan sahibi başvuruyu görür.'],
    [/(veri(ler)?im|bilgilerim|kisisel).*(nerede|saklan|guvenli)|(nerede|nasil).*(saklan)/, 'Bilgilerin bu tarayıcıda (cihazında) saklanır, başka bir sunucuya gönderilmez. Bu yüzden başka cihazdan girdiğinde aynı veriler görünmez. Giriş doğrulama kodu ise e-posta ile gelir.'],
    [/(kim yapti|kim gelistirdi|bu site ne|site ne ise)/, 'FSMVÜ Sosyal Ağ, üniversite öğrencilerinin proje paylaşıp takım arkadaşı bulduğu, kulüplerin etkinlik ve duyuru yaptığı bir ağ. Ben de sitedeki kişileri, projeleri ve etkinlikleri bulmana yardım eden asistanım.'],
  ];
  const hit = faq.find(([re]) => re.test(t));
  return hit ? { text: hit[1] } : null;
}

/* ------------------------------------------------------------------ */
/* Sohbet                                                              */
/* ------------------------------------------------------------------ */

export const HELP_TEXT =
  'Şunlarda yardımcı olabilirim:\n• Takım arkadaşı bulma (“frontend ve UI bilen biri”)\n• Proje ve ilan arama (“TEKNOFEST projeleri”, “takım arayanlar”)\n• Yaklaşan etkinlikler\n• Sayfaya götürme (“profilimi düzenle”, “yeni ilan aç”)\n• Site soruları (kulüp başvurusu, kod gelmiyor…)';

export const SUGGESTIONS = ['Frontend bilen biri', 'Mobil ve UI tasarımı', 'Takım arayan projeler', 'Yaklaşan etkinlikler', 'Profilimi düzenle'];

export function respond(input, ctx) {
  const q = input.trim();
  const t = norm(q);
  const firstName = (ctx.user.name || '').split(' ')[0];

  // Devam sorusu: "daha fazla", "başka kimse var mı"
  if (ctx.memory?.kind === 'people' && has(t, /^(daha fazla|baska|digerleri|devami|baska var mi|baska kimse)/)) {
    const res = peopleAnswer(ctx.memory.q, norm(ctx.memory.q), ctx, ctx.memory.offset);
    if (res) return res;
  }

  if (has(t, /^(tesekkur|tesekkurler|sag ol|sagol|eyvallah|cok iyi|harika|super|mukemmel)/)) {
    return { text: 'Rica ederim! Başka bir şey lazım olursa buradayım.' };
  }
  if (has(t, /(sen kimsin|adin ne|kimsin|ne yapabilirsin|neler yapabilirsin|yardim|ne ise yariyorsun|nasil kullan)/)) {
    return { text: `Ben FSMVÜ takım arkadaşı asistanıyım. ${HELP_TEXT}` };
  }

  const nav = navAnswer(t, ctx);
  if (nav) return nav;
  const faq = faqAnswer(t);
  if (faq) return faq;

  const hasSkills = extractGroups(q).length > 0;
  const wantsPerson = has(t, /(arkadas|kisi|biri|birini|biriyle|ogrenci|uzman|kimse|kim bilir|bilen|bilir|calisan)/);
  const wantsProject = has(t, /(proje|ilan|takim ariyor|takim arayan|aranan)/) && !wantsPerson;
  const wantsEvent = has(t, /(etkinlik|hackathon|seminer|calistay|workshop|konferans|yaris)/) && !wantsPerson;

  if (wantsEvent && !hasSkills) return eventAnswer(q, t, ctx);
  if (wantsEvent && !wantsProject && has(t, /(yaklasan|neler|hangi|var mi)/)) return eventAnswer(q, t, ctx);
  if (wantsProject) return projectAnswer(q, t, ctx);

  if (hasSkills) {
    const res = peopleAnswer(q, t, ctx);
    if (res) return res;
  }

  // Selamlaşma ve günlük sohbet
  if (has(t, /(nasilsin|naber|nasil gidiyor|iyi misin)/)) {
    return { text: `İyiyim, teşekkürler ${firstName}! 😊 Sen nasılsın? ${HELP_TEXT}` };
  }
  if (has(t, /^(merhaba|selam|slm|sa|hey|hello|hi|gunaydin|iyi gunler|iyi aksamlar|iyi geceler|alo)\b/)) {
    return { text: `Merhaba ${firstName}! ${HELP_TEXT}` };
  }
  if (has(t, /(takim arkadasi|arkadas ariyorum|biri lazim|birini ariyorum|kisi ariyorum)/)) {
    return {
      text: 'Hangi yeteneğe sahip biri lazım? Örneğin “frontend”, “backend”, “mobil”, “UI tasarımı”, “veri analizi”, “yapay zekâ”, “grafik tasarım” yazabilirsin; birkaçını birlikte de yazabilirsin.',
    };
  }

  return {
    text: `Tam anlayamadım. ${HELP_TEXT}`,
  };
}
