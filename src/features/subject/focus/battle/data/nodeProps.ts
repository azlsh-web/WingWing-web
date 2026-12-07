/** 맵 위에 띄울 개념 오브젝트 비주얼(누끼 WebP · 이모지 · 1줄 핵심 태그) 레지스트리 — 7·8·9·12·13장 114개 전체 */
import bossFixedWorld from '../assets/boss-7-fixed-world.webp';
import bossEarlyEvidence from '../assets/boss-7-early-evidence.webp';
import bossEarlyTheories from '../assets/boss-7-early-theories.webp';
import bossCh7Final from '../assets/boss-ch7-final.webp';
import propBeagle from '../assets/prop-7-beagle.webp';
import propArchaeopteryx from '../assets/prop-7-evidence-observations.webp';
import propBacteria from '../assets/prop-7-microevolution.webp';
import propSnapdragon from '../assets/prop-7-frequency.webp';

export interface NodeMapVisual {
  imageUrl?: string;
  emoji: string;
  tag: string;
}

export const CHAPTER_FINAL_IMAGE: Record<string, string> = {
  '7': bossCh7Final,
};

export const CHAPTER_FINAL_EMOJI: Record<string, string> = {
  '7': '👑',
  '8': '🦕',
  '9': '🌍',
  '12': '🧠',
  '13': '🫀',
};

