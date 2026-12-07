/**
 * 「1페이지 정리」 — 챕터 전체의 인과·대비·분기·줌인 큰 그림을 겹침 없는 반응형 도식과
 * 전리품(개념) 카드로 한눈에 보여 주고, 클릭 시 그 개념의 공간으로 바로 들어가거나 맵 위치로 이동한다.
 */
import { ArrowLeft, ArrowRight, Check, Compass, MapPin, Sparkles } from 'lucide-react';
import { CHAPTER_BATTLE_PACKS } from './data';
import { CHAPTER_LESSONS } from './data/chapterLearning';
import { NODE_MAP_VISUALS } from './data/nodeProps';
import { ChapterLearningJournal, ConnectionRound } from './LearningJournal';
import { getNodeStudy } from './learning';
import { defaultMotifForChapter, type MapRegion, type TopDownWorld } from './mapLayout';
import { EncounterBackdrop } from './SceneBackdrop';

interface FlowStep {
  label: string;
  sub?: string;
  accent?: boolean;
  relation?: '→' | '↔' | '├' | '↓';
}

interface OverviewPhase {
  badge: string;
  title: string;
  summary: string;
  flow: FlowStep[];
  nodeIds: string[];
  accent: string;
}

interface ChapterBigPictureSpec {
  headline: string;
  spine: string[];
  phases: OverviewPhase[];
}

