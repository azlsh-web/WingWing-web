import { useState } from 'react';
import type { BlockRevision, Material, PetVoice } from '../../../types/schema';
import { PageViewer } from './PageViewer';
import { useSubjectView } from './view';
import './WorkedExample.css';

type Comparison = {
  question: string;
  columns: readonly [string, string, string];
  rows: readonly (readonly [string, string, string])[];
  reading: string;
  voices: Record<PetVoice, string>;
  page: number;
  title: string;
  lecture?: string;
};

const CASES: Partial<Record<number, Comparison>> = {
  7: {
    title: '자연선택(natural selection)과 진화적 분기', page: 143,
    voices: {
      ttak: '각 섬에서 부모 열 마리씩이 각각 남긴 자손을 먼저 더해요. 전체 자손 중 큰 부리 자손의 몫이 비교할 값이에요.',
      dajeong: '만약 작은 부리 자손만 세었다면 큰 부리의 비율을 알 수 있을까요? 두 부리 유형의 자손을 모두 세어 봐요.',
      yaya: '큰 부리 부모 한 마리가 커진 걸까? 두 섬에서 센 건 부모의 크기가 아니라 다음 세대 새들의 수야.',
    },
    question: '먹이가 바뀌면 다음 세대의 부리 비율은 어떻게 될까?',
    columns: ['부모 세대는 각각 10마리', '큰 씨앗이 많은 섬', '작은 씨앗이 많은 섬'],
    rows: [['큰 부리의 자손', '10 × 4 = 40마리', '10 × 2 = 20마리'], ['작은 부리의 자손', '10 × 2 = 20마리', '10 × 4 = 40마리'], ['자손 중 큰 부리', '40/60 ≈ 67%', '20/60 ≈ 33%']],
    reading: '부리 유형이 그대로 유전된다고 가정한 예다. 두 섬 모두 처음에는 큰 부리가 50%였다. 각 열에서 자손 수를 더해 분모를 구해 보자. 부모의 부리가 그대로여도 번식에 기여한 정도가 달라지면 다음 세대의 비율이 달라진다.',
  },
  8: {
    title: '생식적 격리기구(reproductive isolating mechanism, RIM)', page: 160,
    lecture: '11월 5일 수업에서는 사자와 호랑이가 사육 환경에서 교배한 사례를 들었다. 잡종을 만들 수 있는지와 자연에서 실제로 만나 짝짓기하는지는 따로 확인해야 한다.',
    voices: {
      ttak: '짝을 만나 번식하기까지의 순서를 따라가요. 수정란이 생기기 전인지 후인지 표시하면 격리의 이름을 정할 수 있어요.',
      dajeong: '두 동물이 같은 곳에 있었는데도 새끼가 없다면 무엇을 더 알아봐야 할까요? 짝짓기와 수정이 각각 일어났는지 살펴봐요.',
      yaya: '같은 곳에서 만났다는 정보만으론 결정 못 해. 수정란이 생겼는지부터 확인하자.',
    },
    question: '두 집단 사이의 유전자 전달은 어디에서 끊길까?',
    columns: ['관찰할 순간', '구애 신호가 다른 경우', '잡종이 불임인 경우'],
    rows: [['부모의 만남', '같은 곳에서 만난다', '같은 곳에서 만난다'], ['수정란', '짝짓기로 이어지지 않아 생기지 않는다', '수정란이 생기고 잡종이 태어난다'], ['다음 세대로 전달', '수정 전에 끊긴다', '잡종이 번식할 때 끊긴다']],
    reading: '가운데 줄부터 비교해 보자. 번식 가능한 후손을 남기기 어렵다는 결과는 같지만, 수정란이 생겼는지에 따라 접합 전 격리와 접합 후 격리를 구분할 수 있다.',
  },
  9: {
    title: '후편모생물과 깃편모충류', page: 190,
    voices: {
      ttak: '균류와 동물의 가지를 뒤로 따라가요. 식물 쪽 가지를 만나기 전에 두 가지가 먼저 만나요.',
      dajeong: '갈림점에 손가락을 놓고 가지 끝을 하나씩 따라가 볼까요? 한 갈림점의 두 후손이 보여요.',
      yaya: '균류가 동물의 부모라는 뜻일까? 두 가지가 갈라지는 자리에 있는 건 둘의 공통조상이야.',
    },
    question: '계통수의 어느 갈림점을 비교해야 할까?',
    columns: ['가지 끝에서 출발', '뿌리 쪽으로 따라간 가지', '공유하는 관계'],
    rows: [['식물', '녹조류 일부와 연결', '육상 식물과 가까운 녹조류 계통'], ['균류', '후편모생물로 연결', '동물과 더 최근의 공통조상'], ['동물', '후편모생물로 연결', '균류와 같은 갈림점']],
    reading: '균류와 동물 두 끝에서 출발해 가지가 처음 만나는 지점을 짚어 보자. 식물까지 포함하려면 더 오래된 갈림점까지 거슬러 올라가야 한다. 가지 끝의 좌우 순서를 바꿔도 이 관계는 같다.',
  },
  12: {
    title: '화학적 시냅스의 작동과 신호 통합', page: 267,
    lecture: '11월 26일 수업에서는 축삭에서 신호가 전도될 때의 나트륨·칼륨 통로와, 말단에서 신경전달물질 방출을 일으키는 칼슘 통로를 구분했다.',
    voices: {
      ttak: '교재 그림 12.7에서 칼슘이 들어가는 화살표를 찾아요. 이 화살표가 끝나는 쪽 세포에 소포도 들어 있어요.',
      dajeong: '그림 오른쪽 확대창에서 틈을 건너는 작은 점을 찾아봐요. 건너가는 것은 칼슘이 아니라 소포에서 나온 신경전달물질이에요.',
      yaya: '신호가 말단까지 무사히 왔다고 끝난 게 아니야. 그림에서 소포가 막에 붙는 위치를 짚고 그다음 화살표를 따라가 봐.',
    },
    question: '축삭말단까지 신호가 도착했는데 다음 세포의 반응은 왜 약할까?',
    columns: ['그림에서 따라갈 위치', '정상 전달', '말단의 칼슘 유입이 줄 때'],
    rows: [['축삭말단', '활동전위 도착', '활동전위 도착'], ['말단 안의 소포', '칼슘 유입으로 막과 융합', '소포 융합이 감소'], ['시냅스틈 → 다음 세포', '전달물질이 수용체에 결합', '방출이 줄어 수용체 자극도 감소']],
    reading: '그림 12.7에서 전기 신호가 도착하는 곳과 전달물질이 건너가는 틈을 각각 찾아보자. 첫 줄은 두 조건에서 같다. 반응이 갈라지는 지점은 축삭을 따라 전도되는 동안이 아니라 말단에서 소포가 막과 융합하는 단계다.',
  },
  13: {
    title: '기체의 부분압', page: 295,
    lecture: '11월 23일 수업에서는 폐에서 산소가 혈액으로 확산되는 단계에 이어, 혈액에 들어온 산소가 헤모글로빈에 결합하는 순서를 설명했다.',
    voices: {
      ttak: '폐포와 혈액의 산소 부분압을 먼저 비교해요. 이산화탄소는 자기 부분압 차이로 방향을 따로 정해요.',
      dajeong: '공기에 산소가 21%라면 760 mmHg 중 산소 몫은 얼마일까요? 760에 0.21을 곱한 약 160 mmHg예요.',
      yaya: '폐와 조직에 같은 화살표를 그리면 어디서 어긋날까? 산소를 계속 소비하는 조직 쪽 부분압이 더 낮아.',
    },
    question: '같은 혈액인데 왜 폐와 조직에서 산소 이동 방향이 바뀔까?',
    columns: ['기체', '폐 모세혈관에서', '조직 모세혈관에서'],
    rows: [['산소', '폐포 공기 → 혈액', '혈액 → 조직 세포'], ['이산화탄소', '혈액 → 폐포 공기', '조직 세포 → 혈액']],
    reading: '화살표의 꼬리는 그 기체의 부분압이 더 높은 곳이다. 산소 한 줄만 왼쪽부터 읽으면 공기에서 혈액을 거쳐 조직까지 가는 길이 이어진다. 조직에서 만들어진 이산화탄소는 반대 경로를 따라 몸 밖으로 나간다.',
  },
};

