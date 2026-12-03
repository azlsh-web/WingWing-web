import { createContext, useContext, useState } from 'react';

/** 셀로판지(가리기): 0 = 끔, 켤 때마다 새 번호 — 다시 켜면 열어 둔 답도 다시 가려진다 */
export const FocusHideContext = createContext(0);

export function useBlank() {
  const round = useContext(FocusHideContext);
  const [openRound, setOpenRound] = useState(0);
  const hidden = round > 0 && openRound !== round;
  return { on: round > 0, hidden, toggle: () => setOpenRound(hidden ? round : 0) };
}
