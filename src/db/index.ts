import { Platform } from 'react-native';
import { deleteDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type { Score, Slot } from '@/lib/constants';
import { addDays, fromKey, weekDays } from '@/lib/dates';

export const DB_NAME = 'nyangsim.db';
/** 이름을 바꾸기 전에 쓰던 DB 파일. 처음 한 번만 새 DB 로 옮겨 담는다. */
const LEGACY_DB_NAME = 'yangsim.db';
const TABLES = ['meals', 'days', 'weekly_reviews', 'settings'] as const;

export type Meal = {
  id: number;
  date: string;
  slot: Slot;
  text: string;
  confession: boolean;
};

export type DayRecord = {
  date: string;
  score: Score | null;
  memo: string;
};

export type WeeklyAnswers = {
  eating: string | null;
  drink: string | null;
  workout: string | null;
  snack: string | null;
  body: string | null;
};

export type WeeklyReview = {
  weekStart: string;
  answers: WeeklyAnswers;
  summary: string;
};

export const EMPTY_ANSWERS: WeeklyAnswers = { eating: null, drink: null, workout: null, snack: null, body: null };

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      slot TEXT NOT NULL,
      text TEXT NOT NULL,
      confession INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_meals_date ON meals(date);
    CREATE TABLE IF NOT EXISTS days (
      date TEXT PRIMARY KEY NOT NULL,
      score TEXT,
      memo TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS weekly_reviews (
      week_start TEXT PRIMARY KEY NOT NULL,
      answers TEXT NOT NULL DEFAULT '{}',
      summary TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS habit_logs (
      date TEXT NOT NULL,
      habit_id INTEGER NOT NULL,
      PRIMARY KEY (date, habit_id)
    );
  `);
  await importLegacyDb(db).catch(() => {});
}

/** 예전 이름(yangsim.db)에 쌓인 기록을 새 DB 로 옮기고 옛 파일은 지운다. 새 DB 가 비어 있을 때만 한다. */
async function importLegacyDb(db: SQLiteDatabase) {
  if (Platform.OS === 'web') return;
  for (const t of TABLES) {
    if (await db.getFirstAsync(`SELECT 1 FROM ${t} LIMIT 1`)) return;
  }
  const legacyPath = db.databasePath.replace(/[^/]+$/, LEGACY_DB_NAME);
  if (legacyPath === db.databasePath) return;
  await db.execAsync(`ATTACH DATABASE '${legacyPath.replace(/'/g, "''")}' AS legacy`);
  try {
    const found = await db.getAllAsync<{ name: string }>("SELECT name FROM legacy.sqlite_master WHERE type = 'table'");
    const names = new Set(found.map((r) => r.name));
    await db.withTransactionAsync(async () => {
      for (const t of TABLES) {
        if (names.has(t)) await db.execAsync(`INSERT OR IGNORE INTO main.${t} SELECT * FROM legacy.${t}`);
      }
    });
  } finally {
    await db.execAsync('DETACH DATABASE legacy');
  }
  // ATTACH 가 빈 파일을 만들었을 수도 있으니 옮긴 뒤에는 항상 정리한다.
  await deleteDatabaseAsync(LEGACY_DB_NAME).catch(() => {});
}

type MealRow = { id: number; date: string; slot: string; text: string; confession: number };

const toMeal = (r: MealRow): Meal => ({
  id: r.id,
  date: r.date,
  slot: r.slot as Slot,
  text: r.text,
  confession: r.confession === 1,
});

export async function getMeals(db: SQLiteDatabase, date: string): Promise<Meal[]> {
  const rows = await db.getAllAsync<MealRow>('SELECT * FROM meals WHERE date = ? ORDER BY id', date);
  return rows.map(toMeal);
}

export async function getMealsInRange(db: SQLiteDatabase, from: string, to: string): Promise<Meal[]> {
  const rows = await db.getAllAsync<MealRow>(
    'SELECT * FROM meals WHERE date >= ? AND date <= ? ORDER BY date, id',
    from,
    to,
  );
  return rows.map(toMeal);
}

/** 새로 만든 기록의 id 를 돌려준다 */
export async function addMeal(db: SQLiteDatabase, date: string, slot: Slot, text: string, confession: boolean) {
  const result = await db.runAsync(
    'INSERT INTO meals (date, slot, text, confession, created_at) VALUES (?, ?, ?, ?, ?)',
    date,
    slot,
    text.trim(),
    confession ? 1 : 0,
    Date.now(),
  );
  return result.lastInsertRowId;
}

export async function updateMeal(db: SQLiteDatabase, id: number, text: string, confession: boolean) {
  await db.runAsync('UPDATE meals SET text = ?, confession = ? WHERE id = ?', text.trim(), confession ? 1 : 0, id);
}

export async function deleteMeal(db: SQLiteDatabase, id: number) {
  await db.runAsync('DELETE FROM meals WHERE id = ?', id);
}

