/**
 * 필드 오브젝트 SVG 스프라이트 (테두리·박스 없는 순수 누끼 일러스트).
 * - WoodenSignSprite: 각 개념 광장에 서 있는 나무 게시판 (학습 완료·정복 깃발과 체크 도장 포함)
 * - ChapterGuideSprite: 장별 생물학 컨셉에 맞춘 구역 가이드 NPC
 *   (7장 다윈 핀치 · 8장 암모나이트 · 9장 원생생물 · 12장 미니 뉴런 · 13장 적혈구)
 */
import type { GuideKind } from './mapLayout';

export function WoodenSignSprite({
  studied = false,
  cleared = false,
  focused = false,
  size = 56,
}: {
  studied?: boolean;
  cleared?: boolean;
  focused?: boolean;
  size?: number;
}) {
  const done = studied || cleared;
  const parchmentFill = cleared ? '#ecfdf5' : studied ? '#e0f2fe' : focused ? '#fffef2' : '#f1ebe0';
  const lineColor = cleared ? '#047857' : studied ? '#0369a1' : '#78350f';

  return (
    <svg
      className="wp-sign-svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden
    >
      {/* 바닥 그림자 */}
      <ellipse cx="32" cy="59" rx="16" ry="3.8" fill="rgba(2, 6, 23, 0.5)" />

      {/* 수행 완료 시 게시판 왼쪽 기둥 위로 꽂히는 클리어 깃발(오른쪽 체크 도장과 겹치지 않게 배치) */}
      {done && (
        <g className="wp-sign-flag">
          <line x1="12" y1="3.5" x2="12" y2="22" stroke="#cbd5e1" strokeWidth="2" strokeLinecap="round" />
          <path
            d="M11 4.5 L1 8.5 L11 13 Z"
            fill={cleared ? '#22c55e' : '#38bdf8'}
            stroke={cleared ? '#14532d' : '#0c4a6e'}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="3.8" r="1.8" fill={cleared ? '#fde047' : '#bae6fd'} />
        </g>
      )}

      {/* 나무 기둥 2개 */}
      <rect x="20" y="38" width="6" height="20" rx="2" fill="#6f4320" stroke="#3b1804" strokeWidth="1.4" />
      <rect x="38" y="38" width="6" height="20" rx="2" fill="#6f4320" stroke="#3b1804" strokeWidth="1.4" />

      {/* 메인 나무 게시판 판자 */}
      <rect
        x="8"
        y="14"
        width="46"
        height="29"
        rx="5"
        fill={focused ? '#be7334' : '#9c5c29'}
        stroke={focused ? '#532507' : '#3f1b06'}
        strokeWidth="1.9"
      />
      {/* 판자 결선 + 상단 하이라이트 */}
      <path d="M11 23.5 H51 M11 33 H51" stroke="#734119" strokeWidth="1.2" opacity="0.65" />
      <rect x="10" y="15.5" width="42" height="3.2" rx="1.6" fill="#dca066" opacity={focused ? 0.65 : 0.42} />

      {/* 양피지 메모지 */}
      <rect
        x="14.5"
        y="18.5"
        width="33"
        height="20"
        rx="2.5"
        fill={parchmentFill}
        stroke={cleared ? '#15803d' : studied ? '#0284c7' : '#854d1e'}
        strokeWidth="1.2"
      />

      {/* 완료 시 양피지 위에 굵은 체크 표식, 미수행 시 깔끔한 글줄 */}
      {done ? (
        <path
          d="M23.5 28.8 L29 34 L39.5 23.5"
          fill="none"
          stroke={cleared ? '#16a34a' : '#0284c7'}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M19.5 24 H42.5 M19.5 29 H39 M19.5 34 H33"
          stroke={lineColor}
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.74"
        />
      )}

      {/* 못/압정 */}
      <circle cx="12.5" cy="18.5" r="1.4" fill={focused ? '#fef08a' : '#d6c298'} />
      <circle cx="49.5" cy="18.5" r="1.4" fill={focused ? '#fef08a' : '#d6c298'} />
    </svg>
  );
}

