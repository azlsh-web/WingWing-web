import { createContext } from 'react';

/** 과목마다 수식($…$)을 켜고 끈다. 끈 과목(셸 기호 $가 많은 과목)은 $를 글자 그대로 — 과목 화면이 감싼다 */
export const MathContext = createContext(true);
