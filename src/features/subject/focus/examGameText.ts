import type { GameChapterText, GameItemText, GameUnitText } from '../../../core/workflow/game';

export function itemTextInExam(number: number, key: string | undefined, game: GameItemText): GameItemText {
  if (number !== 9 || key !== 'f04') return game;
  return {
    ...game,
    why: '체강은 체벽과 내장을 분리해 장기가 몸의 움직임에 휘둘리지 않도록 하고 충격을 완충한다. 체강의 유무는 동물의 몸 구조를 비교하는 기준이다.',
    talk: { ...game.talk, wrong: '체강이 어떤 구조 사이에 놓이는지 다시 생각해 봐!' },
    ox: [
      ...game.ox.filter((ox) => !/편형동물|플라나리아/.test(ox.text)),
      { answer: false, text: '체강이 있으면 소화관이 수축할 때마다 몸벽도 반드시 함께 수축한다.', why: '체강은 소화관과 몸벽을 분리해 소화관이 독립적으로 움직일 수 있게 한다.' },
      { answer: true, text: '동물의 몸 구조를 비교할 때 체강의 유무도 기준이 된다.', why: '체벽과 내부 장기 사이에 체강이 있는지에 따라 몸 구조를 구분할 수 있다.' },
    ],
  };
}

/** 제외 단원을 언급하던 장 안내와 보스 대사는 남은 흐름에 맞춘다. */
export function chapterTextInExam(number: number, game: GameChapterText): GameChapterText {
  if (number !== 12) return game;
  return {
    ...game,
    bigPicture: '뉴런의 전기·화학 신호에서 출발해 말초·중추신경계의 통합, 여러 감각수용기, 뇌-기계 접속으로 이어진다.',
    flow: game.flow.filter((step) => step !== '골격근 수축과 골격계'),
    caseSteps: game.caseSteps.map((step) => step.includes('굴근')
      ? '척수의 연합뉴런이 감각 신호를 통합하고 원심성 뉴런에 전달해 손을 떼는 반사가 일어난다.' : step),
    next: '신경계에서 살핀 감각과 조절 원리를 이어서, 호흡과 순환이 몸의 산소와 이산화탄소를 어떻게 조절하는지 탐험한다.',
    talk: { ...game.talk, defeat: '감각 신호가 전달되고 통합되는 과정을 완전히 파악했군.', hit: '뉴런의 신호부터 감각과 뇌-기계 접속까지 다 꿰고 있다니!' },
    loot: game.loot && { ...game.loot, summary: '감각수용기는 자극을 감지하고, 신경계는 받은 신호를 통합해 알맞은 반응으로 연결한다.' },
  };
}

/** 한 단원의 앞 항목이 시험에서 빠지면 안내와 보상도 남은 개념을 설명한다. */
export function unitTextInExam(number: number, firstKey: string | undefined, game: GameUnitText): GameUnitText {
  if (number === 9 && firstKey === 'f01') return {
    ...game,
    summary: game.summary.map((line) => line.startsWith('체강:')
      ? '체강: 체벽과 장 사이의 빈 공간으로, 내장을 몸벽과 분리하고 충격을 완충한다.' : line),
  };
  if (number === 9 && firstKey === 'f09') return {
    ...game,
    subtitle: '외투막과 체절로 무장한 선구동물 군주',
    guideQuestion: '연체동물과 환형동물은 몸의 구조가 다른데 어떤 공통점으로 묶일까?',
    link: '연체동물의 외투막과 환형동물의 체절을 비교하고, 두 무리가 거치는 담륜자 유생을 찾아 보자.',
    talk: { ...game.talk, intro: '연체동물의 세 강과 환형동물의 특징을 구분할 수 있나?', hit: '연체동물의 외투막과 환형동물의 체절을 정확히 구분했어!' },
    summary: game.summary.filter((line) => !line.includes('시험 제외')),
    loot: game.loot && { ...game.loot, summary: '연체동물은 외투막과 치설, 환형동물은 체절화된 몸으로 구분한다. 두 무리에서 담륜자 유생이 나타난다.' },
  };
  if (number === 13 && firstKey === 'b01') return {
    ...game,
    emoji: '🫁',
    name: '폐포 수문장',
    subtitle: '육상 척추동물의 호흡을 지키는 자',
    picture: '',
    guideQuestion: '폐는 어떻게 건조한 육지에서 기체교환에 필요한 촉촉하고 넓은 표면을 유지할까?',
    link: '호흡표면의 조건을 알았으니, 폐 구조와 척추동물의 서로 다른 환기 방식을 살펴보자.',
    talk: { intro: '폐라고 다 같은 방식으로 공기를 움직인다고 생각했나?', defeat: '폐와 환기 방식의 차이를 제대로 읽어냈군.', wrong: '압력이 어느 방향으로 바뀌는지 다시 살펴봐.', hint: '포유동물과 양서류가 공기를 폐로 보내는 방법을 비교해 봐.', hit: '폐포부터 새의 공기주머니까지 정확해!' },
    summary: game.summary.filter((line) => !/역류교환|곤충의|곤충은/.test(line)),
    loot: game.loot && { ...game.loot, emoji: '🫧', name: '폐포의 숨결', summary: '척추동물은 폐에 공기를 보내는 방식이 다르다. 포유동물의 폐포는 기체가 오가는 표면적을 넓힌다.' },
  };
  return game;
}
