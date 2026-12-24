import { addDays, fromKey } from '@/lib/dates';

export type StreakInfo = {
  /** 지금 이어지는 연속 기록일. 오늘 기록 전이면 어제까지 이어진 걸로 센다. */
  current: number;
  /** 지금까지 가장 길었던 연속 기록일 */
  longest: number;
  /** 기록한 날 전체 */
  totalDays: number;
  /** 오늘 이미 기록했는지 */
  recordedToday: boolean;
  /** 마지막으로 기록한 날부터 오늘까지 지난 날수 (오늘 기록했으면 0, 기록이 한 번도 없으면 null) */
  daysSinceLast: number | null;
};

/** 이만큼 비우면 라니가 "어디 갔었어" 하고 맞아준다 */
export const COMEBACK_AFTER_DAYS = 2;

const dayDiff = (from: string, to: string) => Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / 86_400_000);

/**
 * 기록한 날짜 목록에서 연속 기록을 계산한다. 따로 저장하지 않고 매번 계산하기 때문에
 * 지난 날짜를 고치거나 백업을 불러와도 항상 맞다. 하루라도 비면 끊기는 엄격한 규칙이다.
 */
export function computeStreak(recordedDates: string[], today: string): StreakInfo {
  const days = [...new Set(recordedDates)].filter((d) => d <= today).sort();
  const set = new Set(days);
  const recordedToday = set.has(today);

  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > longest) longest = run;
    prev = d;
  }

  // 오늘 아직 기록 전이어도 어제까지 이어졌다면 연속은 살아 있다
  let current = 0;
  for (let d = recordedToday ? today : addDays(today, -1); set.has(d); d = addDays(d, -1)) current++;

  return {
    current,
    longest,
    totalDays: days.length,
    recordedToday,
    daysSinceLast: prev ? dayDiff(prev, today) : null,
  };
}

/** 오늘 기록 전에 오래 비웠다가 돌아온 상태인가 */
export const isComeback = (s: StreakInfo) =>
  !s.recordedToday && s.daysSinceLast != null && s.daysSinceLast >= COMEBACK_AFTER_DAYS;

/** 연속일에 맞춘 라니의 한마디. 2일 미만이면 null (평소 문구를 쓴다). */
export function streakCheer(n: string, info: StreakInfo): string | null {
  const c = info.current;
  if (c < 2) return null;
  if (info.recordedToday) {
    if (c >= 30) return `${n} ${c}일 연속이라니... 라니는 감동해서 말이 안 나온다냥 😭🔥`;
    if (c >= 14) return `${n} ${c}일 연속 기록 중! 이제 라니 없이는 못 사는 거지? 😼🔥`;
    if (c >= 7) return `${n} ${c}일 연속이야! 일주일을 넘겼어, 대단하다냥 🔥`;
    return `${n} ${c}일 연속 기록 중! 이 기세 그대로 가자냥 🔥`;
  }
  return `${n} 어제까지 ${c}일 연속이야! 오늘도 기록하면 ${c + 1}일째다냥 🐾`;
}

/** 돌아온 날의 한마디 */
export const comebackCheer = (n: string, info: StreakInfo) =>
  `${n}... 어디 갔었어? ${info.daysSinceLast}일 만이야. 라니 기다렸다냥 😿 오늘부터 다시 1일째 해보자!`;
