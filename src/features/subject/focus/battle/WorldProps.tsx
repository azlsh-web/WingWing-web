/**
 * 슈퍼마리오 63 감성의 필드 오브젝트 SVG 스프라이트 (테두리·박스 없는 순수 누끼 일러스트).
 * - WoodenSignSprite: 각 개념 광장에 서 있는 나무 게시판
 * - MushroomNpcSprite: 구역 입구·갈림길에서 큰 그림과 길을 안내하는 버섯 NPC
 */
export function WoodenSignSprite({
  studied = false,
  cleared = false,
  size = 56,
}: {
  studied?: boolean;
  cleared?: boolean;
  size?: number;
}) {
  return (
    <svg
      className="wp-sign-svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden
    >
      {/* 바닥 그림자 */}
      <ellipse cx="32" cy="58" rx="16" ry="4" fill="rgba(2, 6, 23, 0.45)" />

      {/* 나무 기둥 2개 */}
      <rect x="20" y="37" width="6" height="20" rx="2" fill="#7c4a21" stroke="#451a03" strokeWidth="1.5" />
      <rect x="38" y="37" width="6" height="20" rx="2" fill="#7c4a21" stroke="#451a03" strokeWidth="1.5" />

      {/* 메인 나무 게시판 판자 */}
      <rect x="8" y="12" width="48" height="30" rx="5" fill="#b4692e" stroke="#451a03" strokeWidth="2" />
      {/* 판자 결선 + 상단 하이라이트 */}
      <path d="M11 22 H53 M11 32 H53" stroke="#854d1e" strokeWidth="1.2" opacity="0.7" />
      <rect x="10" y="13.5" width="44" height="3.5" rx="2" fill="#d99052" opacity="0.55" />

      {/* 양피지 메모지 */}
      <rect
        x="15"
        y="16.5"
        width="34"
        height="21"
        rx="2.5"
        fill={cleared ? '#fef9c3' : studied ? '#e0f2fe' : '#fffbeb'}
        stroke="#92400e"
        strokeWidth="1.2"
      />
      {/* 글줄 표시 */}
      <path
        d="M20 22 H44 M20 27 H40 M20 32 H34"
        stroke={cleared ? '#b45309' : studied ? '#0369a1' : '#78350f'}
        strokeWidth="2.1"
        strokeLinecap="round"
        opacity="0.78"
      />

      {/* 못/압정 */}
      <circle cx="13" cy="17" r="1.6" fill="#fef08a" />
      <circle cx="51" cy="17" r="1.6" fill="#fef08a" />

      {/* 학습 완료 / 전리품 획득 씰 */}
      {cleared && (
        <g transform="translate(47, 13)">
          <circle cx="0" cy="0" r="7" fill="#facc15" stroke="#713f12" strokeWidth="1.4" />
          <path d="M-3 0 L-0.8 2.4 L3.4 -2.2" fill="none" stroke="#422006" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

export function MushroomNpcSprite({
  capColor = '#38bdf8',
  spotColor = '#f0f9ff',
  talking = false,
  size = 56,
}: {
  capColor?: string;
  spotColor?: string;
  talking?: boolean;
  size?: number;
}) {
  return (
    <span className={`wp-mushroom-wrap${talking ? ' is-talking' : ''}`} style={{ width: size, height: size }}>
      <svg
        className="wp-mushroom-svg"
        width={size}
        height={size}
        viewBox="0 0 64 64"
        aria-hidden
      >
        {/* 바닥 그림자 */}
        <ellipse cx="32" cy="58" rx="14" ry="4" fill="rgba(2, 6, 23, 0.45)" />

        <g className="wp-mushroom-body">
          {/* 신발/발 */}
          <ellipse cx="25" cy="54" rx="5.5" ry="3.2" fill="#7c2d12" />
          <ellipse cx="39" cy="54" rx="5.5" ry="3.2" fill="#7c2d12" />

          {/* 조끼 몸통 */}
          <path
            d="M22 41 C22 36, 42 36, 42 41 L44 52 C44 54, 20 54, 20 52 Z"
            fill="#1e3a8a"
            stroke="#0f172a"
            strokeWidth="1.6"
          />
          <rect x="28" y="40" width="8" height="12" rx="3" fill="#fef3c7" />

          {/* 동그란 얼굴 */}
          <ellipse cx="32" cy="35" rx="11.5" ry="9.5" fill="#fde6c4" stroke="#78350f" strokeWidth="1.5" />
          {/* 눈 & 볼터치 & 미소 */}
          <ellipse cx="27.5" cy="34.5" rx="1.8" ry="2.6" fill="#0f172a" />
          <ellipse cx="36.5" cy="34.5" rx="1.8" ry="2.6" fill="#0f172a" />
          <circle cx="27" cy="33.4" r="0.7" fill="#ffffff" />
          <circle cx="36" cy="33.4" r="0.7" fill="#ffffff" />
          <ellipse cx="23.5" cy="37.5" rx="2.3" ry="1.2" fill="rgba(244, 63, 94, 0.45)" />
          <ellipse cx="40.5" cy="37.5" rx="2.3" ry="1.2" fill="rgba(244, 63, 94, 0.45)" />
          <path d="M29.2 38.6 Q32 41 34.8 38.6" fill="none" stroke="#78350f" strokeWidth="1.5" strokeLinecap="round" />

          {/* 푹신한 큰 버섯 갓 */}
          <path
            d="M11 29 C10 14, 20 7, 32 7 C44 7, 54 14, 53 29 C46 32, 18 32, 11 29 Z"
            fill={capColor}
            stroke="#0f172a"
            strokeWidth="1.8"
          />
          {/* 버섯 물방울 무늬 */}
          <ellipse cx="32" cy="14.5" rx="6.5" ry="4.8" fill={spotColor} opacity="0.92" />
          <ellipse cx="18.5" cy="22" rx="4.6" ry="5.5" transform="rotate(-18 18.5 22)" fill={spotColor} opacity="0.9" />
          <ellipse cx="45.5" cy="22" rx="4.6" ry="5.5" transform="rotate(18 45.5 22)" fill={spotColor} opacity="0.9" />
        </g>
      </svg>
    </span>
  );
}
