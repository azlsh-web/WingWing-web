import { useEffect, useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { track } from '../../analytics';
import { useBilling, useData } from '../../data/DataProvider';
import type { PaidPlanId } from '../../data/port';
import { Button, Loading, Skel, SkelLines, useToast } from '../../ui';
import { adminPerks, dayText, perks, won } from './planText';
import { isUserCancel, openPayWindow, tossClientKey } from './toss';
import './PlansPage.css';

/**
 * 요금제 화면 (#/plans) — 무료 · 플러스 · 프로. 숫자는 서버가 준 표로만 그린다(화면에 숫자를 따로 두지 않는다).
 * 결제는 테스트 결제다: 30일 이용권을 한 번 사는 것이고, 저절로 다시 결제되지 않는다.
 */
export function PlansPage({ onBack }: { onBack: () => void }) {
  const port = useData();
  const billing = useBilling();
  const toast = useToast();
  const [buying, setBuying] = useState<PaidPlanId | null>(null);
  const data = billing.data;
  // 요금제 화면을 연 횟수 (결제 시작 · 완료와 견줘 어디서 그만두는지 본다)
  useEffect(() => { track('plans_viewed'); }, []);
  const clientKey = tossClientKey();
  // 서버에 테스트 결제 키가 있고, 화면에도 테스트 클라이언트 키가 있어야 결제창을 열 수 있다 (mock은 가짜 결제)
  const canPay = !!data?.pay.ready && (data.pay.mock === true || clientKey !== null);

  async function buy(plan: PaidPlanId) {
    if (buying) return;
    setBuying(plan);
    track('pay_start', { plan });
    try {
      // 금액은 서버가 정한다 — 화면은 요금제 이름만 보낸다
      const order = await port.startPayment(plan);
      if (order.mock) {
        // 서버가 없는 연습 모드: 결제창 대신 바로 돌아온 것처럼 (성공 화면이 승인을 흉내 낸다)
        window.location.assign(`/pay/success?paymentKey=mock_${order.orderId}&orderId=${order.orderId}&amount=${order.amount}`);
        return;
      }
      if (!clientKey) throw new Error('결제는 준비 중이에요.');
      await openPayWindow(order, clientKey);
    } catch (e) {
      if (!isUserCancel(e)) toast(e instanceof Error && e.message ? e.message : '결제창을 열지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
    } finally {
      setBuying(null);
    }
  }

  return <main className="plans">
    <header className="plans-head">
      <button type="button" className="plans-back" aria-label="돌아가기" onClick={onBack}><ArrowLeft size={20} aria-hidden /></button>
      <h1>요금제</h1>
    </header>
    <p className="plans-test"><strong>테스트 결제: 실제로 돈이 나가지 않아요.</strong> 수업 과제로 결제 흐름을 붙여 본 것이라, 결제창에서 결제해도 카드에서 빠져나가지 않아요.</p>
    {billing.isPending ? <Loading what="요금제" className="plans-cards">{[0, 1, 2].map((i) => <div key={i} className="plan"><Skel w="40%" h={20} /><Skel w="60%" h={28} /><SkelLines n={3} /></div>)}</Loading>
      : !data ? <div className="plans-failed"><p>요금제를 불러오지 못했어요.</p><Button onClick={() => void billing.refetch()}>다시 불러오기</Button></div>
      : <>
        {/* 관리자는 요금제와 따로 돈다 — 무료 카드에 ✓를 두지 않고 실제 한도를 위에 (2026-12-13) */}
        {data.admin && <section className="plans-admin" aria-label="지금 내 요금제">
          <h2>관리자<Check size={18} aria-label="지금 내 요금제" /></h2>
          <ul className="plan-perks">{adminPerks(data.ai.limit).map((text) => <li key={text}>{text}</li>)}</ul>
        </section>}
        <ul className="plans-cards">
          {data.plans.map((p) => {
            const mine = p.id === data.current.plan && !(data.admin && p.id === 'free');
            const paid = p.id !== 'free';
            return <li key={p.id} className={`plan ${p.id === 'pro' ? 'is-best' : ''}`} aria-current={mine ? 'true' : undefined}>
              {/* 지금 내 요금제는 ✓로, 끝나는 날은 그 카드 안에 */}
              <h2>{p.name}{mine && <Check size={18} aria-label="지금 내 요금제" />}</h2>
              <p className="plan-price"><strong>{won(p.price)}</strong>{paid && <span> / {data.passDays}일</span>}{mine && data.current.endsAt && <small>{dayText(data.current.endsAt)}까지</small>}</p>
              <ul className="plan-perks">{perks(p).map((text) => <li key={text}>{text}</li>)}</ul>
              {paid && <Button variant={p.id === 'pro' ? 'primary' : 'default'} aria-label={`${p.name} ${mine ? `${data.passDays}일 더 이어서 사기` : `${data.passDays}일 이용권 사기`}`} disabled={!canPay || buying !== null} onClick={() => void buy(p.id as PaidPlanId)}>
                {!canPay ? '결제 준비 중' : mine ? `${data.passDays}일 더 이어서 사기` : `${data.passDays}일 이용권 사기`}
              </Button>}
            </li>;
          })}
        </ul>
        <ul className="plans-notes">
          <li>한 번 결제하면 {data.passDays}일 동안 써요. 저절로 다시 결제되지 않아요.</li>
          <li>이용권이 끝나면 무료로 돌아가요. 만든 과목과 올린 자료는 지워지지 않고, 새로 만들기 · 올리기만 무료 한도까지로 줄어요.</li>
        </ul>
      </>}
  </main>;
}
