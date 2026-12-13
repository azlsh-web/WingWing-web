/**
 * 복습 창 — 탭 셋으로 나뉜다.
 * - 오늘: 시험 날짜에서 거꾸로 센 오늘 몫 (새 개념 · 복습 · 오답 노트)과 오늘 한 만큼 (규칙은 dailyPlan.ts)
 * - 기억 상태: 개념마다 기억 단계가 어디쯤인지, 지금 다시 풀 개념이 몇 개인지 (단계 · 간격 규칙은 memory.ts)
 * - 시험 준비도: 지금 시험을 보면 얼마나 맞힐지 어림 (규칙은 readiness.ts). 모의고사와 약점 요약지도 여기서 연다
 * 한 번 깬 개념이 잊힐 때쯤 다시 나오게 하는 자리다.
 */
import { useState, type KeyboardEvent } from 'react';
import { BookOpen, X } from 'lucide-react';
import { Button, Modal } from '../../../../ui';
import { BOX_INTERVALS, calibrationAdvice, calibrationOf, daysUntil, dueConcepts, dueLabel, examPace, isDue, memoryState, nextDueAt, reviewForecast, summarizeMemory, weakestConcepts } from './memory';
import { ActivityStrip } from './ActivityStrip';
import { dayKey, studyStreak, type DailyLog } from './dailyLog';
import { dailyPlan } from './dailyPlan';
import { MemoryPips } from './MemoryPips';
import type { MockRecord } from './mockExamLog';
import { examReadiness, percent } from './readiness';
import { ReadinessPanel } from './ReadinessPanel';
import { pickRecallRound } from './recall';
import { entriesInRange, missedCount, missedEntries, REVIEW_ROUND_SIZE, ripeMissedCount, type ReviewEntry, type ReviewMode, type ReviewRange } from './review';
import { TodayPlan } from './TodayPlan';
import './ReviewHub.css';

export type HubTab = 'today' | 'memory' | 'ready';
const TABS: readonly { key: HubTab; label: string }[] = [
  { key: 'today', label: '오늘' },
  { key: 'memory', label: '기억 상태' },
  { key: 'ready', label: '시험 준비도' },
];
const NO_LOG: DailyLog = {};

/** 복습 간격을 짧은 말로 (10분 · 1일 · 3일 …) */
const intervalLabel = (ms: number) => ms < 3_600_000 ? `${Math.round(ms / 60_000)}분` : ms < 86_400_000 ? `${Math.round(ms / 3_600_000)}시간` : `${Math.round(ms / 86_400_000)}일`;

/** 나중에 돌아올 개념은 이만큼만 먼저 보여 준다 */
const LATER_PREVIEW = 5;

