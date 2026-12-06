/**
 * 전교 1등 스타일 「1페이지 큰 그림 도식」 모달 & 맵 구역 배경 도식 모티프 SVG.
 * - 한 개념 박스만 보는 게 아니라 챕터 전체의 인과·대비·분기·줌인 구조를 한눈에 파악하고
 *   원하는 단계·개념을 누르면 맵 위 그 위치로 곧바로 이동할 수 있게 돕는다.
 */
import { Compass, X } from 'lucide-react';
import type { MapRegion, TopDownWorld } from './mapLayout';

interface OverviewPhase {
  badge: string;
  title: string;
  summary: string;
  nodeIds: string[];
  accent: string;
}

interface ChapterBigPictureSpec {
  headline: string;
  formula: string;
  phases: OverviewPhase[];
}

const BIG_PICTURE_SPECS: Record<number, ChapterBigPictureSpec> = {
  7: {
    headline: '고정된 자연에서 다윈·멘델 종합론을 거쳐, 개체군 대립유전자 빈도가 변하는 소진화까지',
    formula: '고정 사다리 균열 → 다윈 자연선택 + 멘델 유전학 → [개체군 줌인] 변이·HW 평형(5조건) → 이탈 5요소 4분기 → 변이 유지',
    phases: [
      {
        badge: '진화 사상과 증거',
        title: '진화 사상의 발전과 6대 증거',
        summary: '고정 사다리(①)에 관찰 단서(②)·긴 지질시간(③)이 균열을 내고, 비글호(④)→자연선택(⑤)에서 계통수(⑥)·현대적 종합론(⑦)과 6대 증거(⑧⑨)로 확장된다.',
        nodeIds: ['7-fixed-world', '7-early-evidence', '7-early-theories', '7-beagle', '7-darwin-selection', '7-tree-of-life', '7-synthesis', '7-evidence-observations', '7-evidence-homology'],
        accent: '#60a5fa',
      },
      {
        badge: '개체군 변이와 평형',
        title: '개체군 줌인 · 변이 · 하디–바인베르그 평형',
        summary: '현대적 종합론(⑦)에서 개체군 하나로 줌인! 소진화 단위(⑩)→표현형/유전 원천(⑪↔⑫)→분모 N vs 2N(⑬)→p²+2pq+q²=1(⑭)→평형 5조건 이탈 판정(⑮).',
        nodeIds: ['7-microevolution', '7-variation-form', '7-variation-source', '7-frequency', '7-hardy-weinberg-matrix', '7-equilibrium'],
        accent: '#2dd4bf',
      },
      {
        badge: '평형 이탈과 유지',
        title: '평형을 깨는 5요소(4분기) → 변이 유지',
        summary: '평형 5조건이 깨지면(⑯) 돌연변이·확산(⑰), 유전적 부동(⑱), 자연선택 3양식(⑲), 성선택·근친교배(⑳) 4갈래로 작동하며 2배체·평형다형성·중립변이(㉑)가 변이를 지킨다.',
        nodeIds: ['7-mechanisms', '7-origin-and-flow', '7-drift', '7-selection-patterns', '7-mating', '7-maintained-variation'],
        accent: '#c084fc',
      },
    ],
  },
  8: {
    headline: '유전자 교류가 끊겨 종이 갈라지고(종분화), 지질 시간 위 대진화를 거쳐 계통수로 재건하기까지',
    formula: '종 개념·아종 → 수정란 경계(접합 전↔후) → 이소/동소·배수성 → [지질시간 줌아웃] 화석·연대·판·수렴 ↔ 분기·속도·대멸종·Hox → 계통·세 영역',
    phases: [
      {
        badge: '8.1 종분화',
        title: '유전자 풀을 끊는 격리 장치와 지리적 무대',
        summary: '3가지 종 기준과 지역 아종을 거쳐, 수정란 형성 전(5관문)↔후(3실패) RIM이 이소적(파나마)·동소적(사과파리·배수성) 무대에서 새 종을 만든다.',
        nodeIds: ['8-species-concepts', '8-subspecies', '8-isolation-overview', '8-prezygotic', '8-postzygotic', '8-geography', '8-polyploidy'],
        accent: '#2dd4bf',
      },
      {
        badge: '8.2 고생물학·대진화',
        title: '지질 시간 축 위의 화석 · 판 · 속도 · 멸종 · Hox',
        summary: '화석에서 상대/절대 연대(반감기)를 읽고, 판게아 이동·수렴진화(상사)와 말의 분기·점진/단속·대멸종→적응방산·호미오(Hox) 조절을 통합한다.',
        nodeIds: ['8-fossils', '8-geological-time', '8-half-life', '8-plate-tectonics', '8-convergence', '8-horse', '8-tempo', '8-diversity', '8-evo-devo'],
        accent: '#fbbf24',
      },
      {
        badge: '8.3 분류와 계통',
        title: '진화사 재건 · 린네 이명법 · 분자계통 세 영역',
        summary: '상동 단서로 진화사(계통수)와 분류학(이명법·계급)을 정리하고, 형태·행동(구애 울음)·rRNA 서열 정렬로 세균·고세균·진핵생물 세 영역을 세운다.',
        nodeIds: ['8-systematics', '8-linnaeus', '8-characters', '8-molecular-phylogeny'],
        accent: '#c084fc',
      },
    ],
  },
  9: {
    headline: '원시 지구 분자에서 세포내공생 진핵으로, 그리고 원생생물 허브에서 식물·균류·동물 3대 계통으로 폭발하는 생명의 나무',
    formula: '원시 유기분자 → 막·리보자임 → O₂ 원핵(세 영역·바이러스) → 공생 진핵 → 원생생물 허브 ├ 식물(육상 4단계) ├ 균류(흡수·5문) ├ 동물(몸 설계 → 선구 vs 후구·척추·사람류)',
    phases: [
      {
        badge: '9.1~9.2 기원·원핵·바이러스',
        title: '생명의 기원 · 세 영역 원핵생물 · 영역 밖 바이러스',
        summary: '유기분자→막·리보자임→H₂O 광합성(O₂)→세포내공생으로 진핵이 탄생하고, 원핵(영양 2×2·진정세균·고세균)과 숙주 의존 비세포 바이러스를 구분한다.',
        nodeIds: ['ch9-a01', 'ch9-b01', 'ch9-b06', 'ch9-c01', 'ch9-d01', 'ch9-d03', 'ch9-e01', 'ch9-e03', 'ch9-f01', 'ch9-g01', 'ch9-g04'],
        accent: '#60a5fa',
      },
      {
        badge: '9.3~9.5 원생·식물·균류',
        title: '원생생물 분기 허브 → 육상 식물 4계단 & 흡수형 균류',
        summary: '원생생물(녹조→식물, 후편모→균류·동물)에서 식물은 선태→양치(+관다발)→겉씨(+종자)→속씨(+꽃·중복수정)로, 균류는 세포외 소화·지의류/균근·5문으로 분화한다.',
        nodeIds: ['ch9-h01', 'ch9-i01', 'ch9-i04', 'ch9-j01', 'ch9-j04', 'ch9-k01', 'ch9-l01', 'ch9-m01', 'ch9-n01', 'ch9-o01', 'ch9-o04', 'ch9-p01'],
        accent: '#4ade80',
      },
      {
        badge: '9.6 동물 계통수',
        title: '몸 설계 6기준 → 측생·방사 · 선구 vs 후구 → 척추·사람류',
        summary: '배엽·대칭·체강·원구 운명으로 해면·자포/유즐·선구(연체/환형↔탈피)·후구(극피→척삭→유악→양서→양막·조류→포유 3발생→영장류·사람류)로 이어진다.',
        nodeIds: ['ch9-q01', 'ch9-r01', 'ch9-s01', 'ch9-t01', 'ch9-u01', 'ch9-v01', 'ch9-w01', 'ch9-x01', 'ch9-y01', 'ch9-z01', 'ch9-aa01', 'ch9-ab01', 'ch9-ac01'],
        accent: '#fb7185',
      },
    ],
  },
  12: {
    headline: '감각 자극이 전기 신호(활동전위)와 화학 시냅스를 타고 뇌에서 통합된 뒤, 행동·기억·BCI 명령으로 출력되는 한 길',
    formula: '회로·수초 → 활동전위·도약전도 → Ca²⁺ 화학시냅스·전달물질 → 말초·척수·뇌간·시상·대뇌겉질·해마(EEG) ↔ 5대 감각(청각·시각·기타) → BCI 측정/제어',
    phases: [
      {
        badge: '12.1 뉴런과 시냅스',
        title: '전기 발화(펌프 vs 통로) → 도약전도 → 화학시냅스',
        summary: '구심→연합→원심 회로 위에서 Na⁺/K⁺ 펌프·통로가 활동전위를 만들고 결절 도약전도를 거쳐 전압개폐 Ca²⁺ → 리간드개폐 시냅스후 입력과 5종 전달물질로 이어진다.',
        nodeIds: ['ch12-a01', 'ch12-a04', 'ch12-b01', 'ch12-b05', 'ch12-c01', 'ch12-c02'],
        accent: '#60a5fa',
      },
      {
        badge: '12.2 신경계 · 응용 BCI',
        title: '말초(체성·자율) → 척수·뇌 중추·겉질·기억 → 뇌-기계 접속',
        summary: '원심성(체성·교감·부교감)과 척수(안쪽 회백질)·뇌간·시상·시상하부·대뇌겉질(4엽·언어)·해마(EEG)를 이해하고, 대뇌 신호를 해독하는 BCI(ECoG·EEG·MEG·fMRI)로 연결한다.',
        nodeIds: ['ch12-d01', 'ch12-e01', 'ch12-e04', 'ch12-e09', 'ch12-f01', 'ch12-n01', 'ch12-n02'],
        accent: '#c084fc',
      },
      {
        badge: '12.3 감각계 (+12.4 참고)',
        title: '5대 감각수용기 분기 (청각 · 시각 · 고유/자기/전기)',
        summary: '감각변환 5수용기에서 청각(고막→타원창→코르티기관), 시각(초점→간상/원추→빛 과분극·글루탐산↓), 고유·자기·전기 감각으로 분기한다. (12.4 근육·뼈는 시험 제외 별관)',
        nodeIds: ['ch12-g01', 'ch12-h01', 'ch12-i01', 'ch12-i03', 'ch12-i04', 'ch12-j01', 'ch12-k01', 'ch12-m01'],
        accent: '#2dd4bf',
      },
    ],
  },
  13: {
    headline: '산소 한 분자가 폐포에서 부분압으로 확산해 헤모글로빈을 타고 심장·혈관을 돌아 조직에 도달하고, 남은 간질액은 림프로 회수되는 순환 고리',
    formula: '생리/세포호흡 → 동물 호흡 적응 → 포유류 음압환기 ↔ 뇌간 피드백 → 부분압 확산 → O₂(Hb)↔CO₂(HCO₃⁻) → [심장 펌프] 혈액·지혈 / 판막·ECG → 혈관·폐색·혈압 조절 → 림프 정맥 복귀',
    phases: [
      {
        badge: '13.1 기체교환과 호흡계',
        title: '호흡 적응 · 음압환기 · 부분압 확산 · O₂/CO₂ 수송',
        summary: '생리/세포호흡 구분과 동물별 호흡(어류 역류·곤충 기관·조류 교차흐름)을 거쳐, 포유류 음압환기↔CO₂ 뇌간 피드백, 부분압 확산, 헤모글로빈 S자 곡선↔혈장 HCO₃⁻ 수송으로 이어진다.',
        nodeIds: ['ch13-a01', 'ch13-b01', 'ch13-c01', 'ch13-c03', 'ch13-d01', 'ch13-d02', 'ch13-d03'],
        accent: '#2dd4bf',
      },
      {
        badge: '13.2 순환계 전반',
        title: '순환 고리 · 혈액 4성분과 지혈 · 심장 판막과 심전도',
        summary: '단일(1회) vs 이중(2회) 순환에서 혈액 조성(EPO·지혈 피브린)과 2심방 2심실 혈액 경로(폐동맥·폐정맥), 판막 닫힘(심음)↔전기 전도(P–QRS–T)를 분리해 이해한다.',
        nodeIds: ['ch13-e01', 'ch13-f01', 'ch13-f04', 'ch13-g01', 'ch13-g03'],
        accent: '#fb7185',
      },
      {
        badge: '13.2 순환계 후반',
        title: '혈관 3종 · 죽상판 허혈 · 전신/국소 혈압 조절 · 림프계',
        summary: '동맥·모세혈관(최대 총단면적)·정맥의 교환 원리에서 관상·뇌동맥 폐색, 압력반사·에피네프린·국소 NO 조절, 그리고 남은 간질액을 정맥혈로 돌리는 림프계로 완결된다.',
        nodeIds: ['ch13-h01', 'ch13-h04', 'ch13-i01', 'ch13-j01'],
        accent: '#fbbf24',
      },
    ],
  },
};