const BIG_PICTURE_SPECS: Record<number, ChapterBigPictureSpec> = {
  7: {
    headline: '고정된 자연에서 다윈·멘델 종합론을 거쳐, 개체군 대립유전자 빈도가 변하는 소진화까지',
    spine: ['고정 사다리 균열', '다윈 자연선택 + 멘델 유전학', '개체군 줌인 · 변이 · HW 평형', '평형 이탈 5요소 4분기', '변이 유지'],
    phases: [
      {
        badge: '진화 사상과 증거',
        title: '진화 사상의 발전과 6대 증거',
        summary: '고정 사다리에 관찰 단서·긴 지질시간이 균열을 내고, 비글호→자연선택에서 계통수·현대적 종합론과 6대 증거로 확장된다.',
        flow: [
          { label: '고정 사다리', sub: '계통수 X', relation: '→' },
          { label: '관찰 단서·지질시간', sub: '흔적·격변·동일과정', relation: '→' },
          { label: '비글호·자연선택', sub: '변이→선택→개체군', accent: true, relation: '├' },
          { label: '계통수 · 현대적 종합론', sub: '6대 증거 연결' },
        ],
        nodeIds: ['7-fixed-world', '7-early-evidence', '7-early-theories', '7-beagle', '7-darwin-selection', '7-tree-of-life', '7-synthesis', '7-evidence-observations', '7-evidence-homology'],
        accent: '#60a5fa',
      },
      {
        badge: '개체군 변이와 평형',
        title: '개체군 줌인 · 변이 · 하디–바인베르그 평형',
        summary: '현대적 종합론에서 개체군 하나로 줌인해 표현형/유전 원천을 나누고, 분모 N vs 2N과 p²+2pq+q²=1 평형 5조건으로 진화 여부를 판정한다.',
        flow: [
          { label: '소진화 단위', sub: '대립유전자 빈도 변화', relation: '→' },
          { label: '변이 형태 ↔ 원천', sub: '돌연변이 vs 교차', relation: '→' },
          { label: '유전자 풀 · HW', sub: '분모 2N · p²+2pq+q²=1', accent: true, relation: '→' },
          { label: '평형 5조건', sub: '관측 ≠ 예상 이탈' },
        ],
        nodeIds: ['7-microevolution', '7-variation-form', '7-variation-source', '7-frequency', '7-hardy-weinberg-matrix', '7-equilibrium'],
        accent: '#2dd4bf',
      },
      {
        badge: '평형 이탈과 유지',
        title: '평형을 깨는 5요소(4분기) → 변이 유지',
        summary: '평형 조건이 깨지면 돌연변이·확산, 유전적 부동, 자연선택 3양식, 비무작위 교배가 작동하며 2배체·평형다형성·중립변이가 변이를 지킨다.',
        flow: [
          { label: '평형 이탈 5요소', sub: '4갈래 분기', accent: true, relation: '├' },
          { label: '돌연변이 · 확산', sub: '생성 vs 유입', relation: '├' },
          { label: '부동 · 자연선택', sub: '병목/창시자 · 3양식', relation: '→' },
          { label: '성선택·근친 → 변이 유지', sub: '2배체·이형접합 이점' },
        ],
        nodeIds: ['7-mechanisms', '7-origin-and-flow', '7-drift', '7-selection-patterns', '7-mating', '7-maintained-variation'],
        accent: '#c084fc',
      },
    ],
  },
  8: {
    headline: '유전자 교류가 끊겨 종이 갈라지고(종분화), 지질 시간 위 대진화를 거쳐 계통수로 재건하기까지',
    spine: ['종 개념 · 아종', '접합 전 ↔ 후 격리(RIM)', '이소 · 동소 · 배수성', '화석 · 반감기 · 대멸종 · Hox', '계통수 · 세 영역'],
    phases: [
      {
        badge: '8.1 종분화',
        title: '유전자 풀을 끊는 격리 장치와 지리적 무대',
        summary: '3가지 종 기준과 아종을 거쳐, 수정란 형성 전(5관문)↔후(3실패) RIM이 이소적(파나마)·동소적(사과파리·배수성) 무대에서 새 종을 만든다.',
        flow: [
          { label: '종 3개념 · 아종', sub: '생물학적·형태·계통', relation: '→' },
          { label: '수정란 경계(RIM)', sub: '접합 전 5 ↔ 후 3', accent: true, relation: '→' },
          { label: '이소적 ↔ 동소적', sub: '파나마 vs 사과파리', relation: '↓' },
          { label: '배수성 즉각 격리', sub: '4n × 2n → 3n 불임' },
        ],
        nodeIds: ['8-species-concepts', '8-subspecies', '8-isolation-overview', '8-prezygotic', '8-postzygotic', '8-geography', '8-polyploidy'],
        accent: '#2dd4bf',
      },
      {
        badge: '8.2 고생물학·대진화',
        title: '지질 시간 축 위의 화석 · 판 · 속도 · 멸종 · Hox',
        summary: '화석에서 상대/절대 연대(반감기)를 읽고, 판게아 이동·수렴진화(상사)와 말의 분기·점진/단속·대멸종→적응방산·호미오(Hox) 조절을 통합한다.',
        flow: [
          { label: '화석 · 연대 측정', sub: '상대연대 ↔ 반감기', relation: '→' },
          { label: '판구조 · 수렴진화', sub: '상동 vs 상사 구분', relation: '→' },
          { label: '분기 · 점진/단속', sub: '말 계통 · 대멸종', accent: true, relation: '↓' },
          { label: '적응방산 · Hox', sub: '조절유전자 Evo-Devo' },
        ],
        nodeIds: ['8-fossils', '8-geological-time', '8-half-life', '8-plate-tectonics', '8-convergence', '8-horse', '8-tempo', '8-diversity', '8-evo-devo'],
        accent: '#fbbf24',
      },
      {
        badge: '8.3 분류와 계통',
        title: '진화사 재건 · 린네 이명법 · 분자계통 세 영역',
        summary: '상동 단서로 진화사(계통수)와 분류학(이명법·계급)을 정리하고, 형태·행동(구애 울음)·rRNA 서열 정렬로 세균·고세균·진핵생물 세 영역을 세운다.',
        flow: [
          { label: '계통학 ↔ 분류학', sub: '진화사 재건', relation: '→' },
          { label: '린네 이명법', sub: '속명+종소명 · 역→종', relation: '→' },
          { label: '형태·행동 형질', sub: '구애 울음 포함', relation: '→' },
          { label: '우즈 rRNA 세 영역', sub: '세균·고세균·진핵', accent: true },
        ],
        nodeIds: ['8-systematics', '8-linnaeus', '8-characters', '8-molecular-phylogeny'],
        accent: '#c084fc',
      },
    ],
  },
  9: {
    headline: '원시 지구 분자에서 세포내공생 진핵으로, 원생생물 허브에서 식물·균류·동물 3대 계통으로 폭발하는 생명의 나무',
    spine: ['원시 유기분자 · 리보자임', 'O₂ 원핵 · 세 영역 · 바이러스', '세포내공생 진핵 · 원생생물', '식물 4계단 · 균류 5문', '동물 몸 설계 → 척추·사람류'],
    phases: [
      {
        badge: '9.1~9.2 기원·원핵·바이러스',
        title: '생명의 기원 · 세 영역 원핵생물 · 영역 밖 바이러스',
        summary: '유기분자→막·리보자임→H₂O 광합성(O₂)→세포내공생으로 진핵이 탄생하고, 원핵(영양 2×2·진정세균·고세균)과 숙주 의존 비세포 바이러스를 구분한다.',
        flow: [
          { label: '유기분자 · 리보자임', sub: '환원 대기 · RNA 촉매', relation: '→' },
          { label: 'H₂O 광합성(O₂)', sub: '산소 대기 전환', accent: true, relation: '→' },
          { label: '원핵 ↔ 바이러스', sub: '진정/고세균 · 비세포', relation: '→' },
          { label: '막 함입 · 세포내공생', sub: '진핵세포 탄생' },
        ],
        nodeIds: ['ch9-a01', 'ch9-b01', 'ch9-b06', 'ch9-c01', 'ch9-d01', 'ch9-d03', 'ch9-e01', 'ch9-e03', 'ch9-f01', 'ch9-g01', 'ch9-g04'],
        accent: '#60a5fa',
      },
      {
        badge: '9.3~9.5 원생·식물·균류',
        title: '원생생물 분기 허브 → 육상 식물 4계단 & 흡수형 균류',
        summary: '원생생물(녹조→식물, 후편모→균류·동물)에서 식물은 선태→양치(+관다발)→겉씨(+종자)→속씨(+꽃·중복수정)로, 균류는 세포외 소화·지의류/균근·5문으로 분화한다.',
        flow: [
          { label: '원생생물 허브', sub: '녹조 · 후편모 분기', accent: true, relation: '├' },
          { label: '육상 식물 4계단', sub: '선태→양치→겉씨→속씨', relation: '├' },
          { label: '흡수형 균류', sub: '키틴 벽 · 세포외 소화', relation: '→' },
          { label: '공생 · 5문', sub: '지의류 vs 균근' },
        ],
        nodeIds: ['ch9-h01', 'ch9-i01', 'ch9-i04', 'ch9-j01', 'ch9-j04', 'ch9-k01', 'ch9-l01', 'ch9-m01', 'ch9-n01', 'ch9-o01', 'ch9-o04', 'ch9-p01'],
        accent: '#4ade80',
      },
      {
        badge: '9.6 동물 계통수',
        title: '몸 설계 6기준 → 측생·방사 · 선구 vs 후구 → 척추·사람류',
        summary: '배엽·대칭·체강·원구 운명으로 해면·자포/유즐·선구(연체/환형↔탈피)·후구(극피→척삭→유악→양서→양막·조류→포유 3발생→영장류·사람류)로 이어진다.',
        flow: [
          { label: '몸 설계 6기준', sub: '배엽·대칭·체강·원구', relation: '→' },
          { label: '측생 · 방사대칭', sub: '해면 · 자포/유즐', relation: '├' },
          { label: '선구 vs 후구', sub: '연체/환형/탈피 ↔ 극피/척삭', accent: true, relation: '→' },
          { label: '척추 → 포유 · 사람류', sub: '양막·조류·3발생' },
        ],
        nodeIds: ['ch9-q01', 'ch9-r01', 'ch9-s01', 'ch9-t01', 'ch9-u01', 'ch9-v01', 'ch9-w01', 'ch9-x01', 'ch9-y01', 'ch9-z01', 'ch9-aa01', 'ch9-ab01', 'ch9-ac01'],
        accent: '#fb7185',
      },
    ],
  },
  12: {
    headline: '감각 자극이 전기 신호(활동전위)와 화학 시냅스를 타고 뇌에서 통합된 뒤, 행동·기억·BCI 명령으로 출력되는 한 길',
    spine: ['구심·연합·원심 회로', '활동전위 · 도약전도', 'Ca²⁺ 화학시냅스 · 전달물질', '말초·척수·뇌·해마 · BCI', '5대 감각(청각·시각·기타)'],
    phases: [
      {
        badge: '12.1 뉴런과 시냅스',
        title: '전기 발화(펌프 vs 통로) → 도약전도 → 화학시냅스',
        summary: '구심→연합→원심 회로 위에서 Na⁺/K⁺ 펌프·통로가 활동전위를 만들고 결절 도약전도를 거쳐 전압개폐 Ca²⁺ → 리간드개폐 시냅스후 입력과 5종 전달물질로 이어진다.',
        flow: [
          { label: '신경회로 · 수초', sub: '구심→연합→원심', relation: '→' },
          { label: '휴지 → 활동전위', sub: '펌프(3:2) vs 개폐통로', accent: true, relation: '→' },
          { label: '결절 도약전도', sub: '축삭 전파', relation: '→' },
          { label: '화학시냅스 · 전달물질', sub: 'Ca²⁺→리간드개폐 5종' },
        ],
        nodeIds: ['ch12-a01', 'ch12-a04', 'ch12-b01', 'ch12-b05', 'ch12-c01', 'ch12-c02'],
        accent: '#60a5fa',
      },
      {
        badge: '12.2 신경계 · 응용 BCI',
        title: '말초(체성·자율) → 척수·뇌 중추·겉질·기억 → 뇌-기계 접속',
        summary: '원심성(체성·교감·부교감)과 척수(안쪽 회백질)·뇌간·시상·시상하부·대뇌겉질(4엽·언어)·해마(EEG)를 이해하고, 대뇌 신호를 해독하는 BCI(ECoG·EEG·MEG·fMRI)로 연결한다.',
        flow: [
          { label: '체성 · 교감 ↔ 부교감', sub: '말초 원심 분기', relation: '→' },
          { label: '척수 ↔ 대뇌겉질', sub: '안쪽 vs 바깥 회백질', relation: '→' },
          { label: '시상 · 시상하부 · 해마', sub: '중계·항상성·장기기억', accent: true, relation: '→' },
          { label: '응용 BCI 측정', sub: 'ECoG · EEG · MEG · fMRI' },
        ],
        nodeIds: ['ch12-d01', 'ch12-e01', 'ch12-e04', 'ch12-e09', 'ch12-f01', 'ch12-n01', 'ch12-n02'],
        accent: '#c084fc',
      },
      {
        badge: '12.3 감각계 (+12.4 참고)',
        title: '5대 감각수용기 분기 (청각 · 시각 · 고유/자기/전기)',
        summary: '감각변환 5수용기에서 청각(고막→타원창→코르티기관), 시각(초점→간상/원추→빛 과분극·글루탐산↓), 고유·자기·전기 감각으로 분기한다. (12.4 근육·뼈는 시험 제외 참고)',
        flow: [
          { label: '5대 감각수용기', sub: '기계·광·화학·온도·통각', relation: '├' },
          { label: '청각 경로', sub: '고막→귓속뼈→코르티', relation: '├' },
          { label: '시각 · 광변환', sub: '빛→과분극→글루탐산↓', accent: true, relation: '├' },
          { label: '고유·자기 · 12.4 참고', sub: '자세·지구자기장·근골격' },
        ],
        nodeIds: ['ch12-g01', 'ch12-h01', 'ch12-i01', 'ch12-i03', 'ch12-i04', 'ch12-j01', 'ch12-k01', 'ch12-m01'],
        accent: '#2dd4bf',
      },
    ],
  },
  13: {
    headline: '산소 한 분자가 폐포에서 부분압으로 확산해 헤모글로빈을 타고 심장·혈관을 돌아 조직에 도달하고, 남은 간질액은 림프로 회수되는 순환 고리',
    spine: ['호흡 적응 · 음압환기', '부분압 확산 · Hb ↔ HCO₃⁻', '혈액 · 지혈 · 심장 판막/ECG', '동맥·모세혈관·정맥 · 혈압 조절', '림프 정맥 복귀'],
    phases: [
      {
        badge: '13.1 기체교환과 호흡계',
        title: '호흡 적응 · 음압환기 · 부분압 확산 · O₂/CO₂ 수송',
        summary: '생리/세포호흡 구분과 동물별 호흡(어류 역류·곤충 기관·조류 교차흐름)을 거쳐, 포유류 음압환기↔CO₂ 뇌간 피드백, 부분압 확산, 헤모글로빈 S자 곡선↔혈장 HCO₃⁻ 수송으로 이어진다.',
        flow: [
          { label: '생리 ↔ 세포호흡', sub: '어류·곤충·조류 적응', relation: '→' },
          { label: '음압환기 ↔ 뇌간', sub: '날숨=이완 · CO₂↑→pH↓', relation: '→' },
          { label: '부분압 확산', sub: '폐포 ↔ 조직', accent: true, relation: '├' },
          { label: 'O₂(Hb) ↔ CO₂(HCO₃⁻)', sub: '4헴 S자 · 혈장 중탄산' },
        ],
        nodeIds: ['ch13-a01', 'ch13-b01', 'ch13-c01', 'ch13-c03', 'ch13-d01', 'ch13-d02', 'ch13-d03'],
        accent: '#2dd4bf',
      },
      {
        badge: '13.2 순환계 전반',
        title: '순환 고리 · 혈액 4성분과 지혈 · 심장 판막과 심전도',
        summary: '단일(1회) vs 이중(2회) 순환에서 혈액 조성(EPO·지혈 피브린)과 2심방 2심실 혈액 경로(폐동맥·폐정맥), 판막 닫힘(심음)↔전기 전도(P–QRS–T)를 분리해 이해한다.',
        flow: [
          { label: '단일 vs 이중 순환', sub: '심장 통과 횟수', relation: '├' },
          { label: '혈액 4성분 · 지혈', sub: '혈소판 마개 + 피브린', relation: '→' },
          { label: '심장 경로 · 판막', sub: '방실/반월판막 닫힘(심음)', accent: true, relation: '↔' },
          { label: '전기 전도 · 심전도', sub: 'SA→AV지연 · P–QRS–T' },
        ],
        nodeIds: ['ch13-e01', 'ch13-f01', 'ch13-f04', 'ch13-g01', 'ch13-g03'],
        accent: '#fb7185',
      },
      {
        badge: '13.2 순환계 후반',
        title: '혈관 3종 · 죽상판 허혈 · 전신/국소 혈압 조절 · 림프계',
        summary: '동맥·모세혈관(최대 총단면적)·정맥의 교환 원리에서 관상·뇌동맥 폐색, 압력반사·에피네프린·국소 NO 조절, 그리고 남은 간질액을 정맥혈로 돌리는 림프계로 완결된다.',
        flow: [
          { label: '동맥→모세혈관→정맥', sub: '총단면적 최대·최저 속도', accent: true, relation: '├' },
          { label: '관상·뇌동맥 폐색', sub: '죽상판 · 혈전', relation: '├' },
          { label: '혈압 · 국소 조절', sub: '압력반사 · NO 이완', relation: '→' },
          { label: '림프계 정맥 복귀', sub: '남은 간질액·지방 회수' },
        ],
        nodeIds: ['ch13-h01', 'ch13-h04', 'ch13-i01', 'ch13-j01'],
        accent: '#fbbf24',
      },
    ],
  },
};

