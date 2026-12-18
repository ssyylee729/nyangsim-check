import { useEffect } from 'react';
import { Stack, router } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts, Jua_400Regular } from '@expo-google-fonts/jua';
import { DB_NAME, migrate } from '@/db';
import { setupNotificationHandler } from '@/lib/notifications';
import { PrefsProvider, useColors } from '@/lib/prefs';

SplashScreen.preventAutoHideAsync().catch(() => {});
setupNotificationHandler();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Jua_400Regular });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  // 알림 예약은 PrefsProvider 가 저장된 호칭/시간을 읽은 뒤에 한다.

  // 알림을 눌러서 들어오면 오늘 탭으로 보낸다.
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      router.navigate('/');
    });
    return () => sub.remove();
  }, []);

  if (!fontsLoaded) return null;

  return (
    <KeyboardProvider>
      <SQLiteProvider databaseName={DB_NAME} onInit={migrate}>
        <PrefsProvider>
          <StatusBar style="dark" />
          <Screens />
        </PrefsProvider>
      </SQLiteProvider>
    </KeyboardProvider>
  );
}

/** 테마 색을 읽어야 해서 PrefsProvider 안쪽에 따로 둔다. */
function Screens() {
  const colors = useColors();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="day/[date]" options={{ presentation: 'card' }} />
    </Stack>
  );
}
