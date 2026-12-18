import type { NyangMood } from '@/characters/nyangSvg';

export const colors = {
  bg: '#FFF6EA',
  card: '#FFFFFF',
  cardWarm: '#FFEFD9',
  line: '#F1DEC4',
  text: '#5A3A22',
  textSoft: '#A18568',
  orange: '#F2A04E',
  orangeDark: '#D9822B',
  red: '#E5534B',
  redSoft: '#FFE3E0',
  green: '#6BBF8A',
  greenSoft: '#E3F5E9',
  yellowSoft: '#FFF0C2',
  blueSoft: '#E1EEFB',
};

export const FONT = 'Jua_400Regular';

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
  { key: 'praise', label: '칭찬해', value: 3, mood: 'happy', color: colors.green, soft: colors.greenSoft, cheer: (n) => `${n} 오늘 완전 잘했어! 라니가 칭찬해줄게냥~ 🎉` },
  { key: 'soso', label: '쏘쏘', value: 2, mood: 'soso', color: colors.orange, soft: colors.yellowSoft, cheer: (n) => `${n} 나쁘지 않았어. 내일은 더 건강하게 먹어보자냥!` },
  { key: 'reflect', label: '반성해', value: 1, mood: 'reflect', color: colors.red, soft: colors.redSoft, cheer: (n) => `괜찮아 ${n}... 내일 다시 하면 돼. 라니가 옆에 있을게 💪` },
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