export function ReviewHub({ entries, chapterNumber, now, examAt, dailyLog = NO_LOG, chapterTitles, initialTab = 'today', mockHistory, onStart, onStartRecall, onStartNew, onStartMock, onOpenWeakSheet, onOpenBoard, onClose }: {
  entries: readonly ReviewEntry[];
  chapterNumber: number;
  now: number;
  /** 시험 시각 (ms). 있으면 남은 날을 보여 준다 */
  examAt?: number;
  /** 날짜별로 한 일 (오늘 탭의 진행 표시 · 연속으로 공부한 날) */
  dailyLog?: DailyLog;
  /** 장 번호 → 장 이름 (시험 준비도 탭) */
  chapterTitles?: ReadonlyMap<number, string>;
  initialTab?: HubTab;
  /** 지난 모의고사 기록 (오래된 것부터) */
  mockHistory?: readonly MockRecord[];
  onStart: (range: ReviewRange, mode: ReviewMode) => void;
  /** 백지 복습 시작 (없으면 버튼을 두지 않는다) */
  onStartRecall?: (range: ReviewRange) => void;
  /** 새 개념 만나러 지도로 가기. nextChapter = 못 만난 개념이 남은 가장 앞 장 */
  onStartNew?: (nextChapter?: number) => void;
  /** 모의고사 열기 (없으면 버튼을 두지 않는다) */
  onStartMock?: () => void;
  /** 약점 요약지 열기 (없으면 버튼을 두지 않는다) */
  onOpenWeakSheet?: () => void;
  /** 이 장의 게시판 열기 (다른 장 개념에는 버튼을 두지 않는다) */
  onOpenBoard: (nodeId: string) => void;
  onClose: () => void;
}) {
  // 이 장에 복습할 게 없고 다른 장에 있으면 전 범위로 연다
  const [range, setRange] = useState<ReviewRange>(() => {
    const hasDue = (list: readonly ReviewEntry[]) => list.some((entry) => isDue(entry, now));
    return !hasDue(entriesInRange(entries, 'chapter', chapterNumber)) && hasDue(entries) ? 'all' : 'chapter';
  });
  const [showAll, setShowAll] = useState(false);
  const [tab, setTab] = useState<HubTab>(initialTab);
  // 탭은 좌우 화살표로도 옮긴다
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = TABS[(TABS.findIndex((item) => item.key === tab) + step + TABS.length) % TABS.length]!;
    setTab(next.key);
    event.currentTarget.querySelector<HTMLElement>(`[data-tab="${next.key}"]`)?.focus();
  };
  const scoped = entriesInRange(entries, range, chapterNumber);
  const summary = summarizeMemory(scoped, now);
  const due = dueConcepts(scoped, now);
  // 이번 복습에 실제로 나오는 착각만 센다 (10분이 안 지난 착각은 아직 차례가 아니다)
  const dueSlips = due.filter((entry) => entry.memory?.misconception).length;
  const later = scoped.filter((entry) => entry.memory && !isDue(entry, now)).sort((a, b) => a.memory!.dueAt - b.memory!.dueAt);
  // 복습할 개념이 한 판보다 많으면 이번 판에 나올 것만 먼저 보여 준다 (예전에 깨 둔 개념이 한꺼번에 몰려도 목록이 길어지지 않게)
  const visibleDue = showAll ? due : due.slice(0, REVIEW_ROUND_SIZE);
  const visibleLater = showAll ? later : later.slice(0, due.length > REVIEW_ROUND_SIZE ? 0 : LATER_PREVIEW);
  const hidden = due.length - visibleDue.length + later.length - visibleLater.length;
  const next = nextDueAt(scoped, now);
  const canPractice = weakestConcepts(scoped).length > 0;
  const missed = missedEntries(scoped, now);
  const missedTotal = missed.reduce((sum, entry) => sum + missedCount(entry), 0);
  // 방금 본 문제: 지금 맞혀도 노트에 남는다 (10분이 지나야 떼어진다)
  const missedFresh = missedTotal - missed.reduce((sum, entry) => sum + ripeMissedCount(entry, now), 0);
  const calibration = calibrationOf(scoped.map((entry) => entry.memory));
  const advice = calibrationAdvice(calibration);
  // 시험 범위 전체 기준 (범위 탭과 상관없이): 아직 못 만난 개념을 시험 전에 한 번씩 보려면 하루 몇 개인지
  const pace = examPace(entries, now, examAt);
  const daysLeft = daysUntil(examAt, now);
  const forecast = reviewForecast(scoped, now);
  const forecastItems = [
    { label: '오늘 겨룬 개념', value: forecast.doneToday },
    { label: '오늘 다시 올 개념', value: forecast.laterToday },
    { label: '내일 올 개념', value: forecast.tomorrow },
    { label: '7일 안에 올 개념', value: forecast.week },
  ].filter((item, index) => item.value > 0 && (index < 3 || forecast.week > forecast.laterToday + forecast.tomorrow));
  const stats = [
    { key: 'solid', label: '단단함', value: summary.solid },
    { key: 'learning', label: '익히는 중', value: summary.learning },
    { key: 'weak', label: '흔들림', value: summary.weak },
    { key: 'none', label: '아직', value: summary.none },
  ];

  // 오늘 탭은 범위 단추와 상관없이 시험 범위 전체를 본다 (하루 몫은 전체에서 나눈다)
  const notesAll = missedEntries(entries).reduce((sum, entry) => sum + missedCount(entry), 0);
  const plan = dailyPlan(entries, dailyLog[dayKey(now)], now, examAt, notesAll);
  const canRecallAll = Boolean(onStartRecall) && pickRecallRound(entries, now).length > 0;
  const recallHere = onStartRecall ? pickRecallRound(scoped, now).length : 0;
  const lastMock = mockHistory?.at(-1);
  // 약점 요약지는 한 번이라도 겨뤄 본 개념이 있어야 실을 게 있다
  const hasMet = entries.some((entry) => entry.memory || entry.cleared);

  const row = (entry: ReviewEntry, dueNow: boolean) => (
    <li key={entry.nodeId} className="mm-review-row">
      <MemoryPips box={entry.memory?.box ?? 0} tone={memoryState(entry.memory)} />
      <span className="mm-review-title">
        {range === 'all' && <span className="mm-review-chapter">{entry.chapterNumber}장</span>}
        {entry.title}
      </span>
      {entry.memory?.misconception && <span className="mm-review-tag is-slip">착각</span>}
      {!entry.memory && <span className="mm-review-tag">첫 점검</span>}
      <span className="mm-review-when">{dueNow ? '지금' : dueLabel(entry.memory!.dueAt, now)}</span>
      {entry.chapterNumber === chapterNumber
        ? <button type="button" className="mm-review-read" aria-label={`${entry.title} 게시판 열기`} title="게시판 열기" onClick={() => onOpenBoard(entry.nodeId)}><BookOpen size={15} aria-hidden /></button>
        : <span className="mm-review-read" aria-hidden />}
    </li>
  );

  return <Modal open title="복습" onClose={onClose} aside={
    <button type="button" className="mm-review-close" aria-label="복습 닫기" title="닫기" onClick={onClose}><X size={18} aria-hidden /></button>
  }>
    <div className="mm-review-tabs" role="tablist" aria-label="복습 창 보기" onKeyDown={onTabKey}>
      {TABS.map((item) => <button key={item.key} type="button" role="tab" id={`mm-review-tab-${item.key}`} data-tab={item.key}
        aria-selected={tab === item.key} aria-controls={`mm-review-panel-${item.key}`} tabIndex={tab === item.key ? 0 : -1}
        onClick={() => setTab(item.key)}>{item.label}</button>)}
    </div>

    {tab === 'today' && <div className="mm-review" role="tabpanel" id="mm-review-panel-today" aria-labelledby="mm-review-tab-today">
      <TodayPlan
        plan={plan}
        streak={studyStreak(dailyLog, now)}
        onStartNew={onStartNew ? () => onStartNew(plan.nextChapter) : undefined}
        onStartReview={() => onStart('all', 'due')}
        onStartNotes={() => onStart('all', 'missed')}
        onStartRecall={canRecallAll ? () => onStartRecall?.('all') : undefined}
      />
      <ActivityStrip log={dailyLog} now={now} />
    </div>}

    {tab === 'ready' && <div className="mm-review" role="tabpanel" id="mm-review-panel-ready" aria-labelledby="mm-review-tab-ready">
      <ReadinessPanel readiness={examReadiness(entries, now, examAt)} chapterTitles={chapterTitles} currentChapter={chapterNumber} daysLeft={daysLeft} onOpenBoard={onOpenBoard}>
        {(onStartMock || (onOpenWeakSheet && hasMet)) && <section className="mm-review-tryout" aria-label="시험 직전 점검">
          {onStartMock && <div className="mm-review-recall">
            <p>
              <strong>모의고사</strong><span> · 힌트 없이 끝까지 풀고 한꺼번에 채점해요</span>
              {lastMock && lastMock.total > 0 && <span className="mm-review-last">{` · 지난번 ${lastMock.right}/${lastMock.total} (${percent(lastMock.right / lastMock.total)}%)`}</span>}
            </p>
            <Button variant="primary" onClick={onStartMock}>모의고사 보기</Button>
          </div>}
          {onOpenWeakSheet && hasMet && <div className="mm-review-recall">
            <p><strong>약점 요약지</strong><span> · 틀리기 쉬운 개념의 핵심 줄만 모아 봐요</span></p>
            <Button onClick={onOpenWeakSheet}>약점 요약지 보기</Button>
          </div>}
        </section>}
      </ReadinessPanel>
    </div>}

    {tab === 'memory' && <div className="mm-review" role="tabpanel" id="mm-review-panel-memory" aria-labelledby="mm-review-tab-memory">
      <div className="mm-review-tools">
        <div className="mm-review-range" role="group" aria-label="복습 범위">
          <button type="button" aria-pressed={range === 'chapter'} onClick={() => { setRange('chapter'); setShowAll(false); }}>{chapterNumber}장</button>
          <button type="button" aria-pressed={range === 'all'} onClick={() => { setRange('all'); setShowAll(false); }}>전 범위</button>
        </div>
        {daysLeft !== null && <span className="mm-review-dday">{daysLeft === 0 ? '오늘 시험' : `시험까지 ${daysLeft}일`}</span>}
      </div>

      <ul className="mm-review-stats" aria-label="개념별 기억 상태">
        {stats.map((stat) => <li key={stat.key} className={`is-${stat.key}`}><strong>{stat.value}</strong><span>{stat.label}</span></li>)}
      </ul>

      <section className="mm-review-now" aria-live="polite">
        {due.length > 0 ? <>
          <p><strong>지금 복습할 개념 {due.length}개</strong>{dueSlips > 0 && <span> · 착각 {dueSlips}개부터</span>}</p>
          <Button variant="primary" onClick={() => onStart(range, 'due')}>복습 시작 · {Math.min(due.length, REVIEW_ROUND_SIZE)}문제</Button>
        </> : <>
          <p><strong>지금 복습할 개념이 없어요</strong>{next !== undefined && <span> · 다음 복습 {dueLabel(next, now)}</span>}</p>
          {canPractice && <Button onClick={() => onStart(range, 'practice')}>약한 개념 미리 풀기</Button>}
        </>}
      </section>

      {missed.length > 0 && <section className="mm-review-missed">
        <p><strong>오답 노트 {missedTotal}문제</strong><span> · 개념 {missed.length}개</span>{missedFresh > 0 && <span> · 방금 본 {missedFresh}문제는 본 지 10분이 지나야 떼어져요</span>}</p>
        <Button onClick={() => onStart(range, 'missed')}>틀린 문제 다시 풀기 · {Math.min(missed.length, REVIEW_ROUND_SIZE)}문제</Button>
      </section>}

      {recallHere > 0 && <section className="mm-review-recall">
        <p><strong>백지 복습</strong><span> · 제목만 보고 적은 뒤 게시판 핵심과 맞춰 봐요</span></p>
        <Button onClick={() => onStartRecall?.(range)}>백지 복습 · {recallHere}개</Button>
      </section>}

      {(due.length > 0 || later.length > 0) && <ul className="mm-review-list">
        {visibleDue.map((entry) => row(entry, true))}
        {visibleLater.map((entry) => row(entry, false))}
      </ul>}
      {(hidden > 0 || showAll) && <button type="button" className="mm-review-more" aria-expanded={showAll} onClick={() => setShowAll((value) => !value)}>
        {showAll ? '접기' : due.length > REVIEW_ROUND_SIZE ? `이번 판 뒤에 올 개념 ${hidden}개 더 보기` : `나중에 돌아올 개념 ${hidden}개 더 보기`}
      </button>}

      {forecastItems.length > 0 && <dl className="mm-review-cal" aria-label="복습 예정">
        {forecastItems.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}개</dd></div>)}
      </dl>}

      {pace && <p className="mm-review-pace">아직 겨뤄 보지 않은 개념 {pace.untested}개 · 하루 {pace.perDay}개씩이면 시험 전에 한 번씩 만나요</p>}

      {calibration.sure + calibration.unsure >= 5 && <dl className="mm-review-cal">
        <div><dt>확신한 답</dt><dd>{calibration.sureRight}/{calibration.sure} 정답</dd></div>
        <div><dt>애매한 답</dt><dd>{calibration.unsureRight}/{calibration.unsure} 정답</dd></div>
      </dl>}
      {advice && <p className={`mm-review-advice is-${advice.tone}`}>{advice.text}</p>}

      <details className="mm-review-help">
        <summary>기억 단계는 이렇게 움직여요</summary>
        <ul>
          <li>확신하고 맞히면 한 단계 위로 가요. 단계마다 {BOX_INTERVALS.map(intervalLabel).join(' → ')} 뒤에 다시 물어요.</li>
          <li>애매하게 맞히면 2단계까지만 오르고, 더 빨리 다시 물어요.</li>
          <li>힌트를 보면 한 단계 아래로, 틀리면 1단계로 돌아가요.</li>
          <li>확신하고 틀리면 착각으로 표시하고 가장 먼저 다시 물어요. 복습 때 힌트 없이 맞히면 표시가 지워져요.</li>
          <li>틀린 문제는 오답 노트에 붙고, 본 지 10분이 지나 힌트 없이 맞히면 떼어져요.</li>
          <li>복습 때가 되기 전에 몰아서 맞혀도 단계는 오르지 않아요.</li>
          <li>시험이 가까우면 간격을 줄여서 시험 전에 다시 만나게 해요.</li>
          <li>백지 복습은 핵심 줄을 모두 떠올리면 확신하고 맞힌 것, 절반 넘게 떠올리면 애매하게 맞힌 것으로 쳐요.</li>
        </ul>
      </details>
    </div>}
  </Modal>;
}
