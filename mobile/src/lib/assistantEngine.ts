// @ts-nocheck
// GENERATED from frontend/src/utils/assistantEngine.js by scripts/gen-assistant.mjs — verbatim logic port (untyped on purpose).
const SKILLS: string[] = ["HTML","CSS","JavaScript","React","PHP","Python","Java","C#","SQL","Git","Unity","Frontend","Backend","Mobil Yazılım","Veri Analizi","Yapay Zekâ","Görüntü İşleme","Siber Güvenlik","DevOps","AutoCAD","SolidWorks","MATLAB","ANSYS","Statik","Dinamik","Teknik Resim","Malzeme Bilgisi","Devre Tasarımı","Gömülü Sistemler","Arduino","PLC & Otomasyon","3D Baskı & Prototipleme","Metraj & Şantiye","Ürün Tasarımı","Photoshop","Illustrator","SketchUp","Revit","Rhino","3ds Max","Figma","İllüstrasyon","Grafik Tasarım","UI/UX Tasarım","Maket","Sanat Yönetimi","Fotoğraf & Video Kurgu","Şehir Planlama","Hukuki Araştırma","Makale Yazımı","Teknik Yazarlık","Proje Yönetimi","Araştırma Yöntemleri","İstatistik (SPSS)","Anket & Saha Çalışması","Psikolojik Danışmanlık","Eğitim Materyali Tasarımı","Arapça & Çeviri","Topluluk Önünde Konuşma","Etkinlik Organizasyonu","Sosyal Medya & İçerik","Sunum Hazırlama"];

/**
 * Takım arkadaşı asistanının "beyni": yazılan cümleyi anlayıp cevap üretir.
 * Yapay zekâ servisi kullanmaz (ücretsiz, hızlı, internetsiz çalışır); kurallar ve kelime eşleşmesiyle çalışır.
 * Saf fonksiyonlardan oluşur, ekran bağımlılığı yoktur.
 */

