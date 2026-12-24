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
      `${n} 일어났어? 아침 꼭 챙겨 먹어야 된다냥! 🐱`,
      `건강 챙겨줘 ${n}! 오늘 아침은 뭐 먹을 거야?`,
      `${n} 오늘도 건강하게 가보자냥! 😼`,
    ],
  },
  lunch: {
    title: '라니의 점심 잔소리 🍚',
    bodies: (n) => [
      `${n} 점심 뭐 먹었는지 라니한테만 말해봐 😾`,
      `${n} 밥은 먹었어? 먹었으면 라니한테 알려줘!`,
      `${n} 혹시 점심에 몰래 디저트 먹은 거 아니지...? 👀`,
    ],
  },
  dinner: {
    title: '라니의 저녁 잔소리 🍽️',
    bodies: (n) => [
      `${n} 저녁 시간이야! 오늘 건강 잘 챙기고 있어? 😼`,
      `${n} 오후 간식 먹었으면 지금 라니한테 냥심고백 해봐 😾`,
      `${n} 저녁은 가볍게 먹기로 했잖아! 라니는 믿는다냥 🥗`,
    ],
  },
  night: {
    title: '라니의 밤 잔소리 🌙',
    bodies: (n) => [
      `${n} 야식 생각하고 있지...? 😾 먹기 전에 라니한테 먼저 말해봐`,
      `${n} 오늘 하루 어땠어? 건강 챙겨줘 제발~ ❤️`,
      `${n} 혼술은 안 했어? 라니는 다 알고 있다냥 👀`,
    ],
  },
};

/** 이만큼 앱을 안 열면 "어디 갔어" 알림이 간다. 앱을 열 때마다 이 시점이 뒤로 밀린다. */
export const COMEBACK_NUDGE_DAYS = 2;
const COMEBACK_NUDGE_HOUR = 20;
const COMEBACK_NUDGE_ID = 'comeback-nudge';

const COMEBACK_MESSAGE = {
  title: '라니가 기다리고 있어 😿',
  bodies: (n: string) => [
    `${n}... 어디 갔어? 라니 혼자 기다리고 있다냥 😿`,
    `${n} 이틀째 소식이 없네... 밥은 잘 챙겨 먹고 있어? 🥺`,
    `${n} 보고 싶다냥... 잠깐이라도 들러서 오늘 뭐 먹었는지 알려줘 🐾`,
    `라니는 ${n} 기다리다 졸고 있었다냥... 💤 잠깐만 들러줘!`,
  ],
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

/**
 * 앱을 안 열고 COMEBACK_NUDGE_DAYS 일이 지나면 저녁에 한 번 가는 일회성 알림을 예약한다.
 * 앱이 앞으로 올 때마다 다시 예약하므로, 꾸준히 쓰는 동안에는 울리지 않는다.
 * 기록을 안 남긴 날을 세는 게 아니라 앱을 안 연 날을 센다 (기록 때마다 다시 예약하지 않아도 되도록).
 * 권한을 새로 묻지는 않는다 (앱이 앞으로 올 때마다 불러서 팝업이 반복되지 않게).
 */
export async function scheduleComebackNudge(nickname: string): Promise<void> {
  if (Platform.OS === 'web') return;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return;

  const date = new Date();
  date.setDate(date.getDate() + COMEBACK_NUDGE_DAYS);
  date.setHours(COMEBACK_NUDGE_HOUR, 0, 0, 0);

  await Notifications.cancelScheduledNotificationAsync(COMEBACK_NUDGE_ID).catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: COMEBACK_NUDGE_ID,
    content: { title: COMEBACK_MESSAGE.title, body: pick(COMEBACK_MESSAGE.bodies(nickname)) },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
  });
}

export async function cancelDailyReminders() {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
