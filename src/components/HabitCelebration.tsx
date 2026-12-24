import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { Nyang } from './Nyang';
import { type Palette } from '@/lib/constants';
import { useThemed } from '@/lib/prefs';
import { SpeechBubble } from './ui';

const FADE_IN_MS = 220;
const HOLD_MS = 1500;
/** 선물처럼 오래 읽어야 하는 문구는 조금 더 머문다 */
const LONG_HOLD_MS = 2800;
const FADE_OUT_MS = 700;

type Props = {
  /** 값이 바뀔 때마다 한 번 보여준다. 0 은 아직 보여줄 일이 없다는 뜻 */
  trigger: number;
  message: string;
  /** true 면 문구가 더 오래 떠 있는다 */
  long?: boolean;
};

/** 습관을 다 지켰을 때나 새 옷을 받았을 때, 화면 가운데에 라니와 말풍선이 떴다가 서서히 사라진다. 터치는 아래 화면으로 통과한다. */
export function HabitCelebration({ trigger, message, long = false }: Props) {
  const { styles } = useThemed(makeStyles);
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.85));

  useEffect(() => {
    if (trigger === 0) return;
    const native = Platform.OS !== 'web';
    opacity.setValue(0);
    scale.setValue(0.85);
    const anim = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: FADE_IN_MS, useNativeDriver: native }),
        Animated.spring(scale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: native }),
      ]),
      Animated.delay(long ? LONG_HOLD_MS : HOLD_MS),
      Animated.timing(opacity, { toValue: 0, duration: FADE_OUT_MS, easing: Easing.out(Easing.quad), useNativeDriver: native }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [trigger, long, opacity, scale]);

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Animated.View style={[styles.box, { opacity, transform: [{ scale }] }]}>
        <Nyang mood="happy" size={110} />
        <SpeechBubble style={styles.bubble}>{message}</SpeechBubble>
      </Animated.View>
    </View>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '92%',
    paddingVertical: 14,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 28,
    backgroundColor: colors.overlay,
    borderWidth: 2,
    borderColor: colors.line,
  },
  bubble: { marginLeft: 14, flexShrink: 1 },
});
