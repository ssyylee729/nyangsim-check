import type { NyangAccessory, NyangMood } from '@/characters/nyangSvg';

/** 화면에서 쓰는 색 한 벌. 테마마다 값만 다르다. */
export type Palette = {
  bg: string;
  card: string;
  /** 동그란 버튼, 칩 안쪽 같은 살짝 진한 바탕 */
  cardWarm: string;
  line: string;
  text: string;
  textSoft: string;
  /** 입력창, 목록 줄의 바탕 */
  field: string;
  /** 취소 같은 보조 버튼 바탕 */
  neutralBtn: string;
  switchOff: string;
  /** 팝업이 뜰 때 화면 위에 덮는 반투명 바탕 */
  overlay: string;
  accent: string;
  accentDark: string;
  accentSoft: string;
  red: string;
  redSoft: string;
  green: string;
  greenSoft: string;
};

/** 테마가 바뀌어도 뜻이 변하지 않는 색 (경고, 달성) */
const SIGNAL = { red: '#E5534B', redSoft: '#FFE3E0', green: '#6BBF8A', greenSoft: '#E3F5E9' };

export type ThemeKey = 'orange' | 'pink' | 'blue' | 'green' | 'purple';
export const DEFAULT_THEME: ThemeKey = 'orange';

export const THEMES: Record<ThemeKey, { label: string; colors: Palette }> = {
  orange: {
    label: '주황',
    colors: {
      bg: '#FFF6EA',
      card: '#FFFFFF',
      cardWarm: '#FFEFD9',
      line: '#F1DEC4',
      text: '#5A3A22',
      textSoft: '#A18568',
      field: '#FFFBF4',
      neutralBtn: '#EFE4D3',
      switchOff: '#E5D8C5',
      overlay: 'rgba(255, 246, 234, 0.96)',
      accent: '#F2A04E',
      accentDark: '#D9822B',
      accentSoft: '#FFF0C2',
      ...SIGNAL,
    },
  },
  pink: {
    label: '분홍',
    colors: {
      bg: '#FFF1F4',
      card: '#FFFFFF',
      cardWarm: '#FFE3EA',
      line: '#F4D3DB',
      text: '#5E3A45',
      textSoft: '#A8808C',
      field: '#FFFAFB',
      neutralBtn: '#F3E3E8',
      switchOff: '#E8D5DB',
      overlay: 'rgba(255, 241, 244, 0.96)',
      accent: '#EC7A9A',
      accentDark: '#D45C7F',
      accentSoft: '#FFE4EC',
      ...SIGNAL,
    },
  },
  blue: {
    label: '하늘',
    colors: {
      bg: '#EEF6FD',
      card: '#FFFFFF',
      cardWarm: '#DCEBF8',
      line: '#CFE0F0',
      text: '#2E4256',
      textSoft: '#7A92A8',
      field: '#F8FBFE',
      neutralBtn: '#E1ECF5',
      switchOff: '#D3DEE8',
      overlay: 'rgba(238, 246, 253, 0.96)',
      accent: '#5AA5E0',
      accentDark: '#3A86C4',
      accentSoft: '#DDEEFB',
      ...SIGNAL,
    },
  },
  green: {
    label: '초록',
    colors: {
      bg: '#F1F8EE',
      card: '#FFFFFF',
      cardWarm: '#E1F0DA',
      line: '#D3E5CB',
      text: '#34462F',
      textSoft: '#819A78',
      field: '#FAFDF8',
      neutralBtn: '#E4EEDF',
      switchOff: '#D6E2D0',
      overlay: 'rgba(241, 248, 238, 0.96)',
      accent: '#7DBB5E',
      accentDark: '#5E9F43',
      accentSoft: '#E8F5D8',
      ...SIGNAL,
    },
  },
  purple: {
    label: '보라',
    colors: {
      bg: '#F6F1FC',
      card: '#FFFFFF',
      cardWarm: '#EADFF7',
      line: '#DDD0EE',
      text: '#43355A',
      textSoft: '#9183AA',
      field: '#FCFAFF',
      neutralBtn: '#E9E2F3',
      switchOff: '#DCD3E8',
      overlay: 'rgba(246, 241, 252, 0.96)',
      accent: '#9B7AD6',
      accentDark: '#7C58BC',
      accentSoft: '#EBE1FA',
      ...SIGNAL,
    },
  },
};

/** 라니 점수 색은 테마와 상관없이 고정 (칭찬=초록, 쏘쏘=노랑, 반성=빨강) */
const SOSO = { color: '#F2A04E', soft: '#FFF0C2' };

export const FONT = 'Jua_400Regular';

