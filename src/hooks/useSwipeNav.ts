import { useMemo } from 'react';
import { PanResponder } from 'react-native';

const MIN_DISTANCE = 60;

/**
 * 좌우 스와이프로 이전/다음 이동. 가로 움직임이 확실할 때만 제스처를 가져가서
 * 세로 스크롤과 탭은 그대로 동작한다. 왼쪽으로 밀면 다음(+1), 오른쪽으로 밀면 이전(-1).
 */
export function useSwipeNav(onShift: (delta: number) => void) {
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 15 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < MIN_DISTANCE || Math.abs(g.dx) < Math.abs(g.dy) * 1.5) return;
          onShift(g.dx < 0 ? 1 : -1);
        },
      }).panHandlers,
    [onShift],
  );
}
