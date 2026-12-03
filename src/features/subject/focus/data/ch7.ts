import { quizLinks7 } from './quizRefs78';
import { caption, defineChapter, diagram, focusColors, groups, steps, stroke } from './chapter78';

const { blue, purple, yellow, green, red } = focusColors;

export const ch7 = defineChapter({
  chapter: 7,
  title: '진화 사상과 소진화',
  chapterIntro: '자, 딴생각 오프! 서론 다 떼고 핵심만. 7장은 **유전되는 변이 → 선택 → 대립유전자 빈도**. 지금부터 빠바박 간다!',
  sections: [
    {
      id: '7.1',
      title: '진화사상의 발전',
      units: [
        {
          id: '7.1.1',
          title: '진화적 변화 인지',
          nodes: [
            {
              id: '7-fixed-world', title: '고정된 자연과 과학 혁명', layout: 'hier-svg',
              conceptKeys: ['a01', 'a02', 'a03'],
              groups: groups(
                ['아리스토텔레스', '고정된 특징', '무기물 → 식물 → 동물 → 인간 → 신'],
                ['자연신학', '고정된 분류 + 성서의 창조설', '종의 변화·소멸·새 출현 X'],
                ['과학 혁명기', '베이컨 = 관찰·실험·귀납', '코페르니쿠스·갈릴레이·데카르트·뉴턴 = 물리 현상의 기계적 설명'],
              ),
              diagram: diagram('위로 갈수록 복잡해지는 고정된 분류 사다리', [
                stroke('M76 12 V95 M164 12 V95 M76 22 H164 M76 40 H164 M76 58 H164 M76 76 H164 M76 94 H164', blue),
                caption(120, 18, '신', purple), caption(120, 36, '인간', purple),
                caption(120, 54, '동물', green), caption(120, 72, '식물', green),
                caption(120, 90, '무기물', blue), caption(120, 115, '분류의 자리 = 고정', yellow),
              ]),
              trap: true, trapTag: '⚠ 고정된 사다리 ≠ 시간에 따른 계통수',
              nodeTalk: '그림 사다리부터 봐! 칸이 **고정**됐지? 그게 자연신학. ③에서 **관찰·실험**이 그걸 흔든다. 끝!',
              bridgeToNext: '이제 관찰 들어간다. 새, 발가락, 화석층. 바로 가자!',
            },
            {
              id: '7-early-evidence', title: '분포·몸 구조·지층의 단서', layout: 'compare',
              conceptKeys: ['a04', 'a05', 'a06'], figureKeys: ['bio-7-01'],
              groups: groups(
                ['생물지리학', '아프리카 타조 · 남미 레아 · 호주 에뮤', '멀리 떨어진 대륙의 날지 못하는 대형 조류'],
                ['뷔퐁과 비교형태학', '돼지 발의 땅에 닿지 않는 두 발가락', '흔적기관 = 조상에서 맡던 기능 감소'],
                ['퀴비에와 고생물학', '지층별 화석군 차이', '격변설 = 재해에 의한 대량 멸종으로 지층 경계 설명'],
              ),
              table: { rowAxis: '비교 항목', columns: ['생물지리학', '비교형태학', '고생물학'], rows: [
                { label: '자료', cells: ['세계 분포', '해부 구조', '화석·지층'] },
                { label: '단서', cells: ['대륙별 유사 생물', '흔적기관', '경계에서 화석군 교체'] },
              ] },
              diagram: diagram('대륙별 날지 못하는 큰 새', [
                { type: 'ellipse', cx: 40, cy: 51, rx: 28, ry: 22, stroke: blue, fill: 'none' },
                { type: 'ellipse', cx: 120, cy: 51, rx: 28, ry: 22, stroke: purple, fill: 'none' },
                { type: 'ellipse', cx: 200, cy: 51, rx: 28, ry: 22, stroke: green, fill: 'none' },
                caption(40, 55, '타조', blue), caption(120, 55, '레아', purple), caption(200, 55, '에뮤', green),
                caption(40, 97, '아프리카', blue), caption(120, 97, '남아메리카', purple), caption(200, 97, '호주', green),
              ]),
              trap: true, trapTag: '⚠ 흔적기관 = 조상 기능 감소 · 현재 다른 기능 가능',
              nodeTalk: '길게 보지 마. 키워드 딱 셋. **분포, 몸 구조, 지층**. 흔적기관은 **조상 기능이 줄었다**, 여기까지!',
              bridgeToNext: '단서는 모았어. 그럼 왜 변했는지, 학자들 설명 보러 가자!',
            },
            {
              id: '7-early-theories', title: '라마르크와 지질학자들의 변화 설명', layout: 'compare',
              conceptKeys: ['a07', 'a08'],
              groups: groups(
                ['라마르크', '용불용설 = 사용 ↑ → 발달 · 사용 ↓ → 퇴화', '획득형질 유전 = 역사적 가설'],
                ['허튼과 라이엘', '점진주의 = 느린 과정의 장기 누적', '동일과정설 = 과거와 현재에 같은 종류의 지질 과정'],
                ['다윈에게 이어진 생각', '생물의 세대 간 변화', '작은 변화의 축적에 필요한 긴 지질 시간'],
              ),
              table: { rowAxis: '비교 항목', columns: ['라마르크', '퀴비에', '허튼', '라이엘'], rows: [
                { label: '설명 대상', cells: ['생물 변화', '지층·화석 경계', '지형 형성', '과거 지질 과정'] },
                { label: '핵심', cells: ['용불용·획득형질 유전', '격변설', '점진주의', '동일과정설'] },
              ] },
              diagram: diagram('큰 사건 한 번과 작은 지질 변화의 누적', [
                stroke('M18 47 H93 V24 H150', red), caption(193, 43, '급격한 격변', red),
                stroke('M18 102 L49 96 L81 85 L115 73 L150 63', blue),
                caption(193, 84, '점진적 누적', blue), caption(75, 118, '시간 →', yellow),
              ]),
              trap: true, trapTag: '⚠ 생애 중 획득한 변화의 유전 = 라마르크의 역사적 주장',
              nodeTalk: '①부터! 라마르크는 **획득형질 유전**. 허튼은 **속도**, 라이엘은 **과거와 현재 같은 과정**. 이 짝만 잡아!',
              bridgeToNext: '시간은 충분히 길다. 오케이, 다윈 배에 타자!',
            },
          ],
        },
        {
          id: '7.1.2',
          title: '다윈의 여정들',
          nodes: [
            {
              id: '7-beagle', title: '비글호 항해의 세 관찰', layout: 'compare',
              conceptKeys: ['b01', 'b02', 'b03', 'b04'], figureKeys: ['bio-7-02', 'bio-7-03', 'bio-7-04', 'bio-7-05', 'bio-7-06'],
              groups: groups(
                ['비글호 항해', '1831~1836년 세계 일주', '파타고니아 화석 · 브라질 열대우림 · 팜파스 · 안데스'],
                ['남미의 단서', '글립토돈 화석 ↔ 현생 아르마딜로 = 갑옷 구조', '뉴트리아 ↔ 남미 설치류 = 지역적 친연성'],
                ['갈라파고스', '남미 조상 → 섬별 고립 → 분화', '코끼리거북·바다이구아나 등 섬 생물'],
              ),
              table: { rowAxis: '비교 항목', columns: ['과거와 현재', '남미와 유럽', '대륙과 섬'], rows: [
                { label: '관찰', cells: ['같은 지역의 화석과 현생종 유사', '같은 대륙 종끼리 더 유사', '섬마다 차이 + 대륙 종과 유사'] },
                { label: '추론', cells: ['진화적 연결', '공통조상에서 유사성 계승', '대륙 조상의 이주와 고립'] },
              ] },
              diagram: diagram('남미 대륙에서 갈라파고스 섬으로 이어진 조상 계통', [
                { type: 'polygon', points: '18,30 71,20 93,43 68,68 53,91 38,74 40,52', stroke: blue, fill: 'none' },
                { type: 'circle', cx: 151, cy: 32, r: 9, fill: green },
                { type: 'circle', cx: 193, cy: 52, r: 10, fill: purple },
                { type: 'circle', cx: 151, cy: 76, r: 8, fill: yellow },
                stroke('M86 48 Q106 35 127 37 M121 32 L127 37 L120 40', blue, '3 3'),
                caption(55, 109, '남미 대륙', blue), caption(172, 109, '섬별 고립', green),
              ]),
              trap: true, trapTag: '⚠ 비슷한 서식지 = 가까운 혈연 X',
              nodeTalk: '②부터 찍어! 뉴트리아는 물가 동물 말고 **남미 설치류** 친척. ③ 섬은 **이주 → 고립 → 분화**. 끝!',
              bridgeToNext: '관찰 컷! 이제 작동 원리. 농부랑 맬서스 나온다!',
            },
            {
              id: '7-darwin-selection', title: '다윈의 관찰에서 자연선택까지', layout: 'flow-svg',
              conceptKeys: ['b05', 'b06', 'b07', 'b08', 'b10'],
              groups: groups(
                ['인위선택과 맬서스', '농부·사육자 = 유전형질을 보고 번식 상대 선택', '자손 과잉 + 한정된 자원 + 개체군 크기 제한 → 생존경쟁'],
                ['표 7.1 관찰 → 추론', '개체 간 변이 + 유전 가능성 → 환경에 따른 생존·번식 차이', '유리한 유전형질 → 자손 기여 ↑ → 다음 세대 빈도 ↑'],
                ['다윈의 설명', '물리적 과정 · 개체군 수준 · 변이 → 선택 → 계승', '특정 환경에서 유리한 형질 · 환경 차이의 누적 → 진화적 분기'],
              ),
              diagram: steps('기존 유전변이에서 세대별 개체군 변화까지', ['기존 유전변이', '번식 성공 차이', '형질 빈도 변화'], '개체에 선택 → 개체군에 진화'),
              trap: true, trapTag: '⚠ 필요에 의한 변이 X · 개체 자체의 진화 X',
              nodeTalk: '순서만 외워. **변이 → 유전 → 번식 차이 → 빈도 변화**. ②의 표가 그대로 시험이야!',
              bridgeToNext: '이 변화가 따로따로 쌓이면? 가지가 갈라진다. 다음!',
            },
            {
              id: '7-tree-of-life', title: '생명의 계통수와 공통조상', layout: 'hier-svg',
              conceptKeys: ['b09'], figureKeys: ['bio-7-07'],
              groups: groups(
                ['뿌리와 분기점', '뿌리 = 더 오래된 조상', '분기점 = 그 가지들의 공통조상'],
                ['가지', '변화를 수반한 계승 = 유전된 특성 + 계통별 변화', '갈라진 가지 = 분리된 계통'],
                ['끝점', '현재에 도달 = 현생 계통', '현재 전에 끊김 = 멸종 계통'],
              ),
              diagram: diagram('공통조상에서 갈라져 현재 또는 멸종으로 이어지는 가지', [
                stroke('M28 64 H73 V28 H166 M73 64 H112 V56 H166 M112 64 V92 H142', blue),
                { type: 'circle', cx: 73, cy: 64, r: 4, fill: purple },
                { type: 'circle', cx: 112, cy: 64, r: 4, fill: purple },
                { type: 'circle', cx: 142, cy: 92, r: 4, fill: red },
                caption(190, 32, '현생 A', green), caption(190, 61, '현생 B', green),
                caption(180, 96, '멸종', red), caption(76, 115, '시간 →', yellow),
              ]),
              trap: true, trapTag: '⚠ 말단끼리 조상·후손 관계로 판정 X',
              nodeTalk: '①부터! **분기점 = 공통조상**. 가지 끝에서 뒤로 가다 처음 만나는 점. 그거 하나면 친척 찾기 끝!',
              bridgeToNext: '가지는 봤고, 이제 유전학이 합류한다. 바로 가자!',
            },
          ],
        },
        {
          id: '7.1.3',
          title: '다윈 이후의 진화생물학',
          nodes: [
            {
              id: '7-synthesis', title: '멘델 유전학과 현대적 종합론', layout: 'flow-svg',
              conceptKeys: ['c01', 'c02', 'c03', 'c04'],
              groups: groups(
                ['두 연구의 합류', '1858 다윈·월리스 공동 발표 → 1859 종의 기원', '1866 멘델 발표 → 1900경 재발견 · 돌연변이 연구'],
                ['1930~1940년대 현대적 종합론', '다윈의 자연선택 + 멘델 유전학', '개체군 유전학 = 변이 빈도와 세대별 변화의 통계 모형', '분포·형태·발생·화석·분류 자료 통합'],
                ['변화의 규모', '소진화 = 개체군 대립유전자 빈도 변화 · 핀치 부리', '대진화 = 종 수준 이상 · 종분화·멸종', '종합론 = 개체군 내 변화의 축적과 대진화 연결'],
              ),
              diagram: steps('유전과 선택을 개체군 변화로 연결한 현대적 종합론', ['멘델 유전', '선택·변이', '개체군 변화'], '소진화 축적 → 종 수준의 변화'),
              trap: true, trapTag: '⚠ 소진화 vs 대진화 = 속도보다 변화의 수준',
              nodeTalk: '길게 보지 마. 키워드 딱 셋. **자연선택, 멘델, 개체군 유전학**. ③ 소진화냐 대진화냐는 **수준**으로 갈라!',
              bridgeToNext: '이론은 끝. 진짜 증거 보러 간다!',
            },
            {
              id: '7-evidence-observations', title: '적응·화석·분포의 진화 증거', layout: 'compare',
              conceptKeys: ['c05', 'c06', 'c07'], figureKeys: ['bio-7-08', 'bio-7-09'],
              groups: groups(
                ['관찰되는 적응', '생존·번식에 유리한 유전형질의 빈도 ↑', '모기 집단의 DDT 저항성 비율 상승 ≈ 1년 반 · 단기간 변화 가능'],
                ['화석기록', '시조새 = 깃털·날개 + 공룡형 골격', '공룡 → 조류 계통 연결의 증거'],
                ['역사생물지리학', '섬 종 ↔ 가까운 대륙 종의 닮음', '공통조상 · 이주 · 고립의 흔적'],
              ),
              table: { rowAxis: '비교 항목', columns: ['자연선택 관찰', '화석기록', '역사생물지리학'], rows: [
                { label: '자료', cells: ['전후 형질 비율', '옛 생물의 구조', '종의 지리적 분포'] },
                { label: '예', cells: ['저항성 비율 상승', '시조새', '갈라파고스와 남미'] },
              ] },
              diagram: diagram('관찰 시기별 저항성 비율의 개념 그래프', [
                stroke('M35 18 V93 H213', blue), stroke('M43 83 L93 70 L148 47 L202 25', green),
                caption(67, 16, '저항성 비율', green), caption(172, 111, '시간 →', yellow),
              ]),
              trap: true, trapTag: '⚠ 단기간 관찰 가능 · 노출로 개체의 유전형질 획득 X',
              nodeTalk: '①②③ 이름표만 붙여. **빈도 변화, 시조새, 섬과 가까운 대륙**. 증거 셋, 끝!',
              bridgeToNext: '화석 컷! 더 안쪽, 뼈랑 배아랑 분자로 들어간다!',
            },
            {
              id: '7-evidence-homology', title: '뼈·배아·분자에 남은 공통조상', layout: 'compare',
              conceptKeys: ['c08', 'c09', 'c10'], figureKeys: ['bio-7-10', 'bio-7-11', 'bio-7-12'],
              groups: groups(
                ['비교형태학', '상동형질 = 공통조상에서 계승한 구조', '돼지 앞다리 · 돌고래 앞지느러미 · 박쥐 날개 = 같은 기본 뼈 배열'],
                ['비교발생학', '초기 척추동물 배아의 인두 주머니·꼬리 · 공통 발생 양상'],
                ['비교분자생물학', '공통 유전암호 · 유전자·단백질 서열', '시토크롬 c 104자리 중 사람과의 차이: 침팬지 0 · 붉은털원숭이 1 · 개 13 · 닭 18 · 방울뱀 20 · 거북 31 · 효모 56'],
              ),
              table: { rowAxis: '비교 항목', columns: ['비교형태', '비교발생', '비교분자'], rows: [
                { label: '비교 단위', cells: ['뼈 배열', '초기 배아 구조', '같은 서열 위치'] },
                { label: '판별', cells: ['구조의 공통 기원', '공유한 발생 흔적', '비교 조건 동일 → 차이 적을수록 가까운 계통 단서'] },
              ] },
              diagram: diagram('포유류 앞다리의 기본 뼈 배열', [
                caption(40, 19, '돼지', blue), caption(120, 19, '돌고래', blue), caption(200, 19, '박쥐', blue),
                stroke('M40 28 L45 48 M120 28 L114 48 M200 28 L190 48', yellow),
                stroke('M45 48 L39 69 M45 48 L52 69 M114 48 L108 67 M114 48 L122 67 M190 48 L195 70 M190 48 L205 70', purple),
                stroke('M45 73 L38 89 M45 73 L48 91 M115 72 L104 83 M115 72 L119 86 M200 74 L179 86 M200 74 L208 93 M200 74 L227 85', green),
                caption(120, 114, '위팔뼈 1개 → 아래팔뼈 2개', yellow),
              ]),
              trap: true, trapTag: '⚠ 상동 판정 = 공통 기원 · 현재 기능은 달라도 O',
              nodeTalk: '①부터! 상동은 **공통조상에서 온 구조**. 기능 달라도 뼈 배열 같으면 상동. ③ 숫자는 **차이 적을수록 가깝다**!',
              bridgeToNext: '큰 그림 끝. 이제 집단 하나로 줌인!',
            },
          ],
        },
      ],
    },
    {
      id: '7.2',
      title: '소진화: 개체군 안에서의 유전적 변화',
      units: [
        {
          id: '7.2-intro', title: '소진화란',
          nodes: [
            {
              id: '7-microevolution', title: '소진화의 단위와 기준', layout: 'flow-svg',
              conceptKeys: ['d01'],
              groups: groups(
                ['개체군의 경계', '같은 종 · 지역 · 시기'],
                ['세대 간 비교', '같은 좌위 대립유전자 빈도: 이전 세대 ↔ 다음 세대', '빈도 변화 = 소진화'],
                ['교재 예', '플레밍의 페니실린 발견(1928) · 푸른곰팡이 산물', '기존 내성 차이 → 세균 집단 내 내성 비율 증가'],
              ),
              diagram: steps('개체군의 소진화 판정', ['이전 세대', '같은 좌위 비교', '다음 세대'], '대립유전자 빈도 변화 = 소진화'),
              trap: true, trapTag: '⚠ 개체 수 변화만으로 소진화 판정 X',
              nodeTalk: '②가 정답 자리야! 소진화는 **대립유전자 빈도**가 세대 사이에 변했나, 딱 그거. 개체 수에 속지 마!',
              bridgeToNext: '빈도가 변하려면 재료가 있어야지. 변이 보러 가자!',
            },
          ],
        },
        {
          id: '7.2.1', title: '자연 개체군들의 변이',
          nodes: [
            {
              id: '7-variation-form', title: '표현형 변이와 다형성', layout: 'compare',
              conceptKeys: ['e01', 'e02', 'e03'], figureKeys: ['bio-7-13', 'bio-7-14'],
              groups: groups(
                ['표현형 변이', '같은 개체군의 형태·기능·행동 차이', '세대 간 계승 가능성 = 유전적 바탕'],
                ['정량적 변이', '연속적인 측정값 · 키·몸길이', '종 모양 분포 예 · 폭 ↑ → 변이 ↑'],
                ['정성적 변이', '불연속 범주 · ABO 혈액형 · 달팽이 껍데기 색·줄무늬', '다형성 = 구별되는 형태 2개 이상 공존'],
              ),
              table: { rowAxis: '비교 항목', columns: ['정량적', '정성적'], rows: [
                { label: '자료', cells: ['연속 수치', '서로 구별되는 범주'] },
                { label: '시각화', cells: ['구간별 분포', '범주별 막대'] },
              ] },
              diagram: diagram('연속형 종 모양 분포와 불연속 범주 막대', [
                stroke('M10 27 V87 H109 M131 27 V87 H231', blue),
                stroke('M13 85 C33 85 39 42 59 42 C80 42 85 85 107 85', purple),
                { type: 'rect', x: 142, y: 55, width: 13, height: 31, fill: green },
                { type: 'rect', x: 164, y: 66, width: 13, height: 20, fill: green },
                { type: 'rect', x: 186, y: 47, width: 13, height: 39, fill: green },
                { type: 'rect', x: 208, y: 61, width: 13, height: 25, fill: green },
                caption(59, 111, '연속 측정값', purple), caption(180, 111, '불연속 범주', green),
              ]),
              trap: true, trapTag: '⚠ 관찰되는 표현형 차이 = 유전 O로 단정 X',
              nodeTalk: '②③만 갈라! 키는 **정량적(연속)**, 혈액형은 **정성적(불연속)**. 두 형태 이상 공존하면 **다형성**. 끝!',
              bridgeToNext: '종류는 컷. 그 차이가 어디서 왔는지 바로 가자!',
            },
            {
              id: '7-variation-source', title: '변이의 발생과 조사', layout: 'compare',
              conceptKeys: ['e04', 'e05', 'e06'],
              groups: groups(
                ['표현형 원인', '유전 + 환경 + 유전·환경 상호작용', '유전적으로 유사한 개체의 환경 비교 · 같은 환경 또는 교배 후 자손 비교'],
                ['유전변이 원천', '돌연변이 → 새 대립유전자 또는 염색체 변화', '교차·독립적 배열·무작위 수정 → 기존 조합 재배열'],
                ['조사 방법', '1960년대 단백질 다형성 → 유전자 변이 간접 추론', '1980년대 이후 분자 분석 → 유전변이 직접 비교'],
              ),
              table: { rowAxis: '비교 항목', columns: ['돌연변이', '재조합'], rows: [
                { label: '변화 대상', cells: ['DNA 서열 또는 염색체', '기존 대립유전자의 조합'] },
                { label: '새 대립유전자', cells: ['생성 가능', '기존 조합 변경'] },
              ] },
              diagram: diagram('새 대립유전자 생성과 기존 조합 재배열의 차이', [
                caption(55, 26, '돌연변이', blue), caption(182, 26, '재조합', purple),
                stroke('M117 14 V100', blue, '3 3'),
                caption(55, 62, 'A → a', blue, 15), caption(182, 62, 'AB + ab', purple, 15),
                caption(55, 91, '새 형태', green), caption(182, 91, '→ Ab + aB', green, 14),
              ]),
              trap: true, trapTag: '⚠ 교차로 기존 조합 변경 O · 새 대립유전자 생성은 돌연변이',
              nodeTalk: '②부터 봐! 새 대립유전자는 **돌연변이**, 있던 걸 섞으면 **재조합**. 카드가 새거냐, 손패가 새거냐. 끝!',
              bridgeToNext: '재료 끝. 이제 숫자로 센다. 계산 들어간다!',
            },
          ],
        },
        {
          id: '7.2.2', title: '개체군 유전학',
          nodes: [
            {
              id: '7-frequency', title: '유전자 풀과 두 가지 빈도', layout: 'compare',
              conceptKeys: ['f01', 'f02'],
              groups: groups(
                ['유전자 풀', '개체군의 모든 좌위의 대립유전자 총합', '2배체 한 좌위 = 개체당 사본 2개'],
                ['계산 분모', '유전자형 빈도 = 해당 개체 수 ÷ N', 'p = (2NAA + NAa) ÷ 2N · q = (2Naa + NAa) ÷ 2N · p + q = 1'],
                ['표 7.2 금어초', 'N = 1,000 · 좌위 사본 = 2,000개', 'Cᴿ = 1,400개 → p = 0.70 · Cᵂ = 600개 → q = 0.30'],
              ),
              table: { rowAxis: '비교 항목', columns: ['붉은 CᴿCᴿ', '분홍 CᴿCᵂ', '흰 CᵂCᵂ'], rows: [
                { label: '개체 수', cells: ['450', '500', '50'] },
                { label: '유전자형 빈도', cells: ['0.45', '0.50', '0.05'] },
                { label: 'Cᴿ 사본 수', cells: ['900', '500', '0'] },
                { label: 'Cᵂ 사본 수', cells: ['0', '500', '100'] },
              ] },
              diagram: steps('금어초 1,000개체의 대립유전자 사본 세기', ['개체 1,000', '사본 2,000', 'p .70 / q .30'], '이형접합체 → 각 대립유전자에 1개'),
              trap: true, trapTag: '⚠ 개체 분모 N · 사본 분모 2N',
              nodeTalk: '②의 분모만 봐! 유전자형은 **N**, 대립유전자는 **2N**. 이형접합체는 양쪽에 **한 장씩**!',
              bridgeToNext: 'p, q 나왔지? 이제 곱한다. 빠바박!',
            },
            {
              id: '7-hardy-weinberg-matrix', title: '하디–바인베르그 배우자 조합', layout: 'matrix',
              conceptKeys: ['f03'],
              groups: groups(
                ['독립 조합', '부모 양쪽의 배우자: A = p · a = q', '무작위 교배 → p² + 2pq + q² = (p + q)² = 1'],
                ['금어초 예상값', 'p 0.70 · q 0.30 → 0.49 : 0.42 : 0.09', '예상 자손의 p = 0.49 + 0.42 ÷ 2 = 0.70'],
                ['시험 역산', '평형 + 완전 우성 → 열성 표현형 = q² → q → p', '우성 표현형 = p² + 2pq · 예상 개체 수 = 빈도 × N'],
              ),
              matrix: { rowAxis: '부모 1 배우자', columnAxis: '부모 2 배우자', columns: ['A (p)', 'a (q)'], rows: [
                { label: 'A (p)', cells: ['AA · p²', 'Aa · pq'] },
                { label: 'a (q)', cells: ['aA · pq', 'aa · q²'] },
              ] },
              diagram: diagram('두 부모에게서 반대 대립유전자를 받는 이형접합 조합 두 가지', [
                stroke('M67 28 H176 V101 H67 Z M121 28 V101 M67 64 H176', blue),
                caption(94, 57, 'p²', blue, 15), caption(149, 57, 'pq', yellow, 15),
                caption(94, 89, 'pq', yellow, 15), caption(149, 89, 'q²', purple, 15),
                caption(120, 118, '두 칸 합 = 2pq', yellow),
              ]),
              trap: true, trapTag: '⚠ q ≠ q² · 이형접합체 2pq · 우성 표현형 ≠ p²',
              nodeTalk: '표 네 칸부터! 이형접합은 **두 칸**, 그래서 **2pq**. 역산은 ③, **q² → q → p**. 끝!',
              bridgeToNext: '이 값이 그대로 유지되려면 조건이 있어. 다섯 개, 바로!',
            },
            {
              id: '7-equilibrium', title: '유전적 평형 조건과 이탈 판정', layout: 'flow-svg',
              conceptKeys: ['f04', 'f05'],
              groups: groups(
                ['평형 조건 5가지', '돌연변이 X · 이주 X · 무한히 큰 집단', '유전자형별 생존·번식 차이 X · 무작위 교배 O'],
                ['관측값과 예상값', '관측 유전자형 비율 ↔ p² : 2pq : q²', '금어초 관측 0.45 : 0.50 : 0.05 ↔ 평형 예상 0.49 : 0.42 : 0.09'],
                ['판정', '관측 ≠ 예상 → 평형 이탈 · 가정 위반 후보 조사', '세대 간 p·q 변화 → 소진화', '비무작위 교배만으로 유전자형 빈도 변화 가능'],
              ),
              diagram: steps('평형 모형과 관측값의 대조', ['p·q 계산', '평형값 예측', '관측값 대조'], '평형 이탈과 세대 간 p·q 변화 구별'),
              trap: true, trapTag: '⚠ 한 세대의 유전자형 평형 이탈 ≠ 세대 간 p·q 변화의 증명',
              nodeTalk: '①에서 다섯 개 찍고 ③! 예상이랑 다르면 **평형 이탈**, 세대 간 **p·q**가 변해야 **소진화**. 섞지 마!',
              bridgeToNext: '다섯 조건 뒤집어. 그게 원인 목록이야!',
            },
          ],
        },
        {
          id: '7.2.3', title: '소진화를 일으키는 요소들',
          nodes: [
            {
              id: '7-mechanisms', title: '평형을 깨는 다섯 요소', layout: 'compare',
              conceptKeys: ['g01'],
              groups: groups(
                ['대립유전자의 생성·유입', '돌연변이 = 새 변이', '유전자 확산 = 다른 집단에서 변이 유입'],
                ['빈도를 바꾸는 두 방식', '유전적 부동 = 우연에 의한 표본 변화', '자연선택 = 유전형질에 따른 번식 기여 차이'],
                ['짝의 조합 변경', '선택적 교배 = 선호 교배 → 유전자형 빈도 변화', '교배 편향만으로 대립유전자 빈도 변화 필수 X'],
              ),
              table: { rowAxis: '비교 항목', columns: ['돌연변이', '유전자 확산', '유전적 부동', '자연선택', '선택적 교배'], rows: [
                { label: '표 7.3 단서', cells: ['DNA 변화', '이동 + 번식', '우연', '생존·번식 차이', '짝 선택'] },
                { label: '변이 효과', cells: ['새 변이 생성', '유입·집단 차이 감소 경향', '작은 집단의 변이 감소 경향', '대체 또는 보존', '유전자형 조합 변화'] },
              ] },
              diagram: diagram('평형 이탈을 일으키는 다섯 요인', [
                stroke('M120 96 V75 M27 38 V49 H213 V38 M74 38 V49 M120 38 V49 M166 38 V49 M120 49 V65', blue),
                caption(27, 28, '돌연변이', blue, 10), caption(74, 28, '확산', green, 10),
                caption(120, 28, '부동', purple, 10), caption(166, 28, '선택', yellow, 10),
                caption(213, 28, '교배', red, 10), caption(120, 84, '평형 조건 이탈', blue),
                caption(120, 113, '기작 판정 = 사건의 단서', yellow),
              ]),
              trap: true, trapTag: '⚠ 빈도 변화 하나만으로 원인 확정 X',
              nodeTalk: '첫 사건만 찾아! 이동은 **확산**, 우연은 **부동**, 번식 차이는 **선택**. 사건이 답이다!',
              bridgeToNext: '하나씩 깬다. 새 대립유전자부터!',
            },
            {
              id: '7-origin-and-flow', title: '돌연변이와 유전자 확산', layout: 'compare',
              conceptKeys: ['g02', 'g03'],
              groups: groups(
                ['돌연변이', '유전되는 DNA 변화 = 새 대립유전자의 주요 원천', '드문 발생 · 단기 빈도 효과 대체로 작음'],
                ['효과의 분류', '유해 · 중립 · 유익', '유익 여부 = 환경·적응도에 따라 판단'],
                ['유전자 확산', '개체·배우자 이동 + 번식 → 사본 이동', '집단 안 새 변이 유입 · 집단 간 유전적 차이 감소 경향'],
              ),
              table: { rowAxis: '비교 항목', columns: ['돌연변이', '유전자 확산'], rows: [
                { label: '기원', cells: ['DNA 변화로 새 대립유전자', '다른 집단의 기존 대립유전자'] },
                { label: '조건 위반', cells: ['돌연변이 없음', '이주 없음'] },
              ] },
              diagram: diagram('대립유전자 생성과 다른 집단으로의 이동', [
                { type: 'ellipse', cx: 55, cy: 57, rx: 42, ry: 28, stroke: purple, fill: 'none' },
                { type: 'ellipse', cx: 185, cy: 57, rx: 42, ry: 28, stroke: green, fill: 'none' },
                caption(55, 62, 'A → a', purple), caption(185, 62, 'a 유입', green),
                stroke('M100 57 H139 M133 52 L139 57 L133 62', yellow),
                caption(55, 111, '생성', purple), caption(184, 111, '이동 + 번식', green),
              ]),
              trap: true, trapTag: '⚠ 다른 집단에 이미 있던 대립유전자 유입 = 유전자 확산',
              nodeTalk: '①과 ③을 갈라! 자리에서 **새로 생김** = 돌연변이, 밖에서 **들어옴** = 유전자 확산. 꽃가루도 확산!',
              bridgeToNext: '안 들어와도 확 바뀐다? 우연이 있거든. 다음!',
            },
            {
              id: '7-drift', title: '유전적 부동: 병목과 창시자 효과', layout: 'compare',
              conceptKeys: ['g04', 'g05', 'g06', 'g07'],
              groups: groups(
                ['유전적 부동', '우연한 표본 추출 → 대립유전자 빈도 변화', '작은 개체군에서 효과 ↑ · 대립유전자 소실 가능'],
                ['병목', '재해·질병 등 → 기존 집단 급감 → 생존 표본만 번식', '개체 수 회복 ≠ 유전적 다양성 회복 · 치타와 보존'],
                ['창시자 효과', '소수 이주·정착 → 새 집단 시작', '원집단의 작은 표본 → 희귀형의 증가 또는 소실 가능'],
              ),
              table: { rowAxis: '비교 항목', columns: ['병목', '창시자 효과'], rows: [
                { label: '사건', cells: ['기존 집단 급감', '소수가 새 집단 개설'] },
                { label: '표본', cells: ['재해 등의 생존자', '초기 정착자'] },
                { label: '공통', cells: ['우연 · 변이 손실 가능', '우연 · 변이 손실 가능'] },
              ] },
              diagram: diagram('병목은 기존 집단의 급감, 창시자 효과는 소수의 이주와 새 집단', [
                caption(40, 26, '원집단', blue), caption(120, 26, '급감', red), caption(200, 26, '수 회복', blue),
                stroke('M68 23 H91 M146 23 H171 M60 68 Q100 80 174 80 M166 76 L174 80 L166 84', yellow),
                { type: 'circle', cx: 119, cy: 49, r: 5, fill: red }, { type: 'circle', cx: 43, cy: 68, r: 14, fill: blue },
                { type: 'circle', cx: 194, cy: 80, r: 8, fill: purple },
                caption(44, 108, '원집단', blue), caption(195, 108, '새 정착지', purple),
              ]),
              trap: true, trapTag: '⚠ 개체 수 회복 ≠ 사라진 대립유전자 복원',
              nodeTalk: '②③ 시작점만 봐! **남은 소수**면 병목, **떠난 소수**면 창시자. 둘 다 **우연**이야!',
              bridgeToNext: '우연은 컷! 이제 자손 수 차이, 선택이다!',
            },
            {
              id: '7-selection-patterns', title: '적응도와 자연선택의 세 양식', layout: 'compare',
              conceptKeys: ['g08', 'g09'], figureKeys: ['bio-7-15'],
              groups: groups(
                ['선택의 단위', '개체 표현형에 작용 → 자손에 전해진 대립유전자 빈도 변화', '상대적 적응도 = 다른 개체 대비 생존 자손 기여'],
                ['한쪽 극단·중간', '방향성 = 한쪽 극단 유리 → 평균 이동', '안정화 = 중간형 유리 → 분산 감소 · 신생아 출생체중'],
                ['양쪽 극단', '분단성 = 양쪽 극단 유리 → 중간형 감소 · 다형성 촉진'],
              ),
              table: { rowAxis: '비교 항목', columns: ['방향성', '안정화', '분단성'], rows: [
                { label: '적응도 최대', cells: ['한쪽 극단', '중간', '양쪽 극단'] },
                { label: '분포 변화', cells: ['평균 이동', '분포 폭 감소', '두 봉우리 가능'] },
              ] },
              diagram: diagram('세 선택 양식에서 선택 전 점선과 선택 후 실선의 분포', [
                stroke('M8 80 H74 M87 80 H153 M166 80 H232', blue),
                stroke('M8 78 Q41 24 74 78 M87 78 Q120 24 153 78 M166 78 Q199 24 232 78', blue, '3 4'),
                stroke('M8 78 C30 78 41 34 54 34 Q64 35 74 75', green),
                stroke('M87 78 C109 78 111 28 120 28 C130 28 131 78 153 78', yellow),
                stroke('M166 78 Q174 31 182 44 Q194 87 201 74 Q218 17 232 78', purple),
                caption(41, 109, '방향성', green), caption(120, 109, '안정화', yellow), caption(199, 109, '분단성', purple),
              ]),
              trap: true, trapTag: '⚠ 적응도 = 상대적 자손 기여 · 생존만으로 판단 X',
              nodeTalk: '그래프 봉우리부터! 한쪽이면 **방향성**, 가운데면 **안정화**, 양끝이면 **분단성**. 끝!',
              bridgeToNext: '자손 수? 짝이 있어야 나오지. 짝 고르기 간다!',
            },
            {
              id: '7-mating', title: '성선택과 선택적 교배', layout: 'compare',
              conceptKeys: ['g10', 'g11'],
              groups: groups(
                ['성선택', '짝 획득 성공 차이 → 번식 기여 차이', '공작 꼬리 · 성적 이형성의 흔한 원인'],
                ['선택적 교배', '특정 표현형·유전자형 선호 → 교배 조합과 유전자형 빈도 변경'],
                ['근친교배', '유전적으로 가까운 개체의 교배 · 식물 자가수정', '동형접합 ↑ · 이형접합 ↓ · 열성 표현형 노출 ↑'],
              ),
              table: { rowAxis: '비교 항목', columns: ['성선택', '선택적 교배', '근친교배'], rows: [
                { label: '판별 단서', cells: ['짝 획득에 따른 자손 수 차이', '무작위가 아닌 짝 조합', '유전적으로 가까운 상대'] },
                { label: '대표 결과', cells: ['성적 이형성', '유전자형 비율 변화', '동형접합 증가'] },
              ] },
              diagram: steps('근친교배에서 동형접합 비율이 높아지는 흐름', ['가까운 혈연', '비무작위 교배', '동형접합 ↑'], '이형접합 ↓ · 열성 표현형 노출 ↑'),
              trap: true, trapTag: '⚠ 비무작위 교배만으로 p·q 변화가 필수인 것은 X',
              nodeTalk: '①부터! **짝을 얻어 번식 차이**면 성선택. ③ 친척끼리면 **동형접합 ↑**. p·q까지 변했다고 쓰면 낚인다!',
              bridgeToNext: '열성이 드러났네? 그럼 왜 안 사라지는지 보자!',
            },
          ],
        },
        {
          id: '7.2.4', title: '유전자형과 표현형 변이의 유지', omittedInClass: true,
          nodes: [
            {
              id: '7-maintained-variation', title: '가려진 열성·이형접합자 이점·중립변이', layout: 'matrix',
              conceptKeys: ['h01', 'h02', 'h03', 'h04'], figureKeys: ['bio-7-16'],
              groups: groups(
                ['2배체성', '이형접합 상태의 열성 대립유전자 표현 ↓ → 선택에서 보호 가능'],
                ['평형다형성', '여러 표현형의 안정적 공존', '이형접합자의 높은 상대적 적응도 또는 환경별 선택 차이', '말라리아 흔한 곳의 Hbᴬ/Hbˢ 이점 → 두 대립유전자 유지'],
                ['선택적 중립성', '기능·적응도 차이 없는 변이', '선택의 선호 X · 유전적 부동으로 빈도 변동 가능'],
              ),
              matrix: { rowAxis: '유전자형', columnAxis: '환경', columns: ['말라리아 드묾', '말라리아 흔함'], rows: [
                { label: 'Hbᴬ/Hbᴬ', cells: ['낫모양적혈구병 X', '말라리아에 상대적으로 취약'] },
                { label: 'Hbᴬ/Hbˢ', cells: ['보인자', '말라리아 방어 이점 · 상대적 적응도 ↑'] },
                { label: 'Hbˢ/Hbˢ', cells: ['낫모양적혈구병', '낫모양적혈구병 부담 지속'] },
              ] },
              diagram: diagram('말라리아가 흔한 환경에서 이형접합자의 상대적 적응도', [
                stroke('M18 91 H224', blue),
                { type: 'rect', x: 38, y: 56, width: 34, height: 34, fill: blue },
                { type: 'rect', x: 103, y: 31, width: 34, height: 59, fill: green },
                { type: 'rect', x: 168, y: 71, width: 34, height: 19, fill: red },
                caption(55, 109, 'Hbᴬ/Hbᴬ', blue), caption(120, 109, 'Hbᴬ/Hbˢ', green), caption(185, 109, 'Hbˢ/Hbˢ', red),
                caption(120, 19, '말라리아가 흔한 환경', yellow),
              ]),
              trap: true, trapTag: '⚠ 이형접합자 이점은 환경 의존 · 중립변이도 부동으로 변화',
              nodeTalk: '수업에선 생략! 급하면 이것만. **이형접합자 이점, 열성은 숨는다, 중립은 부동**. 딱 셋!',
              bridgeToNext: '오케이, 컷! 집단 하나 끝. 다음은 둘로 갈라진다!',
            },
          ],
        },
      ],
    },
  ],
  chapterOutro: '오케이, 컷! 7장은 **세대 사이 대립유전자 빈도**만 물고 늘어지면 돼. 다음 장으로 바로 넘어가자!',
}, quizLinks7);