export async function getDay(db: SQLiteDatabase, date: string): Promise<DayRecord> {
  const row = await db.getFirstAsync<{ date: string; score: string | null; memo: string }>(
    'SELECT * FROM days WHERE date = ?',
    date,
  );
  return { date, score: (row?.score as Score | null) ?? null, memo: row?.memo ?? '' };
}

export async function getDaysInRange(db: SQLiteDatabase, from: string, to: string): Promise<DayRecord[]> {
  const rows = await db.getAllAsync<{ date: string; score: string | null; memo: string }>(
    'SELECT * FROM days WHERE date >= ? AND date <= ?',
    from,
    to,
  );
  return rows.map((r) => ({ date: r.date, score: r.score as Score | null, memo: r.memo }));
}

/** 기록한 날(끼니가 하나라도 있거나 점수를 매긴 날) 전부. 습관 체크만 한 날은 넣지 않는다. */
export async function getRecordedDates(db: SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ date: string }>(
    'SELECT date FROM meals UNION SELECT date FROM days WHERE score IS NOT NULL ORDER BY date',
  );
  return rows.map((r) => r.date);
}

export async function setDayScore(db: SQLiteDatabase, date: string, score: Score | null) {
  await db.runAsync(
    `INSERT INTO days (date, score) VALUES (?, ?)
     ON CONFLICT(date) DO UPDATE SET score = excluded.score`,
    date,
    score,
  );
}

export async function setDayMemo(db: SQLiteDatabase, date: string, memo: string) {
  await db.runAsync(
    `INSERT INTO days (date, memo) VALUES (?, ?)
     ON CONFLICT(date) DO UPDATE SET memo = excluded.memo`,
    date,
    memo,
  );
}

export async function getWeeklyReview(db: SQLiteDatabase, weekStart: string): Promise<WeeklyReview> {
  const row = await db.getFirstAsync<{ answers: string; summary: string }>(
    'SELECT answers, summary FROM weekly_reviews WHERE week_start = ?',
    weekStart,
  );
  let answers = EMPTY_ANSWERS;
  if (row) {
    try {
      answers = { ...EMPTY_ANSWERS, ...JSON.parse(row.answers) };
    } catch {
      answers = EMPTY_ANSWERS;
    }
  }
  return { weekStart, answers, summary: row?.summary ?? '' };
}

export async function getWeeklyReviewsInRange(db: SQLiteDatabase, from: string, to: string): Promise<WeeklyReview[]> {
  const rows = await db.getAllAsync<{ week_start: string; answers: string; summary: string }>(
    'SELECT * FROM weekly_reviews WHERE week_start >= ? AND week_start <= ?',
    from,
    to,
  );
  return rows.map((r) => {
    let answers = EMPTY_ANSWERS;
    try {
      answers = { ...EMPTY_ANSWERS, ...JSON.parse(r.answers) };
    } catch {}
    return { weekStart: r.week_start, answers, summary: r.summary };
  });
}

export async function saveWeeklyReview(db: SQLiteDatabase, review: WeeklyReview) {
  await db.runAsync(
    `INSERT INTO weekly_reviews (week_start, answers, summary) VALUES (?, ?, ?)
     ON CONFLICT(week_start) DO UPDATE SET answers = excluded.answers, summary = excluded.summary`,
    review.weekStart,
    JSON.stringify(review.answers),
    review.summary,
  );
}

export type Habit = { id: number; name: string; emoji: string };
export type HabitOfDay = Habit & { done: boolean };
/** 한 주 동안 이 습관을 지킨 날짜들 */
export type HabitOfWeek = Habit & { doneDates: string[] };

type HabitRow = { id: number; name: string; emoji: string; archived: number; created_at: number };

const toHabit = (r: HabitRow): Habit => ({ id: r.id, name: r.name, emoji: r.emoji });

/** 지금 쓰는(삭제하지 않은) 습관 */
export async function getHabits(db: SQLiteDatabase): Promise<Habit[]> {
  const rows = await db.getAllAsync<HabitRow>('SELECT * FROM habits WHERE archived = 0 ORDER BY id');
  return rows.map(toHabit);
}

export async function addHabit(db: SQLiteDatabase, name: string, emoji: string) {
  await db.runAsync('INSERT INTO habits (name, emoji, created_at) VALUES (?, ?, ?)', name.trim(), emoji, Date.now());
}

export async function updateHabit(db: SQLiteDatabase, id: number, name: string, emoji: string) {
  await db.runAsync('UPDATE habits SET name = ?, emoji = ? WHERE id = ?', name.trim(), emoji, id);
}

/** 체크 기록이 없으면 그냥 지우고, 있으면 숨기기만 해서 지난 기록은 그대로 남긴다. */
export async function deleteHabit(db: SQLiteDatabase, id: number) {
  const used = await db.getFirstAsync('SELECT 1 FROM habit_logs WHERE habit_id = ? LIMIT 1', id);
  if (used) await db.runAsync('UPDATE habits SET archived = 1 WHERE id = ?', id);
  else await db.runAsync('DELETE FROM habits WHERE id = ?', id);
}

