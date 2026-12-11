import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { initAnalytics } from './analytics';
import { takePayReturn } from './features/plans/payReturn';
import App from './app/App';
import { setClock } from './core';
import { BusyNotice } from './data/busy';
import { apiUrl } from './config/environment';
import { DataProvider } from './data/DataProvider';
import { createMockPort, memoryStore } from './data/mock/mockPort';
import { ThemeLive, ToastProvider } from './ui';
import './ui/tokens.css';
import { watchScrollbars } from './ui/scrollbars';

// 보드(board.html)가 장면마다 띄울 때: ?db=memory 는 샘플 데이터로 새로 시작하고 저장하지 않는다, ?now= 는 시각을 옮긴다
const params = new URLSearchParams(location.search);
const now = params.get('now');
if (now) setClock(now);
watchScrollbars();
// 결제창에서 돌아온 주소면 결제 키 등을 꺼내 두고 주소에서 지운다 — 통계를 켜기 전에 (주소가 통계 · 방문 기록에 남지 않게)
takePayReturn();
initAnalytics(); // 방문 통계 — VITE_GA_ID가 있을 때만 켜진다 (src/analytics)
// Render 무료 서버는 15분 쉬면 잠들어 첫 요청이 30초 넘게 걸린다. 로그인을 기다리지 않고 지금 깨운다 (응답은 안 읽는다)
if (import.meta.env.VITE_DATA_SOURCE === 'api') void fetch(`${apiUrl}/health`, { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
const port = params.get('db') === 'memory' ? createMockPort({ store: memoryStore() }) : undefined;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DataProvider port={port}>
      <ToastProvider>
        <App />
        <BusyNotice />
        <ThemeLive />
      </ToastProvider>
    </DataProvider>
  </StrictMode>,
);
