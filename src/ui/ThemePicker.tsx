/** ⚙️ 설정 맨 위: 테마 2행 4열 + 배경 움직임 [OFF|ON] (사용자 2026-11-26).
 * 칸은 그 테마의 작은 견본(바탕·강조·포인트)과 이름 — 지금 테마는 테두리 대신 견본이 커지고 이름이 진해진다.
 * 견본의 작은 점(파랑 · 노랑 등)은 상태 표시가 아니라 그 테마의 포인트 색이라 그리드 아래 한 줄로 알려 준다 (2026-12-13) */
import type { CSSProperties } from 'react';
import { OnOff } from './OnOff';
import { THEMES, setTheme, setThemeMotion, useTheme, useThemeMotion, type ThemeId } from './themes';
import './ThemePicker.css';

export function ThemePicker({ onPick }: { /** 계정에 저장 (바꾼 것만) */ onPick?: (id: ThemeId) => void }) {
  const cur = useTheme();
  const motion = useThemeMotion();
  return (
    <>
      <div className="theme-grid" role="radiogroup" aria-label="테마">
        {THEMES.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={cur === t.id} className="theme-cell" title={`${t.name} 테마`}
            onClick={() => { setTheme(t.id); onPick?.(t.id); }}
            style={{ '--sw-bg': t.swatch[0], '--sw-ac': t.swatch[1], '--sw-pt': t.swatch[2] } as CSSProperties}>
            <span className="theme-sw" aria-hidden><span className="theme-emoji">{t.emoji}</span></span>
            <span className="theme-name">{t.name}</span>
          </button>
        ))}
      </div>
      <p className="theme-legend">동그라미 속 색은 그 테마의 바탕 · 강조 · 포인트(작은 점) 색이에요</p>
      <div className="set-onoff">
        <span>
          <strong>배경 움직임</strong>
          <small>테마 배경이 움직이고, 빈 곳을 누르면 반응해요 · 이 기기만</small>
        </span>
        <OnOff label="배경 움직임" on={motion} onChange={setThemeMotion} />
      </div>
    </>
  );
}