/** 맵 구역 배경에 은은하게 깔리는 큰 그림 도식 모티프 SVG (불필요한 테두리 없이 선형 다이어그램만) */
export function RegionMotifSvg({ region }: { region: MapRegion }) {
  const strokeByTone: Record<MapRegion['tone'], string> = {
    blue: '#60a5fa',
    teal: '#2dd4bf',
    amber: '#facc15',
    purple: '#c084fc',
    green: '#4ade80',
    rose: '#fb7185',
    slate: '#94a3b8',
  };
  const stroke = strokeByTone[region.tone];

  return (
    <g
      transform={`translate(${region.x + region.w - 250}, ${region.y + 18})`}
      opacity={0.14}
      fill="none"
      stroke={stroke}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {region.motif === 'evolution-timeline' && (
        <>
          <path d="M12 72 L52 72 L52 24 M52 72 L108 72 L148 34 M108 72 L156 88 M148 34 L212 22 M148 34 L212 52" />
          <circle cx="52" cy="72" r="5" fill={stroke} />
          <circle cx="108" cy="72" r="5" fill={stroke} />
          <circle cx="148" cy="34" r="5" fill={stroke} />
        </>
      )}
      {region.motif === 'gene-pool' && (
        <>
          <ellipse cx="118" cy="54" rx="88" ry="38" strokeDasharray="6 6" />
          <text x="72" y="48" fill={stroke} stroke="none" fontSize="14" fontWeight="900">p²</text>
          <text x="116" y="64" fill={stroke} stroke="none" fontSize="16" fontWeight="900">2pq</text>
          <text x="164" y="48" fill={stroke} stroke="none" fontSize="14" fontWeight="900">q²</text>
        </>
      )}
      {region.motif === 'speciation-split' && (
        <>
          <path d="M20 56 H92 C128 56 144 26 212 26 M92 56 C128 56 144 86 212 86" strokeWidth={3} />
          <line x1="142" y1="36" x2="142" y2="76" strokeDasharray="4 4" />
        </>
      )}
      {region.motif === 'geologic-strata' && (
        <>
          <path d="M22 28 H212 M22 48 H212 M22 68 H212 M22 88 H212" />
          <path d="M40 82 Q92 60 135 54 T204 22" strokeWidth={2.5} />
        </>
      )}
      {(region.motif === 'phylogeny-tree' || region.motif === 'kingdom-branch') && (
        <>
          <path d="M24 56 H84 V24 H196 M84 56 H134 V56 H204 M134 56 V88 H196" />
          <circle cx="84" cy="56" r="4" fill={stroke} />
          <circle cx="134" cy="56" r="4" fill={stroke} />
        </>
      )}
      {region.motif === 'origin-cells' && (
        <>
          <circle cx="52" cy="54" r="22" strokeDasharray="4 4" />
          <path d="M80 54 H116" />
          <ellipse cx="164" cy="54" rx="42" ry="28" />
          <ellipse cx="152" cy="50" rx="12" ry="7" />
          <ellipse cx="178" cy="60" rx="10" ry="6" />
        </>
      )}
      {region.motif === 'animal-bodyplan' && (
        <>
          <circle cx="48" cy="54" r="20" />
          <path d="M48 34 V74 M28 54 H68" strokeDasharray="3 3" />
          <path d="M84 54 H118" />
          <ellipse cx="166" cy="54" rx="40" ry="22" />
          <line x1="126" y1="54" x2="206" y2="54" strokeDasharray="4 4" />
        </>
      )}
      {(region.motif === 'neuron-wave' || region.motif === 'bci-link') && (
        <path d="M16 74 H56 L72 22 L92 86 L108 66 H144 Q162 46 180 74 H220" strokeWidth={2.5} />
      )}
      {region.motif === 'brain-hub' && (
        <>
          <path d="M62 74 C36 74 28 42 54 30 C64 16 104 14 122 26 C152 18 186 38 176 62 C172 78 142 82 122 76 Z" />
          <path d="M98 34 V72 M64 52 H144" strokeDasharray="4 4" />
        </>
      )}
      {region.motif === 'sensory-fan' && (
        <>
          <circle cx="44" cy="54" r="14" />
          <path d="M60 54 L196 22 M60 54 L204 54 M60 54 L196 86" />
          <circle cx="196" cy="22" r="5" fill={stroke} />
          <circle cx="204" cy="54" r="5" fill={stroke} />
          <circle cx="196" cy="86" r="5" fill={stroke} />
        </>
      )}
      {region.motif === 'respiratory-flow' && (
        <>
          <path d="M22 36 H204 M204 36 L192 28 M204 36 L192 44" />
          <path d="M204 74 H22 M22 74 L34 66 M22 74 L34 82" />
          <path d="M74 44 V66 M114 44 V66 M154 44 V66" strokeDasharray="3 3" />
        </>
      )}
      {region.motif === 'circulation-loop' && (
        <>
          <path d="M114 54 C114 22 44 22 44 54 C44 86 114 86 114 54 C114 22 184 22 184 54 C184 86 114 86 114 54 Z" strokeWidth={2.5} />
          <circle cx="114" cy="54" r="7" fill={stroke} />
        </>
      )}
    </g>
  );
}

