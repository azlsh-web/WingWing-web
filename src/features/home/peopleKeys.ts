/** 함께 만드는 사람 · 그룹 react-query 키 (People · Groups가 같이 쓴다 — 컴포넌트 파일에 두면 fast refresh가 깨진다) */
import type { Id } from '../../types/schema';

export const membersKey = (subjectId: Id) => ['members', subjectId] as const;
export const GROUPS_KEY = ['groups'] as const;
