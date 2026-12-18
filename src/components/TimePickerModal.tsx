import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { formatTime, type Palette } from '@/lib/constants';
import { useThemed } from '@/lib/prefs';
import { Button, T } from './ui';

type Props = {
  visible: boolean;
  title: string;
  hour: number;
  minute: number;
  onCancel: () => void;
  onConfirm: (hour: number, minute: number) => void;
};

const AM = Array.from({ length: 12 }, (_, i) => i);
const PM = Array.from({ length: 12 }, (_, i) => i + 12);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

/** 시/분을 눌러서 고르는 간단한 시간 선택 창 */
export function TimePickerModal(props: Props) {
  // 열릴 때마다 현재 값으로 초기화되도록 key 로 다시 마운트한다.
  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onCancel}>
      {props.visible && <Picker key={`${props.hour}:${props.minute}`} {...props} />}
    </Modal>
  );
}

function Picker({ title, hour, minute, onCancel, onConfirm }: Props) {
  const { colors, styles } = useThemed(makeStyles);
  const [h, setH] = useState(hour);
  // 5분 단위가 아닌 값이 저장돼 있어도 그대로 유지할 수 있게 한다.
  const [m, setM] = useState(minute);

  const cell = (selected: boolean, onPress: () => void, label: string) => (
    <Pressable
      key={label}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[styles.cell, selected && styles.cellOn]}
    >
      <T style={{ fontSize: 16, color: selected ? '#fff' : colors.text }}>{label}</T>
    </Pressable>
  );

  return (
    <Pressable style={styles.backdrop} onPress={onCancel}>
      <Pressable style={styles.sheet} onPress={() => {}}>
        <T style={{ fontSize: 20 }}>{title}</T>
        <T style={styles.preview}>{formatTime(h, m)}</T>

        <T style={styles.section}>오전</T>
        <View style={styles.grid}>{AM.map((v) => cell(v === h, () => setH(v), String(v)))}</View>
        <T style={styles.section}>오후</T>
        <View style={styles.grid}>{PM.map((v) => cell(v === h, () => setH(v), String(v)))}</View>

        <T style={styles.section}>분</T>
        <View style={styles.grid}>
          {MINUTES.map((v) => cell(v === m, () => setM(v), String(v).padStart(2, '0')))}
        </View>

        <View style={styles.row}>
          <Button label="취소" color={colors.neutralBtn} textColor={colors.text} onPress={onCancel} style={{ flex: 1 }} />
          <Button label="이 시간으로" onPress={() => onConfirm(h, m)} style={{ flex: 2 }} />
        </View>
      </Pressable>
    </Pressable>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(60,40,20,0.35)', justifyContent: 'center', padding: 20 },
  sheet: { backgroundColor: colors.bg, borderRadius: 24, padding: 18, borderWidth: 2, borderColor: colors.line },
  preview: { fontSize: 40, textAlign: 'center', color: colors.accentDark, marginVertical: 6 },
  section: { fontSize: 14, color: colors.textSoft, marginTop: 10, marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: {
    width: '15%',
    flexGrow: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: '#fff',
  },
  cellOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  row: { flexDirection: 'row', gap: 10, marginTop: 18 },
});
