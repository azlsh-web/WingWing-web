/** 요금제 화면 · 결제 결과 화면이 같이 쓰는 글 (숫자는 서버가 준 요금제 표에서만 온다) */
import type { PlanInfo } from '../../data/port';

export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
/** 2000MB → 2GB (요금제 표는 MB로 온다) */
export const size = (mb: number) => (mb >= 1000 ? `${mb / 1000}GB` : `${mb}MB`);
export const dayText = (iso: string) => new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso));

/** 요금제마다 달라지는 세 가지 — 모두 실제로 비용이 드는 곳이다(AI 호출 · 과목 수 · 저장 공간) */
export function perks(p: PlanInfo): string[] {
  return [`AI에게 물어보기 하루 ${p.aiPerDay}번`, `과목 ${p.subjects}개까지 만들기`, `과목마다 자료 ${size(p.storageMb)}`];
}

/** 결제 성공 제목: "플러스 이용권이 켜졌어요". 요금제 이름을 모르면(표를 못 받음) "이용권이 켜졌어요" — "이용권 이용권"이 되지 않게 */
export function paidTitle(planName?: string | null): string {
  const name = planName?.trim().replace(/\s*이용권$/, '') ?? '';
  return name ? `${name} 이용권이 켜졌어요` : '이용권이 켜졌어요';
}

/** 관리자 — 요금제 표 밖. AI 하루 상한은 서버가 준 값(limit), 과목 수는 제한 없음, 과목 용량은 관리자 화면에서 과목마다 */
export function adminPerks(aiLimit: number): string[] {
  return [`AI에게 물어보기 하루 ${aiLimit}번`, '과목 수 제한 없이 만들기', '과목마다 자료 용량은 관리자 화면에서 정해요'];
}