/** 챕터별 1페이지 큰 그림 SVG 도식 */
function ChapterBigPictureDiagram({ chapterNumber }: { chapterNumber: number }) {
  if (chapterNumber === 7) {
    return (
      <svg className="mm-ov-svg" viewBox="0 0 880 280" role="img" aria-label="7장 진화 사상과 소진화 1페이지 큰 그림 도식">
        <rect x="8" y="8" width="864" height="106" rx="14" fill="rgba(59,130,246,0.08)" />
        <text x="24" y="29" fill="#93c5fd" fontSize="11.5" fontWeight="900">진화 사상의 발전 (고정 → 균열 → 자연선택 → 종합 · 증거)</text>
        <g fontSize="11" fontWeight="800" textAnchor="middle">
          <text x="76" y="64" fill="#f8fafc">① 고정 사다리</text>
          <text x="76" y="80" fill="#94a3b8" fontSize="9.5">계통수 X</text>
          <path d="M126 62 H164" stroke="#60a5fa" strokeWidth="2" />
          <text x="216" y="64" fill="#f8fafc">② 관찰 단서</text>
          <text x="216" y="80" fill="#94a3b8" fontSize="9.5">타조·흔적·격변</text>
          <path d="M268 62 H306" stroke="#60a5fa" strokeWidth="2" />
          <text x="366" y="64" fill="#f8fafc">③ 라마르크 vs 지질시간</text>
          <text x="366" y="80" fill="#94a3b8" fontSize="9.5">점진·동일과정</text>
          <path d="M430 62 H464" stroke="#60a5fa" strokeWidth="2" />
          <text x="524" y="64" fill="#fde047">④⑤ 비글호·자연선택</text>
          <text x="524" y="80" fill="#fef08a" fontSize="9.5">변이→선택→개체군</text>
          <path d="M596 56 L646 42 M596 68 L646 86" stroke="#34d399" strokeWidth="2" />
          <text x="742" y="47" fill="#86efac">⑥ 계통수 (분기점=공통조상)</text>
          <text x="748" y="90" fill="#86efac">⑦ 현대 종합론 → ⑧⑨ 6대 증거</text>
        </g>
        <path d="M720 100 C630 144 220 120 108 158" fill="none" stroke="#facc15" strokeWidth="2.8" strokeDasharray="6 4" />
        <text x="440" y="138" fill="#fde047" fontSize="11" fontWeight="900" textAnchor="middle">🔬 ⑦ 현대적 종합론에서 개체군 하나로 줌인 → 소진화</text>
        <rect x="8" y="154" width="864" height="118" rx="14" fill="rgba(168,85,247,0.08)" />
        <text x="24" y="175" fill="#d8b4fe" fontSize="11.5" fontWeight="900">소진화 · 개체군 빈도 측정 → 평형 5조건 이탈 → 4갈래 분기 → 변이 유지</text>
        <g fontSize="11" fontWeight="800" textAnchor="middle">
          <text x="80" y="216" fill="#f8fafc">⑩ 소진화 단위</text>
          <text x="80" y="232" fill="#94a3b8" fontSize="9.5">빈도 변화</text>
          <path d="M132 214 H168" stroke="#2dd4bf" strokeWidth="2" />
          <text x="226" y="216" fill="#f8fafc">⑪↔⑫ 변이·원천</text>
          <text x="226" y="232" fill="#94a3b8" fontSize="9.5">돌연변이 vs 교차</text>
          <path d="M286 214 H322" stroke="#2dd4bf" strokeWidth="2" />
          <text x="394" y="216" fill="#fde047">⑬⑭⑮ 빈도·HW·5조건</text>
          <text x="394" y="232" fill="#fef08a" fontSize="9.5">분모 2N · p²+2pq+q²=1</text>
          <path d="M468 214 H508" stroke="#c084fc" strokeWidth="2.4" />
          <text x="560" y="216" fill="#e9d5ff">⑯ 이탈 5요소</text>
          <path d="M608 214 L658 186 M608 214 L658 208 M608 214 L658 230 M608 214 L658 254" stroke="#c084fc" strokeWidth="2" />
          <text x="666" y="190" fill="#a7f3d0" textAnchor="start" fontSize="10.5">⑰ 돌연변이(생성) · 확산(유입)</text>
          <text x="666" y="212" fill="#fdba74" textAnchor="start" fontSize="10.5">⑱ 유전적 부동 (병목 · 창시자)</text>
          <text x="666" y="234" fill="#fde047" textAnchor="start" fontSize="10.5">⑲ 자연선택 3양식 (방향·안정·분단)</text>
          <text x="666" y="256" fill="#f9a8d4" textAnchor="start" fontSize="10.5">⑳ 성선택·근친 → ㉑ 변이 유지</text>
        </g>
      </svg>
    );
  }

  if (chapterNumber === 8) {
    return (
      <svg className="mm-ov-svg" viewBox="0 0 880 260" role="img" aria-label="8장 종분화와 대진화 1페이지 큰 그림 도식">
        <rect x="8" y="8" width="864" height="96" rx="14" fill="rgba(45,212,191,0.08)" />
        <text x="24" y="28" fill="#5eead4" fontSize="11.5" fontWeight="900">8.1 종분화 · 하나의 유전자 풀이 둘로 갈라지는 장치와 무대</text>
        <g fontSize="11" fontWeight="800" textAnchor="middle">
          <text x="92" y="64" fill="#f8fafc">종 3개념 → 아종</text>
          <path d="M164 62 H208" stroke="#2dd4bf" strokeWidth="2" />
          <text x="282" y="64" fill="#fde047">수정란 경계 (RIM)</text>
          <path d="M352 56 L396 42 M352 68 L396 82" stroke="#2dd4bf" strokeWidth="2" />
          <text x="486" y="47" fill="#a7f3d0">접합 전 5관문 (수정란 X)</text>
          <text x="486" y="86" fill="#fda4af">접합 후 3실패 (생존불능·불임·붕괴)</text>
          <path d="M588 62 H634" stroke="#2dd4bf" strokeWidth="2" />
          <text x="748" y="56" fill="#f8fafc">이소적(파나마) ↔ 동소적(사과파리)</text>
          <text x="748" y="78" fill="#fde047" fontSize="10">↓ 배수성 즉각 격리 (4n×2n→3n)</text>
        </g>
        <rect x="8" y="122" width="526" height="128" rx="14" fill="rgba(251,191,36,0.08)" />
        <text x="24" y="143" fill="#fde047" fontSize="11.5" fontWeight="900">8.2 고생물학 · 대진화 (긴 지질 시간으로 줌아웃 ⏳)</text>
        <g fontSize="10.5" fontWeight="800" textAnchor="middle">
          <text x="78" y="182" fill="#f8fafc">화석(직접/간접)</text>
          <path d="M138 178 H172" stroke="#facc15" strokeWidth="2" />
          <text x="248" y="176" fill="#fde68a">상대연대 ↔ 반감기</text>
          <text x="248" y="196" fill="#cbd5e1" fontSize="9.5">판게아 이동 → 수렴진화(상사)</text>
          <path d="M326 182 H360" stroke="#facc15" strokeWidth="2" />
          <text x="444" y="174" fill="#f8fafc">말 분기 ↔ 점진/단속</text>
          <text x="444" y="196" fill="#fda4af">5대 대멸종 → 적응방산</text>
          <text x="444" y="220" fill="#a7f3d0">↓ Evo-Devo · Hox 전사인자</text>
        </g>
        <rect x="550" y="122" width="322" height="128" rx="14" fill="rgba(192,132,252,0.08)" />
        <text x="566" y="143" fill="#d8b4fe" fontSize="11.5" fontWeight="900">8.3 분류와 계통 🌳</text>
        <g fontSize="10.5" fontWeight="800">
          <text x="568" y="174" fill="#f8fafc">• 진화사 재건(계통수) ↔ 분류학</text>
          <text x="568" y="196" fill="#e9d5ff">• 린네 이명법(속명+종소명) · 역→종</text>
          <text x="568" y="218" fill="#cbd5e1">• 형태·행동(구애 울음) → 분자 서열</text>
          <text x="568" y="238" fill="#fde047">• 우즈 rRNA → 세균·고세균·진핵 세 영역</text>
        </g>
      </svg>
    );
  }

  if (chapterNumber === 9) {
    return (
      <svg className="mm-ov-svg" viewBox="0 0 880 270" role="img" aria-label="9장 생물다양성 1페이지 큰 그림 도식">
        <rect x="8" y="8" width="864" height="76" rx="14" fill="rgba(251,191,36,0.08)" />
        <text x="24" y="28" fill="#fde047" fontSize="11.5" fontWeight="900">9.1~9.2 생명의 기원 → 원핵생물(세 영역) & 비세포 바이러스</text>
        <g fontSize="10.5" fontWeight="800" textAnchor="middle">
          <text x="92" y="58" fill="#f8fafc">유기분자·리보자임</text>
          <path d="M158 55 H192" stroke="#facc15" strokeWidth="2" />
          <text x="268" y="58" fill="#86efac">H₂O 광합성(O₂) 원핵</text>
          <path d="M346 55 H384" stroke="#60a5fa" strokeWidth="2" />
          <text x="482" y="58" fill="#93c5fd">영양 2×2 · 진정/고세균 · 바이러스</text>
          <path d="M594 55 H632" stroke="#2dd4bf" strokeWidth="2" />
          <text x="748" y="58" fill="#5eead4">막 함입 + 세포내공생 → 진핵세포</text>
        </g>
        <rect x="8" y="100" width="204" height="162" rx="14" fill="rgba(45,212,191,0.08)" />
        <text x="22" y="122" fill="#5eead4" fontSize="11.5" fontWeight="900">9.3 원생생물 허브</text>
        <g fontSize="10.5" fontWeight="700" fill="#e2e8f0">
          <text x="22" y="150">• 수축포·식포·위족</text>
          <text x="22" y="172">• 유굴·피하낭·이형편모</text>
          <text x="22" y="200" fill="#86efac">├ 녹조류 → 9.4 식물</text>
          <text x="22" y="222" fill="#d8b4fe">├ 후편모 → 9.5 균류</text>
          <text x="22" y="244" fill="#fda4af">└ 깃편모충 → 9.6 동물</text>
        </g>
        <rect x="228" y="100" width="212" height="162" rx="14" fill="rgba(74,222,128,0.08)" />
        <text x="242" y="122" fill="#86efac" fontSize="11.5" fontWeight="900">9.4 식물 (육상 4계단)</text>
        <g fontSize="10.5" fontWeight="700" fill="#e2e8f0">
          <text x="242" y="150">1. 선태: 비관다발·배우체↑</text>
          <text x="242" y="176">2. 양치: +관다발·종자 X</text>
          <text x="242" y="202">3. 겉씨: +종자(물 의존↓)</text>
          <text x="242" y="228">4. 속씨: +꽃·열매·중복수정</text>
          <text x="242" y="250" fill="#fde047" fontSize="9.5">※ 관다발이 종자보다 먼저!</text>
        </g>
        <rect x="456" y="100" width="164" height="162" rx="14" fill="rgba(192,132,252,0.08)" />
        <text x="470" y="122" fill="#d8b4fe" fontSize="11.5" fontWeight="900">9.5 균류 (흡수형)</text>
        <g fontSize="10.5" fontWeight="700" fill="#e2e8f0">
          <text x="470" y="152">• 키틴 벽·세포외 소화</text>
          <text x="470" y="180">• 지의류(광합성)</text>
          <text x="470" y="202">  vs 균근(뿌리)</text>
          <text x="470" y="232">• 호상·접합·주균</text>
          <text x="470" y="250">  자낭·담자 5문</text>
        </g>
        <rect x="636" y="100" width="236" height="162" rx="14" fill="rgba(251,113,133,0.08)" />
        <text x="650" y="122" fill="#fda4af" fontSize="11.5" fontWeight="900">9.6 동물 (몸 설계 분기)</text>
        <g fontSize="10.5" fontWeight="700" fill="#e2e8f0">
          <text x="650" y="148">• 측생(해면) · 방사(자포/유즐)</text>
          <text x="650" y="172">• 선구: 연체/환형 ↔ 탈피동물</text>
          <text x="650" y="196" fill="#fde047">• 후구: 극피 → 척삭 → 척추</text>
          <text x="650" y="220">  유악어류 → 양서 → 양막(조류)</text>
          <text x="650" y="244">  → 포유 3발생 → 영장류·사람류</text>
        </g>
      </svg>
    );
  }

  if (chapterNumber === 12) {
    return (
      <svg className="mm-ov-svg" viewBox="0 0 880 260" role="img" aria-label="12장 신경계와 감각계 1페이지 큰 그림 도식">
        <rect x="8" y="8" width="864" height="82" rx="14" fill="rgba(96,165,250,0.08)" />
        <text x="24" y="29" fill="#93c5fd" fontSize="11.5" fontWeight="900">12.1 뉴런과 시냅스 · 자극이 전기 → 화학 신호로 흐르는 길</text>
        <g fontSize="10.5" fontWeight="800" textAnchor="middle">
          <text x="90" y="60" fill="#f8fafc">구심→연합→원심</text>
          <path d="M158 57 H194" stroke="#60a5fa" strokeWidth="2" />
          <text x="274" y="60" fill="#fde047">휴지(펌프)→활동전위(통로)</text>
          <path d="M358 57 H394" stroke="#60a5fa" strokeWidth="2" />
          <text x="466" y="60" fill="#f8fafc">결절 도약전도</text>
          <path d="M524 57 H560" stroke="#60a5fa" strokeWidth="2" />
          <text x="646" y="60" fill="#a7f3d0">전압개폐 Ca²⁺→리간드개폐</text>
          <path d="M736 57 H766" stroke="#60a5fa" strokeWidth="2" />
          <text x="820" y="60" fill="#e9d5ff">전달물질 5종</text>
        </g>
        <rect x="8" y="106" width="440" height="146" rx="14" fill="rgba(192,132,252,0.08)" />
        <text x="24" y="127" fill="#d8b4fe" fontSize="11.5" fontWeight="900">12.2 말초 · 중추신경계 & 응용 BCI</text>
        <g fontSize="10.5" fontWeight="700" fill="#e2e8f0">
          <text x="24" y="154">• 원심성 분기: 체성(골격근) · 교감 ↔ 부교감</text>
          <text x="24" y="178">• 척수(안쪽 회백질·반사) ↔ 대뇌겉질(바깥 회백질·4엽·언어)</text>
          <text x="24" y="202">• 시상(중계) · 시상하부(항상성) · 소뇌(조율) · 해마(새 장기기억)</text>
          <text x="24" y="228" fill="#fde047">• 응용 BCI: 운동 신호 해독 ↔ ECoG · EEG(전위)·MEG(자기장)·fMRI</text>
        </g>
        <rect x="464" y="106" width="408" height="146" rx="14" fill="rgba(45,212,191,0.08)" />
        <text x="480" y="127" fill="#5eead4" fontSize="11.5" fontWeight="900">12.3 감각계 (5대 수용기) + 12.4 참고 별관</text>
        <g fontSize="10.5" fontWeight="700" fill="#e2e8f0">
          <text x="480" y="154">• 감각변환: 기계(소리)·광·화학·온도·통각</text>
          <text x="480" y="178">• 청각: 고막→귓속뼈→타원창→코르티기관 (원창·유스타키오)</text>
          <text x="480" y="202">• 시각: 가까이(수축·장력↓) · 간상/원추 · 빛→과분극→글루탐산↓</text>
          <text x="480" y="228" fill="#94a3b8">• 기타: 고유(자세) vs 자기(지구자기장) · [12.4 근육·뼈 시험 제외]</text>
        </g>
      </svg>
    );
  }

  return (
    <svg className="mm-ov-svg" viewBox="0 0 880 260" role="img" aria-label="13장 호흡계와 순환계 1페이지 큰 그림 도식">
      <rect x="8" y="8" width="864" height="106" rx="14" fill="rgba(45,212,191,0.08)" />
      <text x="24" y="29" fill="#5eead4" fontSize="11.5" fontWeight="900">13.1 기체교환과 호흡계 · 산소 한 분자가 혈액에 실리기까지</text>
      <g fontSize="10.5" fontWeight="800" textAnchor="middle">
        <text x="86" y="64" fill="#f8fafc">생리/세포호흡</text>
        <text x="86" y="80" fill="#94a3b8" fontSize="9.5">폐포=교환·ATP=조직</text>
        <path d="M148 62 H182" stroke="#2dd4bf" strokeWidth="2" />
        <text x="252" y="64" fill="#f8fafc">어류역류·곤충·조류</text>
        <text x="252" y="80" fill="#94a3b8" fontSize="9.5">호흡 표면 적응</text>
        <path d="M320 62 H356" stroke="#2dd4bf" strokeWidth="2" />
        <text x="434" y="64" fill="#fde047">음압환기 ↔ 뇌간</text>
        <text x="434" y="80" fill="#fef08a" fontSize="9.5">날숨=이완 · CO₂↑→pH↓</text>
        <path d="M512 62 H548" stroke="#2dd4bf" strokeWidth="2" />
        <text x="614" y="64" fill="#f8fafc">부분압 확산</text>
        <path d="M664 56 L706 42 M664 68 L706 84" stroke="#2dd4bf" strokeWidth="2" />
        <text x="786" y="47" fill="#fda4af">O₂: 헤모글로빈 4헴 (S자)</text>
        <text x="786" y="88" fill="#93c5fd">CO₂: 혈장 중탄산(HCO₃⁻)</text>
      </g>
      <rect x="8" y="130" width="864" height="122" rx="14" fill="rgba(251,113,133,0.08)" />
      <text x="24" y="151" fill="#fda4af" fontSize="11.5" fontWeight="900">13.2 순환계 · 심장 펌프 → 혈관 교환 → 혈압 조절 → 림프 회수</text>
      <g fontSize="10.5" fontWeight="800" textAnchor="middle">
        <text x="88" y="192" fill="#f8fafc">단일 vs 이중 순환</text>
        <path d="M152 190 L192 174 M152 190 L192 214" stroke="#fb7185" strokeWidth="2" />
        <text x="280" y="178" fill="#fde68a">혈액 4성분 → 혈소판·피브린</text>
        <text x="280" y="218" fill="#fda4af">심장 경로·판막(심음) ↔ ECG</text>
        <path d="M380 214 H422" stroke="#fb7185" strokeWidth="2" />
        <text x="510" y="214" fill="#f8fafc">동맥 → 모세혈관 → 정맥</text>
        <text x="510" y="232" fill="#94a3b8" fontSize="9.5">총단면적 최대·최저 속도</text>
        <path d="M598 214 L644 178 M598 214 L644 206 M598 214 L644 234" stroke="#fbbf24" strokeWidth="2" />
        <text x="652" y="182" fill="#fca5a5" textAnchor="start">관상·뇌동맥 죽상판 폐색</text>
        <text x="652" y="210" fill="#fde047" textAnchor="start">심박출량 · 압력반사 · 국소 NO</text>
        <text x="652" y="238" fill="#86efac" textAnchor="start">남은 간질액 → 림프 → 정맥 복귀</text>
      </g>
    </svg>
  );
}