/** 장별 컨셉에 맞춘 생물학 가이드 NPC 스프라이트 */
export function ChapterGuideSprite({
  kind,
  accentColor = '#38bdf8',
  talking = false,
  active = false,
  size = 56,
}: {
  kind: GuideKind;
  accentColor?: string;
  talking?: boolean;
  /** 플레이어가 가까이 왔을 때만 잔잔한 생동감을 켠다 */
  active?: boolean;
  size?: number;
}) {
  return (
    <span
      className={`wp-guide-wrap kind-${kind}${talking ? ' is-talking' : ''}${active ? ' is-active' : ''}`}
      style={{ width: size, height: size }}
    >
      <svg
        className="wp-guide-svg"
        width={size}
        height={size}
        viewBox="0 0 64 64"
        aria-hidden
      >
        <ellipse cx="32" cy="58" rx="15" ry="4" fill="rgba(2, 6, 23, 0.45)" />

        <g className="wp-guide-body">
          {/* 7장: 다윈 핀치 안내원 (탐험 스카프를 맨 갈라파고스 핀치) */}
          {kind === 'finch' && (
            <>
              <path d="M25 51 V56 M22 56 H28 M39 51 V56 M36 56 H42" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M16 42 L8 47 L13 38 Z" fill="#78350f" stroke="#451a03" strokeWidth="1.4" />
              <ellipse cx="32" cy="39" rx="16" ry="14" fill="#d97706" stroke="#451a03" strokeWidth="1.8" />
              <ellipse cx="35" cy="42" rx="11" ry="9" fill="#fef3c7" />
              <path d="M18 35 C15 43, 24 49, 32 45 C29 38, 24 34, 18 35 Z" fill="#92400e" stroke="#451a03" strokeWidth="1.4" />
              <circle cx="33" cy="23" r="12.5" fill="#b45309" stroke="#451a03" strokeWidth="1.8" />
              <path d="M29 11 Q32 5 36 10 Q38 6 40 12" fill="none" stroke="#92400e" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M21 32 Q32 37 44 31 L42 36 Q32 41 22 36 Z" fill={accentColor} stroke="#0f172a" strokeWidth="1.3" />
              <path d="M24 35 L19 42 L25 41 Z" fill={accentColor} stroke="#0f172a" strokeWidth="1.2" />
              <circle cx="29" cy="22" r="2.2" fill="#0f172a" />
              <circle cx="28.3" cy="21.1" r="0.8" fill="#ffffff" />
              <circle cx="38.5" cy="22" r="2.2" fill="#0f172a" />
              <circle cx="37.8" cy="21.1" r="0.8" fill="#ffffff" />
              <ellipse cx="25.5" cy="25.5" rx="2.2" ry="1.2" fill="rgba(251, 113, 133, 0.5)" />
              <path d="M43 21 L52 24.5 L43 27.5 Z" fill="#facc15" stroke="#713f12" strokeWidth="1.5" strokeLinejoin="round" />
            </>
          )}

          {/* 8장: 암모나이트 탐험가 */}
          {kind === 'ammonite' && (
            <>
              <circle cx="28" cy="31" r="19" fill="#d97706" stroke="#451a03" strokeWidth="2" />
              <circle cx="28" cy="31" r="14.5" fill="#f59e0b" stroke="#78350f" strokeWidth="1.4" />
              <path
                d="M28 31 C28 27, 33 27, 33 31 C33 36, 24 37, 23 31 C22 23, 35 20, 39 29 C42 37, 32 45, 22 42"
                fill="none"
                stroke="#78350f"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path d="M28 12 V17 M15 19 L19 22 M10 31 H15 M15 43 L19 40 M28 50 V45" stroke="#92400e" strokeWidth="1.6" strokeLinecap="round" />
              <ellipse cx="44" cy="40" rx="11" ry="9.5" fill="#fef3c7" stroke="#78350f" strokeWidth="1.6" />
              <path d="M51 44 Q56 46 54 50 M47 47 Q51 52 48 54 M41 48 Q42 53 39 54" fill="none" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="28" cy="31" r="3.4" fill={accentColor} />
              <circle cx="42" cy="38.5" r="2.1" fill="#0f172a" />
              <circle cx="41.4" cy="37.6" r="0.7" fill="#ffffff" />
              <circle cx="49" cy="38.5" r="2.1" fill="#0f172a" />
              <circle cx="48.4" cy="37.6" r="0.7" fill="#ffffff" />
              <path d="M43.5 43 Q45.5 45 48 43" fill="none" stroke="#78350f" strokeWidth="1.5" strokeLinecap="round" />
            </>
          )}

          {/* 9장: 원생생물 안내원 */}
          {kind === 'microbe' && (
            <>
              <g stroke="#99f6e4" strokeWidth="1.8" strokeLinecap="round" opacity="0.85">
                <path d="M21 15 L17 11 M32 11 L32 6 M43 15 L47 11 M50 26 L55 24 M50 38 L55 40 M43 49 L47 53 M21 49 L17 53 M14 38 L9 40 M14 26 L9 24" />
              </g>
              <path
                d="M32 11 C45 11, 51 22, 49 34 C47 46, 40 53, 31 53 C21 53, 14 44, 15 32 C16 20, 21 11, 32 11 Z"
                fill="rgba(45, 212, 191, 0.86)"
                stroke="#0f766e"
                strokeWidth="2"
              />
              <ellipse cx="32" cy="33" rx="12" ry="15" fill="rgba(204, 251, 241, 0.34)" />
              <circle cx="24" cy="42" r="4.2" fill={accentColor} opacity="0.75" />
              <circle cx="40" cy="41" r="3" fill="#fde047" opacity="0.82" />
              <ellipse cx="26" cy="19" rx="4.5" ry="2.2" transform="rotate(-24 26 19)" fill="rgba(255, 255, 255, 0.65)" />
              <circle cx="26.5" cy="29" r="2.4" fill="#0f172a" />
              <circle cx="25.7" cy="28" r="0.85" fill="#ffffff" />
              <circle cx="37.5" cy="29" r="2.4" fill="#0f172a" />
              <circle cx="36.7" cy="28" r="0.85" fill="#ffffff" />
              <ellipse cx="22.5" cy="32.5" rx="2.2" ry="1.1" fill="rgba(244, 63, 94, 0.45)" />
              <ellipse cx="41.5" cy="32.5" rx="2.2" ry="1.1" fill="rgba(244, 63, 94, 0.45)" />
              <path d="M29 33.5 Q32 36.2 35 33.5" fill="none" stroke="#0f172a" strokeWidth="1.6" strokeLinecap="round" />
            </>
          )}

          {/* 12장: 미니 뉴런 안내원 */}
          {kind === 'neuron' && (
            <>
              <g stroke="#60a5fa" strokeWidth="3.2" strokeLinecap="round" fill="none">
                <path d="M32 22 L28 9 M28 13 L21 10" />
                <path d="M38 23 L48 12 M44 16 L52 17" />
                <path d="M23 30 L10 27 M15 28 L10 35" />
                <path d="M41 33 L54 36 M48 35 L53 43" />
                <path d="M27 42 L20 53" />
                <path d="M37 42 L44 53" />
              </g>
              <circle cx="28" cy="9" r="2.4" fill="#fef08a" />
              <circle cx="48" cy="12" r="2.6" fill="#fef08a" />
              <circle cx="10" cy="27" r="2.2" fill="#93c5fd" />
              <circle cx="54" cy="36" r="2.4" fill="#fef08a" />
              <circle cx="32" cy="32" r="14.5" fill="#3b82f6" stroke="#1e1b4b" strokeWidth="2" />
              <circle cx="32" cy="32" r="10.5" fill={accentColor} opacity="0.55" />
              <ellipse cx="26" cy="24" rx="4" ry="2.2" transform="rotate(-24 26 24)" fill="rgba(255, 255, 255, 0.55)" />
              <circle cx="27" cy="31.5" r="2.3" fill="#0f172a" />
              <circle cx="26.3" cy="30.6" r="0.8" fill="#ffffff" />
              <circle cx="37" cy="31.5" r="2.3" fill="#0f172a" />
              <circle cx="36.3" cy="30.6" r="0.8" fill="#ffffff" />
              <path d="M29.2 36 Q32 38.6 34.8 36" fill="none" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" />
            </>
          )}

          {/* 13장: 적혈구 안내원 */}
          {kind === 'rbc' && (
            <>
              <ellipse cx="25" cy="53" rx="4.5" ry="2.6" fill="#881337" />
              <ellipse cx="37" cy="53" rx="4.5" ry="2.6" fill="#881337" />
              <ellipse cx="31" cy="34" rx="19" ry="17" fill="#e11d48" stroke="#4c0519" strokeWidth="2" />
              <ellipse cx="31" cy="34" rx="12" ry="10.5" fill="#be123c" />
              <path d="M18 24 Q28 18 40 22" fill="none" stroke="rgba(255, 228, 230, 0.65)" strokeWidth="2.6" strokeLinecap="round" />
              <g transform="translate(49, 22)">
                <circle cx="0" cy="0" r="8.5" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.5" />
                <circle cx="-2.6" cy="-2.6" r="2.2" fill="rgba(255, 255, 255, 0.72)" />
                <text x="0" y="3.2" textAnchor="middle" fontSize="8" fontWeight="900" fill="#ffffff">O₂</text>
              </g>
              <circle cx="25.5" cy="33" r="2.3" fill="#0f172a" />
              <circle cx="24.8" cy="32.1" r="0.8" fill="#ffffff" />
              <circle cx="36.5" cy="33" r="2.3" fill="#0f172a" />
              <circle cx="35.8" cy="32.1" r="0.8" fill="#ffffff" />
              <ellipse cx="21.5" cy="36.5" rx="2.4" ry="1.2" fill="rgba(254, 205, 211, 0.65)" />
              <ellipse cx="40.5" cy="36.5" rx="2.4" ry="1.2" fill="rgba(254, 205, 211, 0.65)" />
              <path d="M28.2 37.5 Q31 40.2 33.8 37.5" fill="none" stroke="#fff1f2" strokeWidth="1.7" strokeLinecap="round" />
            </>
          )}
        </g>
      </svg>
    </span>
  );
}
