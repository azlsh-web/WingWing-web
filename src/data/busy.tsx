/* eslint-disable react-refresh/only-export-components -- 통로 감싸기와 알림을 한 파일에 둔다 */
/**
 * 저장 중 알림: 저장이 0.4초 넘게 걸리면 화면 아래에 "저장하는 중…"을 띄운다.
 * 저장 뒤 서버에서 다시 받아 오는 동안 화면이 그대로라 멈춘 것처럼 보여서, 기능마다가 아니라 데이터 통로 한 곳에서 지켜본다.
 * 그냥 읽기(처음 열기·창 돌아올 때)는 화면마다 따로 스켈레톤(src/ui/Skeleton.tsx)이 있어 띄우지 않는다. 저장에 이어지는 다시 읽기만 함께 센다.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { DataPort } from './port';

const SHOW_AFTER = 400; // 이보다 빠르면 깜박이지 않게 띄우지 않는다
const SLOW_AFTER = 8000;
const HIDE_AFTER = 150; // 저장 → 다시 읽기 사이 잠깐 비는 틈에 꺼졌다 켜지지 않게

// 화면이 여러 DataProvider(👁 이 사람으로 보기)를 겹쳐 써도 알림은 하나
let writes = 0;
let reads = 0;
let saving = false; // 이번 바쁜 동안 저장이 있었나
let quietTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function settle() {
  if (writes + reads > 0) return;
  clearTimeout(quietTimer);
  quietTimer = setTimeout(() => { if (writes + reads === 0 && saving) { saving = false; emit(); } }, HIDE_AFTER);
}

// 알림과 상관없는 것: 동기 함수, 화면마다 수십 번 부르는 그림 주소, 풀면서 뒤에서 저장하는 ▶ 이어서,
// 화면을 먼저 바꾸고 뒤에서 저장하는 펜 표시(markOps — 못 하면 되돌리고 알린다. 칠할 때마다 알림이 떠 느려 보였다, 2026-12-01)
// AI에게 물어보기(askQuiz)는 저장이 아니고, 답이 흘러나오는 칸이 스스로 기다림을 보여 준다
const SKIP = new Set<keyof DataPort>(['reportPresence', 'listPresence', 'getAssetUrl', 'currentUserId', 'saveQuizResume', 'addMark', 'deleteMarks', 'askQuiz']);
const isRead = (name: string) => /^(get|list)/.test(name);
const tracked = new WeakSet<DataPort>();

// 개발 중 느린 서버 흉내: ?slow=1500 이면 모든 요청을 1.5초 늦춘다 (배포본에서는 무시)
const slowMs = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('slow')) || 0 : 0;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 통로의 모든 비동기 함수를 감싸 진행 중인 저장·읽기를 센다 */
export function trackBusy(port: DataPort): DataPort {
  if (tracked.has(port)) return port;
  const wrapped = new Proxy(port, {
    get(target, prop, receiver) {
      const value: unknown = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function' || typeof prop !== 'string' || SKIP.has(prop as keyof DataPort)) return value;
      const fn = value as (...args: unknown[]) => unknown;
      return (...args: unknown[]) => {
        const read = isRead(prop);
        // 저장 중이 아닐 때의 읽기는 세지 않는다
        if (read && !saving && writes === 0) return slowMs ? wait(slowMs).then(() => fn.apply(target, args)) : fn.apply(target, args);
        if (read) reads++; else { writes++; if (!saving) { saving = true; clearTimeout(quietTimer); emit(); } }
        clearTimeout(quietTimer);
        const done = () => { if (read) reads--; else writes--; settle(); };
        const run = slowMs ? wait(slowMs).then(() => fn.apply(target, args)) : Promise.resolve().then(() => fn.apply(target, args));
        return run.finally(done);
      };
    },
  });
  tracked.add(wrapped);
  return wrapped;
}

const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

/** 화면 아래 "저장하는 중…". main.tsx에서 한 번만 그린다 */
export function BusyNotice() {
  const busy = useSyncExternalStore(subscribe, () => saving);
  const [stage, setStage] = useState<'hidden' | 'shown' | 'slow'>('hidden');
  useEffect(() => {
    if (!busy) return;
    const show = setTimeout(() => setStage('shown'), SHOW_AFTER);
    const slow = setTimeout(() => setStage('slow'), SLOW_AFTER);
    return () => { clearTimeout(show); clearTimeout(slow); setStage('hidden'); };
  }, [busy]);
  return (
    <div className="ui-busy" role="status" aria-live="polite">
      {busy && stage !== 'hidden' && (
        <div className="ui-toast busy"><span className="ui-busy-dot" aria-hidden />{stage === 'slow' ? '조금 오래 걸려요. 저장하는 중…' : '저장하는 중…'}</div>
      )}
    </div>
  );
}
