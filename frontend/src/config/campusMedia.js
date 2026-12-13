import { t } from '../i18n';
import { tn } from '../i18n/names';
/**
 * Kampüs görselleri ve resmi tanıtım filmi.
 * Fotoğraflar FSMVÜ'nün resmi sitesindeki (fsm.edu.tr) kampüs görsellerine bağlanır.
 * Bir görsel açılmazsa sırasıyla `local` (frontend/public/campus/ içine koyduğunuz kendi dosyanız) ve
 * yerleşik illüstrasyon (`art`) devreye girer; yani sayfa hiçbir zaman boş görünmez.
 * Bir kampüse özel YouTube videosu eklemek için ilgili satıra `youtube: 'VIDEO_ID'` yazın (Kampüs sayfasında "Videoyu izle" çıkar).
 */
const OFFICIAL = 'https://www.fsm.edu.tr/resim/Dosya/';

export const CAMPUS_SLIDES = [
  {
    id: 'halic',
    get title() { return tn('Haliç Kampüsü'); }, // i18n-yok (ad tn ile çevrilir)
    photo: `${OFFICIAL}Halic_Yerleskesi2022-03-21-11-21-53am.jpg`,
    local: '/campus/halic.jpg',
    art: '/campus/halic.svg',
    get about() { return t('camp.about.halic'); },
  },
  {
    id: 'topkapi',
    get title() { return tn('Topkapı Kampüsü'); }, // i18n-yok (ad tn ile çevrilir)
    photo: `${OFFICIAL}Topkapi_Yerleskesi2022-03-21-11-22-25am.jpg`,
    local: '/campus/topkapi.jpg',
    art: '/campus/topkapi.svg',
    get about() { return t('camp.about.topkapi'); },
  },
  {
    id: 'uskudar',
    get title() { return tn('Üsküdar Kampüsü'); }, // i18n-yok (ad tn ile çevrilir)
    photo: `${OFFICIAL}Uskudar_Yerleskesi2022-03-21-11-22-33am.jpg`,
    local: '/campus/uskudar.jpg',
    art: '/campus/uskudar.svg',
    get about() { return t('camp.about.uskudar'); },
  },
  {
    id: 'gulhane',
    get title() { return tn('Gülhane Kampüsü'); }, // i18n-yok (ad tn ile çevrilir)
    photo: `${OFFICIAL}432024-02-01-04-58-16pm.jpg`,
    local: '/campus/gulhane.jpg',
    art: '/campus/gulhane.svg',
    get about() { return t('camp.about.gulhane'); },
  },
  {
    id: 'ayasofya',
    get title() { return tn('Ayasofya Kampüsü'); }, // i18n-yok (ad tn ile çevrilir)
    photo: `${OFFICIAL}Ayasofya_Yerleskesi2022-05-12-10-44-21am.jpg`,
    local: '/campus/ayasofya.jpg',
    art: '/campus/ayasofya.svg',
    get about() { return t('camp.about.ayasofya'); },
  },
];

/** FSMVÜ resmi tanıtım filmi (fsm.edu.tr ana sayfasındaki YouTube videosu). */
export const CAMPUS_FILM = {
  id: 'NOaTrN0Ih48',
  get title() { return t('film.title'); },
  channel: 'https://www.youtube.com/fsmvu',
};
