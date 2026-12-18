import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import { addHabit, deleteHabit, getHabits, updateHabit, type Habit } from '@/db';
import { HABIT_EMOJIS, HABIT_MAX, HABIT_NAME_MAX, type Palette } from '@/lib/constants';
import { useNickname, useThemed } from '@/lib/prefs';
import { Button, Card, T } from './ui';

/** 편집 중인 습관. id 가 null 이면 새로 만드는 중 */
type Draft = { id: number | null; name: string; emoji: string };

/** 웹의 Alert 는 버튼을 띄우지 못해서 브라우저 확인창을 쓴다. */
function confirmAsk(title: string, message: string, okLabel: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: '아니야', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}

export function HabitSettings() {
  const { colors, styles } = useThemed(makeStyles);
  const db = useSQLiteContext();
  const n = useNickname();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(async () => {
    setHabits(await getHabits(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load().catch(() => {});
    }, [load]),
  );

  const full = habits.length >= HABIT_MAX;
  const name = draft?.name.trim() ?? '';

  async function save() {
    if (!draft || !name) return;
    if (draft.id == null) await addHabit(db, name, draft.emoji);
    else await updateHabit(db, draft.id, name, draft.emoji);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setDraft(null);
    await load();
  }

  function remove(h: Habit) {
    confirmAsk(`지울 거야 ${n}?`, `"${h.name}" 습관을 지울게. 지난 체크 기록은 그대로 남아.`, '지울게', async () => {
      await deleteHabit(db, h.id);
      setDraft(null);
      await load();
    });
  }

  return (
    <Card>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 18 }}>✅ 매일 습관</T>
          <T style={{ fontSize: 13, color: colors.textSoft }}>
            매일 지킬 걸 최대 {HABIT_MAX}개까지 정해봐. 오늘 화면에서 체크할 수 있어
          </T>
        </View>
      </View>

      <View style={styles.list}>
        {habits.map((h) => (
          <Pressable
            key={h.id}
            onPress={() => setDraft({ id: h.id, name: h.name, emoji: h.emoji })}
            style={[styles.row, draft?.id === h.id && styles.rowEditing]}
          >
            <T style={{ fontSize: 20 }}>{h.emoji}</T>
            <T style={{ flex: 1, fontSize: 16 }}>{h.name}</T>
            <T style={{ fontSize: 12, color: colors.textSoft }}>✎</T>
          </Pressable>
        ))}
        {habits.length === 0 && !draft && (
          <T style={{ fontSize: 14, color: colors.textSoft }}>{n}, 아직 습관이 없어. 물 마시기, 영양제 같은 걸 넣어봐!</T>
        )}
      </View>

      {draft ? (
        <View style={styles.form}>
          <View style={styles.emojis}>
            {HABIT_EMOJIS.map((e) => (
              <Pressable
                key={e}
                onPress={() => setDraft({ ...draft, emoji: e })}
                style={[styles.emoji, draft.emoji === e && styles.emojiOn]}
              >
                <T style={{ fontSize: 22 }}>{e}</T>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={draft.name}
            onChangeText={(v) => setDraft({ ...draft, name: v })}
            onSubmitEditing={save}
            maxLength={HABIT_NAME_MAX}
            placeholder="예) 물 2L 마시기, 영양제 먹기"
            placeholderTextColor={colors.textSoft}
            returnKeyType="done"
            autoFocus
            style={styles.input}
          />
          <View style={styles.formButtons}>
            <Button label="취소" onPress={() => setDraft(null)} color={colors.neutralBtn} textColor={colors.text} style={{ flex: 1 }} />
            {draft.id != null && (
              <Button
                label="삭제"
                onPress={() => remove(habits.find((h) => h.id === draft.id)!)}
                color={colors.redSoft}
                textColor={colors.red}
                style={{ flex: 1 }}
              />
            )}
            <Button label="저장" onPress={save} disabled={!name} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <Button
          label={full ? `최대 ${HABIT_MAX}개까지만 만들 수 있어` : '＋ 습관 추가'}
          onPress={() => setDraft({ id: null, name: '', emoji: HABIT_EMOJIS[0] })}
          disabled={full}
          color={colors.accentDark}
          style={{ marginTop: 12 }}
        />
      )}
    </Card>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  list: { gap: 8, marginTop: 12 },
  row: {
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
  rowEditing: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  form: { marginTop: 12, gap: 10 },
  emojis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  emoji: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  input: {
    fontFamily: 'Jua_400Regular',
    fontSize: 18,
    color: colors.text,
    backgroundColor: colors.field,
    borderWidth: 2,
    borderColor: colors.line,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  formButtons: { flexDirection: 'row', gap: 8 },
});
