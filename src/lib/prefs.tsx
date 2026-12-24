import { AppState } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { getSetting, setSetting } from '@/db';
import type { NyangAccessory } from '@/characters/nyangSvg';
import { ACCESSORIES, DEFAULT_NICKNAME, DEFAULT_REMINDERS, DEFAULT_THEME, NICKNAME_MAX, THEMES, type Palette, type Reminder, type ThemeKey } from '@/lib/constants';
import { cancelDailyReminders, scheduleComebackNudge, scheduleDailyReminders } from '@/lib/notifications';

const KEY_NICKNAME = 'nickname';
const KEY_REMINDERS = 'reminders';
const KEY_ENABLED = 'reminders_enabled';
const KEY_THEME = 'theme';
const KEY_ACCESSORY = 'accessory';
const KEY_UNLOCKED = 'unlocked_accessories';

type Prefs = {
  /** 라니가 부르는 호칭 (기본값: 엄마) */
  nickname: string;
  /** 앱 전체 색 테마 (기본값: 주황) */
  theme: ThemeKey;
  setTheme: (key: ThemeKey) => Promise<void>;
  /** 라니가 지금 입고 있는 옷 (없으면 null) */
  accessory: NyangAccessory | null;
  /** 한 번 열린 옷 전부. 기록을 지워도 줄어들지 않는다. */
  unlockedAccessories: NyangAccessory[];
  setAccessory: (key: NyangAccessory | null) => Promise<void>;
  /** 새로 열린 옷을 저장하고, wear 를 주면 바로 입힌다 */
  unlockAccessories: (keys: NyangAccessory[], wear?: NyangAccessory) => Promise<void>;
  remindersEnabled: boolean;
  reminders: Reminder[];
  setNickname: (name: string) => Promise<void>;
  /** 알림 전체 on/off. 켰는데 권한이 없으면 false 를 돌려준다. */
  setRemindersEnabled: (on: boolean) => Promise<boolean>;
  updateReminder: (next: Reminder) => Promise<boolean>;
  /** 현재 설정대로 다시 예약 (권한이 없으면 false) */
  reschedule: () => Promise<boolean>;
  /** DB 에서 설정을 다시 읽는다 (백업 불러오기 후) */
  reload: () => void;
};

const PrefsContext = createContext<Prefs | null>(null);

function parseReminders(raw: string | null): Reminder[] {
  if (!raw) return DEFAULT_REMINDERS;
  try {
    const saved = JSON.parse(raw) as Partial<Reminder>[];
    // 저장된 값이 있어도 항목 구성은 기본값을 기준으로 맞춘다 (항목 추가/삭제에 대비)
    return DEFAULT_REMINDERS.map((d) => {
      const s = saved.find((x) => x.key === d.key);
      if (!s) return d;
      const hour = Number.isInteger(s.hour) && s.hour! >= 0 && s.hour! < 24 ? s.hour! : d.hour;
      const minute = Number.isInteger(s.minute) && s.minute! >= 0 && s.minute! < 60 ? s.minute! : d.minute;
      return { key: d.key, hour, minute, enabled: s.enabled ?? d.enabled };
    });
  } catch {
    return DEFAULT_REMINDERS;
  }
}

const isAccessory = (v: unknown): v is NyangAccessory => ACCESSORIES.some((a) => a.key === v);

function parseUnlocked(raw: string | null): NyangAccessory[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(isAccessory) : [];
  } catch {
    return [];
  }
}

const isThemeKey = (v: string | null): v is ThemeKey => v != null && v in THEMES;

