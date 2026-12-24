import { useMemo } from 'react';
import { SvgXml } from 'react-native-svg';
import { nyangSvg, type NyangAccessory, type NyangMood, type NyangView } from '@/characters/nyangSvg';
import { usePrefs } from '@/lib/prefs';

type Props = {
  mood?: NyangMood;
  view?: NyangView;
  size?: number;
  /** 안 주면 라니가 지금 입고 있는 옷, null 이면 아무것도 안 입는다 */
  accessory?: NyangAccessory | null;
};

/** 우리집 고양이 "라니" */
export function Nyang({ mood = 'idle', view = 'full', size = 96, accessory }: Props) {
  const worn = usePrefs().accessory;
  const dressed = accessory === undefined ? worn : accessory;
  const xml = useMemo(() => nyangSvg(mood, view, dressed), [mood, view, dressed]);
  const height = view === 'face' ? (size * 150) / 180 : size;
  return <SvgXml xml={xml} width={size} height={height} />;
}
