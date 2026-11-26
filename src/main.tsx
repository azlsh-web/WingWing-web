import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { setClock } from './core';
import { BusyNotice } from './data/busy';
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
