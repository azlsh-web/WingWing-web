/**
 * 🧪 체험 과목: 모든 기능을 한 번에 확인할 수 있게 데이터를 채운 과목을 만든다 (DataPort만 사용 — mock·Supabase 공통).
 * 확인할 수 있는 것: LIVE 배너(지금 수업 중), 시험(클로즈북·오픈북·시간 미정), 목차·브릿지·개념·숨은 구어체(듣기),
 * 수식·형광펜·표, 그림, 문제(OX·3지·5지, 맞음·틀림 기록 → 오답노트·통계), 문제 없는 단원(⚔️ 없는 단원만),
 * 포스트잇, 펜 표시, 🪄 반영 대기(강의노트·수업 기록), 반영 기록(되돌리기).
 * 글은 이 파일에서 새로 쓴 예시 내용이다.
 */
import { clockNow, localDate, planFromText, termOfDate } from '../../core';
import type { DataPort } from '../../data/port';
import type { ClassSlot, Id } from '../../types/schema';

export const DEMO_NAME = '🧪 체험: 세포와 유전';

export const DEMO_ANSWER = `===NODE: 1 | 세포의 구조===
[SUMMARY] 세포를 둘러싼 막과 세포 안 소기관
===NODE: 1.1 | 세포막===
[SUMMARY] 세포 안팎을 나누고 물질 출입을 조절하는 막
===NODE: 1.1.1 | 인지질 이중층===
[SUMMARY] 세포막의 기본 뼈대
[IMAGE_SLOT: fig_1 | 인지질 이중층 단면]
[BRIDGE]
세포가 살아 있으려면 먼저 안과 밖이 나뉘어야 해요. 그 경계가 세포막이고, 세포막의 뼈대는 인지질이라는 분자가 두 겹으로 늘어선 구조예요. 이 구조 덕분에 세포막은 아무거나 통과시키지 않아요.
[CONCEPT]
- **인지질**: 친수성 머리 + 소수성 꼬리 2개
- 물속에서 꼬리끼리 안쪽으로 모여 **이중층**을 이룸
- ==선택적 투과성==: 작고 극성이 없는 분자(O₂, CO₂)는 잘 통과, 이온·큰 분자는 잘 못 통과
- 막 단백질이 박혀 있어 물질 운반·신호 전달을 맡음
[SPEECH]
인지질은 머리 쪽은 물을 좋아하고 꼬리 쪽은 물을 싫어하는 분자예요. 그래서 물속에서는 꼬리끼리 안쪽으로 숨고 머리는 바깥을 향하면서 두 겹 막이 저절로 만들어져요. 이렇게 생긴 막은 산소나 이산화탄소처럼 작고 극성이 없는 분자는 쉽게 지나가게 하지만, 이온이나 큰 분자는 잘 지나가지 못하게 해요. 이걸 선택적 투과성이라고 하고 시험에 자주 나와요. 막에는 단백질도 박혀 있어서 물질을 운반하거나 신호를 전달하는 일을 해요.
[QUIZ: OX]
Q: 인지질의 꼬리 부분은 물을 좋아하는 친수성이다.
ANSWER: X
EXPLANATION: 꼬리는 소수성, 머리가 친수성이다.
[QUIZ: 3지선다]
Q: 세포막을 가장 쉽게 통과하는 것은?
IMAGE_REF: fig_1
1) 산소(O₂) | 작고 극성이 없어 잘 통과한다
2) 나트륨 이온(Na⁺) | 전하가 있어 잘 못 통과한다
3) 포도당 | 커서 운반 단백질이 필요하다
ANSWER: 1
EXPLANATION: 작고 극성이 없는 분자가 이중층을 쉽게 지난다.
[QUIZ: 5지선다]
Q: 세포막의 선택적 투과성을 가장 잘 설명한 것은?
1) 모든 물질을 같은 속도로 통과시킨다 | 선택적이지 않다
2) 물질의 크기와 극성에 따라 통과 정도가 다르다 | 정답
3) 단백질만 통과시킨다 | 아니다
4) 이온만 통과시킨다 | 이온은 오히려 잘 못 통과한다
5) 아무것도 통과시키지 않는다 | 그러면 세포가 살 수 없다
ANSWER: 2
EXPLANATION: 크기와 극성이 통과를 결정한다.
===NODE: 1.1.2 | 막 수송===
[SUMMARY] 에너지를 쓰는지에 따라 나뉘는 물질 이동
[BRIDGE]
막이 아무거나 통과시키지 않는다면, 세포는 필요한 물질을 어떻게 들여올까요? 농도 차를 따라 저절로 움직이는 길과, 에너지를 써서 거슬러 올리는 길이 있어요.
[CONCEPT]
| 구분 | 수동 수송 | 능동 수송 |
|---|---|---|
| 방향 | 고농도 → 저농도 | 저농도 → 고농도 |
| ATP | 쓰지 않음 | ==씀== |
| 예 | 확산, 삼투 | Na⁺-K⁺ 펌프 |
- **삼투**: 물이 반투과성 막을 지나 용질 농도가 높은 쪽으로 이동함
[SPEECH]
수동 수송은 비탈을 굴러 내려가는 공처럼 농도가 높은 곳에서 낮은 곳으로 저절로 움직이는 거예요. 그래서 에너지가 들지 않아요. 확산과 삼투가 여기에 속하고, 삼투는 특히 물이 막을 지나 용질이 더 진한 쪽으로 가는 현상이에요. 반대로 능동 수송은 공을 비탈 위로 밀어 올리는 것처럼 농도가 낮은 곳에서 높은 곳으로 옮기는 거라 ATP라는 에너지가 필요해요. 대표적인 예가 나트륨-칼륨 펌프예요.
[QUIZ: OX]
Q: 능동 수송은 ATP를 사용한다.
ANSWER: O
EXPLANATION: 농도 기울기를 거스르므로 에너지가 필요하다.
[QUIZ: 5지선다]
Q: 다음 중 수동 수송이 아닌 것은?
1) 확산 | 수동 수송
2) 삼투 | 수동 수송
3) 촉진 확산 | 수동 수송
4) Na⁺-K⁺ 펌프 | ATP를 쓰는 능동 수송
5) 기체 교환 | 확산이므로 수동 수송
ANSWER: 4
EXPLANATION: 펌프는 ATP를 쓰는 능동 수송이다.
===NODE: 1.2 | 세포 소기관===
[SUMMARY] 세포 안에서 일을 나눠 맡는 구조
===NODE: 1.2.1 | 미토콘드리아===
[SUMMARY] 세포 호흡으로 ATP를 만드는 곳
[IMAGE_SLOT: fig_2 | 미토콘드리아 구조]
[BRIDGE]
막 수송에서 ATP가 계속 나왔죠. 그 ATP를 대부분 만드는 곳이 미토콘드리아예요.
[CONCEPT]
- **세포 호흡**: $\\mathrm{C_6H_{12}O_6 + 6O_2 \\rightarrow 6CO_2 + 6H_2O} + \\text{ATP}$
- 이중막 구조, 안쪽 막이 접혀 **크리스타**를 이룸 → 표면적 증가
- 자체 DNA를 가짐 (==세포내 공생설==의 근거)
[SPEECH]
미토콘드리아는 포도당과 산소로 ATP를 만드는 세포의 발전소예요. 포도당 하나와 산소 여섯 분자가 반응해서 이산화탄소 여섯 분자와 물 여섯 분자, 그리고 ATP가 나와요. 미토콘드리아는 막이 두 겹인데 안쪽 막이 주름처럼 접혀 있어서 크리스타라고 불러요. 접혀 있으니 반응할 표면이 넓어지는 거예요. 그리고 자기만의 DNA를 갖고 있는데, 이게 옛날에 다른 세균이 세포 안에 들어와 함께 살게 됐다는 세포내 공생설의 근거가 돼요.
[QUIZ: 3지선다]
Q: 미토콘드리아 안쪽 막이 접혀 있는 구조의 이름은?
IMAGE_REF: fig_2
1) 크리스타 | 정답
2) 그라나 | 엽록체의 구조
3) 핵공 | 핵막의 구멍
ANSWER: 1
EXPLANATION: 접힌 안쪽 막을 크리스타라 한다.
===NODE: 2 | 유전===
[SUMMARY] 형질이 부모에서 자손으로 전해지는 규칙
===NODE: 2.1 | 멘델 유전===
[SUMMARY] 완두 실험에서 나온 유전 법칙
===NODE: 2.1.1 | 분리의 법칙===
[SUMMARY] 대립유전자는 생식세포를 만들 때 나뉜다
[BRIDGE]
이제 세포에서 한 걸음 물러나, 부모의 형질이 자식에게 어떻게 전해지는지 볼게요. 출발점은 멘델의 완두 실험이에요.
[CONCEPT]
- 한 형질을 정하는 **대립유전자** 2개 중 하나씩 생식세포로 들어감
- 잡종(Aa)끼리 교배 → 표현형 비 ==3 : 1==, 유전자형 비 1 : 2 : 1
[SPEECH]
우리 몸의 형질 하나는 대립유전자 두 개가 함께 정해요. 그런데 정자나 난자 같은 생식세포를 만들 때는 이 두 개가 나뉘어서 하나씩만 들어가요. 이게 분리의 법칙이에요. 그래서 큰 A와 작은 a를 가진 잡종끼리 교배하면 자손의 유전자형은 AA, Aa, aa가 1 대 2 대 1로 나오고, 우성이 겉으로 드러나니까 표현형은 3 대 1이 돼요.
===NODE: 2.1.2 | 하디-바인베르크 평형===
[SUMMARY] 집단의 대립유전자 빈도가 유지되는 조건
[BRIDGE]
분리의 법칙이 한 가족 안의 이야기였다면, 이번엔 집단 전체로 넓혀 볼게요.
[CONCEPT]
- 대립유전자 빈도 p + q = 1
- 유전자형 빈도: $p^2 + 2pq + q^2 = 1$
- 조건: 큰 집단, 무작위 교배, 돌연변이·이주·자연선택 없음
[SPEECH]
집단에서 한 대립유전자의 빈도를 p, 다른 하나를 q라고 하면 둘을 더해 1이에요. 그러면 유전자형의 빈도는 p 제곱, 2pq, q 제곱이 되고, 이것도 다 더하면 1이에요. 이 균형은 집단이 크고, 무작위로 짝을 짓고, 돌연변이나 이주, 자연선택이 없을 때만 유지돼요. 현실에서 이 조건이 깨지면 진화가 일어나는 거예요.
[QUIZ: 5지선다]
Q: 열성 동형접합(aa) 빈도가 0.16일 때 a의 빈도 q는?
1) 0.16 | q²이 0.16이다
2) 0.4 | √0.16 = 0.4
3) 0.6 | p의 값이다
4) 0.84 | 1 − 0.16
5) 0.32 | 2pq 쪽 계산 실수
ANSWER: 2
EXPLANATION: q² = 0.16이므로 q = 0.4.
[QUIZ: OX]
Q: 하디-바인베르크 평형은 자연선택이 있어도 유지된다.
ANSWER: X
EXPLANATION: 자연선택이 있으면 빈도가 변한다.
`;