/** 구역 모티프 워터마크 (호환 유지용 — 배경 장식에 가볍게 사용) */
export function RegionMotifSvg({ region, stroke }: { region: MapRegion; stroke: string }) {
  const tx = region.x + region.w - 230;
  const ty = region.y + 18;
  return (
    <g transform={`translate(${tx}, ${ty})`} opacity={0.14} stroke={stroke} fill="none" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {region.motif === 'evolution-timeline' && (
        <path d="M12 88 C68 84 114 58 176 26 M124 52 C142 36 164 26 196 20" />
      )}
      {region.motif === 'gene-pool' && (
        <path d="M18 42 Q64 8 110 42 T202 42 M18 68 Q64 102 110 68 T202 68" />
      )}
      {region.motif === 'speciation-split' && (
        <path d="M18 54 H96 M96 54 C132 54 148 24 198 22 M96 54 C132 54 148 84 198 86" />
      )}
      {region.motif === 'geologic-strata' && (
        <path d="M18 28 Q80 20 144 30 T208 26 M18 56 Q80 48 144 58 T208 54 M18 84 Q80 76 144 86 T208 82" />
      )}
      {region.motif === 'phylogeny-tree' && (
        <path d="M18 54 H72 V24 H136 M72 54 V84 H126 V68 H194 M126 84 V98 H194" />
      )}
      {region.motif === 'origin-cells' && (
        <>
          <circle cx="54" cy="54" r="32" />
          <circle cx="152" cy="54" r="38" />
          <circle cx="152" cy="54" r="14" />
        </>
      )}
      {region.motif === 'kingdom-branch' && (
        <path d="M108 92 V46 M108 54 L48 24 M108 54 L168 24 M108 46 V14" />
      )}
      {region.motif === 'animal-bodyplan' && (
        <>
          <circle cx="52" cy="54" r="24" />
          <ellipse cx="154" cy="54" rx="40" ry="26" />
        </>
      )}
      {region.motif === 'neuron-wave' && (
        <path d="M16 74 H56 L72 16 L88 90 L102 74 H204" />
      )}
      {region.motif === 'brain-hub' && (
        <path d="M58 76 C32 76 28 38 56 32 C66 16 108 16 122 30 C158 24 184 52 168 74 C150 88 86 86 58 76 Z" />
      )}
      {region.motif === 'sensory-fan' && (
        <path d="M26 54 H196 M48 22 L196 54 M48 86 L196 54" />
      )}
      {region.motif === 'bci-link' && (
        <path d="M24 54 H196 M108 26 L196 54 M108 82 L196 54" />
      )}
      {region.motif === 'respiratory-flow' && (
        <path d="M22 36 H204 M204 74 H22" />
      )}
      {region.motif === 'circulation-loop' && (
        <path d="M114 54 C114 22 44 22 44 54 C44 86 114 86 114 54 C114 22 184 22 184 54 C184 86 114 86 114 54 Z" />
      )}
    </g>
  );
}

