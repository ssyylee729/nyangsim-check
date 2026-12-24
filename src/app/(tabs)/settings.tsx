import { useCallback, useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Switch, TextInput, useWindowDimensions, View } from 'react-native';
import { KeyboardAwareScrollView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Notifications from 'expo-notifications';
import * as Haptics from 'expo-haptics';
import { HabitSettings } from '@/components/HabitSettings';
import { Nyang } from '@/components/Nyang';
import { TimePickerModal } from '@/components/TimePickerModal';
import { Button, Card, Chip, SpeechBubble, T } from '@/components/ui';
import { ACCESSORIES, formatTime, NICKNAME_MAX, NICKNAME_PRESETS, REMINDER_LABELS, THEMES, type Palette, type Reminder, type ThemeKey } from '@/lib/constants';
import { getRecordedDates } from '@/db';
import { computeStreak } from '@/lib/streak';
import { todayKey } from '@/lib/dates';
import { useTabReselect } from '@/hooks/useTabReselect';
import { exportBackup, pickBackup, restoreBackup } from '@/lib/backup';
import { josa } from '@/lib/josa';
import { NOTIFICATION_CHANNEL_ID, ensurePermission } from '@/lib/notifications';
import { normalizeNickname, usePrefs, useThemed } from '@/lib/prefs';

/** 버튼 없는 안내창. 웹에서는 Alert 가 동작하지 않아 window.alert 를 쓴다. */
function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n${message}`);
  else Alert.alert(title, message);
}

export default function SettingsScreen() {
  const { colors, styles } = useThemed(makeStyles);
  const { nickname: n, setNickname, theme, setTheme, accessory, setAccessory, unlockedAccessories, remindersEnabled: enabled, setRemindersEnabled, reminders, updateReminder, reload } = usePrefs();
  const db = useSQLiteContext();
  const [busy, setBusy] = useState(false);
  const [permitted, setPermitted] = useState<boolean | null>(null);
  const isCustom = !NICKNAME_PRESETS.includes(n);
  const [customMode, setCustomMode] = useState(isCustom);
  const [nameDraft, setNameDraft] = useState(n);
  const [editing, setEditing] = useState<Reminder | null>(null);
  const [longest, setLongest] = useState(0);
  // 옷장은 한 줄에 4칸. 화면 폭에 맞춰 라니 그림 크기를 정해서 좁은 폰에서도 잘리지 않게 한다 (최대 64).
  const { width } = useWindowDimensions();
  const closetPic = Math.max(40, Math.min(64, Math.floor((width - 32 - 32 - 4 - 3 * 8) / 4) - 8));

  const refresh = useCallback(async () => {
    // 잠긴 옷에 "며칠 남았어" 를 보여주려고 최장 연속일을 읽어 둔다
    setLongest(computeStreak(await getRecordedDates(db), todayKey()).longest);
    if (Platform.OS !== 'web') {
      const p = await Notifications.getPermissionsAsync();
      setPermitted(p.granted);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => {});
    }, [refresh]),
  );

  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  useTabReselect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    reload();
    refresh().catch(() => {});
  });

  function alertNoPermission() {
    Alert.alert(`${n}, 알림이 꺼져 있어`, '기기 설정에서 알림을 허용해줘야 라니가 잔소리하러 갈 수 있어', [
      { text: '다음에', style: 'cancel' },
      { text: '설정 열기', onPress: () => Linking.openSettings() },
    ]);
  }

  async function toggle(next: boolean) {
    const ok = await setRemindersEnabled(next);
    if (next) {
      setPermitted(ok);
      if (!ok) alertNoPermission();
    }
  }

  async function saveReminder(r: Reminder) {
    setEditing(null);
    const ok = await updateReminder(r);
    if (enabled) {
      setPermitted(ok);
      if (!ok) alertNoPermission();
    }
  }

  async function saveName(raw: string) {
    const name = normalizeNickname(raw);
    if (!name) {
      Alert.alert('앗', '라니가 부를 호칭을 적어줘 🐱');
      setNameDraft(n);
      return;
    }
    setNameDraft(name);
    if (NICKNAME_PRESETS.includes(name)) setCustomMode(false);
    if (name === n) return;
    await setNickname(name);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  async function sendTest() {
    const ok = permitted || (await ensurePermission());
    if (!ok) {
      Alert.alert(`${n}, 알림 권한이 필요해`);
      return;
    }
    setPermitted(true);
    await Notifications.scheduleNotificationAsync({
      content: { title: '라니의 잔소리다냥! 😼', body: `${n} 테스트 알림이야. 건강 챙겨줘 ${n}~` },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 3, channelId: NOTIFICATION_CHANNEL_ID },
    });
    Alert.alert('3초 뒤에 라니가 잔소리하러 갈게 🐾');
  }

  async function onExport() {
    setBusy(true);
    try {
      const { meals, days } = await exportBackup(db);
      if (Platform.OS === 'web') notify('백업 파일을 내려받았어 🐾', `끼니 ${meals}개 · 하루 기록 ${days}개`);
    } catch (e) {
      notify('앗, 내보내기에 실패했어', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function onImport() {
    let picked: Awaited<ReturnType<typeof pickBackup>>;
    try {
      picked = await pickBackup();
    } catch (e) {
      notify('앗, 불러올 수 없어', e instanceof Error ? e.message : String(e));
      return;
    }
    if (!picked) return;
    const { backup, stats } = picked;
    const when = backup.exportedAt.slice(0, 10);
    const title = '이 백업으로 바꿀까?';
    const message = `${when} 백업 · 끼니 ${stats.meals}개 · 하루 기록 ${stats.days}개\n\n지금 기록은 모두 이 백업으로 바뀌어. 되돌릴 수 없어!`;

    const run = async () => {
      setBusy(true);
      try {
        await restoreBackup(db, backup);
        reload();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        notify(`다 돌아왔어 ${n}! 🎉`, '라니가 기록을 전부 다시 챙겨놨다냥');
      } catch (e) {
        notify('앗, 불러오기에 실패했어', `기존 기록은 그대로야.\n${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setBusy(false);
      }
    };

    // react-native-web 의 Alert 는 버튼을 띄우지 못해서 웹에서는 브라우저 확인창을 쓴다.
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${message}`)) run();
      return;
    }
    Alert.alert(title, message, [
      { text: '아니야', style: 'cancel' },
      { text: '불러올게', style: 'destructive', onPress: run },
    ]);
  }

  const activeCount = reminders.filter((r) => r.enabled).length;
  const nameChanged = normalizeNickname(nameDraft) !== n;

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']}>
      <KeyboardAwareScrollView ref={scrollRef} bottomOffset={40} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <Nyang mood={enabled ? 'idle' : 'sleepy'} size={120} />
            <SpeechBubble style={{ marginLeft: 14, flex: 1 }}>
              {enabled && activeCount > 0
                ? `${n}, 내가 하루 ${activeCount}번 찾아가서 잔소리할 거야. 건강 챙겨야 하니까 도망치면 안 된다냥 😼`
                : `알림을 끄면 라니는 낮잠 잔다냥... ${n} 건강은 누가 챙겨... 쿨쿨 💤`}
            </SpeechBubble>
          </View>

          <Card>
            <T style={{ fontSize: 18 }}>🐾 라니가 부르는 호칭</T>
            <T style={{ fontSize: 13, color: colors.textSoft, marginTop: 2 }}>
              앱 곳곳과 알림에서 라니가 이렇게 불러줄게
            </T>
            <View style={styles.chips}>
              {NICKNAME_PRESETS.map((p) => (
                <Chip
                  key={p}
                  label={p}
                  selected={!customMode && p === n}
                  onPress={() => {
                    setCustomMode(false);
                    setNameDraft(p);
                    saveName(p).catch(() => {});
                  }}
                />
              ))}
              <Chip
                label={isCustom ? `✏️ ${n}` : '✏️ 직접 입력'}
                selected={customMode}
                onPress={() => {
                  setCustomMode(true);
                  setNameDraft(isCustom ? n : '');
                }}
              />
            </View>
            {customMode && (
              <View style={styles.nameRow}>
                <TextInput
                  value={nameDraft}
                  onChangeText={setNameDraft}
                  onSubmitEditing={() => saveName(nameDraft)}
                  maxLength={NICKNAME_MAX}
                  placeholder="예) 할머니, 예쁜 엄마, 엄마밍"
                  placeholderTextColor={colors.textSoft}
                  returnKeyType="done"
                  autoFocus={!isCustom}
                  style={styles.input}
                />
                <Button label="저장" onPress={() => saveName(nameDraft)} disabled={!nameChanged} style={{ paddingHorizontal: 20 }} />
              </View>
            )}
            <T style={{ fontSize: 13, color: colors.textSoft, marginTop: 10 }}>
              미리보기: &quot;{n} 오늘 뭐 먹었는지 라니한테만 말해봐~&quot;
            </T>
          </Card>

          <Card>
            <T style={{ fontSize: 18 }}>🧣 라니 옷장</T>
            <T style={{ fontSize: 13, color: colors.textSoft, marginTop: 2 }}>
              연속으로 기록하면 아이템이 열려.
            </T>
            <View style={styles.closet}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setAccessory(null).catch(() => {});
                }}
                style={[styles.closetItem, accessory === null && styles.closetItemOn]}
              >
                <Nyang mood="happy" accessory={null} size={closetPic} />
                <T style={{ fontSize: 13, color: accessory === null ? colors.text : colors.textSoft }}>기본</T>
              </Pressable>
              {ACCESSORIES.map((a) => {
                const open = unlockedAccessories.includes(a.key);
                const on = accessory === a.key;
                // 아직 못 연 옷은 이름도 모습도 숨기고 남은 일수만 알려준다
                if (!open) {
                  return (
                    <View key={a.key} style={[styles.closetItem, styles.closetItemLocked]}>
                      <View style={[styles.lockBox, { height: closetPic }]}>
                        <T style={{ fontSize: 28 }}>🔒</T>
                      </View>
                      <T style={{ fontSize: 13, color: colors.textSoft }}>{Math.max(a.days - longest, 0)}일 남음</T>
                    </View>
                  );
                }
                return (
                  <Pressable
                    key={a.key}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setAccessory(a.key).catch(() => {});
                    }}
                    style={[styles.closetItem, on && styles.closetItemOn]}
                  >
                    <Nyang mood="happy" accessory={a.key} size={closetPic} />
                    <T style={{ fontSize: 13, color: on ? colors.text : colors.textSoft }}>{a.label}</T>
                  </Pressable>
                );
              })}
            </View>
            <T style={{ fontSize: 12, color: colors.textSoft, marginTop: 10 }}>
              지금까지 최장 {longest}일 연속 · {ACCESSORIES.find((a) => a.days > longest)
                ? `다음 옷은 ${ACCESSORIES.find((a) => a.days > longest)!.days}일 연속이면 열려`
                : '옷을 전부 모았어!'}
            </T>
          </Card>

          <HabitSettings />

          <Card>
            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 18 }}>냥심체크 알림</T>
                <T style={{ fontSize: 13, color: colors.textSoft }}>시간을 누르면 바꿀 수 있어</T>
              </View>
              <Switch
                value={enabled}
                onValueChange={toggle}
                trackColor={{ true: colors.accent, false: colors.switchOff }}
                thumbColor="#fff"
              />
            </View>

            <View style={styles.times}>
              {reminders.map((r) => {
                const on = enabled && r.enabled;
                return (
                  <View key={r.key} style={[styles.timeRow, !enabled && { opacity: 0.4 }]}>
                    <Pressable
                      disabled={!enabled}
                      onPress={() => setEditing(r)}
                      hitSlop={6}
                      style={[styles.timeBtn, !r.enabled && { opacity: 0.5 }]}
                    >
                      <T style={{ fontSize: 20, color: on ? colors.accentDark : colors.textSoft }}>{formatTime(r.hour, r.minute)}</T>
                      <T style={{ fontSize: 12, color: colors.textSoft }}>✎</T>
                    </Pressable>
                    <T style={{ fontSize: 15, color: r.enabled ? colors.text : colors.textSoft, flex: 1 }}>{REMINDER_LABELS[r.key]}</T>
                    <Switch
                      disabled={!enabled}
                      value={r.enabled}
                      onValueChange={(v) => saveReminder({ ...r, enabled: v })}
                      trackColor={{ true: colors.accent, false: colors.switchOff }}
                      thumbColor="#fff"
                    />
                  </View>
                );
              })}
            </View>

            {enabled && permitted === false && (
              <T style={{ color: colors.red, fontSize: 13, marginTop: 10 }}>
                {n}, 알림 권한이 없어서 라니가 잔소리를 못 해. 기기 설정에서 허용해줘!
              </T>
            )}
            {Platform.OS !== 'web' && <Button label="테스트 알림 받아보기" onPress={sendTest} style={{ marginTop: 14 }} color={colors.accentDark} />}
          </Card>

          <Card>
            <T style={{ fontSize: 18 }}>🎨 앱 색깔</T>
            <View style={styles.themes}>
              {(Object.keys(THEMES) as ThemeKey[]).map((key) => {
                const t = THEMES[key];
                const on = key === theme;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setTheme(key).catch(() => {});
                    }}
                    style={styles.themeItem}
                  >
                    <View style={[styles.swatch, { backgroundColor: t.colors.bg, borderColor: on ? t.colors.accentDark : t.colors.line }]}>
                      <View style={[styles.swatchDot, { backgroundColor: t.colors.accent }]} />
                    </View>
                    <T style={{ fontSize: 13, color: on ? colors.text : colors.textSoft }}>{t.label}</T>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <Card>
            <T style={{ fontSize: 18, marginBottom: 4 }}>🔒 내 기록은 내 폰에만</T>
            <T style={{ fontSize: 14, color: colors.textSoft, lineHeight: 20 }}>
              {josa(n, '이/가')} 먹은 기록, 점수, 총평은 모두 이 기기 안에만 저장돼. 서버로 보내지 않으니 안심하고 라니한테만 냥심고백 해도 된다냥!
              (앱을 지우면 기록도 같이 사라지니 조심해 {n})
            </T>
          </Card>

          <Card>
            <T style={{ fontSize: 18, marginBottom: 4 }}>💾 기록 백업</T>
            <T style={{ fontSize: 14, color: colors.textSoft, lineHeight: 20 }}>
              폰을 바꾸거나 앱을 지우기 전에 내보내 두면, 나중에 그 파일로 기록을 그대로 되살릴 수 있어.
              카톡 나에게 보내기나 구글 드라이브에 저장해두면 좋다냥
            </T>
            <View style={styles.backupRow}>
              <Button label="내보내기" onPress={onExport} disabled={busy} style={{ flex: 1 }} color={colors.accentDark} />
              <Button label="불러오기" onPress={onImport} disabled={busy} style={{ flex: 1 }} color={colors.neutralBtn} textColor={colors.text} />
            </View>
          </Card>
      </KeyboardAwareScrollView>

      <TimePickerModal
        visible={editing != null}
        title={editing ? `${REMINDER_LABELS[editing.key]} 시간` : ''}
        hour={editing?.hour ?? 8}
        minute={editing?.minute ?? 0}
        onCancel={() => setEditing(null)}
        onConfirm={(hour, minute) => editing && saveReminder({ ...editing, hour, minute })}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 48, gap: 14 },
  hero: { flexDirection: 'row', alignItems: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameRow: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  input: {
    flex: 1,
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
  closet: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  closetItem: {
    flexBasis: '22%',
    flexGrow: 1,
    alignItems: 'center',
    gap: 2,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.field,
  },
  closetItemOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  closetItemLocked: { opacity: 0.6 },
  /** 높이는 라니 그림과 같게 줘서(코드에서) 열린 칸과 잠긴 칸의 줄이 어긋나지 않게 한다 */
  lockBox: { alignItems: 'center', justifyContent: 'center' },
  themes: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  themeItem: { alignItems: 'center', gap: 6, flex: 1 },
  swatch: { width: 48, height: 48, borderRadius: 24, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  swatchDot: { width: 24, height: 24, borderRadius: 12 },
  backupRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  times: { marginTop: 14, gap: 8 },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.field,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    paddingVertical: 6,
    paddingLeft: 8,
    paddingRight: 10,
  },
  timeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.cardWarm,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
});