const TEXTBOOK = `1장 세포의 구조
1.1 세포막 — 인지질 이중층, 선택적 투과성, 막 단백질
1.2 막 수송 — 확산, 삼투, 능동 수송(Na⁺-K⁺ 펌프)
1.3 세포 소기관 — 미토콘드리아(세포 호흡, 크리스타)
2장 유전
2.1 멘델 유전 — 분리의 법칙(3:1)
2.2 집단 유전 — 하디-바인베르크 평형(p² + 2pq + q² = 1)`;

const SLIDES_WEEK3 = `3주차 강의노트 — 리보솜과 단백질 합성
- 리보솜: rRNA + 단백질, 대단위체·소단위체
- 번역: mRNA의 코돈을 읽어 아미노산을 잇는다
- 거친면 소포체에 붙은 리보솜 → 분비 단백질`;

const TRANSCRIPT = `자 오늘은 어… 잠깐만요 마이크가… 네 들리죠? 지난 시간에 미토콘드리아까지 했고요.
(10초 정적)
이거 시험에 나옵니다. 크리스타가 왜 접혀 있냐, 표면적 넓히려고. 이거 꼭 기억하세요.
그리고 다음 주는 리보솜 할 거예요. 과제는 금요일까지고… 아 출석 부르는 거 깜빡했네.`;

