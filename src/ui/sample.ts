/**
 * 로그인 전 둘러보기(샘플)인지 — 앱 셸(GuestRoutes)이 true로 감싼다 (2026-12-13).
 * 로그인해야 되는 일(쌤 목소리 받기 · 요금제 · 문제 공개)을 설명하는 글을 샘플에서는 "로그인하면 …"으로 바꿀 때만 읽는다.
 * 권한을 여는 데 쓰지 않는다 — 샘플은 이 탭 메모리에서만 돌고 서버에 묻지 않는다.
 */
import { createContext, useContext } from 'react';

export const SampleMode = createContext(false);
export const useSampleMode = () => useContext(SampleMode);
