/** 마지막 글자에 받침이 있는지. 한글이 아니면 null */
function hasBatchim(word: string): boolean | null {
  const last = word.trim().slice(-1);
  if (!last) return null;
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return null;
  return code % 28 !== 0;
}

type Pair = '이/가' | '은/는' | '을/를' | '과/와' | '아/야';

/** 호칭 뒤에 알맞은 조사를 붙인다. 예) josa('엄마', '이/가') → '엄마가' */
export function josa(word: string, pair: Pair): string {
  const [withB, withoutB] = pair.split('/');
  const b = hasBatchim(word);
  if (b === null) return `${word}(${withB})${withoutB}`;
  return word + (b ? withB : withoutB);
}