export function normalizeNickname(name: string) {
  return name.trim().slice(0, NICKNAME_MAX);
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [loaded, setLoaded] = useState(false);
  const [nickname, setNicknameState] = useState(DEFAULT_NICKNAME);
  const [theme, setThemeState] = useState<ThemeKey>(DEFAULT_THEME);
  const [accessory, setAccessoryState] = useState<NyangAccessory | null>(null);
  const [unlocked, setUnlockedState] = useState<NyangAccessory[]>([]);
  const [remindersEnabled, setEnabledState] = useState(true);
  const [reminders, setRemindersState] = useState<Reminder[]>(DEFAULT_REMINDERS);
  const [loadCount, setLoadCount] = useState(0);
  const reload = useCallback(() => setLoadCount((c) => c + 1), []);

  const apply = useCallback(
    async (enabled: boolean, list: Reminder[], name: string) => {
      if (!enabled) {
        await cancelDailyReminders();
        return true;
      }
      // 매일 알림을 다시 예약하면 예약된 알림이 전부 지워지니, 컴백 알림은 그 뒤에 다시 건다.
      const ok = await scheduleDailyReminders(list, name);
      if (ok) await scheduleComebackNudge(name).catch(() => {});
      return ok;
    },
    [],
  );

  // 처음 열 때 설정을 읽고, 알림 문구를 새로 뽑아 다시 예약한다.
  useEffect(() => {
    let alive = true;
    (async () => {
      const [n, r, e, t, acc, unl] = await Promise.all([
        getSetting(db, KEY_NICKNAME),
        getSetting(db, KEY_REMINDERS),
        getSetting(db, KEY_ENABLED),
        getSetting(db, KEY_THEME),
        getSetting(db, KEY_ACCESSORY),
        getSetting(db, KEY_UNLOCKED),
      ]);
      if (!alive) return;
      const name = n && normalizeNickname(n) ? normalizeNickname(n) : DEFAULT_NICKNAME;
      const list = parseReminders(r);
      const enabled = e !== 'off';
      setNicknameState(name);
      setThemeState(isThemeKey(t) ? t : DEFAULT_THEME);
      const owned = parseUnlocked(unl);
      setUnlockedState(owned);
      // 열리지 않은 옷을 입고 있을 수는 없다 (백업 파일이 손상됐을 때 대비)
      setAccessoryState(isAccessory(acc) && owned.includes(acc) ? acc : null);
      setRemindersState(list);
      setEnabledState(enabled);
      setLoaded(true);
      apply(enabled, list, name).catch(() => {});
    })().catch(() => setLoaded(true));
    return () => {
      alive = false;
    };
  }, [db, apply, loadCount]);

  // 앱이 백그라운드에 살아 있다가 다시 앞으로 오는 경우에는 처음 열 때의 예약이 다시 돌지 않는다.
  // 앱을 연 걸로 보고 컴백 알림을 뒤로 미룬다 (안 그러면 매일 쓰는 사람도 이틀 뒤에 "어디 갔어" 알림을 받는다).
  useEffect(() => {
    if (!remindersEnabled) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') scheduleComebackNudge(nickname).catch(() => {});
    });
    return () => sub.remove();
  }, [remindersEnabled, nickname]);

  const setNickname = useCallback(
    async (raw: string) => {
      const name = normalizeNickname(raw) || DEFAULT_NICKNAME;
      setNicknameState(name);
      await setSetting(db, KEY_NICKNAME, name);
      // 알림 문구에도 호칭이 들어가니 다시 예약
      await apply(remindersEnabled, reminders, name).catch(() => false);
    },
    [db, apply, remindersEnabled, reminders],
  );

  const setTheme = useCallback(
    async (key: ThemeKey) => {
      setThemeState(key);
      await setSetting(db, KEY_THEME, key);
    },
    [db],
  );

  const setAccessory = useCallback(
    async (key: NyangAccessory | null) => {
      setAccessoryState(key);
      await setSetting(db, KEY_ACCESSORY, key ?? '');
    },
    [db],
  );

  const unlockAccessories = useCallback(
    async (keys: NyangAccessory[], wear?: NyangAccessory) => {
      const next = ACCESSORIES.map((a) => a.key).filter((k) => unlocked.includes(k) || keys.includes(k));
      setUnlockedState(next);
      await setSetting(db, KEY_UNLOCKED, JSON.stringify(next));
      if (wear) await setAccessory(wear);
    },
    [db, unlocked, setAccessory],
  );

  const setRemindersEnabled = useCallback(
    async (on: boolean) => {
      setEnabledState(on);
      await setSetting(db, KEY_ENABLED, on ? 'on' : 'off');
      return apply(on, reminders, nickname);
    },
    [db, apply, reminders, nickname],
  );

  const updateReminder = useCallback(
    async (next: Reminder) => {
      const list = reminders.map((r) => (r.key === next.key ? next : r));
      setRemindersState(list);
      await setSetting(db, KEY_REMINDERS, JSON.stringify(list));
      return apply(remindersEnabled, list, nickname);
    },
    [db, apply, reminders, remindersEnabled, nickname],
  );

  const reschedule = useCallback(
    () => apply(remindersEnabled, reminders, nickname),
    [apply, remindersEnabled, reminders, nickname],
  );

  const value = useMemo<Prefs>(
    () => ({ nickname, theme, setTheme, accessory, unlockedAccessories: unlocked, setAccessory, unlockAccessories, remindersEnabled, reminders, setNickname, setRemindersEnabled, updateReminder, reschedule, reload }),
    [nickname, theme, setTheme, accessory, unlocked, setAccessory, unlockAccessories, remindersEnabled, reminders, setNickname, setRemindersEnabled, updateReminder, reschedule, reload],
  );

  if (!loaded) return null;
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Prefs {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used inside <PrefsProvider>');
  return ctx;
}

/** 화면 문구에 쓰는 호칭 */
export const useNickname = () => usePrefs().nickname;

/** 지금 고른 테마의 색 한 벌 */
export const useColors = (): Palette => THEMES[usePrefs().theme].colors;

/** 테마 색과, 그 색으로 만든 스타일을 함께 돌려준다. make 는 파일 맨 위에 둔 함수여야 매번 다시 만들지 않는다. */
export function useThemed<S>(make: (c: Palette) => S) {
  const colors = useColors();
  return useMemo(() => ({ colors, styles: make(colors) }), [colors, make]);
}
