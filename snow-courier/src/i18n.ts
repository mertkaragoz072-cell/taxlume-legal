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
    checkpoint: 'KONTROL NOKTASI!',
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
    checkpoint: 'CHECKPOINT!',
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
