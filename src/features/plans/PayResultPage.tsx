import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { track } from '../../analytics';
import { queryKeys, useBilling, useData } from '../../data/DataProvider';
import type { DataPort, PayResult, PayReturn } from '../../data/port';
import { Button, Loading, SkelLines } from '../../ui';
import { clearPayReturn, failText, readPayReturn } from './payReturn';
import { dayText, paidTitle, perks } from './planText';
import './PayResultPage.css';

/** 결제 화면을 떠난다: 기억해 둔 돌아온 값을 지우고 앱의 보통 주소로 (경로가 /pay/…라 새로 연다) */
function leave(to: '/#/plans' | '/') {
  clearPayReturn();
  window.location.replace(to);
}

// 같은 주문의 승인은 한 번만 보낸다 — 개발 모드(StrictMode)는 효과를 두 번 돌린다. 서버도 두 번 와도 한 번만 처리한다
const sent = new Map<string, Promise<PayResult>>();
const confirmOnce = (port: DataPort, back: PayReturn) => {
  let p = sent.get(back.orderId);
  if (!p) { p = port.confirmPayment(back); sent.set(back.orderId, p); p.catch(() => sent.delete(back.orderId)); }
  return p;
};

/**
 * 결제 성공 화면 (/pay/success) — 결제창에서 돌아온 값을 서버에 넘겨 승인한다.
 * 여기까지 왔다고 결제가 끝난 것이 아니다: 서버가 주문의 금액과 견준 뒤 토스에 승인을 청해야 끝난다.
 */
export function PaySuccessPage() {
  const port = useData();
  const client = useQueryClient();
  const [back] = useState(() => { const v = readPayReturn('success'); return v?.kind === 'success' ? v : null; });
  const [result, setResult] = useState<PayResult | null>(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState(0);
  const billing = useBilling(result !== null);

  useEffect(() => {
    if (!back) return;
    let alive = true;
    confirmOnce(port, back).then((r) => {
      if (!alive) return;
      setResult(r);
      void client.invalidateQueries({ queryKey: queryKeys.billing });
      // 새로 고침으로 다시 확인한 것은 세지 않는다
      if (!r.already) track('pay_done', { plan: r.plan });
    }).catch((e: unknown) => { if (alive) setError(e instanceof Error && e.message ? e.message : '결제를 확인하지 못했어요. 잠시 뒤 다시 확인해 주세요.'); });
    return () => { alive = false; };
  }, [back, port, client, round]);

  if (!back) return <PayShell title="결제 정보를 찾지 못했어요"><p>결제창에서 돌아온 값이 없어요. 요금제 화면에서 지금 요금제를 확인해 주세요.</p><div className="pay-actions"><Button variant="primary" onClick={() => leave('/#/plans')}>요금제 보기</Button></div></PayShell>;
  if (error) return <PayShell title="결제를 확인하지 못했어요">
    <p>{error}</p>
    <div className="pay-actions"><Button variant="primary" onClick={() => { setError(''); setRound((n) => n + 1); }}>다시 확인하기</Button><Button variant="ghost" onClick={() => leave('/#/plans')}>요금제로 돌아가기</Button></div>
  </PayShell>;
  // 요금제 표(이름 · 혜택)까지 받은 뒤에 한 번에 보인다 — 먼저 그리면 제목이 "이용권 이용권이 켜졌어요"였다가 바뀌었다.
  // 표를 한 번에 못 받으면 더 기다리지 않고 이름 없이 (다시 받기는 뒤에서 계속한다)
  if (!result || (billing.isPending && billing.failureCount === 0)) return <PayShell title="결제를 확인하고 있어요"><Loading what="결제 확인"><SkelLines n={3} /></Loading></PayShell>;
  const plan = billing.data?.plans.find((p) => p.id === result.plan);
  return <PayShell title={paidTitle(plan?.name)}>
    {result.endsAt && <p><strong>{dayText(result.endsAt)}</strong>까지 쓸 수 있어요. 저절로 다시 결제되지 않아요.</p>}
    {plan && <ul className="pay-perks">{perks(plan).map((text) => <li key={text}>{text}</li>)}</ul>}
    <p className="pay-test">테스트 결제라서 실제로 돈이 나가지 않았어요.</p>
    <div className="pay-actions"><Button variant="primary" onClick={() => leave('/')}>공부하러 가기</Button><Button variant="ghost" onClick={() => leave('/#/plans')}>요금제 보기</Button></div>
  </PayShell>;
}

/** 결제 실패 화면 (/pay/fail) — 결제창을 닫았거나 카드사가 거절했다. 주소에 적힌 안내 글은 쓰지 않고 코드로만 말을 고른다 */
export function PayFailPage() {
  const [back] = useState(() => readPayReturn('fail'));
  return <PayShell title="결제가 끝나지 않았어요">
    <p>{failText(back?.kind === 'fail' ? back.code : 'UNKNOWN')}</p>
    <p className="pay-test">이용권은 켜지지 않았고, 요금제는 그대로예요.</p>
    <div className="pay-actions"><Button variant="primary" onClick={() => leave('/#/plans')}>요금제로 돌아가기</Button><Button variant="ghost" onClick={() => leave('/')}>홈으로</Button></div>
  </PayShell>;
}

function PayShell({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="pay"><section className="pay-card" aria-live="polite"><h1>{title}</h1>{children}</section></main>;
}
