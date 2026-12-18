import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONT } from '@/lib/constants';
import { useColors } from '@/lib/prefs';

const icon = (emoji: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>;
  };

export default function TabsLayout() {
  // 안드로이드 하단 내비게이션 바(제스처/3버튼)에 탭바가 가려지지 않도록 하단 여백만큼 높이를 늘린다.
  const insets = useSafeAreaInsets();
  const colors = useColors();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.accentDark,
        tabBarInactiveTintColor: colors.textSoft,
        tabBarLabelStyle: { fontFamily: FONT, fontSize: 12 },
        tabBarStyle: { backgroundColor: colors.field, borderTopColor: colors.line, borderTopWidth: 2, height: 64 + insets.bottom, paddingTop: 4, paddingBottom: insets.bottom + 4 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: '오늘', tabBarIcon: icon('🍽️') }} />
      <Tabs.Screen name="month" options={{ title: '한달', tabBarIcon: icon('🗓️') }} />
      <Tabs.Screen name="week" options={{ title: '일주일', tabBarIcon: icon('📝') }} />
      <Tabs.Screen name="settings" options={{ title: '설정', tabBarIcon: icon('🐱') }} />
    </Tabs>
  );
}
