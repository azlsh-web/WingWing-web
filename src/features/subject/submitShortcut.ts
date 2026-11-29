import type { KeyboardEvent } from 'react';

/** 입력 조합 중에는 그대로 두고 저장·전송 버튼과 같은 동작을 한다. */
export function submitOnShortcut(event: KeyboardEvent, submit: () => void) {
  if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey) || event.nativeEvent.isComposing || event.repeat) return;
  event.preventDefault();
  submit();
}