/** 🗺️ 1페이지 정리: 겹침 없는 반응형 큰 그림 도식 + 클릭 시 개념 공간으로 바로 입장 또는 위치 보기 */
export function ChapterOverviewModal({
  world,
  studiedSet,
  clearedSet,
  collectedIds,
  followChapter,
  initialRegion,
  onEnterConcept,
  onLocateNode,
  onClose,
}: {
  world: TopDownWorld;
  studiedSet: ReadonlySet<string>;
  clearedSet: ReadonlySet<string>;
  collectedIds?: ReadonlySet<string>;
  followChapter?: (chapterNumber: number) => void;
  initialRegion?: string;
  onEnterConcept: (nodeId: string) => void;
  onLocateNode: (nodeId: string) => void;
  onClose: () => void;
}) {
  const spec = BIG_PICTURE_SPECS[world.chapterNumber];
  const boardById = new Map(world.boards.map((b) => [b.nodeId, b]));
  const pack = CHAPTER_BATTLE_PACKS[String(world.chapterNumber)];
  const lesson = CHAPTER_LESSONS[world.chapterNumber];
  const totalCleared = world.boards.filter((b) => clearedSet.has(`node:${b.nodeId}`)).length;
  const collectedCount = collectedIds ? world.boards.filter((b) => collectedIds.has(pack?.nodeBosses[b.nodeId]?.loot.id ?? `loot-${b.nodeId}`)).length : totalCleared;
  const openConcept = (nodeId: string) => { onClose(); onEnterConcept(nodeId); };

  return (
    <div className="mm-ov-backdrop" role="dialog" aria-modal="true" aria-label={`${world.chapterNumber}장 1페이지 정리`}>
      <div className="mm-ov-shell">
        <div className="mm-ov-hero">
          <EncounterBackdrop
            chapterNumber={world.chapterNumber}
            motif={defaultMotifForChapter(world.chapterNumber)}
            mood="study"
          />
          <div className="mm-ov-hero-inner">
            <header className="mm-ov-head">
              <button type="button" className="fb-exit-btn" onClick={onClose}>
                <ArrowLeft size={16} aria-hidden /> 맵으로 나가기
              </button>
              <div className="mm-ov-head-copy">
                <span className="mm-ov-kicker">
                  <Compass size={14} aria-hidden /> 1페이지 정리 · 도감 획득 {collectedCount}/{world.boards.length}
                </span>
                <h3>{world.chapterNumber}장 · {world.chapterTitle}</h3>
                {spec && <p className="mm-ov-headline">{spec.headline}</p>}
              </div>
            </header>

            {spec && (
              <div className="mm-ov-spine" role="region" aria-label="챕터 전체 흐름" tabIndex={0}>
                {spec.spine.map((step, idx) => (
                  <div key={step} className="mm-ov-spine-item">
                    <span>{step}</span>
                    {idx < spec.spine.length - 1 && <ArrowRight size={14} className="mm-ov-spine-arr" aria-hidden />}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mm-ov-body">
          <div className="mm-ov-content">
          {lesson && <>
            <ChapterLearningJournal world={world} initialRegion={initialRegion} onOpen={openConcept} />
            <details className="learn-overview-check">
              <summary>장의 흐름을 기억으로 확인하기</summary>
              <ConnectionRound checks={lesson.checks} getStudy={(nodeId) => getNodeStudy(world, nodeId)} />
            </details>
            <section className="learn-panel learn-chapter-handoff" aria-label="다른 장과의 연결">
              <h4>{lesson.handoff.label}</h4>
              <p>{lesson.handoff.explanation}</p>
              {followChapter && <button type="button" className="learn-text-button" onClick={() => followChapter(lesson.handoff.chapter)}>
                {lesson.handoff.chapter}장 탐험 맵으로 <ArrowRight size={15} aria-hidden />
              </button>}
            </section>
          </>}
          {spec && (
            <div className="mm-ov-phases">
              {spec.phases.map((ph, pIdx) => (
                <section key={ph.title} className="mm-ov-phase" style={{ '--ph-accent': ph.accent } as React.CSSProperties}>
                  <div className="mm-ov-phase-top">
                    <span className="mm-ov-phase-badge">{ph.badge}</span>
                    <h4>{ph.title}</h4>
                    <p>{ph.summary}</p>
                  </div>

                  {/* 반응형 도식 흐름 (겹침 0%) */}
                  <div className="mm-ov-flow-row" aria-label={`${ph.title} 핵심 흐름`}>
                    {ph.flow.map((f, fIdx) => (
                      <div key={f.label} className="mm-ov-flow-item">
                        <div className={`mm-ov-flow-box${f.accent ? ' is-accent' : ''}`}>
                          <strong>{f.label}</strong>
                          {f.sub && <span>{f.sub}</span>}
                        </div>
                        {fIdx < ph.flow.length - 1 && (
                          <span className="mm-ov-flow-rel" aria-hidden>{f.relation ?? '→'}</span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 이 흐름에 속한 개념(전리품) 카드 — 누르면 바로 개념 공간 입장, 핀 버튼으로 맵 위치 이동 */}
                  <div className="mm-ov-nodes-grid">
                    {ph.nodeIds.map((nid) => {
                      const b = boardById.get(nid);
                      if (!b) return null;
                      const cleared = clearedSet.has(`node:${nid}`);
                      const studied = studiedSet.has(nid);
                      const boss = pack?.nodeBosses[nid];
                      const vis = NODE_MAP_VISUALS[nid];
                      const cleanTitle = b.node.title.replace(/\\/g, '');

                      return (
                        <div key={nid} className={`mm-ov-node-row${cleared ? ' is-cleared' : studied ? ' is-studied' : ''}`}>
                          <button
                            type="button"
                            className="mm-ov-node-main"
                            onClick={() => {
                              onClose();
                              onEnterConcept(nid);
                            }}
                          >
                            <span className="mm-ov-node-art" aria-hidden>
                              {vis?.imageUrl ? (
                                <img src={vis.imageUrl} alt="" />
                              ) : (
                                <span>{boss?.loot.emoji ?? vis?.emoji ?? '✨'}</span>
                              )}
                            </span>
                            <span className="mm-ov-node-text">
                              <span className="mm-ov-node-title">
                                <b>{b.orderNum}.</b> {cleanTitle}
                              </span>
                              <span className="mm-ov-node-role">{boss?.loot.summary ?? b.macroRole}</span>
                            </span>
                            <span className="mm-ov-node-state">
                              {cleared ? (
                                <><Check size={12} aria-hidden /> 획득</>
                              ) : studied ? (
                                <><Sparkles size={12} aria-hidden /> 학습됨</>
                              ) : (
                                <>들어가기 →</>
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="mm-ov-node-pin"
                            title="맵에서 위치 보기"
                            aria-label={`${cleanTitle} 맵에서 위치 보기`}
                            onClick={() => {
                              onClose();
                              onLocateNode(nid);
                            }}
                          >
                            <MapPin size={14} aria-hidden />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {pIdx < spec.phases.length - 1 && (
                    <div className="mm-ov-phase-next" aria-hidden>↓ 다음 흐름으로 이어진다</div>
                  )}
                </section>
              ))}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
