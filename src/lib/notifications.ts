import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Reminder, ReminderKey } from '@/lib/constants';

const CHANNEL_ID = 'nyangsim-daily';
/** 이름을 바꾸기 전 채널. 설정 화면에 중복으로 남지 않게 지운다. */
const LEGACY_CHANNEL_ID = 'yangsim-daily';

const MESSAGES: Record<ReminderKey, { title: string; bodies: (n: string) => string[] }> = {
  morning: {
    title: '라니의 아침 잔소리 🌅',
    bodies: (n) => [
      `${n} 일어났어? 아침 꼭 챙겨 먹어야 돼냥! 🐱`,
      `건강 챙겨줘 ${n}! 오늘 아침은 뭐 먹을 거야?`,
      `${n} 오늘도 건강하게 가보자냥! 😼`,
    ],
  },
  lunch: {
    title: '라니의 점심 잔소리 🍚',
    bodies: (n) => [
      `${n} 점심 뭐 먹었는지 라니한테만 말해봐 😾`,
      `${n} 밥은 먹었어? 먹었으면 라니한테 기록부터 해줘!`,
      `${n} 혹시 점심에 몰래 디저트 먹은 거 아니지...? 👀`,
    ],
  },
  dinner: {
    title: '라니의 저녁 잔소리 🍽️',
    bodies: (n) => [
      `${n} 저녁 시간이야! 오늘 건강 잘 챙기고 있어? 😼`,
      `${n} 오후 간식 먹었으면 지금 라니한테 양심고백 해봐 😾`,
      `${n} 저녁은 가볍게 먹기로 했잖아! 라니는 믿는다냥 🥗`,
    ],
  },
  night: {
    title: '라니의 밤 잔소리 🌙',
    bodies: (n) => [
      `${n} 야식 생각하고 있지...? 😾 먹기 전에 라니한테 먼저 말해봐`,
      `${n} 오늘 하루 어땠어? 건강 챙겨줘 제발~ ⭐`,
      `${n} 혼술은 안 했어? 라니는 다 알고 있다냥 👀`,
    ],
  },
};

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export function setupNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export const NOTIFICATION_CHANNEL_ID = CHANNEL_ID;

/** Android 13+ 에서는 알림 채널이 먼저 있어야 권한 요청 팝업이 뜬다. */
async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.deleteNotificationChannelAsync(LEGACY_CHANNEL_ID).catch(() => {});
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '라니의 잔소리 알림',
    // eslint-disable-next-line import/namespace -- `export *` 로 내보내는 enum 을 린트가 추적하지 못함
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 100, 200],
  });
}

export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await ensureAndroidChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
}

/**
 * 사용자가 고른 시간에 매일 로컬 알림을 (다시) 예약한다.
 * 알림 문구가 매번 같으면 심심해서, 앱을 열 때마다 문구를 새로 뽑아 다시 예약한다.
 */
export async function scheduleDailyReminders(reminders: Reminder[], nickname: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const granted = await ensurePermission();
  if (!granted) return false;

  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const r of reminders) {
    if (!r.enabled) continue;
    const msg = MESSAGES[r.key];
    await Notifications.scheduleNotificationAsync({
      content: { title: msg.title, body: pick(msg.bodies(nickname)) },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: r.hour,
        minute: r.minute,
        channelId: CHANNEL_ID,
      },
    });
  }
  return true;
}

export async function cancelDailyReminders() {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