/** 라니 옷장. days 가 작은 순서로 둔다 (다음 옷 안내와 새 옷 선물이 이 순서에 기대고 있다). 최장 연속 기록일이 days 에 닿으면 열리고, 한 번 열린 옷은 기록을 고쳐도 사라지지 않는다. */
export const ACCESSORIES: { key: NyangAccessory; label: string; emoji: string; days: number; gift: (n: string) => string }[] = [
  { key: 'ribbon', label: '리본', emoji: '🎀', days: 3, gift: (n) => `${n} 3일 연속이야! 선물로 리본을 달아줄게냥 🎀` },
  { key: 'glasses', label: '안경', emoji: '👓', days: 5, gift: (n) => `${n} 5일 연속! 똑똑해 보이는 안경을 써볼게냥 👓` },
  { key: 'hat', label: '모자', emoji: '🎩', days: 7, gift: (n) => `${n} 일주일 연속이라니! 멋진 모자를 선물할게냥 🎩` },
  { key: 'bowtie', label: '나비넥타이', emoji: '👔', days: 10, gift: (n) => `${n} 10일 연속! 신사답게 나비넥타이를 맸다냥 🎩` },
  { key: 'scarf', label: '목도리', emoji: '🧣', days: 14, gift: (n) => `${n} 2주 연속! 따뜻한 목도리를 둘러줄게냥 🧣` },
  { key: 'sunglasses', label: '선글라스', emoji: '🕶️', days: 21, gift: (n) => `${n} 21일 연속이라니, 멋쟁이! 선글라스는 라니의 선물이다냥 😎` },
  { key: 'crown', label: '왕관', emoji: '👑', days: 30, gift: (n) => `${n} 30일 연속이야!! 라니가 왕관을 바친다냥 👑` },
];

export type Slot = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'night';

export const DEFAULT_NICKNAME = '엄마';
export const NICKNAME_MAX = 10;
/** 라니는 남자 고양이라서 누나/형으로 부른다 */
export const NICKNAME_PRESETS = ['엄마', '아빠', '누나', '형', '이모', '삼촌', '집사'];

/** 매일 지킬 습관은 이 개수까지만 만들 수 있다 (화면이 복잡해지지 않게) */
export const HABIT_MAX = 5;
export const HABIT_NAME_MAX = 12;
export const HABIT_EMOJIS = ['💧', '💊', '🧘', '🚶', '🥗', '🛌', '📖', '🦷', '🏃', '☀️', '🍎', '🧴'];

export const SLOTS: { key: Slot; label: string; hint: (n: string) => string }[] = [
  { key: 'morning', label: '아침', hint: (n) => `${n}, 아침은 먹었어? 굶으면 안 돼!` },
  { key: 'lunch', label: '점심', hint: () => '행복한 점심시간! 건강하게 먹어줘' },
  { key: 'afternoon', label: '오후', hint: (n) => `${n} 오후 간식 먹었으면 라니한테만 살짝 말해봐` },
  { key: 'dinner', label: '저녁', hint: (n) => `${n} 저녁은 꼭 챙겨 먹어야 돼! 건강하게!` },
  { key: 'night', label: '밤', hint: () => '밤에 뭐 먹었는지 라니한테 솔직하게...' },
];

export type Score = 'praise' | 'soso' | 'reflect';

export const SCORES: {
  key: Score;
  label: string;
  value: number;
  mood: NyangMood;
  color: string;
  soft: string;
  cheer: (n: string) => string;
}[] = [
  { key: 'praise', label: '칭찬해', value: 3, mood: 'happy', color: SIGNAL.green, soft: SIGNAL.greenSoft, cheer: (n) => `${n} 오늘 완전 잘했어! 라니가 칭찬해줄게냥~ 🎉` },
  { key: 'soso', label: '쏘쏘', value: 2, mood: 'soso', color: SOSO.color, soft: SOSO.soft, cheer: (n) => `${n} 나쁘지 않았어. 내일은 더 건강하게 먹어보자냥!` },
  { key: 'reflect', label: '반성해', value: 1, mood: 'reflect', color: SIGNAL.red, soft: SIGNAL.redSoft, cheer: (n) => `괜찮아 ${n}... 내일 다시 하면 돼. 라니가 옆에 있을게 💪` },
];

export const scoreInfo = (s: Score | null | undefined) => SCORES.find((x) => x.key === s) ?? null;

/** 평균 점수(1~3)를 가장 가까운 점수 단계로 바꿔서 얼굴/색을 고른다. */
export function scoreFromAverage(avg: number) {
  if (avg >= 2.5) return SCORES[0];
  if (avg >= 1.75) return SCORES[1];
  return SCORES[2];
}

export type ReminderKey = 'morning' | 'lunch' | 'dinner' | 'night';

export type Reminder = { key: ReminderKey; hour: number; minute: number; enabled: boolean };

export const REMINDER_LABELS: Record<ReminderKey, string> = {
  morning: '아침 체크',
  lunch: '점심 체크',
  dinner: '저녁 체크',
  night: '밤 냥심고백 체크',
};

export const DEFAULT_REMINDERS: Reminder[] = [
  { key: 'morning', hour: 8, minute: 0, enabled: true },
  { key: 'lunch', hour: 13, minute: 0, enabled: true },
  { key: 'dinner', hour: 18, minute: 0, enabled: true },
  { key: 'night', hour: 22, minute: 0, enabled: true },
];

export const formatTime = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