const pad = (n: number) => String(n).padStart(2, '0');
const hm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/** 그림 자리를 채울 간단한 도식 (캔버스로 그린다) */
async function drawFigure(kind: 'membrane' | 'mito'): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 300;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7f9ff'; g.fillRect(0, 0, 640, 300);
  g.font = '18px sans-serif'; g.fillStyle = '#223';
  if (kind === 'membrane') {
    for (let x = 40; x < 600; x += 28) {
      for (const [y, dir] of [[100, 1], [200, -1]] as const) {
        g.fillStyle = '#4a7dff'; g.beginPath(); g.arc(x, y, 10, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#e0a800'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x - 4, y + 10 * dir); g.lineTo(x - 4, y + 40 * dir); g.moveTo(x + 4, y + 10 * dir); g.lineTo(x + 4, y + 40 * dir); g.stroke();
      }
    }
    g.fillStyle = '#223';
    g.fillText('친수성 머리 (바깥)', 20, 70); g.fillText('소수성 꼬리 (안쪽)', 240, 158); g.fillText('친수성 머리 (세포 안)', 20, 245);
  } else {
    g.strokeStyle = '#223'; g.lineWidth = 4; g.beginPath(); g.ellipse(320, 150, 260, 110, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#e0407f'; g.lineWidth = 3; g.beginPath();
    for (let x = 100; x <= 540; x += 40) { g.lineTo(x, 70); g.lineTo(x + 20, 230); }
    g.stroke();
    g.fillStyle = '#223'; g.fillText('바깥막', 290, 30); g.fillText('크리스타 (접힌 안쪽 막)', 230, 280);
  }
  return new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
}

export async function createDemoSubject(port: DataPort): Promise<Id> {
  const now = clockNow();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  // 지금 수업 중이 되도록 (LIVE 배너): 15분 단위로 지금 -30분 ~ +45분
  const start = Math.max(0, Math.floor((nowMin - 30) / 15) * 15);
  const end = Math.min(23 * 60 + 45, start + 75);
  const schedule: ClassSlot[] = [{ dayOfWeek: now.getDay() as ClassSlot['dayOfWeek'], startTime: hm(start), endTime: hm(end) }];
  const at = (days: number, h: number, m: number) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const term = termOfDate(now);
  const subject = await port.createSubject({
    name: DEMO_NAME,
    schedule,
    termYear: term.year, termSeason: term.season,
    code: 'DEMO101', section: '01', professor: '체험',
    sortOrder: -1,
    exams: [
      { name: '중간', examType: 'closed-book', date: at(7, 10, 30), endDate: at(7, 12, 0), scopeNodeIds: [] },
      { name: '기말', examType: 'open-book', date: at(56, 0, 0), timeTbd: true, scopeNodeIds: [] },
    ],
  });

  // 교재(반영됨) — 내용은 아래 답으로 들어간다
  const textbook = await port.createMaterial({ subjectId: subject.id, name: '체험_교재_1-2장.txt', kind: 'textbook', pageCount: 1, pages: [{ page: 1, text: TEXTBOOK }], file: new Blob([TEXTBOOK], { type: 'text/plain' }) });
  const snap = await port.getSnapshot(subject.id);
  const r = planFromText(DEMO_ANSWER, snap, 'auto', undefined, { materialIds: [textbook.id], materialProgress: [{ id: textbook.id, from: 1, through: 1, done: true }] });
  if (!r.ok) throw new Error(`체험 과목 내용을 읽지 못했어요: ${r.errors[0]?.message ?? ''}`);
  await port.applyPlan(r.plan);

  // 그림 자리 채우기
  let after = await port.getSnapshot(subject.id);
  for (const slot of r.plan.slots ?? []) {
    const asset = after.assets.find((a) => a.key === slot.key);
    if (asset) await port.fillAsset(asset, await drawFigure(slot.source === 'fig_2' ? 'mito' : 'membrane'));
  }

  // 풀이 기록: 맞은 것·틀린 것 섞어서 (오답노트·통계·숙련도 링)
  after = await port.getSnapshot(subject.id);
  for (const [i, q] of after.quizzes.entries()) {
    const right = q.answerIndex ?? 0;
    const wrong = i % 3 === 1;
    await port.addAttempt({ quizId: q.id, solveId: crypto.randomUUID(), peeked: false, selectedChoice: wrong ? (right + 1) % Math.max(2, q.choices.length || 2) : right, isCorrect: !wrong, contentHash: q.contentHash });
  }

  // 포스트잇 · 펜 표시 (1.1.1)
  const unit = after.nodes.find((n) => n.label.startsWith('1.1.1'));
  const concept = unit && after.blocks.find((b) => b.nodeId === unit.id && b.kind === 'concept');
  if (unit) {
    await port.createPostit(unit.id, { markdown: '내 정리: 머리는 물 좋아함, 꼬리는 물 싫어함 → 꼬리끼리 안쪽', mediaKeys: [] });
    await port.createPostit(unit.id, { markdown: '> 선택적 투과성\n\n**시험에 나온다고 하심!**', mediaKeys: [] });
  }
  if (concept) {
    await port.addMark({ subjectId: subject.id, blockId: concept.id, quote: '인지질', occurrence: 0, style: 'highlight', color: 'yellow' });
    await port.addMark({ subjectId: subject.id, blockId: concept.id, quote: '막 단백질', occurrence: 0, style: 'underline', color: 'blue' });
  }

  // 🪄 반영 대기: 새 강의노트 + 오늘 수업 기록
  await port.createMaterial({ subjectId: subject.id, name: '3주차_강의노트.txt', kind: 'slides', pageCount: 1, pages: [{ page: 1, text: SLIDES_WEEK3 }], file: new Blob([SLIDES_WEEK3], { type: 'text/plain' }) });
  // 지난주 같은 요일 수업의 전사본(🪄 반영 대기). 오늘 수업은 지금 진행 중이라 🎙가 깜빡인다
  await port.saveLectureSession({ subjectId: subject.id, date: localDate(new Date(now.getTime() - 7 * 86400000)), liveScratchpad: '크리스타 = 표면적! 시험', transcriptText: TRANSCRIPT });
  // 달력: 다음 주 같은 요일 휴강, 사흘 뒤 보강
  await port.saveClassEvent({ subjectId: subject.id, date: localDate(new Date(now.getTime() + 7 * 86400000)), kind: 'cancel' });
  await port.saveClassEvent({ subjectId: subject.id, date: localDate(new Date(now.getTime() + 3 * 86400000)), kind: 'extra', startTime: '14:00', endTime: '15:15' });
  return subject.id;
}