// 옛 원고에는 항목 키가 없어, 과목과 원고의 개념 제목을 함께 확인한다.
export function WorkedExample({ chapter, rev, materials }: { chapter?: number; rev?: BlockRevision; materials: Material[] }) {
  const { voice = 'ttak' } = useSubjectView();
  const [open, setOpen] = useState(false);
  const title = rev?.markdown.match(/^\s*(?:▸\s*)?\*\*(.+?)\*\*/)?.[1];
  const example = chapter ? CASES[chapter] : Object.values(CASES).find((entry) => entry?.title === title);
  if (!example) return null;
  const source = materials.find((m) => m.kind === 'textbook' && m.storagePath && rev?.sources?.some((ref) => ref.materialId === m.id));
  return <figure className="worked-example">
    <h3>{example.question}</h3>
    {example === CASES[9] && <div className="worked-tree" role="img" aria-label="세 계통만 표시한 계통수. 식물 계통이 먼저 갈라지고 균류와 동물이 더 최근의 공통조상에서 갈라진다.">
      <span>공통조상</span><ul><li>식물</li><li>후편모생물<ul><li>균류</li><li>동물</li></ul></li></ul>
    </div>}
    <table aria-label={example.question}>
      <thead><tr>{example.columns.map((col) => <th key={col} scope="col">{col}</th>)}</tr></thead>
      <tbody>{example.rows.map(([label, a, b]) => <tr key={label}><th scope="row">{label}</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
    </table>
    <figcaption>
      <p>{example.voices[voice]}</p><p>{example.reading}</p>
      {example.lecture && <p>{example.lecture}</p>}
      {source && <div className="read-src"><button type="button" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>교재 {example.page}쪽</button></div>}
    </figcaption>
    {open && source && <PageViewer target={{ material: source, from: example.page }} onClose={() => setOpen(false)} />}
  </figure>;
}
