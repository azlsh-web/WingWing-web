import { quizLinks8 } from './quizRefs78';
import { caption, defineChapter, diagram, focusColors, groups, steps, stroke } from './chapter78';

const { blue, purple, yellow, green, red } = focusColors;

export const ch8 = defineChapter({
  chapter: 8,
  title: '종분화와 대진화',
  chapterIntro: '7장에서 한 개체군의 유전적 구성을 살폈다면, 이번에는 두 개체군이 유전자를 주고받지 않게 되어 서로 다른 종으로 갈라지는 과정을 봐요. 그런 갈라짐과 멸종이 오랜 시간 쌓인 결과를 화석으로 읽고, 생물의 관계를 계통수에 정리해요.',
  sections: [
    {
      id: '8.1', title: '종분화',
      units: [
        {
          id: '8.1.1', title: '종이란 무엇인가?',
          nodes: [
            {
              id: '8-species-concepts', title: '종을 구분하는 세 기준', layout: 'compare',
              conceptKeys: ['a01', 'a02', 'a03', 'a04'], figureKeys: ['bio-8-01'],
              groups: groups(
                ['형태학적', '관찰·측정 가능한 형태 → 화석 동정·야외 도감', '극락조 외형 비교 · 종내 변이와 근연종의 닮음 주의'],
                ['생물학적 · 마이어', '자연 상태 교배 + 생식력 있는 자손 + 다른 집단과 격리', '종 안의 유전자 확산 = 하나의 큰 유전자 풀'],
                ['계통발생적', '형태 + 서열 → 계통수의 가장 작은 독립 계통', '공유하는 진화 역사'],
              ),
              table: { rowAxis: '비교 항목', columns: ['형태학적', '생물학적', '계통발생적'], rows: [
                { label: '판정 기준', cells: ['형태 형질', '자연 교배와 자손 생식력', '최소 진화 계통'] },
                { label: '주의', cells: ['외형만으로 종분화 과정 추론 X', '무성생식·멸종 집단 적용 곤란', '계통 분석에 필요한 자료'] },
              ] },
              diagram: diagram('형태, 자연 교배, 분기 기록이라는 세 기준', [
                { type: 'ellipse', cx: 39, cy: 48, rx: 20, ry: 15, fill: 'none', stroke: blue },
                { type: 'circle', cx: 119, cy: 49, r: 14, fill: 'none', stroke: green },
                { type: 'circle', cx: 131, cy: 49, r: 14, fill: 'none', stroke: green },
                stroke('M176 49 H192 V28 H221 M192 49 V67 H221', purple),
                caption(39, 93, '형태', blue), caption(124, 93, '자연 교배', green), caption(201, 93, '계통 분기', purple),
              ]),
              trap: true, trapTag: '⚠ 잡종 출생만으로 같은 종 판정 X · 자손의 생식력 확인',
              nodeTalk: '종을 나누는 데에는 겉모습, 자연에서의 교배, 계통수라는 세 종류의 자료를 쓸 수 있어요. 생물학적 종 개념을 묻는 문제라면 새끼가 태어났는지에 더해 그 새끼도 번식할 수 있는지 확인하세요.',
              bridgeToNext: '교배가 가능한 채로 지역별로 모습만 달라지는 경우부터 새 종으로 갈라지는 경우까지 이어서 봐요.',
            },
            {
              id: '8-subspecies', title: '지역 변이, 아종, 종분화', layout: 'flow-svg',
              conceptKeys: ['a05', 'a06'], figureKeys: ['bio-8-02'],
              groups: groups(
                ['지역별 분화', '거리·환경 차이 → 유전자 확산 감소 + 지역 선택', '유전자 풀·표현형 차이'],
                ['아종', '같은 종의 구별 가능한 지역 개체군 · 북미 쥐뱀 5아종', '분포가 겹치는 곳 → 교배와 중간 형태 O'],
                ['종분화', '한 조상 계통 → 둘 이상 독립 종', '생식적 격리의 진화 → 유전자 풀 분리'],
              ),
              diagram: steps('지역 차이에서 아종과 종분화 판단으로', ['지역별 변이', '교배 확인', '격리 여부'], '교배·유전자 교류 지속 → 아종 가능'),
              trap: true, trapTag: '⚠ 뚜렷한 지역형 ≠ 생식적으로 격리된 종',
              nodeTalk: '쥐뱀의 몸 무늬가 지도 구역마다 달라도 경계에서 만나 중간 모습의 자손을 낳을 수 있어요. 새 종으로 갈라졌는지 보려면 차이가 눈에 띄는지보다 유전자 풀이 계속 이어지는지를 봐야 해요.',
              bridgeToNext: '그 연결을 끊는 장치를 수정란이 생기기 전과 후로 나눠 볼게요.',
            },
          ],
        },
        {
          id: '8.1.2', title: '생식적 격리의 유지',
          nodes: [
            {
              id: '8-isolation-overview', title: '접합 전·후 격리의 경계', layout: 'flow-svg',
              conceptKeys: ['b01'],
              groups: groups(
                ['생식적 격리기구(RIM)', '두 종의 유전자 풀 혼합 억제', '접합 전·후 기작 동시 작용 가능'],
                ['표 8.1 접합 전', '서식지·시기·신호·구조·배우자 불화합', '접합자 형성 X'],
                ['표 8.1 접합 후', '접합자 형성 O → 잡종 생존·번식·후대 적응도 저하', '생존불능·불임·붕괴'],
              ),
              diagram: steps('격리기구 판정의 기준점은 수정란 형성', ['만남·교배', '수정란 형성', '잡종과 후대'], '수정란 이전 = 접합 전 · 이후 = 접합 후'),
              trap: true, trapTag: '⚠ 교배 시도 O ≠ 수정란 O · 전후 격리 동시 작용 O',
              nodeTalk: '시간표 한가운데에 수정란을 놓고 사례에서 처음 막힌 곳을 찾으세요. 교배를 시도했어도 수정에 실패했다면 여전히 접합 전이에요.',
              bridgeToNext: '수정란이 생기기 전에는 만남부터 배우자의 결합까지 다섯 곳에서 막힐 수 있어요.',
            },
            {
              id: '8-prezygotic', title: '접합 전 격리의 다섯 관문', layout: 'hier-svg',
              conceptKeys: ['b02', 'b03', 'b04', 'b05', 'b06'], figureKeys: ['bio-8-03', 'bio-8-04'],
              groups: groups(
                ['만남', '생태적 = 같은 지역의 다른 서식지 · 목초지 사자 / 숲 호랑이', '시간적 = 교배 시기 차이 · 초파리 오전/오후 · 소나무 2월/4월'],
                ['짝 인식과 구조', '행동적 = 구애 신호 차이 · 반딧불이 섬광', '기계적 = 생식기관·꽃 구조 불일치 · 물꽈리아재비와 뒤영벌/벌새'],
                ['수정', '배우자 격리 = 배우자 만남 O · 수정 X', '체외: 표면 인식 불일치 · 체내: 정자 생존이나 기능 저하'],
              ),
              diagram: diagram('접합 전 격리 다섯 기작의 분류', [
                caption(120, 22, '접합 전 격리', blue),
                stroke('M120 28 V47 M28 56 V47 H212 V56 M74 47 V56 M120 47 V56 M166 47 V56', blue),
                caption(28, 75, '생태', green), caption(74, 75, '시간', green),
                caption(120, 75, '행동', purple), caption(166, 75, '기계', purple), caption(212, 75, '배우자', yellow),
                caption(120, 108, '공통 결과 = 접합자 형성 X', red),
              ]),
              trap: true, trapTag: '⚠ 신호 불일치 = 행동 · 구조 불일치 = 기계 · 수정 실패 = 배우자',
              nodeTalk: '한 지역에 사는지는 첫 단서일 뿐이에요. 만날 곳과 시간이 맞아도 반딧불이의 신호가 다르거나 꽃 구조가 맞지 않거나 배우자가 결합하지 못하면 수정란이 생기지 않아요.',
              bridgeToNext: '수정란이 만들어졌다면 다음 질문은 그 잡종이 언제까지 살아남고 번식하느냐예요.',
            },
            {
              id: '8-postzygotic', title: '접합 후 격리의 세 실패 지점', layout: 'compare',
              conceptKeys: ['b07', 'b08', 'b09'],
              groups: groups(
                ['잡종 생존불능', '접합자 O · 배 발생 또는 어린 시기 생존력 ↓', '양 × 염소 배아 · 발생 조절 불일치'],
                ['잡종 불임', 'F₁ 생존 O · 정상 배우자 형성 곤란', '암말 n=32 + 수탕나귀 n=31 → 노새 2n=63 · 감수분열 짝짓기 문제', '제브로이드'],
                ['잡종 붕괴', 'F₁ 생존과 번식 O → F₂ 또는 역교배 후대의 생존·번식력 ↓', '종간 초파리 잡종의 후대'],
              ),
              table: { rowAxis: '비교 항목', columns: ['생존불능', '불임', '붕괴'], rows: [
                { label: '접합자', cells: ['O', 'O', 'O'] },
                { label: 'F₁ 생존', cells: ['저하', 'O', 'O'] },
                { label: 'F₁ 번식', cells: ['도달 곤란', '곤란', 'O'] },
                { label: '후대 적응도', cells: ['해당 없음', '도달 곤란', '저하'] },
              ] },
              diagram: diagram('생존불능, 불임, 붕괴가 처음 드러나는 지점', [
                stroke('M24 51 H218 M212 47 L218 51 L212 55', blue),
                { type: 'circle', cx: 71, cy: 51, r: 5, fill: red },
                { type: 'circle', cx: 133, cy: 51, r: 5, fill: purple },
                { type: 'circle', cx: 195, cy: 51, r: 5, fill: yellow },
                caption(30, 35, '수정', blue), caption(71, 77, 'F₁ 생존', red),
                caption(133, 77, 'F₁ 번식', purple), caption(195, 77, 'F₂ 이후', yellow),
                caption(71, 103, '생존불능', red), caption(133, 103, '불임', purple), caption(195, 103, '붕괴', yellow),
              ]),
              trap: true, trapTag: '⚠ F₁ 번식 실패 = 불임 · F₁ 번식 성공 뒤 후대 저하 = 붕괴',
              nodeTalk: '수정 이후에는 자라는 단계, 자손을 남기는 단계, 그 자손이 잘 자라는 단계를 차례로 봐요. 노새처럼 첫 잡종이 자라도 번식하지 못하는 경우와 첫 잡종의 자손에서 문제가 생기는 경우를 구분하세요.',
              bridgeToNext: '어디서 교류가 막히는지 봤으니, 이제 그 격리가 처음 생긴 장소와 계기를 따져 볼게요.',
            },
          ],
        },
        {
          id: '8.1.3', title: '종분화의 지리학',
          nodes: [
            {
              id: '8-geography', title: '이소적 종분화와 동소적 종분화', layout: 'compare',
              conceptKeys: ['c01', 'c02', 'c03', 'c04'], figureKeys: ['bio-8-05', 'bio-8-06', 'bio-8-07'],
              groups: groups(
                ['이소적 종분화', '장벽·분포지 분리 → 유전자 확산 차단 → 독립적인 돌연변이·선택·부동 → 생식적 격리', '이차 접촉에도 교배·유전자 교류 제한'],
                ['파나마 지협', '지협 형성 → 바다 분리 → 태평양 코르테즈 무지개 놀래기 / 대서양 파란머리 놀래기', '동물에서 흔한 지리적 분리 유형'],
                ['동소적 종분화', '장벽 X · 같은 공간 내부의 교배 감소', '사과파리의 산사나무 ↔ 사과 숙주 · 교배 장소·열매 성숙 시기 분리'],
              ),
              table: { rowAxis: '비교 항목', columns: ['이소적', '동소적'], rows: [
                { label: '지리 장벽', cells: ['O', 'X'] },
                { label: '처음 교류가 감소한 이유', cells: ['물리적 분리', '숙주·짝 선호 또는 배수성 등'] },
                { label: '사례', cells: ['파나마 지협의 놀래기', '사과파리 숙주 집단의 분화'] },
              ] },
              diagram: diagram('물리적 장벽으로 나뉜 집단과 같은 공간의 숙주 집단', [
                { type: 'ellipse', cx: 59, cy: 58, rx: 51, ry: 27, stroke: blue, fill: 'none' },
                { type: 'ellipse', cx: 181, cy: 58, rx: 51, ry: 27, stroke: blue, fill: 'none' },
                stroke('M59 33 V83', red),
                { type: 'circle', cx: 34, cy: 58, r: 7, fill: green }, { type: 'circle', cx: 84, cy: 58, r: 7, fill: purple },
                { type: 'circle', cx: 161, cy: 50, r: 7, fill: green }, { type: 'circle', cx: 198, cy: 66, r: 7, fill: purple },
                caption(59, 108, '장벽 O', red), caption(181, 108, '장벽 X', green),
              ]),
              trap: true, trapTag: '⚠ 지리적 분리만으로 새 종 성립 X · 자연 재접촉에서 교류 확인',
              nodeTalk: '지협은 물고기 길을 가르지만, 사과파리는 두 나무 사이를 날아갈 수 있어요. 같은 공간에서 숙주 선택 때문에 서로 다른 곳과 시기에 짝을 만나면, 장벽 없이도 교배 기회가 줄어요.',
              bridgeToNext: '같은 장소에서 교배가 줄어드는 다른 예로, 염색체 벌 수가 다른 식물을 봐요.',
            },
            {
              id: '8-polyploidy', title: '배수성에 의한 동소적 격리', layout: 'matrix',
              conceptKeys: ['c05'],
              groups: groups(
                ['배수성', '염색체 기본 세트 = 한 벌 · 배수체 = 세 벌 이상', '한 벌 7개 예: 2배체 14개 · 4배체 28개'],
                ['4배체 형성', '비감수 배우자 2벌 + 2벌 → 수정란 4벌', '4배체의 일반적인 배우자 = 2벌'],
                ['유전자 교류 감소', '4배체 × 2배체 → 2벌 + 1벌 = 3배체', '3벌의 불균등 분리 → 정상 배우자 형성 곤란'],
              ),
              matrix: { rowAxis: '부모 1 배우자의 벌 수', columnAxis: '부모 2 배우자의 벌 수', columns: ['1벌', '2벌'], rows: [
                { label: '1벌', cells: ['2배체', '3배체 · 생식력 저하 가능'] },
                { label: '2벌', cells: ['3배체 · 생식력 저하 가능', '4배체'] },
              ] },
              diagram: diagram('4배체와 2배체의 일반적인 배우자가 만드는 3배체', [
                caption(40, 28, '4배체', blue), caption(112, 28, '2배체', purple),
                stroke('M40 35 V47 M112 35 V47', blue),
                caption(40, 65, '배우자 2벌', blue), caption(76, 65, '+', yellow),
                caption(112, 65, '배우자 1벌', purple), caption(151, 65, '→', yellow),
                caption(194, 65, '접합자 3벌', green),
                caption(120, 100, '홀수 벌 수 → 정상 감수분열 곤란', red),
              ]),
              trap: true, trapTag: '⚠ 부모 벌 수 그대로 합산 X · 배우자의 벌 수부터 계산',
              nodeTalk: '염색체를 낱장 대신 한 벌씩 묶어 세어 보세요. 두 벌을 주는 배우자와 한 벌을 주는 배우자가 만나면 자손은 세 벌이고, 이를 감수분열에서 고르게 나누기 어려워요.',
              bridgeToNext: '개체군이 갈라지는 현재의 기작을 봤으니, 오래전에 갈라진 계통은 어떤 증거로 읽는지 살펴봐요.',
            },
          ],
        },
      ],
    },
    {
      id: '8.2', title: '고생물학과 대진화',
      units: [
        {
          id: '8.2.1', title: '화석기록과 고생물학',
          nodes: [
            {
              id: '8-fossils', title: '화석의 보존과 직접·간접 정보', layout: 'compare',
              conceptKeys: ['d01', 'd04'], figureKeys: ['bio-8-08'],
              groups: groups(
                ['보존 조건', '주로 퇴적층·퇴적암 · 뼈·이빨·껍데기 우세', '저산소 · 호박 · 빙하·영구동토'],
                ['보존 유형', '광물 치환(규화목) · 주형·압착 · 호박 속 곤충 · 얼어붙은 매머드'],
                ['읽을 수 있는 자료', '직접: 구조·형태·흔적과 발견 위치', '간접: 발자국 → 무리 이동 · 복잡한 코뼈 → 후각 · 화분 → 식생·기후', '보존 편향 → 기록의 빈틈'],
              ),
              table: { rowAxis: '비교 항목', columns: ['직접 관찰', '간접 추론'], rows: [
                { label: '발자국 화석', cells: ['발자국 크기·배열', '이동 방식·무리 행동'] },
                { label: '두개골 화석', cells: ['코뼈의 구조', '후각 발달 정도'] },
              ] },
              diagram: diagram('지층과 화석 보존의 편향', [
                { type: 'rect', x: 14, y: 21, width: 96, height: 74, fill: 'none', stroke: blue },
                stroke('M14 44 H110 M14 70 H110', blue),
                { type: 'ellipse', cx: 64, cy: 57, rx: 14, ry: 6, fill: yellow },
                { type: 'ellipse', cx: 83, cy: 81, rx: 11, ry: 5, fill: purple },
                caption(174, 42, '단단한 구조', yellow), caption(174, 66, '흔적·압착', purple),
                caption(174, 91, '분해 조건 차이', green),
              ]),
              trap: true, trapTag: '⚠ 화석의 직접 증거 = 구조·흔적 · 행동이나 생태는 간접 해석',
              nodeTalk: '화석에서 직접 보는 것은 남은 몸의 일부나 흔적이에요. 발자국을 보고 무리 행동을 추론할 수 있지만, 무엇이 남기 쉬웠는지도 함께 생각해야 해요.',
              bridgeToNext: '이 기록이 어느 시기의 것인지 알려면 먼저 지층의 순서를 읽어요.',
            },
            {
              id: '8-geological-time', title: '상대 연대와 지질 연대표', layout: 'hier-svg',
              conceptKeys: ['d02'],
              groups: groups(
                ['상대 연대', '교란·역전 없는 지층: 아래가 오래됨', '지층 순서 + 특징적 화석 → 서로 다른 지역의 층 비교'],
                ['표 8.2 선캄브리아~고생대', '지구 형성 → 초기 생명·원핵생물 → 산소 축적 → 진핵세포', '캄브리아: 동물문 방산 · 오르도비스/실루리아: 초기 육상식물', '데본: 초기 양서류·곤충 · 석탄: 수림과 초기 파충류 · 페름기 말: 최대 대멸종'],
                ['표 8.2 중생대~신생대', '트라이아스: 공룡·포유류 기원과 판게아 분열 시작 · 쥐라: 공룡 번성·초기 조류', '백악: 속씨식물·곤충 분화 · 말기 충돌과 대멸종', '교재 제3기: 포유류·영장류 분화 · 제4기: 빙하기와 인류'],
              ),
              diagram: diagram('교란 없는 지층의 상대 연대와 큰 시대 순서', [
                { type: 'rect', x: 16, y: 14, width: 65, height: 22, fill: 'none', stroke: green },
                { type: 'rect', x: 16, y: 36, width: 65, height: 22, fill: 'none', stroke: purple },
                { type: 'rect', x: 16, y: 58, width: 65, height: 22, fill: 'none', stroke: yellow },
                { type: 'rect', x: 16, y: 80, width: 65, height: 22, fill: 'none', stroke: blue },
                caption(49, 29, '신생대', green), caption(49, 51, '중생대', purple),
                caption(49, 73, '고생대', yellow), caption(49, 95, '선캄브리아', blue, 10),
                caption(156, 29, '포유류 분화', green), caption(156, 51, '공룡·조류', purple),
                caption(156, 73, '캄브리아기 대폭발', yellow), caption(156, 95, '산소 축적', blue),
                caption(119, 118, '아래 = 오래된 층', yellow),
              ]),
              trap: true, trapTag: '⚠ 지층 순서 = 상대 연대 · 역전 여부 확인 · 연수 계산 X',
              nodeTalk: '층이 뒤집히지 않은 퇴적층은 아래에서 위로 쌓인 기록이에요. 사건 순서를 물으면 산소 축적, 캄브리아기 동물 다양화, 육상 식물 출현을 먼저 배열해 봐요.',
              bridgeToNext: '어느 쪽이 먼저인지 알아냈다면, 몇 년 전인지는 방사성 붕괴로 계산할 수 있어요.',
            },
            {
              id: '8-half-life', title: '방사성 연대측정과 반감기', layout: 'flow-svg',
              conceptKeys: ['d03'], figureKeys: ['bio-8-09'],
              groups: groups(
                ['절대 연대의 자료', '모동위원소·붕괴 산물의 비 + 반감기', '시료 연대에 맞는 핵종 · U-235 약 7억 년 · K-40 약 12.5억 년'],
                ['탄소-14', '생존 중 ¹⁴C/¹²C 유지 · 사후 ¹⁴C 비율 감소', '반감기 5,730년 · 교재의 대략적 범위 7만 년 이내'],
                ['잔존율 → 연대', '1 → ½ → ¼ → ⅛ = 반감기 3회', '3 × 5,730 = 17,190년 ≈ 1.7만 년', '문제에서 준 반감기와 단위 사용'],
              ),
              diagram: diagram('반감기 세 번 동안 남은 방사성 동위원소 비율', [
                stroke('M32 22 V93 H219', blue),
                stroke('M41 25 C72 48 93 63 110 69 S161 84 198 88', green),
                { type: 'circle', cx: 41, cy: 25, r: 3, fill: yellow }, { type: 'circle', cx: 93, cy: 62, r: 3, fill: yellow },
                { type: 'circle', cx: 145, cy: 80, r: 3, fill: yellow }, { type: 'circle', cx: 197, cy: 88, r: 3, fill: yellow },
                caption(41, 18, '1', yellow), caption(93, 54, '½', yellow), caption(145, 71, '¼', yellow), caption(197, 78, '⅛', yellow),
                caption(120, 113, '지난 반감기 횟수 →', blue),
              ]),
              trap: true, trapTag: '⚠ 매번 남은 양의 절반 · 25% 잔존 = 2회',
              nodeTalk: '남은 양이 처음의 몇 분의 일인지부터 구해요. 절반으로 줄이는 횟수를 센 다음, 문제에서 준 반감기를 곱하면 지나간 시간이 나와요.',
              bridgeToNext: '화석에 시간을 붙였으니 그 시간 동안 대륙과 환경이 어떻게 바뀌었는지 봐요.',
            },
            {
              id: '8-plate-tectonics', title: '판의 이동과 생물 분포 변화', layout: 'flow-svg',
              conceptKeys: ['d05'], figureKeys: ['bio-8-10'],
              groups: groups(
                ['판구조론', '암석권 = 지각 + 최상부 맨틀', '여러 판의 이동 · 발산·수렴 경계'],
                ['대륙 이동', '약 2억 5천만 년 전 판게아 → 로레이시아와 곤드와나 → 현재 대륙'],
                ['생물에 미치는 효과', '대륙 배치 → 해류·기후 → 생물 분포 변화', '화산 분출·천체 충돌 → 급격한 환경 변화 가능'],
              ),
              diagram: steps('판게아에서 현대 대륙과 생물 분포로 이어진 변화', ['판게아', '대륙 분리', '해류·기후'], '대륙의 재배치 → 생물 분포 변화'),
              trap: true, trapTag: '⚠ 판 = 지각만 X · 최상부 맨틀 포함',
              nodeTalk: '대륙 위치가 바뀌면 바닷물과 공기가 흐르는 길도 달라져요. 같은 계통의 화석이 왜 지금 멀리 떨어진 대륙에 있는지 볼 때, 현재 지도와 옛 지도는 서로 다를 수 있다는 점을 떠올려요.',
              bridgeToNext: '서로 먼 계통도 비슷한 환경에 놓이면 비슷한 모습을 따로 얻을 수 있어요.',
            },
            {
              id: '8-convergence', title: '수렴진화와 상동·상사 판정', layout: 'matrix',
              conceptKeys: ['d06'], figureKeys: ['bio-8-11'],
              groups: groups(
                ['수렴진화', '먼 계통 + 비슷한 환경 → 유사 형질의 독립적 진화'],
                ['해양 척추동물 예', '상어 = 어류 · 펭귄 = 조류 · 돌고래 = 포유류', '유선형·유영 부속지 · 계통별 독립 적응'],
                ['상동과 상사', '상동 = 해당 형질의 공통 기원', '상사 = 기능·겉모습 유사 + 독립 기원'],
              ),
              matrix: { rowAxis: '비교 형질의 기원', columnAxis: '현재 기능', columns: ['유사', '서로 다름'], rows: [
                { label: '공통조상에서 계승', cells: ['상동 가능 · 같은 기능 유지', '상동 가능 · 기능 분화'] },
                { label: '독립적 기원', cells: ['상사 가능 · 수렴의 단서', '기능상 상사 근거 부족'] },
              ] },
              diagram: diagram('세 계통에서 따로 진화한 유선형', [
                stroke('M46 33 Q96 33 139 59 M46 61 H139 M46 89 Q96 89 139 63', blue),
                caption(28, 37, '상어', blue), caption(28, 65, '펭귄', purple), caption(28, 93, '돌고래', green),
                { type: 'ellipse', cx: 178, cy: 61, rx: 33, ry: 15, stroke: green, fill: 'none' },
                caption(178, 65, '유선형', green), caption(118, 113, '서로 다른 계통의 독립 적응', yellow),
              ]),
              trap: true, trapTag: '⚠ 닮은 외형이나 기능만으로 상동 판정 X',
              nodeTalk: '물의 저항을 적게 받는 모양은 물속에서 사는 여러 계통에 각각 유리할 수 있어요. 돌고래가 상어보다 사람과 더 가까운 친척이라는 점을 떠올리면, 겉모습과 계통을 분리해 판단하기 쉬워요.',
              bridgeToNext: '겉모습만으로 이어 붙인 계통이 새 화석으로 어떻게 고쳐졌는지 말의 역사를 봐요.',
            },
          ],
        },
        {
          id: '8.2.2', title: '대진화',
          nodes: [
            {
              id: '8-horse', title: '말의 분기와 형태 변화의 경향', layout: 'hier-svg',
              conceptKeys: ['e01', 'e04'], figureKeys: ['bio-8-12'],
              groups: groups(
                ['마시의 1879년 모형', '히라코테륨(25~50 cm·앞발가락 4개) → 메소히푸스 → 메리키푸스 → 플리오히푸스 → 에쿠우스', '몸집 ↑ · 발가락 수 ↓ · 이빨 변화의 단선 해석'],
                ['새 화석의 분기 모형', '여러 계통이 공존 · 크기·발가락·이빨 변화 방향 다양', '현생 말과의 남은 속 = Equus'],
                ['크기와 복잡성', '일부 계통의 크기·세포 유형 증가 = 경향', '구조 단순화도 가능 · 뱀의 팔다리 소실'],
              ),
              diagram: diagram('여러 말과 가지 중 현생까지 이어진 에쿠우스', [
                stroke('M20 64 H63 V26 H122 M63 64 H101 V45 H150 M101 64 H142 V97 H173 M142 64 H202', blue),
                { type: 'circle', cx: 122, cy: 26, r: 4, fill: red },
                { type: 'circle', cx: 150, cy: 45, r: 4, fill: red },
                { type: 'circle', cx: 173, cy: 97, r: 4, fill: red },
                { type: 'circle', cx: 202, cy: 64, r: 4, fill: green },
                caption(178, 24, '멸종 계통', red), caption(205, 83, '에쿠우스', green),
                caption(72, 115, '시간 →', yellow),
              ]),
              trap: true, trapTag: '⚠ 말의 진화 = 분기 · 크기·복잡성 증가가 보편 법칙 X',
              nodeTalk: '말 화석을 시간순으로 나열하면 한 줄처럼 보일 수 있어요. 같은 시대에 여러 갈래가 공존했다는 자료를 더하면, 몸집이 커진 가지와 그렇지 않은 가지를 한 계통수에서 볼 수 있어요.',
              bridgeToNext: '갈라진 가지의 모양을 알았다면, 각 가지에서 변화가 어느 때 집중되는지도 비교할 수 있어요.',
            },
            {
              id: '8-tempo', title: '점진주의와 단속평형', layout: 'compare',
              conceptKeys: ['e02', 'e03'],
              groups: groups(
                ['점진주의설', '작고 연속적인 형태 변화의 장기 축적', '연속적인 중간 화석 예상'],
                ['단속평형설', '엘드리지·굴드 · 1970년대 초', '긴 형태 정체 + 종분화 무렵의 상대적으로 짧은 급변'],
                ['화석기록 판독', '화석 보존 공백 가능', '계통에 따라 두 양상 모두 관찰'],
              ),
              table: { rowAxis: '비교 항목', columns: ['점진주의', '단속평형'], rows: [
                { label: '변화 시간', cells: ['오랜 기간 비교적 연속', '짧은 종분화 구간에 집중'] },
                { label: '대표 형태', cells: ['완만한 기울기', '긴 평탄부와 가파른 전환'] },
              ] },
              diagram: diagram('시간에 따른 형태 변화의 두 양상', [
                stroke('M19 18 V93 H218', blue),
                stroke('M25 87 L202 24', green), stroke('M25 87 H80 L97 60 H156 L172 34 H210', purple),
                caption(52, 47, '점진주의', green), caption(190, 62, '단속평형', purple),
                caption(143, 115, '시간 →', yellow),
              ]),
              trap: true, trapTag: '⚠ 단속평형의 정체 = 형태의 상대적 안정 · 모든 유전 변화 X라는 뜻 아님',
              nodeTalk: '가로축에 시간을 놓으면 완만하게 이어지는 선과, 오래 평평하다가 가파르게 바뀌는 선을 그릴 수 있어요. 단속평형에서 평평한 구간은 형태가 비교적 안정적이던 시기예요.',
              bridgeToNext: '개별 계통의 변화 속도를 봤으니, 여러 계통이 한꺼번에 늘거나 줄어드는 경우를 살펴봐요.',
            },
            {
              id: '8-diversity', title: '적응방산·멸종과 다양성 회복', layout: 'compare',
              conceptKeys: ['e05', 'e06', 'e07', 'e08'], figureKeys: ['bio-8-13', 'bio-8-14'],
              groups: groups(
                ['적응방산', '한 조상 → 새 적응대 → 다른 먹이·서식지의 여러 근연종', '갈라파고스 핀치 14종 · 씨앗·곤충·선인장'],
                ['배경멸종과 대멸종', '배경: 낮은 비율·꾸준함 · 교재 누적 추산: 과거 종 99.9% 이상 멸종', '대멸종: 지질학적 단기간의 대규모 손실 · 대표 5회', '페름기 말 최대(교재 85% 이상) · 백악기 말(약 6,600만 년 전) 비조류 공룡 멸종', '인간 활동과 여섯 번째 대멸종 가능성 논의'],
                ['멸종 이후 변화', '다양성 급감 → 빈 생태적 지위 → 생존 계통의 분화 가능 · 포유류', '속씨식물 확산 → 양치·구과류 교체 및 곤충의 새 적응대'],
              ),
              table: { rowAxis: '비교 항목', columns: ['적응방산', '배경멸종', '대멸종'], rows: [
                { label: '종수에 주는 직접 효과', cells: ['증가', '지속적 손실', '급격한 손실'] },
                { label: '판별 단서', cells: ['한 조상 + 다양한 적응대', '낮은 멸종률과 종 교체', '짧은 지질 시간 + 다수 계통 소실'] },
              ] },
              diagram: diagram('대멸종의 다양성 감소와 살아남은 계통의 방산', [
                stroke('M21 18 V92 H218', blue),
                stroke('M26 73 L63 55 L98 44 L105 81', red),
                stroke('M105 81 Q137 75 155 58 T211 24', green),
                caption(104, 32, '대멸종', red), caption(177, 88, '회복·방산', green),
                caption(136, 113, '지질 시간 →', yellow),
              ]),
              trap: true, trapTag: '⚠ 멸종의 직접 효과 = 다양성 감소 · 방산은 빈 적응대의 후속 효과',
              nodeTalk: '대멸종이 일어나면 당장은 종이 줄지만, 살아남은 계통이 이용할 먹이와 서식지가 새로 열릴 수 있어요. 핀치의 부리처럼 하나의 조상에서 여러 생활 방식으로 갈라졌는지를 보면 적응방산을 구별할 수 있어요.',
              bridgeToNext: '환경과 생태적 기회를 살폈으니, 이제 같은 기본 체제에서 새 형태가 생기는 발생 쪽 단서를 봐요.',
            },
            {
              id: '8-evo-devo', title: '진화발달생물학과 호미오 유전자', layout: 'flow-svg',
              conceptKeys: ['e09'],
              groups: groups(
                ['진화발달생물학', '배 발생 조절의 진화 → 체형·몸 체제 변화 연구'],
                ['호미오 유전자', '전사인자 암호화 → 다른 유전자 발현 조절', 'Hox = 앞뒤축 각 부위의 정체성'],
                ['대진화 단서', '여러 동물 계통의 공통 발생 조절 유전자', '조절 위치·시기의 차이 → 큰 형태 변화 가능'],
              ),
              diagram: steps('발생 조절 유전자가 몸의 형태에 미치는 효과', ['호미오 유전자', '발현 조절', '부위 정체성'], 'Hox → 몸의 앞뒤축'),
              trap: true, trapTag: '⚠ 호미오 유전자 = 다른 유전자의 발현을 조절하는 전사인자 암호화',
              nodeTalk: '몸의 앞쪽과 뒤쪽에서 어떤 구조가 만들어질지 정하는 데는 발생의 위치 정보가 필요해요. Hox 같은 조절 유전자가 관여하는 위치나 시기가 바뀌면 몸의 형태에도 큰 차이가 생길 수 있어요.',
              bridgeToNext: '화석과 발생에서 모은 친연성 단서를 이제 계통생물학의 두 작업으로 정리해요.',
            },
          ],
        },
      ],
    },
    {
      id: '8.3', title: '생물의 분류와 계통',
      units: [
        {
          id: '8.3-systematics', title: '계통생물학의 목표와 쓰임',
          nodes: [
            {
              id: '8-systematics', title: '진화사 재건과 분류학', layout: 'compare',
              conceptKeys: ['f01', 'f02'],
              groups: groups(
                ['진화사 재건', '계통 = 생물군의 진화 역사', '계통수 = 공통조상과 종 관계를 나타낸 가설'],
                ['분류학', '동정 → 명명 → 분류 위치에 배열'],
                ['활용', '해충·질병 매개종 식별 · 멸종위기종 및 야생생물 관리 · 연구 재료 선택', '상동과 독립적 수렴 구별 · 분화와 멸종 연구'],
              ),
              table: { rowAxis: '비교 항목', columns: ['계통 재건', '분류학'], rows: [
                { label: '대상', cells: ['공통조상과 진화 관계', '종의 정체와 배열'] },
                { label: '결과', cells: ['계통수', '동정·학명·분류 위치'] },
              ] },
              diagram: diagram('계통생물학의 두 작업', [
                caption(120, 24, '계통생물학', blue),
                stroke('M120 31 V48 H60 V63 M120 48 H181 V63', blue),
                caption(60, 80, '진화사 재건', purple), caption(181, 80, '분류학', green),
                caption(60, 103, '계통수', purple), caption(181, 103, '동정·명명·배열', green),
              ]),
              trap: true, trapTag: '⚠ 계통 = 진화 역사 · 계통수 = 관계를 나타낸 가설',
              nodeTalk: '계통수는 친척 관계를 자료로 추정해 그린 그림이고, 분류학은 어떤 종인지 확인하고 공통 이름과 자리를 정하는 일이에요. 두 작업을 연결하면 닮은 구조가 공통조상에게서 왔는지 따로 진화했는지도 물을 수 있어요.',
              bridgeToNext: '학자가 같은 종을 같은 이름으로 부르고, 큰 무리 속의 위치도 공유하는 규칙을 봐요.',
            },
          ],
        },
        {
          id: '8.3-taxonomy', title: '린네와 분류',
          nodes: [
            {
              id: '8-linnaeus', title: '이명법과 분류계급', layout: 'hier-svg',
              conceptKeys: ['f03', 'f04'], figureKeys: ['bio-8-15'],
              groups: groups(
                ['이명법', '속명(첫 글자 대문자) + 종소명(소문자) = 종의 학명', '두 단어 모두 기울임 · Homo sapiens'],
                ['포함 순서', '영역 → 계 → 문 → 강 → 목 → 과 → 속 → 종', '독일바퀴: 진핵생물 → 동물 → 절지동물 → 곤충 → 바퀴목 → 바퀴과 → 바퀴속 → Blattella germanica'],
                ['이름과 친연성', 'Pinus densiflora · Pinus koraiensis = 같은 속의 다른 종', '보통 같은 속 → 같은 문에 비해 더 최근의 공통조상'],
              ),
              diagram: diagram('넓은 분류계급에서 종으로 좁혀지는 구조', [
                stroke('M20 14 H220 L196 43 H44 Z', blue),
                stroke('M45 47 H195 L171 75 H69 Z', purple),
                stroke('M71 79 H169 L146 109 H94 Z', green),
                caption(120, 33, '영역 → 계 → 문', blue), caption(120, 66, '강 → 목 → 과', purple),
                caption(120, 99, '속 → 종', green),
              ]),
              trap: true, trapTag: '⚠ 종소명 한 단어 ≠ 종의 학명',
              nodeTalk: '학명 첫 단어가 같으면 속이 같다는 뜻이에요. 두 번째 단어까지 함께 읽어 종을 확인하고, 분류계급은 영역에서 종으로 갈수록 안에 들어가는 범위가 좁아진다고 생각하세요.',
              bridgeToNext: '분류할 자리를 정하려면 어떤 형질을 비교해야 할까요? 몸과 행동을 본 뒤 분자 서열까지 들어가 봐요.',
            },
          ],
        },
        {
          id: '8.3-characters', title: '계통형질과 분자계통학',
          nodes: [
            {
              id: '8-characters', title: '형태형질과 행동형질', layout: 'compare',
              conceptKeys: ['f05', 'f06'], figureKeys: ['bio-8-16'],
              groups: groups(
                ['형태형질', '조류: 깃털·날개·부리 · 꽃식물: 꽃 구조 · 척추동물: 체표·두개골', '화석에 남은 구조 → 현생과 멸종 계통 비교'],
                ['행동형질', '나무개구리: 외형 유사 · 수컷 구애 울음 차이 → 행동적 격리', 'H. chrysoscelis 2배체 · H. versicolor 4배체'],
                ['현대 계통 자료', '형태·행동 + 염색체·생리·세포 구조·분자 서열', '비교 형질의 적합성 = 생물군에 따라 달라짐'],
              ),
              table: { rowAxis: '비교 항목', columns: ['형태형질', '행동형질'], rows: [
                { label: '직접 자료', cells: ['구조·외형', '신호·행동 양상'] },
                { label: '대표 활용', cells: ['화석과 현생 비교', '겉모습이 유사한 종 구분'] },
              ] },
              diagram: diagram('겉모습이 비슷한 두 개구리의 구애 신호 차이', [
                caption(120, 23, '겉모습 유사 · 울음 패턴 차이', yellow),
                stroke('M44 49 H58 L62 37 L66 57 L70 49 H106 L110 37 L114 57 L118 49 H190', blue),
                stroke('M44 79 H55 L59 67 L63 87 L67 79 H81 L85 67 L89 87 L93 79 H107 L111 67 L115 87 L119 79 H190', purple),
                caption(65, 108, '2배체', blue), caption(176, 108, '4배체', purple),
              ]),
              trap: true, trapTag: '⚠ 외형 유사 ≠ 같은 종 · 구애 울음의 차이 = 행동 단서',
              nodeTalk: '나무개구리 두 종을 사진만 보고 가르기 어렵다면 울음소리를 비교할 수 있어요. 신호가 다르면 앞에서 본 접합 전 행동적 격리의 단서가 되고, 염색체 벌 수도 독립적인 비교 자료가 돼요.',
              bridgeToNext: '눈과 귀로 비교한 형질에 이어, 유전되는 서열의 같은 자리들을 맞춰 봐요.',
            },
            {
              id: '8-molecular-phylogeny', title: '분자계통학과 생명의 세 영역', layout: 'hier-svg',
              conceptKeys: ['f07'], figureKeys: ['bio-8-17'],
              groups: groups(
                ['분자형질', 'DNA·RNA 염기서열 · 단백질 아미노산 서열', '같은 위치의 치환·삽입·결실 공유 → 계통 단서'],
                ['비교 흐름', 'PCR = 비교 대상 DNA 구간 증폭', '상동 서열 정렬 → 같은 조건에서 차이 비교 → 계통수 가설'],
                ['우즈의 교재 모형', 'rRNA 서열 비교 → 세균영역 · 고세균영역 · 진핵생물영역', '고세균과 진핵생물 가지의 가까운 연결'],
              ),
              diagram: diagram('교재의 세 영역 계통 모형', [
                stroke('M22 62 H67 V27 H154 M67 62 H105 V60 H154 M105 62 V96 H154', blue),
                { type: 'circle', cx: 67, cy: 62, r: 4, fill: yellow },
                { type: 'circle', cx: 105, cy: 62, r: 4, fill: yellow },
                caption(193, 31, '세균', blue), caption(193, 64, '고세균', purple),
                caption(193, 100, '진핵생물', green), caption(66, 115, '공통조상', yellow),
              ]),
              trap: true, trapTag: '⚠ 명칭·겉모습보다 같은 조건의 서열 비교 · 차이 수는 관계 추론의 단서',
              nodeTalk: '분자 서열을 비교할 때는 서로 대응하는 자리를 맞춰 놓고 공유하는 변화와 차이를 봐요. 우즈가 리보솜 RNA로 생물의 세 영역을 구분한 사례는 겉모습이 주지 못하던 계통 정보를 보여 줘요.',
              bridgeToNext: '이제 교배의 경계, 화석의 시간, 계통수의 가지를 한 번에 묶어 장을 마무리해요.',
            },
          ],
        },
      ],
    },
  ],
  chapterOutro: '유전자 교류가 끊겨 계통이 갈라지고 일부는 멸종하며, 그 역사는 화석과 형질 비교를 통해 계통수에 남아요.',
}, quizLinks8);
