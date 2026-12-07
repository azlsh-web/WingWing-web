import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import './LearningCase.css';

function CaseSwitch({ options, selected, onSelect }: { options: readonly string[]; selected: number; onSelect: (index: number) => void }) {
  return <div className="learn-region-tabs" role="group" aria-label="비교할 조건">{options.map((label, index) => (
    <button key={label} type="button" aria-pressed={selected === index} onClick={() => onSelect(index)}>{label}</button>
  ))}</div>;
}

function CaseFrame({ question, children }: { question: string; children: ReactNode }) {
  return <section className="learn-case" aria-label={question}><h4>{question}</h4>{children}</section>;
}

function SelectionCase() {
  const [habitat, setHabitat] = useState(0);
  const wide = habitat === 0 ? 4 : 2;
  const narrow = habitat === 0 ? 2 : 4;
  const frequency = wide / (wide + narrow) * 100;
  const generations = [{ label: '부모 세대', value: 50 }, { label: '자손 세대', value: frequency }];
  return <CaseFrame question="먹이가 바뀌면 어느 부리의 새가 더 많은 자손을 남길까?">
    <p>부리 형태가 그대로 유전된다고 단순화한 가상 집단이다. 처음에는 두 유형의 개체 수가 같다.</p>
    <CaseSwitch options={['큰 씨앗이 많은 섬', '작은 씨앗이 많은 섬']} selected={habitat} onSelect={setHabitat} />
    <div className="learn-case-results" aria-live="polite">
      <table className="learn-case-table">
        <caption>개체당 평균 생존 자손 수</caption>
        <thead><tr><th scope="col">큰 부리</th><th scope="col">작은 부리</th></tr></thead>
        <tbody><tr><td>{wide}마리</td><td>{narrow}마리</td></tr></tbody>
      </table>
      <div className="learn-case-bars" aria-label="큰 부리의 비율">
        {generations.map(({ label, value }) => (
          <div key={label}><span>{label}</span><span className="learn-case-bar" aria-hidden><i style={{ width: `${value}%` }} /></span><strong>{Math.round(value)}%</strong></div>
        ))}
      </div>
      <p>두 부모 집단의 크기가 같으므로 큰 부리의 예상 비율은 {wide} ÷ ({wide} + {narrow})이다. 자손 기여의 차이가 집단의 비율을 바꾼다.</p>
    </div>
  </CaseFrame>;
}

type Process = { question: string; steps: readonly string[]; scenarios: readonly { label: string; stopAt: number; result: string }[] };

const ISOLATION: Process = {
  question: '유전자 교류는 어느 관문에서 끊길까?',
  steps: ['만남', '구애·교미', '수정란 형성', '잡종 번식'],
  scenarios: [
    { label: '구애 신호가 다름', stopAt: 1, result: '같은 지역에서 만나도 구애를 받아들이지 않으면 수정란이 생기기 전에 막힌다. 접합 전 격리다.' },
    { label: '태어난 잡종이 불임', stopAt: 3, result: '수정란과 잡종이 생겼지만 잡종의 자손으로 유전자가 넘어가지 못한다. 접합 후 격리다.' },
  ],
};

const SIGNAL: Process = {
  question: '신호가 약해진 곳을 회로에서 찾아보자',
  steps: ['자극을 감지', '축삭의 활동전위', '말단 Ca²⁺ 유입', '전달물질 방출', '다음 세포 반응'],
  scenarios: [
    { label: '정상 전달', stopAt: 5, result: '활동전위가 말단에 도착해 Ca²⁺ 통로를 연다. 분비된 전달물질은 다음 세포의 수용체를 거쳐 반응을 바꾼다.' },
    { label: '말단 Ca²⁺ 유입 차단', stopAt: 2, result: '앞쪽의 활동전위는 도착하지만 뒤의 소포 방출과 후세포 반응이 약해진다. 축삭 전도와 세포 사이 전달을 분리해 보자.' },
  ],
};

