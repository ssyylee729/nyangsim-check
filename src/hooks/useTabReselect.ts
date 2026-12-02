import { useEffect, useRef } from 'react';
import { useNavigation } from 'expo-router';

/**
 * 이미 보고 있는 하단 탭을 한 번 더 누르면 onReselect 를 부른다.
 * (맨 위로 스크롤 + 새로고침 용도) 다른 탭에서 넘어올 때는 부르지 않는다.
 */
export function useTabReselect(onReselect: () => void, enabled = true) {
  const navigation = useNavigation();
  const callback = useRef(onReselect);

  useEffect(() => {
    callback.current = onReselect;
  });

  useEffect(() => {
    if (!enabled) return;
    // tabPress 는 탭이 바뀌기 전에 오므로, 이 시점에 포커스돼 있으면 같은 탭을 다시 누른 것이다.
    return navigation.addListener('tabPress' as never, () => {
      if (navigation.isFocused()) callback.current();
    });
  }, [navigation, enabled]);
}
