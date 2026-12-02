export type Lang = 'tr' | 'en';

const STR = {
  tr: {
    title1: 'KAR',
    title2: 'KURYESİ',
    tagline: 'Hediyeleri zamanında ulaştır!',
    play: 'OYNA',
    best: 'En iyi',
    score: 'Skor',
    distance: 'Mesafe',
    coins: 'Altın',
    paused: 'DURAKLATILDI',
    resume: 'Devam Et',
    restart: 'Yeniden Başla',
    home: 'Ana Menü',
    gameOver: 'OYUN BİTTİ',
    newBest: 'YENİ REKOR!',
    retry: 'TEKRAR DENE',
    orderTaken: 'SİPARİŞ ALINDI!',
    delivered: 'TESLİM EDİLDİ!',
    missed: 'DÜKKANI KAÇIRDIN!',
    findShop: 'Dükkanı bul',
    deliveries: 'Teslimat',
    hintOrder: 'Siparişi al, teslim et',
    item0: 'Pizza',
    item1: 'Çay',
    item2: 'Pasta',
    item3: 'Simit',
    item4: 'Hediye',
    hintMove: 'Şerit değiştir',
    hintJump: 'Zıpla',
    hintDuck: 'Eğil',
    loading: 'Yükleniyor…',
    sound: 'Ses',
    studio: 'Karagöz Studios',
    meters: 'm',
  },
  en: {
    title1: 'SNOW',
    title2: 'COURIER',
    tagline: 'Deliver the gifts on time!',
    play: 'PLAY',
    best: 'Best',
    score: 'Score',
    distance: 'Distance',
    coins: 'Gold',
    paused: 'PAUSED',
    resume: 'Resume',
    restart: 'Restart',
    home: 'Home',
    gameOver: 'GAME OVER',
    newBest: 'NEW BEST!',
    retry: 'TRY AGAIN',
    orderTaken: 'ORDER TAKEN!',
    delivered: 'DELIVERED!',
    missed: 'MISSED THE SHOP!',
    findShop: 'Find a shop',
    deliveries: 'Deliveries',
    hintOrder: 'Pick up orders, deliver them',
    item0: 'Pizza',
    item1: 'Tea',
    item2: 'Cake',
    item3: 'Bagel',
    item4: 'Gift',
    hintMove: 'Change lane',
    hintJump: 'Jump',
    hintDuck: 'Duck',
    loading: 'Loading…',
    sound: 'Sound',
    studio: 'Karagöz Studios',
    meters: 'm',
  },
} as const;

export type StrKey = keyof (typeof STR)['tr'];

export function detectLang(): Lang {
  try {
    const l = (navigator.language || 'en').toLowerCase();
    return l.startsWith('tr') ? 'tr' : 'en';
  } catch {
    return 'en';
  }
}

export const t = (lang: Lang, key: StrKey): string => STR[lang][key];