/** 그 날 보여줄 습관. 지금 쓰는 습관 + 삭제했더라도 그 날 체크해 둔 습관 */
export async function getHabitsForDate(db: SQLiteDatabase, date: string): Promise<HabitOfDay[]> {
  const rows = await db.getAllAsync<HabitRow & { done: number }>(
    `SELECT h.*, EXISTS(SELECT 1 FROM habit_logs l WHERE l.habit_id = h.id AND l.date = ?) AS done
     FROM habits h
     WHERE h.archived = 0 OR EXISTS(SELECT 1 FROM habit_logs l WHERE l.habit_id = h.id AND l.date = ?)
     ORDER BY h.id`,
    date,
    date,
  );
  return rows.map((r) => ({ ...toHabit(r), done: r.done === 1 }));
}

export async function setHabitDone(db: SQLiteDatabase, date: string, habitId: number, done: boolean) {
  if (done) await db.runAsync('INSERT OR IGNORE INTO habit_logs (date, habit_id) VALUES (?, ?)', date, habitId);
  else await db.runAsync('DELETE FROM habit_logs WHERE date = ? AND habit_id = ?', date, habitId);
}

/** 주간 화면용. 그 주가 끝나기 전에 만든 습관과, 삭제했어도 그 주에 체크한 습관만 보여준다. */
export async function getHabitWeek(db: SQLiteDatabase, weekStart: string): Promise<HabitOfWeek[]> {
  const end = addDays(weekStart, 6);
  const [habits, logs] = await Promise.all([
    db.getAllAsync<HabitRow>('SELECT * FROM habits ORDER BY id'),
    db.getAllAsync<{ habit_id: number; date: string }>(
      'SELECT habit_id, date FROM habit_logs WHERE date >= ? AND date <= ? ORDER BY date',
      weekStart,
      end,
    ),
  ]);
  const weekEndMs = fromKey(addDays(end, 1)).getTime();
  const doneBy = new Map<number, string[]>();
  for (const l of logs) doneBy.set(l.habit_id, [...(doneBy.get(l.habit_id) ?? []), l.date]);
  return habits
    .filter((h) => doneBy.has(h.id) || (h.archived === 0 && h.created_at < weekEndMs))
    .map((h) => ({ ...toHabit(h), doneDates: doneBy.get(h.id) ?? [] }));
}

export async function getSetting(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setSetting(db: SQLiteDatabase, key: string, value: string) {
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    value,
  );
}

/** 점수 평균(1~3). 점수가 하나도 없으면 null */
export function averageScore(days: DayRecord[], valueOf: (s: Score) => number): number | null {
  const scored = days.filter((d) => d.score);
  if (scored.length === 0) return null;
  return scored.reduce((sum, d) => sum + valueOf(d.score as Score), 0) / scored.length;
}

/** 주 하나의 요약 (달력/주간 화면에서 공통으로 사용) */
export type WeekSummary = {
  weekStart: string;
  days: string[];
  scores: Record<string, Score | null>;
  mealCount: Record<string, number>;
  confessionCount: Record<string, number>;
  /** 그 날 지킨 습관 수 */
  habitDone: Record<string, number>;
  review: WeeklyReview | null;
};

export async function getWeekSummary(db: SQLiteDatabase, weekStart: string): Promise<WeekSummary> {
  const days = weekDays(weekStart);
  const end = addDays(weekStart, 6);
  const [dayRows, meals, review, habitRows] = await Promise.all([
    getDaysInRange(db, weekStart, end),
    getMealsInRange(db, weekStart, end),
    getWeeklyReview(db, weekStart),
    db.getAllAsync<{ date: string; n: number }>(
      'SELECT date, COUNT(*) AS n FROM habit_logs WHERE date >= ? AND date <= ? GROUP BY date',
      weekStart,
      end,
    ),
  ]);
  const scores: WeekSummary['scores'] = {};
  const mealCount: WeekSummary['mealCount'] = {};
  const confessionCount: WeekSummary['confessionCount'] = {};
  const habitDone: WeekSummary['habitDone'] = {};
  for (const d of days) {
    scores[d] = null;
    mealCount[d] = 0;
    confessionCount[d] = 0;
    habitDone[d] = 0;
  }
  for (const r of dayRows) scores[r.date] = r.score;
  for (const r of habitRows) habitDone[r.date] = r.n;
  for (const m of meals) {
    mealCount[m.date] += 1;
    if (m.confession) confessionCount[m.date] += 1;
  }
  const hasReview = review.summary.trim() !== '' || Object.values(review.answers).some(Boolean);
  return { weekStart, days, scores, mealCount, confessionCount, habitDone, review: hasReview ? review : null };
}