export const NODE_MAP_VISUALS: Record<string, NodeMapVisual> = {
  // ── 7장: 진화 사상과 소진화 (21) ──
  '7-fixed-world': { imageUrl: bossFixedWorld, emoji: '🏛️', tag: '고정 사다리 ≠ 계통수' },
  '7-early-evidence': { imageUrl: bossEarlyEvidence, emoji: '🐗', tag: '타조 · 흔적기관 · 격변설' },
  '7-early-theories': { imageUrl: bossEarlyTheories, emoji: '🦒', tag: '라마르크 · 점진 · 동일과정' },
  '7-beagle': { imageUrl: propBeagle, emoji: '⛵', tag: '비글호 · 갈라파고스 고립' },
  '7-darwin-selection': { emoji: '🐦', tag: '변이 → 선택 → 개체군 진화' },
  '7-tree-of-life': { emoji: '🌳', tag: '분기점 = 공통조상' },
  '7-synthesis': { emoji: '🧬', tag: '다윈 + 멘델 · 소/대진화' },
  '7-evidence-observations': { imageUrl: propArchaeopteryx, emoji: '🦖', tag: 'DDT 모기 · 시조새 화석' },
  '7-evidence-homology': { emoji: '🦇', tag: '상동뼈 · 초기 배아 · 시토크롬 c' },
  '7-microevolution': { imageUrl: propBacteria, emoji: '🦠', tag: '페니실린 세균 · 빈도 변화' },
  '7-variation-form': { emoji: '🐌', tag: '정량(연속) vs 정성(다형성)' },
  '7-variation-source': { emoji: '🧪', tag: '돌연변이(생성) vs 교차(조합)' },
  '7-frequency': { imageUrl: propSnapdragon, emoji: '🌸', tag: '금어초 p=0.70 · 분모 2N' },
  '7-hardy-weinberg-matrix': { emoji: '🎲', tag: 'p² + 2pq + q² = 1' },
  '7-equilibrium': { emoji: '⚖️', tag: '평형 5조건 · 이탈 판정' },
  '7-mechanisms': { emoji: '🎭', tag: '평형 깨는 다섯 요인' },
  '7-origin-and-flow': { emoji: '🌬️', tag: '돌연변이 vs 유전자 확산' },
  '7-drift': { emoji: '🦎', tag: '유전적 부동 · 병목 · 창시자' },
  '7-selection-patterns': { emoji: '🦀', tag: '방향성 · 안정화 · 분단성' },
  '7-mating': { emoji: '🦚', tag: '성선택 · 근친교배 동형↑' },
  '7-maintained-variation': { emoji: '🛡️', tag: '2배체성 · 평형다형성 · 중립' },

  // ── 8장: 종분화와 대진화 (20) ──
  '8-species-concepts': { emoji: '🦚', tag: '형태 · 생물학적 · 계통발생적' },
  '8-subspecies': { emoji: '🐍', tag: '지역 변이 · 아종 ↔ 종분화' },
  '8-isolation-overview': { emoji: '🚧', tag: '수정란 기준: 접합 전·후 경계' },
  '8-prezygotic': { emoji: '🔥', tag: '생태·시간·행동·기계·배우자' },
  '8-postzygotic': { emoji: '🐴', tag: '생존불능 · 노새 불임 · F₂ 붕괴' },
  '8-geography': { emoji: '🐠', tag: '파나마 이소적 vs 사과파리 동소적' },
  '8-polyploidy': { emoji: '🌾', tag: '4배체(2n)×2배체(n) → 3배체' },
  '8-fossils': { emoji: '🦴', tag: '퇴적층·호박 · 직접 vs 간접' },
  '8-geological-time': { emoji: '🪨', tag: '아래=오래됨 · 지질 연대표' },
  '8-half-life': { emoji: '☢️', tag: '¹⁴C 5,730년 · 반감기 계산' },
  '8-plate-tectonics': { emoji: '🌋', tag: '판게아 분열 · 지각+최상부맨틀' },
  '8-convergence': { emoji: '🐬', tag: '상어·펭귄·돌고래 · 상동 vs 상사' },
  '8-horse': { emoji: '🐎', tag: '말의 분기 진화 · Equus' },
  '8-tempo': { emoji: '📈', tag: '점진주의 vs 단속평형 정체기' },
  '8-diversity': { emoji: '☄️', tag: '핀치 적응방산 · 5대 대멸종' },
  '8-evo-devo': { emoji: '🦋', tag: '호미오·Hox 전사인자 조절' },
  '8-systematics': { emoji: '🧭', tag: '진화사 재건(계통수) · 분류학' },
  '8-linnaeus': { emoji: '🏷️', tag: '이명법(속명+종소명) · 역계문강' },
  '8-characters': { emoji: '🐸', tag: '형태형질 vs 나무개구리 구애 울음' },
  '8-molecular-phylogeny': { emoji: '🧬', tag: 'PCR·rRNA → 세균·고세균·진핵' },

  // ── 9장: 생물다양성: 원핵생물과 진핵생물 (36) ──
  'ch9-a01': { emoji: '⚡', tag: '밀러·유레이 · 열수구 · 운석' },
  'ch9-b01': { emoji: '🫧', tag: '막 소낭 · ATP · 리보자임' },
  'ch9-b06': { emoji: '🫧', tag: 'H₂O 광합성 O₂ · 스트로마톨라이트' },
  'ch9-c01': { emoji: '🔋', tag: '막 함입 + 미토콘드리아·엽록체 공생' },
  'ch9-d01': { emoji: '🦠', tag: '핵양체·플라스미드 · 세 영역' },
  'ch9-d03': { emoji: '☀️', tag: '탄소원(CO₂/유기) × 에너지원(빛/화학)' },
  'ch9-e01': { emoji: '🧫', tag: '프로테오·남세균·그람양성·클라미디아' },
  'ch9-e03': { emoji: '☠️', tag: '외독소(단백질) vs 내독소(LPS)' },
  'ch9-f01': { emoji: '🌋', tag: '워즈 rRNA · 가지 친 막 지질' },
  'ch9-g01': { emoji: '🧬', tag: '유전체+캡시드 · 일부 지질 외피' },
  'ch9-g04': { emoji: '💊', tag: '항생제 X · 항바이러스 표적 단계' },
  'ch9-h01': { emoji: '🔬', tag: '수축포(물)·식포(소화)·위족(이동)' },
  'ch9-i01': { emoji: '🦟', tag: '유글레나 · 말라리아 · 갈조류' },
  'ch9-i04': { emoji: '🦠', tag: '점균류 · 녹조류(식물) · 깃편모충(동물)' },
  'ch9-j01': { emoji: '🌱', tag: '큐티클·기공 · 관다발이 종자보다 먼저' },
  'ch9-j04': { emoji: '🔄', tag: '감수분열=포자 · 배우자=유사분열' },
  'ch9-k01': { emoji: '🌿', tag: '비관다발 · 헛뿌리 · 배우체 우세' },
  'ch9-l01': { emoji: '🪴', tag: '고사리: 관다발 O · 종자 X' },
  'ch9-m01': { emoji: '🌲', tag: '꽃가루받이 ≠ 수정 · 밑씨→종자' },
  'ch9-n01': { emoji: '🌺', tag: '중복수정(배+배젖) · 씨방→열매' },
  'ch9-o01': { emoji: '🍄', tag: '키틴 벽 · 세포외 소화 후 흡수' },
  'ch9-o04': { emoji: '🪨', tag: '지의류(광합성) vs 균근(뿌리)' },
  'ch9-p01': { emoji: '🍄', tag: '호상·접합·주균·자낭·담자 5문' },
  'ch9-q01': { emoji: '🐾', tag: '세포벽 X · 섭취형 · 감각/운동' },
  'ch9-r01': { emoji: '📐', tag: '배엽·대칭·체강·원구 운명·체절' },
  'ch9-s01': { emoji: '🧽', tag: '소공(입) → 깃세포 → 대공(출)' },
  'ch9-t01': { emoji: '🪼', tag: '해파리(자포) vs 빗해파리(유즐)' },
  'ch9-u01': { emoji: '🐙', tag: '외투막 연체 vs 반복 체절 환형' },
  'ch9-v01': { emoji: '🦋', tag: '선형(체절 X) vs 절지(체절 O) 탈피' },
  'ch9-w01': { emoji: '⭐', tag: '좌우 유생 → 방사 성체 · 수관계' },
  'ch9-x01': { emoji: '🐟', tag: '척삭 5특징 · 피낭·창고기(무척추)' },
  'ch9-y01': { emoji: '🦈', tag: '연골·조기 vs 근육·뼈 육기류' },
  'ch9-z01': { emoji: '🐸', tag: '습한 피부 호흡 · 물 의존 번식' },
  'ch9-aa01': { emoji: '🥚', tag: '양막란 · 단궁(포유) · 쌍궁(조류)' },
  'ch9-ab01': { emoji: '🦘', tag: '단공류(알)·유대류(낭)·태반류' },
  'ch9-ac01': { emoji: '🦍', tag: '진원류>유인원류 · 직립보행 사람류' },

  // ── 12장: 신경계, 감각계, 근육계 (21) ──
  'ch12-a01': { emoji: '⚡', tag: '구심성(중추로) → 연합 → 원심성' },
  'ch12-a04': { emoji: '🔌', tag: '중추 희소돌기 vs 말초 슈반 · 시냅스' },
  'ch12-b01': { emoji: '📈', tag: '펌프(농도) vs 통로(전위) · 실무율' },
  'ch12-b05': { emoji: '🏃', tag: '수초 국소전류 · 결절 재생(도약)' },
  'ch12-c01': { emoji: '🧪', tag: '전압개폐 Ca²⁺ → 리간드개폐 후세포' },
  'ch12-c02': { emoji: '💊', tag: 'ACh·GABA·도파민 · 코카인 vs 쿠라레' },
  'ch12-d01': { emoji: '💓', tag: '원심성 분기: 체성 · 교감 · 부교감' },
  'ch12-e01': { emoji: '🦴', tag: '척수 회백질(안) vs 대뇌 회백질(밖)' },
  'ch12-e04': { emoji: '🧠', tag: '시상(중계)·시상하부(항상성)·소뇌' },
  'ch12-e09': { emoji: '🗣️', tag: '4엽 지도 · 베르니케(이해)/브로카(표현)' },
  'ch12-f01': { emoji: '💤', tag: '해마 새 장기기억 · 베타→알파→세타→델타' },
  'ch12-g01': { emoji: '📡', tag: '기계·광·화학·온도·통각 (소리=기계)' },
  'ch12-h01': { emoji: '👂', tag: '타원창(입력)·원창(해소)·유스타키오관' },
  'ch12-i01': { emoji: '👁️', tag: '가까이=섬모체근 수축·인대 장력↓' },
  'ch12-i03': { emoji: '🌈', tag: '간상(주변·어둠) vs 원추(중심·색)' },
  'ch12-i04': { emoji: '🔦', tag: '빛 → 간상 과분극 → 글루탐산↓' },
  'ch12-j01': { emoji: '🧭', tag: '고유(자세) vs 자기(지구자기장)·전기' },
  'ch12-k01': { emoji: '💪', tag: '[시험 제외] 근절 활주 · 필라멘트 일정' },
  'ch12-m01': { emoji: '🦴', tag: '[시험 제외] 정수·외·내골격 · 206뼈' },
  'ch12-n01': { emoji: '🤖', tag: '뇌 신호 해독 → 기기·근육 자극' },
  'ch12-n02': { emoji: '🧲', tag: 'ECoG · EEG(전위)·MEG(자기장)·fMRI' },

  // ── 13장: 호흡계와 순환계 (16) ──
  'ch13-a01': { emoji: '🫁', tag: '폐포=교환 · ATP 합성=조직 미토콘드리아' },
  'ch13-b01': { emoji: '🐠', tag: '어류 역류 · 곤충 기관 · 조류 교차흐름' },
  'ch13-c01': { emoji: '🌬️', tag: '편안한 들숨=수축 · 편안한 날숨=이완' },
  'ch13-c03': { emoji: '🎚️', tag: '잔기량∉폐활량 · CO₂↑→pH↓→뇌간' },
  'ch13-d01': { emoji: '💨', tag: 'O₂·CO₂ 각 기체 부분압 기울기 확산' },
  'ch13-d02': { emoji: '🩸', tag: '4헴 S자 곡선 · pH↓ 방출↑ · CO 경쟁' },
  'ch13-d03': { emoji: '🫧', tag: '대부분 CO₂ = 혈장 HCO₃⁻ 운반' },
  'ch13-e01': { emoji: '🔄', tag: '단일(1회) vs 이중(2회) 심장 통과' },
  'ch13-f01': { emoji: '🧪', tag: '혈장·적혈구(EPO) · 백혈구/혈소판 같은 층' },
  'ch13-f04': { emoji: '🩹', tag: '혈소판 마개 + 트롬빈 → 피브린 그물' },
  'ch13-g01': { emoji: '🫀', tag: '폐동맥(우심실→폐)·폐정맥(→좌심방)·심음' },
  'ch13-g03': { emoji: '📈', tag: '심전도(전기 P-QRS-T) ≠ 심음(판막)' },
  'ch13-h01': { emoji: '🩸', tag: '모세혈관 총단면적 최대·최저 속도' },
  'ch13-h04': { emoji: '⚠️', tag: '죽상판·혈전 · 관상동맥=심근경색' },
  'ch13-i01': { emoji: '🩺', tag: '심박출량(분당)=심박수×1회박출량 · NO' },
  'ch13-j01': { emoji: '🛡️', tag: '남은 간질액 → 림프절 → 정맥혈 복귀' },
};
