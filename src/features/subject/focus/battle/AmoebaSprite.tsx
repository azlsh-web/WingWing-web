/**
 * 뽈롱뽈롱 움직이는 아메바 플레이어 스프라이트 (테두리·배경 박스 없는 누끼 SVG).
 * - 반투명 세포질, 핵, 수축포, 방향을 바라보는 두 눈이 이동·정지·복귀 축하 상태에 맞춰 유기적으로 반응한다.
 */
import { useId } from 'react';

export function AmoebaSprite({
  size = 54,
  facing = 'right',
  moving = false,
  celebrating = null,
  className = '',
}: {
  size?: number;
  facing?: 'left' | 'right';
  moving?: boolean;
  /** 개념 완료('study') 또는 전투 승리('battle') 복귀 직후 축하 리액션 */
  celebrating?: 'study' | 'battle' | null;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const eyeShift = celebrating ? 0 : facing === 'left' ? -3 : 3;
  const glowColor = celebrating === 'battle' ? '#facc15' : celebrating === 'study' ? '#38bdf8' : '#2dd4bf';

  return (
    <span
      className={`amoeba-wrap${moving ? ' is-moving' : ''}${celebrating ? ` is-celebrating is-celebrating-${celebrating}` : ''}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size }}
      aria-label="아메바"
    >
      <svg
        className="amoeba-svg"
        width={size}
        height={size}
        viewBox="0 0 64 64"
        aria-hidden
      >
        <defs>
          <radialGradient id={`am-body-${uid}`} cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#d5fef7" stopOpacity="0.98" />
            <stop offset="48%" stopColor="#5eead4" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#0d9488" stopOpacity="0.88" />
          </radialGradient>
          <radialGradient id={`am-nuc-${uid}`} cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#f5d0fe" />
            <stop offset="100%" stopColor="#a855f7" />
          </radialGradient>
          <filter id={`am-glow-${uid}`} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation={celebrating ? '4.5' : '3.4'} floodColor={glowColor} floodOpacity={celebrating ? '0.78' : '0.52'} />
          </filter>
        </defs>

        {/* 부드러운 발밑 그림자 */}
        <ellipse className="amoeba-shadow" cx="32" cy="57" rx="17" ry="4.5" fill="rgba(2, 6, 23, 0.48)" />

        {/* 뽈롱뽈롱 위족이 출렁이는 아메바 몸체 */}
        <g className="amoeba-jelly" filter={`url(#am-glow-${uid})`}>
          <path
            className="amoeba-blob"
            d="M32 10 C42 9, 49 14, 52 21 C57 25, 58 34, 53 40 C51 48, 44 53, 35 53 C27 55, 17 52, 13 45 C7 40, 7 30, 12 24 C14 15, 22 11, 32 10 Z"
            fill={`url(#am-body-${uid})`}
            stroke={celebrating === 'battle' ? 'rgba(254, 240, 138, 0.95)' : 'rgba(240, 253, 250, 0.86)'}
            strokeWidth="2.1"
          />

          {/* 반짝이는 수축포(물방울) + 세포질 하이라이트 */}
          <ellipse cx="22" cy="21" rx="6" ry="3.4" transform="rotate(-24 22 21)" fill="rgba(255, 255, 255, 0.64)" />
          <circle cx="45" cy="40" r="4.3" fill="rgba(204, 251, 241, 0.52)" stroke="rgba(255,255,255,0.72)" strokeWidth="1.2" />
          <circle cx="19" cy="41" r="2.6" fill="rgba(204, 251, 241, 0.46)" />

          {/* 보라빛 세포핵 */}
          <circle cx={facing === 'left' ? 39 : 25} cy="39" r="6.2" fill={`url(#am-nuc-${uid})`} opacity="0.72" />

          {/* 진행 방향을 바라보는 두 눈 (복귀 축하 중엔 반달 눈웃음!) */}
          <g transform={`translate(${eyeShift}, 0)`}>
            {celebrating ? (
              <>
                <path d="M22.5 29.5 Q26 24.8 29.5 29.5" fill="none" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M34.5 29.5 Q38 24.8 41.5 29.5" fill="none" stroke="#0f172a" strokeWidth="2.4" strokeLinecap="round" />
                <ellipse cx="21" cy="33" rx="3" ry="1.6" fill="rgba(251, 113, 133, 0.68)" />
                <ellipse cx="43" cy="33" rx="3" ry="1.6" fill="rgba(251, 113, 133, 0.68)" />
                <path d="M28.5 33 Q32 37.6 35.5 33" fill="none" stroke="#0f172a" strokeWidth="2" strokeLinecap="round" />
              </>
            ) : (
              <>
                <circle cx="26" cy="29" r="3.4" fill="#0f172a" />
                <circle cx="38" cy="29" r="3.4" fill="#0f172a" />
                <circle cx="25" cy="27.8" r="1.25" fill="#ffffff" />
                <circle cx="37" cy="27.8" r="1.25" fill="#ffffff" />
                <ellipse cx="21.5" cy="33" rx="2.6" ry="1.4" fill="rgba(251, 113, 133, 0.56)" />
                <ellipse cx="42.5" cy="33" rx="2.6" ry="1.4" fill="rgba(251, 113, 133, 0.56)" />
                <path d="M29.5 33.4 Q 32 35.8 34.5 33.4" fill="none" stroke="#0f172a" strokeWidth="1.8" strokeLinecap="round" />
              </>
            )}
          </g>
        </g>
      </svg>
    </span>
  );
}
