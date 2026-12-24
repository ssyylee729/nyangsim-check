import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, Platform, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import {
  addMeal,
  deleteMeal,
  getDay,
  getHabitsForDate,
  getMeals,
  getRecordedDates,
  setDayMemo,
  setDayScore,
  setHabitDone,
  updateMeal,
  type DayRecord,
  type HabitOfDay,
  type Meal,
} from '@/db';
import { ACCESSORIES, SCORES, SLOTS, scoreInfo, type Score, type Slot, type Palette } from '@/lib/constants';
import { formatKorean, todayKey } from '@/lib/dates';
import { comebackCheer, computeStreak, isComeback, streakCheer } from '@/lib/streak';
import { usePrefs, useThemed } from '@/lib/prefs';
import { useTabReselect } from '@/hooks/useTabReselect';
import { HabitCelebration } from './HabitCelebration';
import { Nyang } from './Nyang';
import { Card, SpeechBubble, T } from './ui';

type Props = {
  date: string;
  /** 오늘 탭에서는 고양이 인사말을 크게 보여준다 */
  isToday?: boolean;
};

type Draft = { slot: Slot; id: number | null; text: string; confession: boolean };
/** 지금 편집 중인 기록. 저장될 때마다 id 가 채워지므로 화면 state 와 별개로 ref 에 둔다. */
type Session = Draft & { date: string; dirty: boolean };

/** 타이핑이 멈추고 이만큼 지나면 자동 저장 */
const AUTOSAVE_MS = 600;
/** 입력창 blur 뒤 편집기를 닫기까지 기다리는 시간 (그 사이 토글을 누르면 닫지 않는다) */
const CLOSE_DELAY_MS = 200;