function ProcessCase({ process }: { process: Process }) {
  const [caseIndex, setCaseIndex] = useState(0);
  const scenario = process.scenarios[caseIndex]!;
  return <CaseFrame question={process.question}>
    <CaseSwitch options={process.scenarios.map(({ label }) => label)} selected={caseIndex} onSelect={setCaseIndex} />
    <div className="learn-case-results" aria-live="polite">
      <ol className="learn-case-process" aria-label="이 조건에서 과정이 진행되는 위치">
        {process.steps.map((step, index) => (
          <li key={step} data-state={index < scenario.stopAt ? 'passed' : index === scenario.stopAt ? 'blocked' : 'later'}>
            {index > 0 && <ArrowRight size={15} aria-hidden />}
            <div>{step}{index === scenario.stopAt && <strong>여기서 달라짐</strong>}</div>
          </li>
        ))}
      </ol>
      <p>{scenario.result}</p>
    </div>
  </CaseFrame>;
}

const LINEAGES = [
  { label: '식물', detail: '육상 식물은 특정 녹조류 계통과 공통조상을 공유한다. 관다발·종자·꽃을 각각 어떤 환경 문제와 연결할 수 있는지 본다.' },
  { label: '균류', detail: '균류와 동물은 후편모 계통을 공유한다. 균류의 균사는 효소를 내보내고 외부에서 분해된 물질을 흡수한다.' },
  { label: '동물', detail: '동물 역시 후편모 계통의 한 갈래다. 다세포 동물 안에서는 배엽·대칭·발생 형질로 더 작은 가지를 구분한다.' },
] as const;

function BranchCase() {
  const [selected, setSelected] = useState(0);
  const branch = (index: 0 | 1 | 2) => <button type="button" aria-pressed={selected === index} onClick={() => setSelected(index)}>{LINEAGES[index].label}</button>;
  return <CaseFrame question="식물·균류·동물의 가까운 공통조상은 어디에 놓일까?">
    <p>주요 분기만 표시한 도식이다. 같은 안쪽 가지에 모여 있는 두 무리는 더 최근의 공통조상을 공유한다.</p>
    <ul className="learn-case-tree" aria-label="세 영역과 진핵생물의 일부 가지">
      <li>세균</li><li>고세균</li>
      <li><strong>진핵생물</strong><ul>
        <li>녹조류 일부와 공통 계통<ul><li>{branch(0)}</li></ul></li>
        <li>후편모 계통<ul><li>{branch(1)}</li><li>{branch(2)}</li></ul></li>
      </ul></li>
    </ul>
    <p aria-live="polite">{LINEAGES[selected]?.detail}</p>
  </CaseFrame>;
}

function ExchangeCase() {
  const [location, setLocation] = useState(0);
  const inLung = location === 0;
  const OxygenArrow = inLung ? ArrowRight : ArrowLeft;
  const CarbonDioxideArrow = inLung ? ArrowLeft : ArrowRight;
  return <CaseFrame question="산소와 이산화탄소는 어디에서 방향이 바뀔까?">
    <CaseSwitch options={['폐포에서', '조직에서']} selected={location} onSelect={setLocation} />
    <div className="learn-case-results" aria-live="polite">
      <table className="learn-case-table learn-exchange">
        <caption>기체별 부분압과 이동 방향</caption>
        <thead><tr><th scope="col">{inLung ? '폐포 공기' : '조직'}</th><th scope="col">확산 방향</th><th scope="col">들어오는 혈액</th></tr></thead>
        <tbody>
          <tr><td>{inLung ? '높음' : '낮음'}</td><th scope="row">O₂ <OxygenArrow size={16} role="img" aria-label={inLung ? '혈액 쪽으로' : '조직 쪽으로'} /></th><td>{inLung ? '낮음' : '높음'}</td></tr>
          <tr><td>{inLung ? '낮음' : '높음'}</td><th scope="row">CO₂ <CarbonDioxideArrow size={16} role="img" aria-label={inLung ? '폐포 쪽으로' : '혈액 쪽으로'} /></th><td>{inLung ? '높음' : '낮음'}</td></tr>
        </tbody>
      </table>
      <p>{inLung ? '폐에서는 혈액이 산소를 받고 이산화탄소를 내보낸다.' : '조직에서는 혈액이 산소를 내보내고 이산화탄소를 받는다.'} 기체마다 자기 부분압이 높은 쪽에서 낮은 쪽으로 확산한다.</p>
    </div>
  </CaseFrame>;
}

export function LearningCase({ chapterNumber }: { chapterNumber: number }) {
  switch (chapterNumber) {
    case 7: return <SelectionCase />;
    case 8: return <ProcessCase process={ISOLATION} />;
    case 9: return <BranchCase />;
    case 12: return <ProcessCase process={SIGNAL} />;
    case 13: return <ExchangeCase />;
    default: return null;
  }
}
