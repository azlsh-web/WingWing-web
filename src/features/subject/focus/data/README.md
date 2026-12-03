# 집중모드 전용 데이터

이 폴더에 `.ts`(또는 JSX SVG를 쓰면 `.tsx`) 파일을 넣으면 **저절로** 읽는다. 등록할 곳은 없다.
전용 데이터가 있는 단원은 이것을 먼저 그리고, 여기서 다루지 않은 개념은 지금 글을 자동으로 바꿔 뒤에 붙인다.

```ts
// 생명과학_9장.ts
import type { FocusUnitData } from '../types';

const data: FocusUnitData[] = [
  {
    subject: '생명과학',      // 사이트에 보이는 과목 이름 그대로
    unit: '9.1.1',            // 단원 번호 또는 이름 전체
    nodes: [
      {
        layout: 'hier-svg',
        title: '지구의 탄생', // 개념의 굵은 제목과 같으면 그 개념의 문제가 붙는다
        concepts: ['지구의 탄생'], // (선택) 제목이 다르거나 여러 개념을 합칠 때
        summary: '약 46억 년 전 먼지구름이 응축',
        diagrams: [{ kind: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120">…</svg>', alt: '지구의 층' }],
        items: [{ text: '무거운 금속은 **중심부**로', sub: ['가벼운 원소는 ==표면==으로'] }],
        traps: ['무거운 것이 떠오른다고 바꿔 낸다'],
        bridge: '펫쌤 한마디', analogy: '물과 기름처럼',
      },
      { layout: 'matrix', title: '…', cols: ['A', 'B'], rows: [{ label: '가', values: ['1', '2'] }, { label: '나', values: ['3', '4'] }] },
      { layout: 'compare', title: '…', targets: ['세균', '고세균'], rows: [{ label: '세포벽', values: ['펩티도글리칸', '없음'] }] },
      { layout: 'flow-svg', title: '…', flows: [['1단계', '2단계', '3단계']] },
    ],
  },
];
export default data;
```

## 장 모양 (생명과학 7 · 8 · 9 · 12 · 13장)

`chapter` · `sections` · `chapterIntro`가 있는 내보내기(`ch7` 등)는 장 데이터로 읽는다(`../chapter.ts`).
- 노드의 `conceptKeys`를 `conceptTitles.ts`(뼈대의 ▸ 키 → 굵은 제목)로 바꿔 사이트 개념과 맞춘다. 뼈대 제목을 바꾸면 이 파일도 고친다(`chapter.test.ts`가 잡는다).
- `stepTalks`는 칸마다 치탁 대사 하나(① · ② · ③, 함정이 있으면 하나 더). 2~3문장으로 이 칸의 결론이 왜 나오는지 말하고, 핵심어만 `**굵게**`(가리기 때 가려진다). `bridgeToNext`는 마지막 칸에서 다음 노드로 잇는 말. 아직 `stepTalks`가 없는 노드는 예전 `nodeTalk`를 모든 칸에서 보여 준다.
- `quizIds`는 문제 id와 `hash:`만 쓴다. 나머지(`web:` · `textbook:` 등)는 출처 기록이고, 문제는 개념에 묶인 것으로 붙는다.
- 글은 마크다운이 아닌 보통 글이다. 도형의 hex 색은 테마 색으로 바뀐다.
- 로컬에서 보기: `npx vite --mode bio --port 5399` (목 데이터에 생명과학을 넣는다)

## 쓰는 법

- 글은 한 줄 마크다운. 셀로판지를 켜면 `**굵게**` · `==형광==`(표의 값 · 흐름 단계는 통째로)이 가려진다.
- `svg` 글자는 이미지로만 그려서 스크립트가 돌지 않고, 안의 글자는 가려지지 않는다. 가리려면 `.tsx`에서 `{ kind: 'jsx', node: <svg>…</svg> }`와 `SvgBlank`(`../blank`)를 쓴다.
- 이 파일은 사이트 JS에 들어가 로그인 없이도 받을 수 있다. 교재 문장 · 그림을 그대로 옮기지 않는다.
- 형식이 맞는지는 `npm run build`(타입 검사)로 확인한다.