export function DayEditor({ date, isToday = false }: Props) {
  const { colors, styles } = useThemed(makeStyles);
  const db = useSQLiteContext();
  const { nickname: n, unlockedAccessories, unlockAccessories } = usePrefs();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [habits, setHabits] = useState<HabitOfDay[]>([]);
  /** id 가 바뀔 때마다 축하 연출을 한 번 띄운다 (습관을 다 지켰을 때, 새 옷을 받았을 때) */
  const [celebration, setCelebration] = useState({ id: 0, message: '', long: false });
  const celebrate = useCallback(
    (message: string, long = false) => setCelebration((c) => ({ id: c.id + 1, message, long })),
    [],
  );
  const [day, setDay] = useState<DayRecord>({ date, score: null, memo: '' });
  const [recorded, setRecorded] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [memo, setMemo] = useState('');
  const session = useRef<Session | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  /**
   * 입력창에서 포커스가 빠지면 바로 닫지 않고 잠깐 기다린다.
   * 웹에서는 냥심고백 토글의 onPressIn 이 blur 보다 50ms 늦게 와서, 바로 닫으면 토글이 사라져 눌리지 않는다.
   */
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<TextInputInstance>(null);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);

  const load = useCallback(async () => {
    const [m, d, h, r] = await Promise.all([getMeals(db, date), getDay(db, date), getHabitsForDate(db, date), getRecordedDates(db)]);
    setMeals(m);
    setRecorded(r);
    setDay(d);
    setHabits(h);
    setMemo(d.memo);
  }, [db, date]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const confessionCount = meals.filter((m) => m.confession).length;
  const info = scoreInfo(day.score);

  const habitDoneCount = habits.filter((h) => h.done).length;
  const allHabitsDone = habits.length > 0 && habitDoneCount === habits.length;

  // 연속 기록은 저장하지 않고 기록한 날에서 매번 계산한다. 오늘 탭에서만 쓴다.
  const streak = useMemo(() => computeStreak(recorded, todayKey()), [recorded]);
  const comeback = isToday && isComeback(streak);

  // 최장 연속일이 기준에 닿으면 새 옷을 열어서 입혀준다. 한 번 열린 옷은 저장해 두니 나중에 기록을 고쳐도 남는다.
  // 화면이 여러 개 떠 있어도 한 번만 열리게 오늘 탭에서만 처리한다 (지난 날을 고쳐 열린 옷은 오늘 탭으로 돌아오면 받는다).
  useEffect(() => {
    if (!isToday) return;
    const due = ACCESSORIES.filter((a) => streak.longest >= a.days && !unlockedAccessories.includes(a.key));
    if (due.length === 0) return;
    const newest = due[due.length - 1];
    unlockAccessories(
      due.map((a) => a.key),
      newest.key,
    )
      .then(() => {
        celebrate(newest.gift(n), true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      })
      .catch(() => {});
  }, [isToday, streak.longest, unlockedAccessories, unlockAccessories, celebrate, n]);
  const streakLine = isToday ? streakCheer(n, streak) : null;

  const greeting = (() => {
    if (info) return info.cheer(n);
    if (confessionCount > 0) return `${n} 냥심고백 ${confessionCount}건 접수됐어... 😾 그래도 솔직해서 칭찬할게.`;
    if (allHabitsDone) return `${n} 오늘 습관 ${habits.length}개를 다 지켰어! 라니가 박수 짝짝짝 👏`;
    if (comeback) return comebackCheer(n, streak);
    if (meals.length === 0) return isToday ? (streakLine ?? `${n} 오늘 뭐 먹었는지 라니한테만 말해봐~`) : `${n}, 이 날은 아직 기록이 없어.`;
    return streakLine ?? `${n} 잘 기록하고 있네! 건강 챙겨줘서 고마워 ❤️ 하루 끝에 점수도 매겨봐`;
  })();

  const mascotMood = info
    ? info.mood
    : confessionCount > 0
      ? 'angry'
      : allHabitsDone
        ? 'happy'
        : comeback
          ? 'reflect'
          : meals.length === 0
          ? 'idle'
          : 'eating';

  /** 저장은 한 줄로 세워서 순서대로 한다. 첫 저장에서 받은 id 로 다음부터는 수정만 한다. */
  const persist = useCallback(
    (s: Session) => {
      saveQueue.current = saveQueue.current
        .then(async () => {
          if (!s.dirty) return;
          const text = s.text.trim();
          if (!text) return; // 빈 칸은 저장하지 않는다 (기존 기록은 그대로 남는다)
          s.dirty = false;
          if (s.id != null) await updateMeal(db, s.id, text, s.confession);
          else {
            s.id = await addMeal(db, s.date, s.slot, text, s.confession);
            if (session.current === s) setDraft({ slot: s.slot, id: s.id, text: s.text, confession: s.confession });
          }
        })
        .catch(() => {});
      return saveQueue.current;
    },
    [db],
  );

  const flush = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    return session.current ? persist(session.current) : saveQueue.current;
  }, [persist]);

  const closeEditor = useCallback(async () => {
    const s = session.current;
    if (!s) return;
    await flush();
    if (session.current === s) {
      session.current = null;
      setDraft(null);
    }
    await load();
  }, [flush, load]);

  function cancelClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function openEditor(next: Draft) {
    // 이전 편집기의 예약된 닫기가 새 편집기를 닫지 않도록 먼저 취소한다.
    cancelClose();
    if (session.current) closeEditor();
    session.current = { ...next, date, dirty: false };
    setDraft(next);
  }

  function edit(patch: Partial<Draft>, immediate = false) {
    const s = session.current;
    if (!s) return;
    Object.assign(s, patch, { dirty: true });
    setDraft({ slot: s.slot, id: s.id, text: s.text, confession: s.confession });
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (immediate) persist(s);
    else saveTimer.current = setTimeout(() => persist(s), AUTOSAVE_MS);
  }

  function toggleConfession() {
    const s = session.current;
    cancelClose();
    if (!s) return;
    if (!s.confession) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    edit({ confession: !s.confession }, true);
    inputRef.current?.focus();
  }

  function onInputBlur() {
    cancelClose();
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      closeEditor();
    }, CLOSE_DELAY_MS);
  }

  useEffect(() => cancelClose, []);

  // 키보드를 내리면(안드로이드 뒤로가기 등) 편집을 마친 걸로 본다.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      closeEditor();
    });
    return () => sub.remove();
  }, [closeEditor]);

  // 오늘 탭을 한 번 더 누르면 맨 위로 올리고 다시 읽는다 (쓰던 기록은 저장하고 닫는다).
  useTabReselect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    if (session.current) closeEditor();
    else load().catch(() => {});
  }, isToday);

  // 다른 탭으로 가거나 화면이 사라질 때 남은 내용을 저장하고 닫는다.
  useFocusEffect(
    useCallback(() => {
      return () => {
        closeEditor();
      };
    }, [closeEditor]),
  );

  function confirmDelete(meal: Meal) {
    Alert.alert(`지울 거야 ${n}?`, `"${meal.text}" 기록을 지울게.`, [
      { text: '아니야', style: 'cancel' },
      {
        text: '지울게',
        style: 'destructive',
        onPress: async () => {
          await deleteMeal(db, meal.id);
          await load();
        },
      },
    ]);
  }

  async function toggleHabit(h: HabitOfDay) {
    const next = !h.done;
    // 이번 체크로 마지막 하나가 채워져 전부 달성이 되는 순간에만 축하한다 (이미 달성한 날을 열 때는 조용히).
    const completes = next && habits.every((x) => x.id === h.id || x.done);
    // 먼저 화면에 반영하고 저장한다. 실패하면 다시 읽어서 원래대로 돌린다.
    setHabits((prev) => prev.map((x) => (x.id === h.id ? { ...x, done: next } : x)));
    if (completes) {
      celebrate(`${n} ${isToday ? '오늘' : '이 날'} 습관 ${habits.length}개를 다 지켰어! 라니가 박수 짝짝짝 👏`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else if (next) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    try {
      await setHabitDone(db, date, h.id, next);
    } catch {
      await load();
    }
  }

  async function chooseScore(s: Score) {
    const next = day.score === s ? null : s;
    await setDayScore(db, date, next);
    if (next) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await load();
  }

  // bottomOffset: 입력창 아래 냥심고백 버튼까지 키보드 위에 보이도록 여유를 둔다
  return (
    <View style={{ flex: 1 }}>
    <KeyboardAwareScrollView ref={scrollRef} bottomOffset={120} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Nyang mood={mascotMood} size={isToday ? 112 : 92} />
          <SpeechBubble style={{ marginLeft: 14, flex: 1 }}>{greeting}</SpeechBubble>
        </View>

        {isToday && <T style={styles.dateTitle}>{formatKorean(date)}</T>}

        {isToday && streak.totalDays > 0 && (
          <View style={styles.streakRow}>
            <View style={[styles.streakChip, streak.current > 0 && styles.streakChipOn]}>
              <T style={{ fontSize: 15, color: streak.current > 0 ? colors.accentDark : colors.textSoft }}>
                {streak.current > 0 ? `🔥 ${streak.current}일 연속` : '🐾 연속 기록 0일'}
              </T>
            </View>
            <T style={{ fontSize: 13, color: colors.textSoft }}>최장 {streak.longest}일 · 누적 {streak.totalDays}일</T>
          </View>
        )}

        {SLOTS.map((slot) => {
          const slotMeals = meals.filter((m) => m.slot === slot.key);
          const editing = draft?.slot === slot.key ? draft : null;
          return (
            <Card key={slot.key} style={styles.slotCard}>
              <View style={styles.slotHeader}>
                <View style={styles.slotTitle}>
                  <T style={styles.slotLabel}>{slot.label}</T>
                </View>
                {/* 입력 중에도 버튼 자리는 유지해서 헤더 레이아웃이 바뀌지 않게 한다 */}
                <Pressable
                  onPress={() => openEditor({ slot: slot.key, id: null, text: '', confession: false })}
                  style={[styles.addBtn, editing && styles.hidden]}
                  disabled={!!editing}
                  hitSlop={8}
                >
                  <T style={{ color: colors.accentDark, fontSize: 15 }}>＋ 기록</T>
                </Pressable>
              </View>

              {slotMeals.length === 0 && !editing && (
                <T style={{ color: colors.textSoft, fontSize: 14, marginTop: 6 }}>{slot.hint(n)}</T>
              )}

              {slotMeals.map((meal) =>
                editing?.id === meal.id ? null : (
                  <Pressable
                    key={meal.id}
                    onPress={() => openEditor({ slot: slot.key, id: meal.id, text: meal.text, confession: meal.confession })}
                    onLongPress={() => confirmDelete(meal)}
                    style={[styles.mealRow, meal.confession && styles.mealConfession]}
                  >
                    <T style={{ flex: 1, fontSize: 16 }}>{meal.text}</T>
                    {meal.confession && <T style={styles.confessTag}>😾 냥심고백</T>}
                  </Pressable>
                ),
              )}
              {slotMeals.length > 0 && !editing && (
                <T style={{ color: colors.textSoft, fontSize: 12, marginTop: 6 }}>눌러서 수정 · 길게 눌러서 삭제</T>
              )}

              {editing && (
                <View style={{ marginTop: 10 }}>
                  <TextInput
                    ref={inputRef}
                    value={editing.text}
                    onChangeText={(text) => edit({ text })}
                    onBlur={onInputBlur}
                    onFocus={cancelClose}
                    placeholder="예) 김치찌개, 공기밥 반 공기"
                    placeholderTextColor={colors.textSoft}
                    style={styles.input}
                    autoFocus
                    multiline
                  />
                  <Pressable
                    onPressIn={cancelClose}
                    onPressOut={() => inputRef.current?.focus()}
                    onPress={toggleConfession}
                    style={[styles.confessToggle, editing.confession && styles.confessToggleOn]}
                  >
                    <Nyang mood="angry" view="face" size={44} />
                    <View style={{ flex: 1, marginLeft: 8 }}>
                      <T style={{ fontSize: 16, color: editing.confession ? colors.red : colors.text }}>
                        {editing.confession ? `${n} 냥심고백 접수됐다냥!!` : `${n} 냥심고백 할 거 있어?`}
                      </T>
                      <T style={{ fontSize: 12, color: colors.textSoft }}>
                        {editing.confession ? '누르면 취소할 수 있어' : '몰래 먹은 거라면 눌러서 라니한테 솔직하게!'}
                      </T>
                    </View>
                  </Pressable>
                  <T style={{ color: colors.textSoft, fontSize: 12, marginTop: 8 }}>
                    적으면 라니가 알아서 저장해둘게 🐾 다 썼으면 바깥을 눌러줘
                  </T>
                </View>
              )}
            </Card>
          );
        })}

        {habits.length > 0 ? (
          <Card style={{ paddingVertical: 14 }}>
            <View style={styles.slotHeader}>
              <T style={{ fontSize: 19 }}>✅ {isToday ? '오늘의 습관' : '이 날의 습관'}</T>
              <T style={{ fontSize: 15, color: allHabitsDone ? colors.green : colors.textSoft }}>
                {habitDoneCount}/{habits.length}
              </T>
            </View>
            <View style={styles.habitList}>
              {habits.map((h) => (
                <Pressable
                  key={h.id}
                  onPress={() => toggleHabit(h)}
                  style={[styles.habitRow, h.done && styles.habitRowDone]}
                >
                  <T style={{ fontSize: 20 }}>{h.emoji}</T>
                  <T style={{ flex: 1, fontSize: 16, color: h.done ? colors.green : colors.text }}>{h.name}</T>
                  <View style={[styles.habitCheck, h.done && styles.habitCheckDone]}>
                    {h.done && <T style={{ fontSize: 14, color: '#fff', lineHeight: 18 }}>✓</T>}
                  </View>
                </Pressable>
              ))}
            </View>
          </Card>
        ) : (
          isToday && (
            <Pressable onPress={() => router.navigate('/settings')} style={styles.habitHint}>
              <T style={{ fontSize: 14, color: colors.textSoft }}>＋ 매일 지킬 습관을 만들어봐 (물 마시기, 영양제…)</T>
            </Pressable>
          )
        )}

        <Card style={{ marginTop: 6 }}>
          <T style={{ fontSize: 19, marginBottom: 4 }}>⭐ 오늘 나에게 점수를</T>
          <T style={{ color: colors.textSoft, fontSize: 13, marginBottom: 12 }}>
            {isToday ? `${n} 하루가 끝났다면 스스로 점수를 매겨봐` : `${n} 이 날을 돌아보며 점수를 매겨봐`}
          </T>
          <View style={styles.row}>
            {SCORES.map((s) => {
              const selected = day.score === s.key;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => chooseScore(s.key)}
                  style={[
                    styles.scoreBtn,
                    { backgroundColor: selected ? s.soft : '#fff', borderColor: selected ? s.color : colors.line },
                  ]}
                >
                  <Nyang mood={s.mood} view="face" size={selected ? 62 : 54} />
                  <T style={{ fontSize: 16, color: selected ? s.color : colors.textSoft, marginTop: 2 }}>{s.label}</T>
                </Pressable>
              );
            })}
          </View>

          <T style={{ fontSize: 15, marginTop: 16, marginBottom: 6 }}>한 줄 메모</T>
          <TextInput
            value={memo}
            onChangeText={setMemo}
            onEndEditing={() => setDayMemo(db, date, memo.trim()).catch(() => {})}
            onBlur={() => setDayMemo(db, date, memo.trim()).catch(() => {})}
            placeholder={`${n} 오늘 하루는 어땠어? 라니한테만 말해봐`}
            placeholderTextColor={colors.textSoft}
            style={[styles.input, { minHeight: 48 }]}
            multiline
          />
        </Card>
    </KeyboardAwareScrollView>
    <HabitCelebration trigger={celebration.id} message={celebration.message} long={celebration.long} />
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 48, gap: 12 },
  hero: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  dateTitle: { fontSize: 24, marginBottom: 2, marginLeft: 4 },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginLeft: 4, marginTop: -6 },
  streakChip: { borderRadius: 999, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.card, paddingVertical: 4, paddingHorizontal: 12 },
  streakChipOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  slotCard: { paddingVertical: 14 },
  slotHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slotTitle: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  slotLabel: { fontSize: 19, minWidth: 24, flexShrink: 0 },
  hidden: { opacity: 0 },
  habitList: { gap: 8, marginTop: 10 },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.field,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  habitRowDone: { backgroundColor: colors.greenSoft, borderColor: colors.green },
  habitCheck: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitCheckDone: { backgroundColor: colors.green, borderColor: colors.green },
  habitHint: {
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.line,
  },
  addBtn: { backgroundColor: colors.cardWarm, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12 },
  mealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.field,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 8,
    gap: 8,
  },
  mealConfession: { backgroundColor: colors.redSoft, borderColor: '#F5B4AE' },
  confessTag: { fontSize: 12, color: colors.red },
  input: {
    fontFamily: 'Jua_400Regular',
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.field,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: 'top',
  },
  confessToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    padding: 10,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#F5B4AE',
    backgroundColor: '#FFF7F5',
  },
  confessToggleOn: { backgroundColor: colors.redSoft, borderStyle: 'solid', borderColor: colors.red },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  scoreBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 2.5,
  },
});