export const norm = (s) =>
  String(s || '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9#+/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Konuşma dilindeki ifadeler → "bunlardan herhangi biri olur" yetenek grupları.
const ALIASES = [
  [/\b(tasarim|tasarimci|ui|ux|arayuz|figma)\b/, ['UI/UX Tasarım', 'Figma', 'Grafik Tasarım']],
  [/\b(grafik|logo|afis|illustrator|photoshop)\b/, ['Grafik Tasarım', 'Photoshop', 'Illustrator']],
  [/\b(mobil|android|ios|flutter|uygulama)\b/, ['Mobil Yazılım']],
  [/\b(web|front ?end|react|html|css|javascript|js|site)\b/, ['Frontend', 'React', 'JavaScript', 'HTML', 'CSS']],
  [/\b(back ?end|sunucu|api|veritabani|sql|node)\b/, ['Backend', 'SQL']],
  [/\b(yapay zeka|ai|makine ogrenmesi|ogrenme|derin ogrenme)\b/, ['Yapay Zekâ']],
  [/\b(veri|data|analiz|istatistik)\b/, ['Veri Analizi', 'İstatistik (SPSS)']],
  [/\b(siber|guvenlik|hack)\b/, ['Siber Güvenlik']],
  [/\b(yazilimci|yazilim|kodlama|programci|developer|gelistirici|kod)\b/, ['Frontend', 'Backend', 'Mobil Yazılım']],
  [/\b(yazar|makale|rapor|dokuman|yazim)\b/, ['Teknik Yazarlık', 'Makale Yazımı']],
  [/\b(yonetim|yonetici|koordinasyon|lider|proje yoneticisi)\b/, ['Proje Yönetimi']],
  [/\b(gomulu|arduino|elektronik|devre)\b/, ['Gömülü Sistemler', 'Arduino', 'Devre Tasarımı']],
  [/\b(goruntu isleme|kamera)\b/, ['Görüntü İşleme']],
  [/\b(video|kurgu|fotograf|montaj)\b/, ['Fotoğraf & Video Kurgu']],
  [/\b(sunum)\b/, ['Sunum Hazırlama']],
  [/\b(sosyal medya|icerik)\b/, ['Sosyal Medya & İçerik']],
  [/\b(etkinlik organizasyon|organizasyon)\b/, ['Etkinlik Organizasyonu']],
  [/\b(hukuk|sozlesme)\b/, ['Hukuki Araştırma']],
  [/\b(cad|autocad|solidworks|makine|3d|prototip|maket)\b/, ['AutoCAD', 'SolidWorks', '3D Baskı & Prototipleme']],
];

/** Cümledeki yetenek gruplarını çıkarır. Her grup içinde "herhangi biri yeter"; gruplar arasında "hepsi". */
export function extractGroups(text) {
  const t = norm(text);
  const tokens = new Set(t.split(' ').filter(Boolean));
  const direct = [];
  SKILLS.forEach((skill) => {
    const n = norm(skill);
    if (n.length <= 4 ? tokens.has(n) : t.includes(n)) direct.push(skill);
  });
  const groups = direct.map((s) => [s]);
  ALIASES.forEach(([re, list]) => {
    if (!re.test(t)) return;
    if (list.some((s) => direct.includes(s))) return; // kullanıcı zaten kendi yazdığı yeteneği söyledi
    if (groups.some((g) => g.some((s) => list.includes(s)))) return; // aynı konu zaten gruplandı
    groups.push(list);
  });
  return groups;
}

const labelOf = (group) => (group.or ? group.join(' / ') : group[0]);

function scoreUser(u, groups) {
  const have = [];
  groups.forEach((g) => {
    const hit = g.find((s) => u.skills?.includes(s));
    if (hit) have.push(hit);
  });
  return have;
}

const CAPS = [
  'Takım arkadaşı bulma (“React bilen biri”)',
  'Takım arayan projeleri bulma (“backend arayan proje”)',
  'Kampüs etkinliklerini gösterme',
  'Sitede bir yere yönlendirme (“profilimi düzenle”)',
  'Kayıt, giriş, parola ve hesap sorularını yanıtlama',
];

const HELP_CHIPS = ['Frontend bilen biri', 'Takım arayan projeler', 'Profilimi düzenle', 'Yaklaşan etkinlikler'];

function peopleReply(groups, { pool, selfId, exactOnly, shown = [] }) {
  const scored = pool
    .filter((u) => u.id !== selfId && Array.isArray(u.skills))
    .map((u) => ({ user: u, have: scoreUser(u, groups) }))
    .filter((m) => m.have.length > 0)
    .sort((a, b) => b.have.length - a.have.length || a.user.name.localeCompare(b.user.name, 'tr'));

  const exact = scored.filter((m) => m.have.length === groups.length);
  const wantedLabel = groups.map(labelOf).join(' + ');
  const base = exactOnly || exact.length > 0 ? exact : scored;
  const fresh = base.filter((m) => !shown.includes(m.user.id));
  const page = fresh.slice(0, 3);
  const memory = { type: 'people', groups, exactOnly, shown: [...shown, ...page.map((m) => m.user.id)] };

  if (scored.length === 0) {
    return {
      text: `Sitede “${wantedLabel}” yeteneğine sahip kimse yok. Yeteneği daha genel yazmayı deneyebilirsin, ya da “Yeni ilan aç” ile ilan verip takım arkadaşlarının sana gelmesini sağlayabilirsin.`,
      links: [{ to: '/yeni-proje', label: 'Yeni ilan aç' }],
      chips: ['Takım arayan projeler'],
    };
  }
  if (exactOnly && exact.length === 0) {
    return {
      text: `Sadece “${wantedLabel}” bilen kimse bulamadım. ${scored.length} kişi bu alanlardan en az birine sahip, istersen onları göstereyim.`,
      chips: ['Kısmen uyanları göster'],
      memory: { ...memory, exactOnly: false, shown },
    };
  }
  if (page.length === 0) {
    return { text: 'Bu aramaya uyan başka kimse kalmadı. Başka bir yetenek dener misin?', chips: HELP_CHIPS.slice(0, 2) };
  }
  let head;
  if (shown.length) head = `Devamı burada (${page.length} kişi daha):`;
  else if (exact.length > 0) head = `${exactOnly ? 'Sadece ' : ''}“${wantedLabel}” için sitede ${exact.length} uygun kişi buldum:`;
  else head = `“${wantedLabel}” alanlarının hepsine sahip kimse yok; en yakın ${Math.min(3, base.length)} kişi:`;
  const more = base.length - memory.shown.length;
  return { text: head, people: page, memory, chips: more > 0 ? ['Daha fazla göster'] : [] };
}

function projectReply(groups, { projects, selfId }) {
  const open = projects.filter((p) => p.ownerId !== selfId && p.status?.toLowerCase().includes('takım'));
  const scored = open
    .map((p) => {
      const roles = (p.lookingFor || []).filter((r) => groups.length === 0 || groups.some((g) => g.some((s) => r.skills?.includes(s))));
      return { project: p, roles };
    })
    .filter((m) => m.roles.length > 0)
    .slice(0, 3);
  if (!scored.length) {
    return {
      text: groups.length
        ? `“${groups.map(labelOf).join(', ')}” arayan açık bir proje bulamadım. Keşfet sayfasından tüm projelere göz atabilirsin.`
        : 'Şu an takım arayan açık proje görünmüyor.',
      links: [{ to: '/kesfet', label: 'Projeleri keşfet' }],
    };
  }
  return {
    text: groups.length ? `“${groups.map(labelOf).join(', ')}” arayan ${scored.length} proje buldum:` : 'Takım arayan projeler:',
    projects: scored,
    links: [{ to: '/kesfet', label: 'Tüm projeler' }],
  };
}

function eventsReply(ctx = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const list = (ctx.events || [])
    .filter((e) => !e.dateISO || e.dateISO >= today)
    .sort((a, b) => String(a.dateISO).localeCompare(String(b.dateISO)))
    .slice(0, 3);
  if (!list.length) {
    return {
      text: 'Şu an yaklaşan bir etkinlik görünmüyor. Kulüpler yeni etkinlik eklediğinde Etkinlikler sayfasında yer alır.',
      links: [{ to: '/etkinlikler', label: 'Etkinlikler' }],
    };
  }
  return {
    text: 'Yaklaşan kampüs etkinlikleri:',
    events: list,
    links: [{ to: '/etkinlikler', label: 'Tüm etkinlikler' }],
  };
}

// Sayfa / site yardımı kuralları (sırayla denenir).
const HELP_RULES = [
  {
    re: /\b(profil\w*|bilgi\w*|yetenek\w*|biyografi\w*|bio|fotograf\w*|resim\w*|hakkimda)\b.*\b(duzenle\w*|degistir\w*|guncelle\w*|ekle\w*|cikar\w*|sil\w*)|\b(duzenle\w*|degistir\w*|guncelle\w*)\b.*\b(profil\w*|yetenek\w*|bilgi\w*)/,
    reply: () => ({
      text: 'Profilini düzenleyebilirsin: ad, bölüm, yetenekler, biyografi ve bağlantılarını güncelleyebilirsin. Yeteneklerini eklersen asistan seni başkalarına önerir.',
      links: [{ to: '/profil?duzenle=1', label: 'Profilimi düzenle' }],
    }),
  },
  {
    re: /\b(hesab\w*|profil\w*)\b.*\bsil\w*|\bsil\w*\b.*\bhesab\w*/,
    reply: () => ({
      text: 'Hesabını silmek için sağ üstteki profil resmine tıkla, açılan menüden “Hesabımı Sil ve Çık” seç. Bu işlem hesabını ve paylaşımlarını kalıcı olarak siler. Sadece çıkış yapmak istiyorsan “Çıkış Yap”ı kullan.',
    }),
  },
  {
    re: /\b(cikis|oturum\w*)\b.*\b(yap\w*|kapat\w*|nasil|nerede)\b|\bcikis yap|\boturumu kapat/,
    reply: () => ({ text: 'Çıkış için sağ üstteki profil resmine tıkla ve “Çıkış Yap”ı seç. Bilgisayarda sol menünün altındaki ok simgesi de aynı işi yapar.' }),
  },
  {
    re: /\b(parola\w*|sifre\w*)/,
    reply: () => ({
      text: 'Parolanı unuttuysan giriş ekranında “Parolamı unuttum”a bas: e-postana 6 haneli kod gelir, doğrulayınca yeni parolanı belirlersin. Parolanı değiştirmek istiyorsan önce çıkış yapıp aynı yolu kullanabilirsin.',
    }),
  },
  {
    re: /(kod|dogrulama|mail|e posta|eposta).*(gelmedi|gelmiyor|ulasmadi|nerde|nerede|yok)|gelmedi/,
    reply: () => ({
      text: 'Kod gelmediyse: önce e-postanın Gereksiz/Spam klasörüne bak. Kod gönderildikten sonra 45 saniye beklemen gerekir, sonra “Tekrar gönder” ile yenisini isteyebilirsin. Kod 2 dakika geçerlidir; e-postayı doğru yazdığından da emin ol.',
    }),
  },
  {
    re: /\b(proje\w*|ilan\w*)\b.*\b(paylas\w*|ac|acmak|acayim|acsam|acabilir\w*|olustur\w*|ekle\w*|yayinla\w*|nasil)\b|\byeni (proje|ilan)|\bpaylas\w*.*\bproje/,
    reply: () => ({
      text: 'Yeni proje ilanı için formu doldurman yeterli. Dikkat edilecekler: başlık ve kısa açıklama boş bırakılamaz, ayrıntılı açıklama en az 40 karakter olmalı; en az bir etiket seç. “Takım Arıyor” durumunda aradığın rolleri de yazmalısın.',
      links: [{ to: '/yeni-proje', label: 'Yeni proje paylaş' }],
    }),
  },
  {
    re: /\bkulup\w*\b.*\b(basvur\w*|uye\w*|katil\w*|nasil)\b|\buye ol\b|\bkulube\b/,
    reply: ({ isClubRep }) => ({
      text: isClubRep
        ? 'Kulüp temsilcisi olarak gelen üyelik başvurularını Kulüp Paneli’nden görüp değerlendirebilirsin.'
        : 'Bir kulübe başvurmak için Etkinlikler sayfasında o kulübün etkinliğini aç; kulüp temsilcisinin açtığı etkinliklerde üyelik başvurusu butonu bulunur.',
      links: isClubRep ? [{ to: '/kulup-paneli', label: 'Kulüp Paneli' }] : [{ to: '/etkinlikler', label: 'Etkinlikler' }],
    }),
  },
  {
    re: /\betkinlik\w*\b.*\b(ac|acmak|acayim|acsam|acabilir\w*|olustur\w*|duyuru\w*|ekle\w*|yonet\w*)\b|\bduyuru|\bkulup panel/,
    reply: ({ isClubRep }) =>
      isClubRep
        ? { text: 'Etkinlik açmak ve duyuru paylaşmak için Kulüp Paneli’ni kullan.', links: [{ to: '/kulup-paneli', label: 'Kulüp Paneli' }] }
        : { text: 'Etkinlik açma ve duyuru paylaşma yetkisi kulüp temsilcisi hesaplarında. Etkinliklere ise Etkinlikler sayfasından katılabilirsin.', links: [{ to: '/etkinlikler', label: 'Etkinlikler' }] },
  },
  {
    re: /\b(etkinlik\w*|hackathon|teknofest|seminer\w*|workshop|konferans\w*)/,
    reply: (c) => eventsReply(c),
  },
  {
    re: /\bbildirim/,
    reply: () => ({ text: 'Bildirimlerini üst çubuktaki zil simgesinden görebilirsin.' }),
  },
  {
    re: /\b(kesfet\w*|proje\w*)\b.*\b(ara|arama|bul|gor|goster\w*|listele\w*|filtrele\w*)\b|\btum proje|\bprojeleri\b/,
    reply: () => ({
      text: 'Keşfet sayfasında projeleri yeteneğe, türe ve bölüme göre filtreleyebilirsin.',
      links: [{ to: '/kesfet', label: 'Keşfet' }],
    }),
  },
  {
    re: /\b(ana ?sayfa|akis|ana ekran)\b/,
    reply: () => ({ text: 'Ana akışta kulüp duyuruları, öne çıkan projeler ve etkinlikler var.', links: [{ to: '/', label: 'Akışa git' }] }),
  },
  {
    re: /^(profilim|profil|profile git)$/,
    reply: () => ({ text: 'İşte profilin:', links: [{ to: '/profil', label: 'Profilim' }] }),
  },
];

const GREETING = /\b(selam|slm|merhaba|mrb|hey|hello|gunaydin|iyi aksamlar|iyi gunler|naber|nasilsin|nasil gidiyor|sa|as)\b/;
const THANKS = /(tesekkur|sagol|sag ol|eyvallah|saol)/;
const HELPME = /(kimsin|nesin|ne yapabilirsin|neler yapabilirsin|yardim|nasil kullan|ne ise yarar|ne isi yapar)/;
const PEOPLE_WORDS = /(takim arkadasi|arkadas|kisi|biri|birini|birisi|ogrenci|kimse|eleman|uye)/;
const SEARCH_WORDS = /(ariyorum|ariyoruz|lazim|gerek|bul|goster|var mi|bilen|biliyor|olan|ile ilgili|konusunda|yapabilen)/;

function findPerson(t, pool, selfId) {
  const words = t.split(' ').filter((w) => w.length >= 3);
  if (!words.length) return null;
  const hits = pool.filter((u) => {
    if (u.id === selfId) return false;
    const parts = norm(u.name).split(' ').filter((p) => p.length >= 3);
    return parts.filter((p) => words.includes(p)).length >= (parts.length > 1 && words.length > 1 ? 1 : 1) &&
      parts.some((p) => words.includes(p));
  });
  return hits.length && hits.length <= 3 ? hits : null;
}

function departmentPeople(t, pool, selfId) {
  const depts = [...new Set(pool.map((u) => u.department).filter(Boolean))];
  const hit = depts.find((d) => {
    const first = norm(d).split(' ')[0];
    return first.length >= 5 && t.split(' ').some((w) => w === first || (w.length >= 5 && w.startsWith(first)));
  });
  if (!hit) return null;
  const list = pool.filter((u) => u.department === hit && u.id !== selfId).slice(0, 3).map((u) => ({ user: u, have: (u.skills || []).slice(0, 3) }));
  return list.length ? { text: `${hit} bölümünden öne çıkan kişiler:`, people: list } : null;
}

/**
 * @param {string} query  kullanıcının yazdığı metin
 * @param {{pool:Array, projects:Array, selfId:string, isClubRep:boolean, memory?:object}} ctx
 */
export function respond(query, ctx) {
  const t = norm(query);
  const { pool, projects, selfId, isClubRep, memory } = ctx;
  if (!t) return { text: 'Bir şeyler yazar mısın? Örneğin “React bilen biri” ya da “profilimi düzenle”.', chips: HELP_CHIPS };

  // Önceki aramanın devamı
  if (memory?.type === 'people') {
    if (/^(daha fazla|devam|baska|baska var mi|diger|digerleri|daha|fazla goster|hepsi)/.test(t)) {
      return peopleReply(memory.groups, { pool, selfId, exactOnly: memory.exactOnly, shown: memory.shown });
    }
    if (/(kismen|yakin|en az biri|uyanlari)/.test(t)) {
      return peopleReply(memory.groups, { pool, selfId, exactOnly: false, shown: [] });
    }
  }

  if (THANKS.test(t) && t.split(' ').length <= 4) return { chat: true, text: 'Rica ederim! Başka bir takım arkadaşı ya da sayfa lazım olursa yaz. 🙂', chips: HELP_CHIPS.slice(0, 3) };
  if (HELPME.test(t)) {
    return { text: `Ben takım arkadaşı asistanıyım. Şunlarda yardımcı olabilirim:\n• ${CAPS.join('\n• ')}`, chips: HELP_CHIPS };
  }

  const isGreeting = GREETING.test(t);
  let groups = extractGroups(t);
  // “veri analizi veya siber güvenlik”: biri yeterli → tek grup
  if (groups.length > 1 && /( veya | ya da | yada )/.test(` ${t} `)) {
    const merged = [...new Set(groups.flat())];
    merged.or = true;
    groups = [merged];
  }
  const hasWho = PEOPLE_WORDS.test(t) || SEARCH_WORDS.test(t);

  if (/(nasilsin|naber|nasil gidiyor)/.test(t) && groups.length === 0 && t.split(' ').length <= 4) {
    return {
      chat: true,
      text: 'İyiyim, teşekkürler! 🙂 Sen nasılsın? Bir takım arkadaşı ya da rol arıyorsan yetenekleri yaz (örn. “React ve UI tasarımı”), sitede bir yere gitmek istersen onu söyle.',
      chips: HELP_CHIPS,
    };
  }
  if (isGreeting && groups.length === 0 && t.split(' ').length <= 5) {
    return {
      chat: true,
      text: 'Selam! 👋 Ben FSMVÜ takım arkadaşı asistanıyım. Nasıl bir takım arkadaşı ya da rol arıyorsun? Yetenekleri yaz (örn. “React ve UI tasarımı”), sana sitedeki uygun kişileri göstereyim. Sitede bir yeri bulmak istersen de söyle.',
      chips: HELP_CHIPS,
    };
  }

  // Sayfa/site yardımı (yeteneksiz cümleler ya da net yönlendirme kalıpları)
  for (const rule of HELP_RULES) {
    if (rule.re.test(t)) {
      const wantsPeople = groups.length > 0 && hasWho && !/(proje|ilan|etkinlik|profil|parola|sifre)/.test(t);
      if (!wantsPeople) return rule.reply({ isClubRep, events: ctx.events });
    }
  }

  // Proje arama
  if (
    /(proje|ilan)/.test(t) &&
    !PEOPLE_WORDS.test(t.replace(/proje arkadasi/, '')) &&
    (groups.length > 0 || /\b(arayan|ariyor\w*|lazim|takim|katil\w*|basvur\w*|acik|var mi|hangi)\b/.test(t))
  ) {
    return projectReply(groups, { projects, selfId });
  }

  // Kişi arama (yetenekle)
  if (groups.length > 0) {
    const exactOnly = /(sadece|yalniz|yalnizca|tek)/.test(t);
    return peopleReply(groups, { pool, selfId, exactOnly });
  }

  // İsimle kişi arama
  const person = findPerson(t, pool, selfId);
  if (person) {
    return {
      text: person.length === 1 ? 'Bu kişiyi buldum:' : 'Bu isimle eşleşen kişiler:',
      people: person.map((u) => ({ user: u, have: (u.skills || []).slice(0, 3) })),
    };
  }

  // Bölüme göre
  const dept = departmentPeople(t, pool, selfId);
  if (dept) return dept;

  // Rol belirtilmemiş genel arayış
  if (PEOPLE_WORDS.test(t) || /(arıyorum|ariyorum|takim)/.test(t)) {
    return {
      unsure: true,
      text: 'Ne tür bir takım arkadaşı arıyorsun? Bir yetenek ya da rol yaz (frontend, mobil, UI tasarım, veri analizi, yapay zekâ, grafik tasarım…). İstersen aşağıdakilerden birini seç.',
      chips: ['Frontend bilen biri', 'Grafik tasarımcı', 'Veri analizi', 'Yapay zekâ'],
    };
  }

  if (isGreeting) {
    return { chat: true, text: 'Merhaba! Nasıl yardımcı olabilirim? Takım arkadaşı arayabilir ya da sitede bir yere gitmene yardım edebilirim.', chips: HELP_CHIPS };
  }

  return {
    unsure: true,
    text: 'Bunu tam anlayamadım. Takım arkadaşı için bir yetenek yazabilir (“backend bilen biri”) ya da sitede bir yeri sorabilirsin (“profilimi düzenle”, “etkinlikler”).',
    chips: HELP_CHIPS,
  };
}

/**
 * Yapay zekâ katmanının ({reply, action, search}) cevabını, sitedeki gerçek verilerle (kişi/proje) zenginleştirir.
 * Yapay zekâ sadece "ne aranacak / nereye gidilecek" kararını verir; kişileri ve projeleri site kendisi bulur.
 */
export function respondFromAI(ai, ctx) {
  const out = { text: ai.reply };
  const skills = ai.search?.skills || [];
  if (ai.search && skills.length) {
    const groups = skills.map((s) => [s]);
    const found =
      ai.search.mode === 'projects'
        ? projectReply(groups, ctx)
        : peopleReply(groups, { pool: ctx.pool, selfId: ctx.selfId, exactOnly: ai.search.only });
    Object.assign(out, { people: found.people, projects: found.projects, memory: found.memory });
    if (found.people || found.projects) out.text = `${ai.reply}`;
    else out.text = `${ai.reply}\n\n${found.text}`;
    if (found.links) out.links = found.links;
    if (found.chips?.length) out.chips = found.chips;
  }
  if (ai.action) out.links = [{ to: ai.action.to, label: ai.action.label }, ...(out.links || [])];
  return out;
}