/** 🗺️ 전교 1등 1페이지 큰 그림 모달 */
export function ChapterOverviewModal({
  world,
  studiedSet,
  clearedSet,
  onJumpNode,
  onClose,
}: {
  world: TopDownWorld;
  studiedSet: ReadonlySet<string>;
  clearedSet: ReadonlySet<string>;
  onJumpNode: (nodeId: string) => void;
  onClose: () => void;
}) {
  const spec = BIG_PICTURE_SPECS[world.chapterNumber];
  const boardById = new Map(world.boards.map((b) => [b.nodeId, b]));

  return (
    <div className="mm-ov-backdrop" role="dialog" aria-modal="true" aria-label={`${world.chapterNumber}장 1페이지 큰 그림 도식`} onClick={onClose}>
      <div className="mm-ov-shell" onClick={(e) => e.stopPropagation()}>
        <header className="mm-ov-head">
          <div>
            <span className="mm-ov-kicker"><Compass size={13} aria-hidden /> 1페이지 큰 그림 도식</span>
            <h3>{world.chapterNumber}장 · {world.chapterTitle}</h3>
            {spec && <p className="mm-ov-headline">{spec.headline}</p>}
          </div>
          <button type="button" className="fb-close" onClick={onClose} aria-label="큰 그림 닫기">
            <X size={18} aria-hidden />
          </button>
        </header>

        <div className="mm-ov-body">
          {spec && (
            <div className="mm-ov-formula">
              <b>전체 한 줄 뼈대</b>
              <span>{spec.formula}</span>
            </div>
          )}

          <div className="mm-ov-diagram-wrap">
            <ChapterBigPictureDiagram chapterNumber={world.chapterNumber} />
          </div>

          {spec && (
            <div className="mm-ov-phases">
              {spec.phases.map((ph) => (
                <section key={ph.title} className="mm-ov-phase" style={{ '--ph-accent': ph.accent } as React.CSSProperties}>
                  <span className="mm-ov-phase-badge">{ph.badge}</span>
                  <h4>{ph.title}</h4>
                  <p>{ph.summary}</p>
                  <div className="mm-ov-chips">
                    {ph.nodeIds.map((nid) => {
                      const b = boardById.get(nid);
                      if (!b) return null;
                      const cleared = clearedSet.has(`node:${nid}`);
                      const studied = studiedSet.has(nid);
                      return (
                        <button
                          key={nid}
                          type="button"
                          className={`mm-ov-chip${cleared ? ' is-cleared' : studied ? ' is-studied' : ''}`}
                          onClick={() => {
                            onJumpNode(nid);
                            onClose();
                          }}
                        >
                          <b>{b.orderNum}</b>
                          <span>{b.node.title.replace(/\\/g, '')}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
