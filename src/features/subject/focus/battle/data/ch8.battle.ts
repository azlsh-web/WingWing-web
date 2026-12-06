/** 생명과학 8장(종분화와 대진화) 기출·전범위 기반 순수 OX + 전리품 도감 데이터 (42개 세부 개념 100% 반영) */
import type { ChapterBattlePack } from '../types';

export const ch8BattlePack: ChapterBattlePack = {
  "chapterId": "8",
  "nodeBosses": {
    "8-species-concepts": {
      "nodeId": "8-species-concepts",
      "name": "극락조 종 판별관",
      "subtitle": "세 가지 종 개념의 심사관",
      "avatarEmoji": "🦜",
      "themeColor": "#60a5fa",
      "introLine": "‘종을 구분하는 세 기준’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘종을 구분하는 세 기준’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-species-concepts",
        "name": "극락조 종 판별 렌즈",
        "emoji": "🔎",
        "rarity": "rare",
        "summary": "생물학적 종(마이어) = 자연 교배 + 생식력 있는 자손 + 격리 · 잡종 출생만으로 같은 종 X"
      }
    },
    "8-subspecies": {
      "nodeId": "8-subspecies",
      "name": "쥐뱀 다섯 쌍둥이",
      "subtitle": "지역 변이와 아종 경계의 수호자",
      "avatarEmoji": "🐍",
      "themeColor": "#34d399",
      "introLine": "‘지역 변이, 아종, 종분화’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘지역 변이, 아종, 종분화’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-subspecies",
        "name": "북미 쥐뱀 오색 비늘",
        "emoji": "🦎",
        "rarity": "common",
        "summary": "뚜렷한 지역형 ≠ 별개 종 · 분포 중첩지 교배·중간 형태 O → 아종, 생식적 격리 → 종분화"
      }
    },
    "8-isolation-overview": {
      "nodeId": "8-isolation-overview",
      "name": "수정란 국경수비대",
      "subtitle": "접합 전·후 격리 경계의 문지기",
      "avatarEmoji": "🚧",
      "themeColor": "#f87171",
      "introLine": "‘접합 전·후 격리의 경계’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘접합 전·후 격리의 경계’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-isolation-overview",
        "name": "수정란 경계 통행패",
        "emoji": "🚧",
        "rarity": "common",
        "summary": "격리기구(RIM) 기준 = 수정란 형성 전/후 · 교배 시도 ≠ 수정란 O · 전후 동시 작용 O"
      }
    },
    "8-prezygotic": {
      "nodeId": "8-prezygotic",
      "name": "반딧불 오관문 수문장",
      "subtitle": "생태·시간·행동·기계·배우자 격리의 관리자",
      "avatarEmoji": "🐝",
      "themeColor": "#facc15",
      "introLine": "‘접합 전 격리의 다섯 관문’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘접합 전 격리의 다섯 관문’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-prezygotic",
        "name": "오관문 반딧불 초롱",
        "emoji": "🏮",
        "rarity": "epic",
        "summary": "접합 전 5관문: 생태(서식지)·시간(시기)·행동(구애 신호)·기계(구조)·배우자(수정 실패)"
      }
    },
    "8-postzygotic": {
      "nodeId": "8-postzygotic",
      "name": "노새 63번 문지기",
      "subtitle": "생존불능·불임·붕괴의 심판관",
      "avatarEmoji": "🦓",
      "themeColor": "#c084fc",
      "introLine": "‘접합 후 격리의 세 실패 지점’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘접합 후 격리의 세 실패 지점’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-postzygotic",
        "name": "홀수 염색체 63번 열쇠",
        "emoji": "🗝️",
        "rarity": "rare",
        "summary": "생존불능(배아/어린 시기 저하) · 불임(F₁ 번식 실패, 노새 2n=63) · 붕괴(F₂·후대 저하)"
      }
    },
    "8-geography": {
      "nodeId": "8-geography",
      "name": "파나마 놀래기 군주",
      "subtitle": "이소적·동소적 분화의 지리학자",
      "avatarEmoji": "🐠",
      "themeColor": "#38bdf8",
      "introLine": "‘이소적 종분화와 동소적 종분화’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘이소적 종분화와 동소적 종분화’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-geography",
        "name": "파나마 지협 해도",
        "emoji": "🗺️",
        "rarity": "rare",
        "summary": "이소적(장벽 O, 파나마 놀래기) vs 동소적(장벽 X, 사과파리) · 재접촉 시 격리 확인 필수"
      }
    },
    "8-polyploidy": {
      "nodeId": "8-polyploidy",
      "name": "4배체 염색체 연금술사",
      "subtitle": "배우자 벌 수 계산의 시험관",
      "avatarEmoji": "🧬",
      "themeColor": "#a78bfa",
      "introLine": "‘배수성에 의한 동소적 격리’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘배수성에 의한 동소적 격리’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-polyploidy",
        "name": "삼배체 홀수 프리즘",
        "emoji": "💎",
        "rarity": "epic",
        "summary": "배수체 교배는 배우자 벌 수로 계산! 4배체(2벌) × 2배체(1벌) → 3배체(감수분열 곤란)"
      }
    },
    "8-fossils": {
      "nodeId": "8-fossils",
      "name": "영구동토 매머드 감시자",
      "subtitle": "퇴적층과 간접 추론의 고생물학자",
      "avatarEmoji": "🦣",
      "themeColor": "#fbbf24",
      "introLine": "‘화석의 보존과 직접·간접 정보’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘화석의 보존과 직접·간접 정보’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-fossils",
        "name": "호박 속 고대 화석편",
        "emoji": "🦴",
        "rarity": "common",
        "summary": "화석 직접 증거 = 구조·형태·흔적 · 행동·후각·식생은 간접 추론 · 보존 편향으로 빈틈 존재"
      }
    },
    "8-geological-time": {
      "nodeId": "8-geological-time",
      "name": "고대 지층 석판 수호자",
      "subtitle": "상대 연대와 지질 시대의 기록관",
      "avatarEmoji": "🪨",
      "themeColor": "#94a3b8",
      "introLine": "‘상대 연대와 지질 연대표’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘상대 연대와 지질 연대표’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-geological-time",
        "name": "지질 연대표 석판",
        "emoji": "🕰️",
        "rarity": "rare",
        "summary": "지층 순서 = 상대 연대(역전 확인, 연수 계산 X) · 선캄브리아→고생대→중생대→신생대"
      }
    },
    "8-half-life": {
      "nodeId": "8-half-life",
      "name": "탄소-14 반감기 시계공",
      "subtitle": "절대 연대 계산의 수호자",
      "avatarEmoji": "⚛️",
      "themeColor": "#22d3ee",
      "introLine": "‘방사성 연대측정과 반감기’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘방사성 연대측정과 반감기’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-half-life",
        "name": "방사성 동위원소 크로노미터",
        "emoji": "⏱️",
        "rarity": "epic",
        "summary": "매 반감기마다 남은 양의 절반(25%=2회, 12.5%=3회) · ¹⁴C 5,730년(7만 년 이내)"
      }
    },
    "8-plate-tectonics": {
      "nodeId": "8-plate-tectonics",
      "name": "판게아 대륙 분열자",
      "subtitle": "암석권 이동과 생물 분포의 조율자",
      "avatarEmoji": "🌋",
      "themeColor": "#fb7185",
      "introLine": "‘판의 이동과 생물 분포 변화’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘판의 이동과 생물 분포 변화’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-plate-tectonics",
        "name": "판게아 암석권 파편",
        "emoji": "🪨",
        "rarity": "common",
        "summary": "판(암석권) = 지각 + 최상부 맨틀 · 판게아→로레이시아·곤드와나 → 해류·기후·분포 변화"
      }
    },
    "8-convergence": {
      "nodeId": "8-convergence",
      "name": "유선형 삼중주 수호수",
      "subtitle": "상어·펭귄·돌고래 수렴 판독관",
      "avatarEmoji": "🦈",
      "themeColor": "#38bdf8",
      "introLine": "‘수렴진화와 상동·상사 판정’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘수렴진화와 상동·상사 판정’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-convergence",
        "name": "유선형 상사·상동 감별기",
        "emoji": "🐬",
        "rarity": "rare",
        "summary": "상동 = 공통 기원(기능 달라도 O) · 상사 = 독립 기원 + 기능·외형 유사(수렴진화)"
      }
    },
    "8-horse": {
      "nodeId": "8-horse",
      "name": "에쿠우스 분기 기수",
      "subtitle": "말 화석 가지치기의 전령",
      "avatarEmoji": "🐎",
      "themeColor": "#f59e0b",
      "introLine": "‘말의 분기와 형태 변화의 경향’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘말의 분기와 형태 변화의 경향’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-horse",
        "name": "에쿠우스 분기 편자",
        "emoji": "🧲",
        "rarity": "common",
        "summary": "말의 진화 = 여러 계통 공존 분기 모형(남은 속 Equus) · 크기·복잡성 증가는 보편 법칙 X"
      }
    },
    "8-tempo": {
      "nodeId": "8-tempo",
      "name": "계단식 정체 심판관",
      "subtitle": "점진주의와 단속평형의 속도 측정관",
      "avatarEmoji": "⏱️",
      "themeColor": "#818cf8",
      "introLine": "‘점진주의와 단속평형’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘점진주의와 단속평형’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-tempo",
        "name": "단속평형 계단 그래프",
        "emoji": "📊",
        "rarity": "rare",
        "summary": "점진주의(연속 변화) vs 단속평형(긴 형태 정체 + 짧은 급변) · 정체 ≠ 유전 변화 0"
      }
    },
    "8-diversity": {
      "nodeId": "8-diversity",
      "name": "대멸종 운석과 핀치 군주",
      "subtitle": "멸종과 적응방산 파동의 지배자",
      "avatarEmoji": "☄️",
      "themeColor": "#ef4444",
      "introLine": "‘적응방산·멸종과 다양성 회복’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘적응방산·멸종과 다양성 회복’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-diversity",
        "name": "백악기 운석과 핀치 부리",
        "emoji": "🐦",
        "rarity": "epic",
        "summary": "멸종 직접 효과 = 다양성 감소(페름기 말 85%↑ 최대) · 빈 지위 후속 효과 = 적응방산"
      }
    },
    "8-evo-devo": {
      "nodeId": "8-evo-devo",
      "name": "호미오 앞뒤축 설계자",
      "subtitle": "진화발달생물학의 스위치 관리자",
      "avatarEmoji": "🐛",
      "themeColor": "#a855f7",
      "introLine": "‘진화발달생물학과 호미오 유전자’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘진화발달생물학과 호미오 유전자’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-evo-devo",
        "name": "Hox 앞뒤축 스위치 모듈",
        "emoji": "🎛️",
        "rarity": "rare",
        "summary": "호미오(Hox) 유전자 = 다른 유전자 발현 조절 전사인자 암호화 → 위치·시기 변화로 큰 체형 변화"
      }
    },
    "8-systematics": {
      "nodeId": "8-systematics",
      "name": "계통수 서기관",
      "subtitle": "진화사 재건과 분류학의 기록관",
      "avatarEmoji": "🌿",
      "themeColor": "#4ade80",
      "introLine": "‘진화사 재건과 분류학’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘진화사 재건과 분류학’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-systematics",
        "name": "계통수 가설 양피지",
        "emoji": "🌳",
        "rarity": "common",
        "summary": "계통 = 생물군의 진화 역사 · 계통수 = 관계 가설 · 분류학 = 동정→명명→배열"
      }
    },
    "8-linnaeus": {
      "nodeId": "8-linnaeus",
      "name": "린네 이명법 대법관",
      "subtitle": "학명 규칙과 분류계급의 집행관",
      "avatarEmoji": "📜",
      "themeColor": "#facc15",
      "introLine": "‘이명법과 분류계급’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘이명법과 분류계급’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-linnaeus",
        "name": "린네 황금 만년필",
        "emoji": "✒️",
        "rarity": "rare",
        "summary": "이명법 = 속명(대) + 종소명(소) 기울임(종소명 단독 X) · 영역→계→문→강→목→과→속→종"
      }
    },
    "8-characters": {
      "nodeId": "8-characters",
      "name": "나무개구리 울음 성악가",
      "subtitle": "형태형질과 행동형질의 감별사",
      "avatarEmoji": "🐸",
      "themeColor": "#22c55e",
      "introLine": "‘형태형질과 행동형질’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘형태형질과 행동형질’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-characters",
        "name": "나무개구리 울음 파형기",
        "emoji": "🎵",
        "rarity": "common",
        "summary": "외형 유사 ≠ 같은 종 · 형태형질(화석 비교 강점) + 행동형질(나무개구리 구애 울음) 종합"
      }
    },
    "8-molecular-phylogeny": {
      "nodeId": "8-molecular-phylogeny",
      "name": "rRNA 삼영역 해독가",
      "subtitle": "분자계통학과 생명의 세 영역 수호자",
      "avatarEmoji": "🔬",
      "themeColor": "#60a5fa",
      "introLine": "‘분자계통학과 생명의 세 영역’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘분자계통학과 생명의 세 영역’의 모든 세부 개념 OX를 완료했어요!",
      "loot": {
        "id": "loot-8-molecular-phylogeny",
        "name": "우즈 rRNA 삼영역 칩",
        "emoji": "🧪",
        "rarity": "epic",
        "summary": "PCR 증폭 → 상동 서열 정렬·동일 조건 비교 · 우즈 rRNA 3영역(고세균 ↔ 진핵생물 더 가까움)"
      }
    }
  },
  "nodeQuestions": {
    "8-species-concepts": [
      {
        "id": "8-species-concepts-ox-1",
        "nodeId": "8-species-concepts",
        "conceptKey": "a01",
        "attackType": "normal",
        "prompt": "형태학적 종 개념은 실제 교배를 관찰하기 어려운 표본에도 형태가 남아 있으면 적용할 수 있다.",
        "answer": true,
        "explanation": "형태 자료를 비교하는 접근이라 실제 번식 결과가 꼭 필요하지 않아요.",
        "bossTalk": {
          "tauntOnWrong": "형태를 재는 기준과 실제 교배를 보는 기준을 구분해요.",
          "hintOnCenter": "형태를 재는 기준과 실제 교배를 보는 기준을 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-species-concepts-ox-2",
        "nodeId": "8-species-concepts",
        "conceptKey": "a01",
        "attackType": "normal",
        "prompt": "화석 종을 동정할 때 관찰하거나 측정할 수 있는 형태를 기준으로 삼을 수 있어요.",
        "answer": true,
        "explanation": "형태학적 종개념은 화석처럼 교배를 확인하기 어려운 경우에도 쓸 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "화석에 남은 형태 형질도 종을 구분하는 자료가 돼요.",
          "hintOnCenter": "화석에 남은 형태 형질도 종을 구분하는 자료가 돼요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-species-concepts-ox-3",
        "nodeId": "8-species-concepts",
        "conceptKey": "a02",
        "attackType": "normal",
        "prompt": "생물학적 종 개념은 겉모습이 같다는 사실만으로 같은 종임을 결정한다.",
        "answer": false,
        "explanation": "자연에서 교배하고 번식 가능한 자손을 낳는지를 봐요.",
        "bossTalk": {
          "tauntOnWrong": "구조의 닮음만으로 번식 조건까지 알 수 있는지 확인해요.",
          "hintOnCenter": "구조의 닮음만으로 번식 조건까지 알 수 있는지 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-species-concepts-ox-4",
        "nodeId": "8-species-concepts",
        "conceptKey": "a02",
        "attackType": "normal",
        "prompt": "같은 종에 속하는 개체군 사이에서 유전자 확산이 일어나면 그 종을 하나의 큰 유전자 풀로 볼 수 있어요.",
        "answer": true,
        "explanation": "교배를 통해 유전 정보가 개체군 사이를 오갈 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "유전자 확산이 일어나면 여러 개체군의 유전자 풀이 서로 이어져요.",
          "hintOnCenter": "유전자 확산이 일어나면 여러 개체군의 유전자 풀이 서로 이어져요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "8-species-concepts-ox-5",
        "nodeId": "8-species-concepts",
        "conceptKey": "a03",
        "attackType": "normal",
        "prompt": "번식이 무성으로만 일어나는 집단에서는 서로 교배할 수 있는지가 종의 실용적 판정 기준이 되기 어렵다.",
        "answer": true,
        "explanation": "무성생식에서는 관찰하고자 하는 교배 과정이 없어요.",
        "bossTalk": {
          "tauntOnWrong": "다른 종 구분 접근이 필요할 수 있는 사례예요.",
          "hintOnCenter": "다른 종 구분 접근이 필요할 수 있는 사례예요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-species-concepts-ox-6",
        "nodeId": "8-species-concepts",
        "conceptKey": "a03",
        "attackType": "normal",
        "prompt": "무성생식하는 세균을 분류할 때는 자연 상태에서 서로 교배할 수 있는지를 확인하기 쉬워요.",
        "answer": false,
        "explanation": "교배를 전제로 하는 생물학적 종개념은 무성생식 생물에 적용하기 어려워요.",
        "bossTalk": {
          "tauntOnWrong": "무성생식하는 세균에는 교배 가능성을 기준으로 삼기 어려워요.",
          "hintOnCenter": "무성생식하는 세균에는 교배 가능성을 기준으로 삼기 어려워요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-species-concepts-ox-7",
        "nodeId": "8-species-concepts",
        "conceptKey": "a04",
        "attackType": "normal",
        "prompt": "계통발생적 종 개념은 분기 관계를 그리지 않고 현재 체중만으로 모든 생물을 분류한다.",
        "answer": false,
        "explanation": "형태와 유전자 자료로 재구성한 계통과 분기된 작은 무리를 봐요.",
        "bossTalk": {
          "tauntOnWrong": "측정 자료 하나와 진화 관계를 재구성하는 절차를 구분해요.",
          "hintOnCenter": "측정 자료 하나와 진화 관계를 재구성하는 절차를 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-species-concepts-ox-8",
        "nodeId": "8-species-concepts",
        "conceptKey": "a04",
        "attackType": "normal",
        "prompt": "계통발생적 종개념은 계통수의 가장 큰 가지를 각각 한 종으로 봐요.",
        "answer": false,
        "explanation": "큰 가지에는 여러 작은 가지와 여러 종이 포함될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "한 종은 계통수에서 가장 작은 가지에 해당해요.",
          "hintOnCenter": "한 종은 계통수에서 가장 작은 가지에 해당해요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-subspecies": [
      {
        "id": "8-subspecies-ox-1",
        "nodeId": "8-subspecies",
        "conceptKey": "a05",
        "attackType": "normal",
        "prompt": "한 조상 집단이 둘 이상의 독립 계통으로 갈라지는 과정은 종분화를 연구하는 예에 해당한다.",
        "answer": true,
        "explanation": "공통 조상에서 갈라지고 집단 사이 격리가 생기는 과정에 주목해요.",
        "bossTalk": {
          "tauntOnWrong": "한 계통의 겉모양 변화만 관찰했는지 갈래가 나뉘었는지 확인해요.",
          "hintOnCenter": "한 계통의 겉모양 변화만 관찰했는지 갈래가 나뉘었는지 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-subspecies-ox-2",
        "nodeId": "8-subspecies",
        "conceptKey": "a05",
        "attackType": "normal",
        "prompt": "종분화는 한 조상 계통에서 둘 이상의 종이 갈라지는 과정이에요.",
        "answer": true,
        "explanation": "하나의 계통에서 여러 종으로 갈라지는 것이 종분화예요.",
        "bossTalk": {
          "tauntOnWrong": "종분화는 조상 계통이 둘 이상의 종으로 나뉘는 과정이에요.",
          "hintOnCenter": "종분화는 조상 계통이 둘 이상의 종으로 나뉘는 과정이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-subspecies-ox-3",
        "nodeId": "8-subspecies",
        "conceptKey": "a06",
        "attackType": "normal",
        "prompt": "지역별 형태 차이가 나타난 두 집단은 서로 계속 번식해도 항상 서로 다른 생물학적 종이다.",
        "answer": false,
        "explanation": "지역적 변이나 아종은 번식 가능한 하나의 종 안에서도 나타날 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "공간에 따른 차이와 생식적 격리를 따로 봐요.",
          "hintOnCenter": "공간에 따른 차이와 생식적 격리를 따로 봐요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-subspecies-ox-4",
        "nodeId": "8-subspecies",
        "conceptKey": "a06",
        "attackType": "normal",
        "prompt": "멀리 떨어진 개체군일수록 유전자 교류가 활발해서 지역에 따른 표현형 차이가 줄어들어요.",
        "answer": false,
        "explanation": "유전자 확산이 적고 환경이 다르면 개체군의 표현형도 서로 달라질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "멀리 떨어진 개체군 사이에는 유전자 확산이 거의 일어나지 않을 수 있어요.",
          "hintOnCenter": "멀리 떨어진 개체군 사이에는 유전자 확산이 거의 일어나지 않을 수 있어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-isolation-overview": [
      {
        "id": "8-isolation-overview-ox-1",
        "nodeId": "8-isolation-overview",
        "conceptKey": "b01",
        "attackType": "normal",
        "prompt": "교배가 일어나도 자손이 불임이면 유전자 풀이 섞이는 데 장벽이 된다.",
        "answer": true,
        "explanation": "생식 장벽은 수정이나 성체 성장 뒤에도 작동할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "교배 성립 여부와 이후 자손이 번식하는지를 각각 봐요.",
          "hintOnCenter": "교배 성립 여부와 이후 자손이 번식하는지를 각각 봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-isolation-overview-ox-2",
        "nodeId": "8-isolation-overview",
        "conceptKey": "b01",
        "attackType": "normal",
        "prompt": "접합 전 격리와 접합 후 격리는 같은 두 종 사이에서 함께 작용할 수 있어요.",
        "answer": true,
        "explanation": "수정 전에 일부 교배가 막혀도 수정에 성공한 경우에는 수정 뒤의 장벽이 또 작용할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "두 격리기구는 작용하는 시점이 달라 서로 배타적이지 않아요.",
          "hintOnCenter": "두 격리기구는 작용하는 시점이 달라 서로 배타적이지 않아요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-isolation-overview-ox-3",
        "nodeId": "8-isolation-overview",
        "conceptKey": "b01",
        "attackType": "normal",
        "prompt": "두 종의 개체가 실제로 교배를 시도했다면 수정란 형성 여부와 관계없이 모두 접합 후 격리로 분류한다.",
        "answer": false,
        "explanation": "접합 전 격리와 접합 후 격리의 기준선은 교배 시도 여부가 아니라 수정란(접합자)이 형성되었는지 여부예요.",
        "bossTalk": {
          "tauntOnWrong": "접합 전·후를 가르는 정확한 경계 시점이 수정란 형성 이전인지 이후인지 확인해 보세요.",
          "hintOnCenter": "접합 전·후를 가르는 정확한 경계 시점이 수정란 형성 이전인지 이후인지 확인해 보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      }
    ],
    "8-prezygotic": [
      {
        "id": "8-prezygotic-ox-1",
        "nodeId": "8-prezygotic",
        "conceptKey": "b02",
        "attackType": "normal",
        "prompt": "같은 지역에서도 서로 다른 서식지를 사용하면 두 집단이 만날 기회가 낮아질 수 있다.",
        "answer": true,
        "explanation": "지리적 지역이 겹쳐도 실제로 머무는 장소가 다를 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "시기 차이 대신 어디서 만나는지를 확인해요.",
          "hintOnCenter": "시기 차이 대신 어디서 만나는지를 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-prezygotic-ox-2",
        "nodeId": "8-prezygotic",
        "conceptKey": "b02",
        "attackType": "normal",
        "prompt": "같은 지역에 사는 두 종이 서로 다른 서식지를 써서 만나지 않는 경우는 시간적 격리예요.",
        "answer": false,
        "explanation": "생태적 격리는 한 지역 안에서도 서로 다른 서식지를 이용할 때 작용할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "서식지가 달라 만나지 않는 경우는 생태적 격리예요.",
          "hintOnCenter": "서식지가 달라 만나지 않는 경우는 생태적 격리예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-prezygotic-ox-3",
        "nodeId": "8-prezygotic",
        "conceptKey": "b03",
        "attackType": "normal",
        "prompt": "옆에 자라는 식물 집단의 꽃이 피는 때가 겹치지 않으면 지역 장벽 없이도 유전자 교류가 줄 수 있다.",
        "answer": true,
        "explanation": "수정하기 전 생식 가능한 시기가 어긋나 있어요.",
        "bossTalk": {
          "tauntOnWrong": "밤 길이라는 단서에서 핵심은 실제 번식 시기예요.",
          "hintOnCenter": "밤 길이라는 단서에서 핵심은 실제 번식 시기예요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-prezygotic-ox-4",
        "nodeId": "8-prezygotic",
        "conceptKey": "b03",
        "attackType": "normal",
        "prompt": "같은 서식지에서 살더라도 교배하는 시간이 다르면 시간적 격리가 일어날 수 있어요.",
        "answer": true,
        "explanation": "교배 시기가 겹치지 않으면 한 장소에 살아도 서로 교배하기 어려워요.",
        "bossTalk": {
          "tauntOnWrong": "시간적 격리는 다른 서식지로 나뉘어야만 일어나는 현상이 아니에요.",
          "hintOnCenter": "시간적 격리는 다른 서식지로 나뉘어야만 일어나는 현상이 아니에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "8-prezygotic-ox-5",
        "nodeId": "8-prezygotic",
        "conceptKey": "b04",
        "attackType": "normal",
        "prompt": "두 집단이 짝을 알아보는 신호가 다르다는 관측은 잡종 생존불능을 직접 지지한다.",
        "answer": false,
        "explanation": "짝을 알아보지 못하면 수정에 도달하기 전 장벽이에요.",
        "bossTalk": {
          "tauntOnWrong": "태어난 잡종의 생존 결과와 짝 인식의 위치를 비교해요.",
          "hintOnCenter": "태어난 잡종의 생존 결과와 짝 인식의 위치를 비교해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-prezygotic-ox-6",
        "nodeId": "8-prezygotic",
        "conceptKey": "b04",
        "attackType": "normal",
        "prompt": "행동적 격리는 잡종이 태어난 뒤 부모 종과 다른 행동을 할 때 처음 작용해요.",
        "answer": false,
        "explanation": "행동적 격리는 서로 다른 구애 신호를 알아보지 못할 때 작용하는 접합 전 격리예요.",
        "bossTalk": {
          "tauntOnWrong": "행동적 격리는 짝을 고르는 과정에서 작용해 수정이 일어나기 전에 교배를 막아요.",
          "hintOnCenter": "행동적 격리는 짝을 고르는 과정에서 작용해 수정이 일어나기 전에 교배를 막아요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-prezygotic-ox-7",
        "nodeId": "8-prezygotic",
        "conceptKey": "b05",
        "attackType": "normal",
        "prompt": "구애가 성립해도 생식기관 구조가 맞지 않아 교배 자체가 불가능하면 기계적 격리일 수 있다.",
        "answer": true,
        "explanation": "짝을 받아들이는 행동 다음의 물리적 접촉 단계에서 막혀요.",
        "bossTalk": {
          "tauntOnWrong": "신호가 다른 경우와 접촉 구조가 맞지 않는 경우를 구분해요.",
          "hintOnCenter": "신호가 다른 경우와 접촉 구조가 맞지 않는 경우를 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-prezygotic-ox-8",
        "nodeId": "8-prezygotic",
        "conceptKey": "b05",
        "attackType": "normal",
        "prompt": "몸의 구조가 달라 교배할 수 없으면 기계적 격리의 사례예요.",
        "answer": true,
        "explanation": "생식기관이 서로 맞지 않는 것은 물리적인 장벽이에요.",
        "bossTalk": {
          "tauntOnWrong": "기계적 격리는 구조 차이 때문에 수정 전에 작용할 수 있어요.",
          "hintOnCenter": "기계적 격리는 구조 차이 때문에 수정 전에 작용할 수 있어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "8-prezygotic-ox-9",
        "nodeId": "8-prezygotic",
        "conceptKey": "b06",
        "attackType": "normal",
        "prompt": "다른 종의 난자와 정자가 만나도 수정이 되지 않는 경우는 접합 후 격리다.",
        "answer": false,
        "explanation": "접합이 일어나기 전에 실패하는 배우자 격리예요.",
        "bossTalk": {
          "tauntOnWrong": "장벽 이름을 고르기 전에 수정란이 형성됐는지 확인해요.",
          "hintOnCenter": "장벽 이름을 고르기 전에 수정란이 형성됐는지 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-prezygotic-ox-10",
        "nodeId": "8-prezygotic",
        "conceptKey": "b06",
        "attackType": "normal",
        "prompt": "체외수정하는 서로 다른 두 종의 정자와 난자가 물속에서 서로 닿으면 반드시 수정이 일어난다.",
        "answer": false,
        "explanation": "같은 물에서 정자와 난자가 닿아도 다른 종의 배우자 표면을 인식하지 못할 수 있어요. 이렇게 접촉 뒤에도 배우자의 결합이 막히는 경우가 배우자 격리예요.",
        "bossTalk": {
          "tauntOnWrong": "이 진술은 배우자가 접촉하는 단계에 주목해요. 개념 박스에서 체외수정 때 배우자 표면을 인식하는 단계도 함께 확인해 보세요.",
          "hintOnCenter": "이 진술은 배우자가 접촉하는 단계에 주목해요. 개념 박스에서 체외수정 때 배우자 표면을 인식하는 단계도 함께 확인해 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "8-postzygotic": [
      {
        "id": "8-postzygotic-ox-1",
        "nodeId": "8-postzygotic",
        "conceptKey": "b07",
        "attackType": "normal",
        "prompt": "교배 뒤 배가 만들어졌으나 발생 중에 죽는 것은 접합 이후 장벽의 예다.",
        "answer": true,
        "explanation": "수정은 확인됐고 생존 단계에서 처음 문제가 생겼어요.",
        "bossTalk": {
          "tauntOnWrong": "수정란·성체·번식 중 어떤 단계인지 보면 돼요.",
          "hintOnCenter": "수정란·성체·번식 중 어떤 단계인지 보면 돼요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-postzygotic-ox-2",
        "nodeId": "8-postzygotic",
        "conceptKey": "b07",
        "attackType": "normal",
        "prompt": "잡종 생존불능은 배 발생 중뿐 아니라 잡종이 태어난 직후나 어릴 때도 나타날 수 있어요.",
        "answer": true,
        "explanation": "잡종 생존불능에는 발생 중에 죽는 경우와 어릴 때 죽는 경우가 포함돼요.",
        "bossTalk": {
          "tauntOnWrong": "살아 태어났더라도 초기 생존이 어려우면 잡종 생존불능에 해당할 수 있어요.",
          "hintOnCenter": "살아 태어났더라도 초기 생존이 어려우면 잡종 생존불능에 해당할 수 있어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-postzygotic-ox-3",
        "nodeId": "8-postzygotic",
        "conceptKey": "b08",
        "attackType": "normal",
        "prompt": "정상적으로 자란 F1 잡종이 자손을 남기지 못한 경우를 F2 잡종 붕괴라 한다.",
        "answer": false,
        "explanation": "첫 세대가 번식하지 못했으므로 잡종 불임의 경우예요.",
        "bossTalk": {
          "tauntOnWrong": "F2가 만들어졌는지부터 확인해요.",
          "hintOnCenter": "F2가 만들어졌는지부터 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-postzygotic-ox-4",
        "nodeId": "8-postzygotic",
        "conceptKey": "b08",
        "attackType": "normal",
        "prompt": "잡종이 불임이면 성체까지 건강하게 자랄 수 없어요.",
        "answer": false,
        "explanation": "노새처럼 건강하게 자라면서도 대개 번식하지 못하는 잡종이 있어요.",
        "bossTalk": {
          "tauntOnWrong": "잡종 불임은 생식세포 형성이나 번식의 문제를 가리켜요.",
          "hintOnCenter": "잡종 불임은 생식세포 형성이나 번식의 문제를 가리켜요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "8-postzygotic-ox-5",
        "nodeId": "8-postzygotic",
        "conceptKey": "b09",
        "attackType": "normal",
        "prompt": "F1 잡종은 번식할 수 있지만 그 자손의 생존이 크게 떨어지면 잡종 붕괴에 해당할 수 있다.",
        "answer": true,
        "explanation": "부모종 뒤 첫 세대보다 이후 세대에서 문제가 나타나는 것이 기준이에요.",
        "bossTalk": {
          "tauntOnWrong": "F1이 정상 번식했다는 조건이 중요해요.",
          "hintOnCenter": "F1이 정상 번식했다는 조건이 중요해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-postzygotic-ox-6",
        "nodeId": "8-postzygotic",
        "conceptKey": "b09",
        "attackType": "normal",
        "prompt": "잡종 붕괴는 첫 잡종끼리 교배할 때뿐 아니라 첫 잡종이 부모 종과 교배할 때도 나타날 수 있어요.",
        "answer": true,
        "explanation": "두 교배 방식 모두 다음 세대에서 생존력이나 번식력이 떨어질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "잡종 붕괴는 첫 잡종과 부모 종 사이의 교배 뒤에도 나타날 수 있어요.",
          "hintOnCenter": "잡종 붕괴는 첫 잡종과 부모 종 사이의 교배 뒤에도 나타날 수 있어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "8-geography": [
      {
        "id": "8-geography-ox-1",
        "nodeId": "8-geography",
        "conceptKey": "c01",
        "attackType": "normal",
        "prompt": "이소적 종분화와 동소적 종분화는 처음부터 둘 다 물리 장벽을 필요로 한다.",
        "answer": false,
        "explanation": "동소적 분화에서는 겹치는 공간 안에서도 번식 장벽이 진화할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "이소와 동소의 이름과 처음 놓인 공간을 연결해요.",
          "hintOnCenter": "이소와 동소의 이름과 처음 놓인 공간을 연결해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-geography-ox-2",
        "nodeId": "8-geography",
        "conceptKey": "c01",
        "attackType": "normal",
        "prompt": "동소적 종분화는 반드시 서로 다른 장소로 나뉜 개체군에서 일어나요.",
        "answer": false,
        "explanation": "동소적 종분화는 같은 장소에 있는 집단에서 일어나요.",
        "bossTalk": {
          "tauntOnWrong": "다른 장소로 나뉘는 것은 이소적 종분화의 지리적 조건이에요.",
          "hintOnCenter": "다른 장소로 나뉘는 것은 이소적 종분화의 지리적 조건이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-geography-ox-3",
        "nodeId": "8-geography",
        "conceptKey": "c02",
        "attackType": "normal",
        "prompt": "지리적 장벽으로 유전자 교류가 먼저 줄어든 뒤 다른 선택압과 우연한 변화가 누적될 수 있다.",
        "answer": true,
        "explanation": "공간 분리는 집단이 따로 변화할 환경을 만들어요.",
        "bossTalk": {
          "tauntOnWrong": "물리 분리와 생식적 분리를 같은 순간으로 보지 않아요.",
          "hintOnCenter": "물리 분리와 생식적 분리를 같은 순간으로 보지 않아요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-geography-ox-4",
        "nodeId": "8-geography",
        "conceptKey": "c02",
        "attackType": "normal",
        "prompt": "이소적 종분화는 작은 개체군이 원래 종의 주 분포지에서 떨어질 때도 일어날 수 있어요.",
        "answer": true,
        "explanation": "큰 개체군이 장벽으로 둘로 갈라지는 경우 외에 작은 집단이 떨어져 나가는 경우에도 분화할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "작은 집단의 분리도 유전자 확산을 막는 지리적 격리가 될 수 있어요.",
          "hintOnCenter": "작은 집단의 분리도 유전자 확산을 막는 지리적 격리가 될 수 있어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "8-geography-ox-5",
        "nodeId": "8-geography",
        "conceptKey": "c03",
        "attackType": "normal",
        "prompt": "파나마 지협의 형성은 바다 생물이 이어 다니던 길을 나누는 지리적 사건이 될 수 있다.",
        "answer": true,
        "explanation": "육지 장벽 양쪽의 관련 종을 비교하면 분리를 연구할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "사례에서 장벽이 육지 생물과 바다 생물에게 주는 영향을 구분해요.",
          "hintOnCenter": "사례에서 장벽이 육지 생물과 바다 생물에게 주는 영향을 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-geography-ox-6",
        "nodeId": "8-geography",
        "conceptKey": "c03",
        "attackType": "normal",
        "prompt": "파나마 지협이 솟기 전에는 놀래기 조상 개체군이 살던 양쪽 바다가 이어져 있었어요.",
        "answer": true,
        "explanation": "지협이 솟으면서 이어져 있던 바다가 둘로 나뉘었어요.",
        "bossTalk": {
          "tauntOnWrong": "파나마 지협 사례에서는 새 물리적 장벽이 조상 개체군을 갈라놓았어요.",
          "hintOnCenter": "파나마 지협 사례에서는 새 물리적 장벽이 조상 개체군을 갈라놓았어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-geography-ox-7",
        "nodeId": "8-geography",
        "conceptKey": "c04",
        "attackType": "normal",
        "prompt": "같은 지역 안에서 각 집단이 자기 먹이 위에서만 짝을 만나도록 달라지면 교류가 줄 수 있다.",
        "answer": true,
        "explanation": "물리적 장벽 없이 짝짓기 장소·선택이 달라질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "서로를 만날 수 있는 공간과 실제 교류 정도를 따로 확인해요.",
          "hintOnCenter": "서로를 만날 수 있는 공간과 실제 교류 정도를 따로 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-geography-ox-8",
        "nodeId": "8-geography",
        "conceptKey": "c04",
        "attackType": "normal",
        "prompt": "동소적 종분화에서는 먼저 물리적 장벽이 생겨야 하위 집단이 갈라질 수 있어요.",
        "answer": false,
        "explanation": "동소적 종분화에서는 지리적 장벽 없이 하위 집단 사이에 생식적 격리가 진화할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "물리적 장벽을 출발점으로 하는 설명은 이소적 종분화에 해당해요.",
          "hintOnCenter": "물리적 장벽을 출발점으로 하는 설명은 이소적 종분화에 해당해요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-polyploidy": [
      {
        "id": "8-polyploidy-ox-1",
        "nodeId": "8-polyploidy",
        "conceptKey": "c05",
        "attackType": "normal",
        "prompt": "배수성은 염색체 한 개만 추가되고 염색체 벌수에는 변화가 없다는 뜻이다.",
        "answer": false,
        "explanation": "배수성은 염색체 전체 벌수가 세 벌 이상이 되는 것으로 정의돼요.",
        "bossTalk": {
          "tauntOnWrong": "특정 염색체 하나의 변화와 세트 전체의 변화를 구분해요.",
          "hintOnCenter": "특정 염색체 하나의 변화와 세트 전체의 변화를 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-polyploidy-ox-2",
        "nodeId": "8-polyploidy",
        "conceptKey": "c05",
        "attackType": "normal",
        "prompt": "염색체 한 벌을 세 벌 이상 갖는 배수성은 식물의 동소적 종분화에서 흔히 작용해요.",
        "answer": true,
        "explanation": "배수성으로 부모 종과 번식이 어려워지면 지리적 장벽 없이 새 종이 생길 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "식물에서 배수성은 같은 장소에서 생식적 격리가 생기는 일반적인 메커니즘이에요.",
          "hintOnCenter": "식물에서 배수성은 같은 장소에서 생식적 격리가 생기는 일반적인 메커니즘이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "8-fossils": [
      {
        "id": "8-fossils-ox-1",
        "nodeId": "8-fossils",
        "conceptKey": "d01",
        "attackType": "normal",
        "prompt": "발자국 화석은 과거 생물이 남긴 흔적으로 당시 활동을 추론하는 자료가 된다.",
        "answer": true,
        "explanation": "몸 자체가 남지 않아도 흔적이 물리적 증거가 될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "직접 관측한 흔적과 그 흔적으로 추론한 행동은 달라요.",
          "hintOnCenter": "직접 관측한 흔적과 그 흔적으로 추론한 행동은 달라요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-fossils-ox-2",
        "nodeId": "8-fossils",
        "conceptKey": "d01",
        "attackType": "normal",
        "prompt": "화석은 과거 생물의 몸 일부뿐 아니라 압착 흔적 같은 형태로도 남을 수 있어요.",
        "answer": true,
        "explanation": "과거 생명체가 남긴 물리적 흔적도 화석으로 보존될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "주형이나 압착 흔적도 과거 생명의 물리적 증거예요.",
          "hintOnCenter": "주형이나 압착 흔적도 과거 생명의 물리적 증거예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-fossils-ox-3",
        "nodeId": "8-fossils",
        "conceptKey": "d04",
        "attackType": "normal",
        "prompt": "화석의 형태만 알면 당시 개체의 모든 생활 습성을 반드시 정확하게 직접 관찰할 수 있다.",
        "answer": false,
        "explanation": "실제 형태와 흔적은 보이지만 행동이나 생태의 많은 부분은 간접 추론해요.",
        "bossTalk": {
          "tauntOnWrong": "증거에서 직접 보이는 것과 이를 바탕으로 알 수 있는 범위를 나누어요.",
          "hintOnCenter": "증거에서 직접 보이는 것과 이를 바탕으로 알 수 있는 범위를 나누어요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-fossils-ox-4",
        "nodeId": "8-fossils",
        "conceptKey": "d04",
        "attackType": "normal",
        "prompt": "화석의 크기와 형태를 비교하면 과거 생물의 구조가 특수한 용도에 맞게 변한 양상을 살펴볼 수 있어요.",
        "answer": true,
        "explanation": "화석에 남은 형태는 어떤 구조가 특수한 용도에 맞게 달라졌는지 보여 주는 단서예요.",
        "bossTalk": {
          "tauntOnWrong": "화석은 과거 생물의 크기와 형태를 직접 살필 수 있는 증거예요.",
          "hintOnCenter": "화석은 과거 생물의 크기와 형태를 직접 살필 수 있는 증거예요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-geological-time": [
      {
        "id": "8-geological-time-ox-1",
        "nodeId": "8-geological-time",
        "conceptKey": "d02",
        "attackType": "normal",
        "prompt": "뒤집히거나 교란되지 않은 퇴적층에서 위층이 아래층보다 원칙적으로 오래되었다.",
        "answer": false,
        "explanation": "아래쪽 퇴적층이 먼저 쌓였어요.",
        "bossTalk": {
          "tauntOnWrong": "지층이 바뀌지 않았다는 전제에서 쌓인 순서를 따져요.",
          "hintOnCenter": "지층이 바뀌지 않았다는 전제에서 쌓인 순서를 따져요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-geological-time-ox-2",
        "nodeId": "8-geological-time",
        "conceptKey": "d02",
        "attackType": "normal",
        "prompt": "뒤집히지 않은 지층에서는 아래 지층이 위 지층보다 나중에 쌓였어요.",
        "answer": false,
        "explanation": "지층 순서가 유지됐다면 아래 지층이 더 오래됐어요.",
        "bossTalk": {
          "tauntOnWrong": "아래 지층이 먼저 쌓이고 그 위에 나중 지층이 쌓여요.",
          "hintOnCenter": "아래 지층이 먼저 쌓이고 그 위에 나중 지층이 쌓여요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-geological-time-ox-3",
        "nodeId": "8-geological-time",
        "conceptKey": "d02",
        "attackType": "normal",
        "prompt": "교란이나 역전이 일어나지 않은 퇴적 지층에서는 아래쪽에 놓인 지층이 위쪽 지층보다 더 오래된 시기에 형성된 것으로 판단한다.",
        "answer": true,
        "explanation": "지층 누중의 원리에 따라 교란·역전이 없는 지층에서는 아래층일수록 더 오래된 상대 연대를 나타내요.",
        "bossTalk": {
          "tauntOnWrong": "퇴적물이 쌓이는 순서에서 어느 쪽 지층이 먼저 형성되었는지 확인해 보세요.",
          "hintOnCenter": "퇴적물이 쌓이는 순서에서 어느 쪽 지층이 먼저 형성되었는지 확인해 보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      }
    ],
    "8-half-life": [
      {
        "id": "8-half-life-ox-1",
        "nodeId": "8-half-life",
        "conceptKey": "d03",
        "attackType": "normal",
        "prompt": "반감기가 2천 년인 동위원소가 처음의 1/8만 남았다면 닫힌 계 가정에서 6천 년이 지났다.",
        "answer": true,
        "explanation": "세 번 반감하면 1/2, 1/4, 1/8이 돼요.",
        "bossTalk": {
          "tauntOnWrong": "한 번 지나면 남은 양이 절반이 되는 과정을 반복해요.",
          "hintOnCenter": "한 번 지나면 남은 양이 절반이 되는 과정을 반복해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-half-life-ox-2",
        "nodeId": "8-half-life",
        "conceptKey": "d03",
        "attackType": "normal",
        "prompt": "생물이 죽은 뒤에도 새 탄소가 들어와 몸속 탄소-14와 탄소-12의 비율을 일정하게 유지해요.",
        "answer": false,
        "explanation": "생물이 죽으면 탄소-14의 비율이 시간이 지나며 줄어요.",
        "bossTalk": {
          "tauntOnWrong": "죽은 뒤에는 새 탄소가 들어오지 않고 탄소-14가 붕괴해요.",
          "hintOnCenter": "죽은 뒤에는 새 탄소가 들어오지 않고 탄소-14가 붕괴해요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "8-plate-tectonics": [
      {
        "id": "8-plate-tectonics-ox-1",
        "nodeId": "8-plate-tectonics",
        "conceptKey": "d05",
        "attackType": "normal",
        "prompt": "서로 멀리 떨어진 대륙에서 나오기 어려운 생물의 화석이 함께 발견되면 과거 연결을 검토할 근거가 될 수 있다.",
        "answer": true,
        "explanation": "판이 이동하며 옛 분포와 현재의 위치가 달라질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "화석 분포를 오늘의 거리로만 해석해도 되는지 확인해요.",
          "hintOnCenter": "화석 분포를 오늘의 거리로만 해석해도 되는지 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-plate-tectonics-ox-2",
        "nodeId": "8-plate-tectonics",
        "conceptKey": "d05",
        "attackType": "normal",
        "prompt": "판구조론에서는 암석권의 판이 맨틀과 관계없이 한 위치에 고정되어 있다고 봐요.",
        "answer": false,
        "explanation": "암석권은 여러 판으로 나뉘고 각 판은 이동할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "판구조론은 맨틀 대류에 따라 판이 움직인다고 설명해요.",
          "hintOnCenter": "판구조론은 맨틀 대류에 따라 판이 움직인다고 설명해요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "8-convergence": [
      {
        "id": "8-convergence-ox-1",
        "nodeId": "8-convergence",
        "conceptKey": "d06",
        "attackType": "normal",
        "prompt": "서로 먼 관계의 두 생물이 유사 환경에서 독립적으로 비슷한 형태를 얻으면 반드시 상동이다.",
        "answer": false,
        "explanation": "공통 기원이 확인되지 않고 독립적으로 닮았다면 수렴의 단서예요.",
        "bossTalk": {
          "tauntOnWrong": "기능이 같은 것과 조상 구조가 같은 것을 따로 봐요.",
          "hintOnCenter": "기능이 같은 것과 조상 구조가 같은 것을 따로 봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-convergence-ox-2",
        "nodeId": "8-convergence",
        "conceptKey": "d06",
        "attackType": "normal",
        "prompt": "서로 가까운 친척이 아니어도 비슷한 환경에 적응하면서 비슷한 몸 모양이 각각 진화할 수 있어요.",
        "answer": true,
        "explanation": "먼 계통들이 비슷한 환경에서 독립적으로 닮아 가는 현상이 수렴진화예요.",
        "bossTalk": {
          "tauntOnWrong": "형태가 비슷해도 가까운 공통조상에서 그 특징을 물려받았다고 단정하기 어려워요.",
          "hintOnCenter": "형태가 비슷해도 가까운 공통조상에서 그 특징을 물려받았다고 단정하기 어려워요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "8-horse": [
      {
        "id": "8-horse-ox-1",
        "nodeId": "8-horse",
        "conceptKey": "e01",
        "attackType": "normal",
        "prompt": "새로운 말 화석이 발견되면 단순히 한 줄로 그렸던 진화 계열을 여러 갈래로 수정할 수 있다.",
        "answer": true,
        "explanation": "새 형태와 시기의 자료가 기존 계통 모형을 재검토하게 해요.",
        "bossTalk": {
          "tauntOnWrong": "새 화석이 보여 준 변이를 기존 모형과 함께 놓고 봐요.",
          "hintOnCenter": "새 화석이 보여 준 변이를 기존 모형과 함께 놓고 봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-horse-ox-2",
        "nodeId": "8-horse",
        "conceptKey": "e01",
        "attackType": "normal",
        "prompt": "새 화석이 더 발견된 뒤에도 말과의 진화는 몸집이 계속 커지는 단일 계열로 해석돼요.",
        "answer": false,
        "explanation": "말과의 진화에는 여러 갈래와 다양한 몸집 변화가 있었어요.",
        "bossTalk": {
          "tauntOnWrong": "새 화석은 말과가 여러 갈래로 분기했고 작아진 계열도 있었음을 보여 줬어요.",
          "hintOnCenter": "새 화석은 말과가 여러 갈래로 분기했고 작아진 계열도 있었음을 보여 줬어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-horse-ox-3",
        "nodeId": "8-horse",
        "conceptKey": "e04",
        "attackType": "normal",
        "prompt": "장기간 변화에서 몸 크기가 커진 계통이 있으므로 어느 계통에서나 몸이 반드시 계속 커진다.",
        "answer": false,
        "explanation": "계통별 경향과 개별 계통이 따르는 필연 법칙은 구분해야 해요.",
        "bossTalk": {
          "tauntOnWrong": "예시 하나로 다른 계통 전체를 일반화할 수 있는지 봐요.",
          "hintOnCenter": "예시 하나로 다른 계통 전체를 일반화할 수 있는지 봐요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-horse-ox-4",
        "nodeId": "8-horse",
        "conceptKey": "e04",
        "attackType": "normal",
        "prompt": "진화 과정에서 몸집이 커지는 경향이 있으므로 모든 계통에서 몸집은 반드시 커져요.",
        "answer": false,
        "explanation": "계통에 따라 몸집이 줄어들거나 비슷하게 유지될 수도 있어요.",
        "bossTalk": {
          "tauntOnWrong": "몸집 증가가 흔해도 모든 계통에 적용되는 법칙은 아니에요.",
          "hintOnCenter": "몸집 증가가 흔해도 모든 계통에 적용되는 법칙은 아니에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-tempo": [
      {
        "id": "8-tempo-ox-1",
        "nodeId": "8-tempo",
        "conceptKey": "e02",
        "attackType": "normal",
        "prompt": "매우 작은 형태 변화가 여러 시기에 연속으로 누적돼 큰 차이에 이르는 화석 자료는 점진주의와 부합한다.",
        "answer": true,
        "explanation": "한 번의 큰 변화 대신 작은 변화의 연속으로 설명해요.",
        "bossTalk": {
          "tauntOnWrong": "최종 차이의 크기보다 변화가 일어난 시간 분포를 봐요.",
          "hintOnCenter": "최종 차이의 크기보다 변화가 일어난 시간 분포를 봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-tempo-ox-2",
        "nodeId": "8-tempo",
        "conceptKey": "e02",
        "attackType": "normal",
        "prompt": "점진주의설은 큰 형태 변화가 작은 변화의 느리고 연속적인 축적으로 생긴다고 봐요.",
        "answer": true,
        "explanation": "여러 작은 변화가 오랜 시간에 걸쳐 쌓이면 큰 차이가 될 수 있다는 설명이에요.",
        "bossTalk": {
          "tauntOnWrong": "점진주의설에서는 형태 변화가 시간에 따라 조금씩 이어져요.",
          "hintOnCenter": "점진주의설에서는 형태 변화가 시간에 따라 조금씩 이어져요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-tempo-ox-3",
        "nodeId": "8-tempo",
        "conceptKey": "e03",
        "attackType": "normal",
        "prompt": "단속평형은 긴 기간 동안 모든 계통에서 형태가 같은 속도로 끊김 없이 바뀐다는 모형이다.",
        "answer": false,
        "explanation": "오랜 정체와 상대적으로 짧은 변화가 번갈아 나타날 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "짧은 변화 구간과 긴 유지 구간을 표시해요.",
          "hintOnCenter": "짧은 변화 구간과 긴 유지 구간을 표시해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-tempo-ox-4",
        "nodeId": "8-tempo",
        "conceptKey": "e03",
        "attackType": "normal",
        "prompt": "단속평형설에서 종은 오랜 정체기에도 형태가 계속 빠르게 바뀌어요.",
        "answer": false,
        "explanation": "단속평형설에서는 긴 정체와 비교적 짧은 형태 변화가 번갈아 나타날 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "정체기에는 형태가 오랫동안 거의 바뀌지 않아요.",
          "hintOnCenter": "정체기에는 형태가 오랫동안 거의 바뀌지 않아요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-diversity": [
      {
        "id": "8-diversity-ox-1",
        "nodeId": "8-diversity",
        "conceptKey": "e05",
        "attackType": "normal",
        "prompt": "한 조상 계통에서 여러 후손이 각기 다른 먹이와 서식지를 이용하도록 생겨나는 경우 적응방산으로 설명할 수 있다.",
        "answer": true,
        "explanation": "짧은 기간에 가까운 계통이 비어 있는 생태 자리를 나누는 양상이에요.",
        "bossTalk": {
          "tauntOnWrong": "여러 먼 계통이 닮는 수렴과 출발 계통의 수를 비교해요.",
          "hintOnCenter": "여러 먼 계통이 닮는 수렴과 출발 계통의 수를 비교해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-diversity-ox-2",
        "nodeId": "8-diversity",
        "conceptKey": "e05",
        "attackType": "normal",
        "prompt": "한 조상 계열에서 서로 다른 먹이나 서식지를 이용하는 근연종이 짧은 기간에 여럿 생기면 적응방산에 해당해요.",
        "answer": true,
        "explanation": "하나의 조상에서 여러 종이 빠르게 갈라져 서로 다른 생활방식에 적응했어요.",
        "bossTalk": {
          "tauntOnWrong": "적응방산에서는 근연종들이 서로 다른 먹이나 서식지를 이용할 수 있어요.",
          "hintOnCenter": "적응방산에서는 근연종들이 서로 다른 먹이나 서식지를 이용할 수 있어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-diversity-ox-3",
        "nodeId": "8-diversity",
        "conceptKey": "e06",
        "attackType": "normal",
        "prompt": "한 지역의 오랜 기록에 낮은 멸종 비율이 큰 급증 없이 이어지는 경우는 배경멸종과 맞을 수 있다.",
        "answer": true,
        "explanation": "시간에 걸쳐 낮은 수준에서 멸종이 누적되는 유형이에요.",
        "bossTalk": {
          "tauntOnWrong": "갑자기 많은 계통이 함께 사라졌는지 확인해요.",
          "hintOnCenter": "갑자기 많은 계통이 함께 사라졌는지 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-diversity-ox-4",
        "nodeId": "8-diversity",
        "conceptKey": "e06",
        "attackType": "normal",
        "prompt": "배경멸종은 많은 계통이 한꺼번에 사라지는 짧은 사건만을 뜻해요.",
        "answer": false,
        "explanation": "배경멸종은 낮은 비율로 꾸준히 일어나요.",
        "bossTalk": {
          "tauntOnWrong": "짧은 시기에 많은 계통이 집중적으로 사라지는 것은 대멸종이에요.",
          "hintOnCenter": "짧은 시기에 많은 계통이 집중적으로 사라지는 것은 대멸종이에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "8-diversity-ox-5",
        "nodeId": "8-diversity",
        "conceptKey": "e07",
        "attackType": "normal",
        "prompt": "한 종의 지역 개체군 하나가 줄어드는 모든 사례는 곧바로 대멸종이다.",
        "answer": false,
        "explanation": "많은 종과 계열이 짧은 지질 시기에 사라지는 큰 규모의 사건이에요.",
        "bossTalk": {
          "tauntOnWrong": "지역 개체 수 변화와 여러 계통의 세계적 소멸을 나누어요.",
          "hintOnCenter": "지역 개체 수 변화와 여러 계통의 세계적 소멸을 나누어요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-diversity-ox-6",
        "nodeId": "8-diversity",
        "conceptKey": "e07",
        "attackType": "normal",
        "prompt": "대멸종에서는 지질학적으로 짧은 기간에 많은 종과 계열이 사라져요.",
        "answer": true,
        "explanation": "여러 계통의 멸종이 짧은 지질학적 기간에 집중된 경우예요.",
        "bossTalk": {
          "tauntOnWrong": "대멸종은 소수의 종이 낮은 비율로 꾸준히 사라지는 배경멸종과 구분돼요.",
          "hintOnCenter": "대멸종은 소수의 종이 낮은 비율로 꾸준히 사라지는 배경멸종과 구분돼요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-diversity-ox-7",
        "nodeId": "8-diversity",
        "conceptKey": "e08",
        "attackType": "normal",
        "prompt": "대멸종 뒤 생태적 지위가 비면서 당시 살아남은 계통에 새로운 분화가 일어날 수 있다.",
        "answer": true,
        "explanation": "다양성은 처음에는 크게 떨어지고 나중에 새로운 역할을 쓰는 계통이 나타날 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "사건 직후와 그 뒤 긴 변화의 구간을 구분해요.",
          "hintOnCenter": "사건 직후와 그 뒤 긴 변화의 구간을 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-diversity-ox-8",
        "nodeId": "8-diversity",
        "conceptKey": "e08",
        "attackType": "normal",
        "prompt": "대멸종으로 다양성이 떨어지면 이후 다른 계열이 다양해질 기회도 사라져요.",
        "answer": false,
        "explanation": "대멸종은 다양성을 당장 줄이지만 장기적으로 새로운 진화 기회를 만들 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "대멸종으로 비게 된 적응대에서 살아남은 계열이 분화할 기회가 생길 수 있어요.",
          "hintOnCenter": "대멸종으로 비게 된 적응대에서 살아남은 계열이 분화할 기회가 생길 수 있어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-evo-devo": [
      {
        "id": "8-evo-devo-ox-1",
        "nodeId": "8-evo-devo",
        "conceptKey": "e09",
        "attackType": "normal",
        "prompt": "발생 과정에서 다른 유전자의 작동을 조절하는 유전자는 몸의 구조 배열에 영향을 줄 수 없다.",
        "answer": false,
        "explanation": "발현 위치나 시점의 조절이 여러 구조의 발달 결과를 바꿀 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "조절 신호와 결과로 바뀐 몸 구조의 관계를 확인해요.",
          "hintOnCenter": "조절 신호와 결과로 바뀐 몸 구조의 관계를 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-evo-devo-ox-2",
        "nodeId": "8-evo-devo",
        "conceptKey": "e09",
        "attackType": "normal",
        "prompt": "배 발생을 조절하는 유전자의 발현이 조금 달라져도 몸의 형태는 크게 달라질 수 있어요.",
        "answer": true,
        "explanation": "발생 조절 유전자는 몸의 구조를 만드는 여러 하위 유전자의 발현에 영향을 줄 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "조절 단계의 작은 변화가 몸의 여러 구조에 영향을 줄 수 있어요.",
          "hintOnCenter": "조절 단계의 작은 변화가 몸의 여러 구조에 영향을 줄 수 있어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "8-systematics": [
      {
        "id": "8-systematics-ox-1",
        "nodeId": "8-systematics",
        "conceptKey": "f01",
        "attackType": "normal",
        "prompt": "계통생물학의 목표에는 생물의 진화적 유연관계를 알아보고 그에 맞춰 분류하는 일이 포함된다.",
        "answer": true,
        "explanation": "분류 이름의 정리와 분기 역사의 복원은 연결돼요.",
        "bossTalk": {
          "tauntOnWrong": "이름표를 주는 일만 하고 관계를 보지 않는 접근과 구분해요.",
          "hintOnCenter": "이름표를 주는 일만 하고 관계를 보지 않는 접근과 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-systematics-ox-2",
        "nodeId": "8-systematics",
        "conceptKey": "f01",
        "attackType": "normal",
        "prompt": "계통생물학에는 생물군의 진화 역사를 재구성하는 목표와 생물의 이름 및 분류 위치를 정하는 목표가 모두 있어요.",
        "answer": true,
        "explanation": "계통 재구성과 분류학은 계통생물학의 두 목표예요.",
        "bossTalk": {
          "tauntOnWrong": "계통생물학에서는 생물군의 역사와 분류를 모두 다뤄요.",
          "hintOnCenter": "계통생물학에서는 생물군의 역사와 분류를 모두 다뤄요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-systematics-ox-3",
        "nodeId": "8-systematics",
        "conceptKey": "f02",
        "attackType": "normal",
        "prompt": "계통 관계를 알면 중요 형질의 공통 기원이나 독립 발생을 검토할 수 있다.",
        "answer": true,
        "explanation": "형질의 분포를 가지에 놓고 어떻게 변했는지 비교해요.",
        "bossTalk": {
          "tauntOnWrong": "단순히 두 표본이 닮아 보이는 것 이상의 관계가 필요해요.",
          "hintOnCenter": "단순히 두 표본이 닮아 보이는 것 이상의 관계가 필요해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-systematics-ox-4",
        "nodeId": "8-systematics",
        "conceptKey": "f02",
        "attackType": "normal",
        "prompt": "정확한 종 동정은 병을 옮기는 모기를 관리하거나 멸종위기종을 식별하는 데 쓰여요.",
        "answer": true,
        "explanation": "어떤 종이 병을 매개하거나 보호 대상인지 알아야 그 종을 적절히 관리할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "종 동정은 계통생물학이 방제와 야생생물 관리에 기여하는 방식이에요.",
          "hintOnCenter": "종 동정은 계통생물학이 방제와 야생생물 관리에 기여하는 방식이에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "8-systematics-ox-5",
        "nodeId": "8-systematics",
        "conceptKey": "f01",
        "attackType": "normal",
        "prompt": "계통수는 생물군의 진화 역사가 완전히 확정된 불변의 사실이므로 새로운 분자 자료가 나와도 수정되지 않는다.",
        "answer": false,
        "explanation": "계통은 생물군의 진화 역사이고, 계통수는 공통조상과 유연관계를 나타낸 과학적 가설로서 새 자료에 따라 검증·수정될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "계통과 계통수(가설)의 용어 차이를 구분해서 확인해 보세요.",
          "hintOnCenter": "계통과 계통수(가설)의 용어 차이를 구분해서 확인해 보세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      }
    ],
    "8-linnaeus": [
      {
        "id": "8-linnaeus-ox-1",
        "nodeId": "8-linnaeus",
        "conceptKey": "f03",
        "attackType": "normal",
        "prompt": "이명법에서 학명의 첫 단어와 둘째 단어는 서로 다른 부분을 나타낸다.",
        "answer": true,
        "explanation": "앞은 속명, 뒤는 해당 속 안에서 종을 구별하는 종소명이에요.",
        "bossTalk": {
          "tauntOnWrong": "둘째 단어만 보고 종의 분류를 끝내지 않아요.",
          "hintOnCenter": "둘째 단어만 보고 종의 분류를 끝내지 않아요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-linnaeus-ox-2",
        "nodeId": "8-linnaeus",
        "conceptKey": "f03",
        "attackType": "normal",
        "prompt": "린네의 이명법에서는 종소명을 먼저 쓰고 속명을 뒤에 써요.",
        "answer": false,
        "explanation": "속명과 종소명은 정해진 순서로 합쳐 하나의 종 학명이 돼요.",
        "bossTalk": {
          "tauntOnWrong": "학명에서는 속명이 앞에 오고 종소명이 뒤에 와요.",
          "hintOnCenter": "학명에서는 속명이 앞에 오고 종소명이 뒤에 와요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-linnaeus-ox-3",
        "nodeId": "8-linnaeus",
        "conceptKey": "f04",
        "attackType": "normal",
        "prompt": "분류 계급에서 과는 속보다 좁고 종은 강보다 넓다.",
        "answer": false,
        "explanation": "과가 여러 속을 포함하며 강은 여러 목과 그보다 좁은 계급을 포함할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "포함하는 계급부터 더 작은 분류까지 순서를 비교해요.",
          "hintOnCenter": "포함하는 계급부터 더 작은 분류까지 순서를 비교해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-linnaeus-ox-4",
        "nodeId": "8-linnaeus",
        "conceptKey": "f04",
        "attackType": "normal",
        "prompt": "분류계급에서 영역은 계보다 넓고 종은 속보다 좁아요.",
        "answer": true,
        "explanation": "가장 넓은 쪽에 영역이 있고 속 안에는 하나 이상의 종이 포함될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "넓은 쪽에서 좁은 쪽으로 내려가면 영역이 계보다 먼저 나오고 속이 종보다 먼저 나와요.",
          "hintOnCenter": "넓은 쪽에서 좁은 쪽으로 내려가면 영역이 계보다 먼저 나오고 속이 종보다 먼저 나와요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-characters": [
      {
        "id": "8-characters-ox-1",
        "nodeId": "8-characters",
        "conceptKey": "f05",
        "attackType": "normal",
        "prompt": "계통형질을 비교할 때 기능이 비슷한지와 공통 조상에서 온 형질인지는 따로 확인한다.",
        "answer": true,
        "explanation": "독립적인 적응에서도 겉보기 유사성이 나올 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "형태 형질을 쓰더라도 기원에 관한 근거가 필요해요.",
          "hintOnCenter": "형태 형질을 쓰더라도 기원에 관한 근거가 필요해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-characters-ox-2",
        "nodeId": "8-characters",
        "conceptKey": "f05",
        "attackType": "normal",
        "prompt": "오늘날 계통분류학자는 린네가 하던 것처럼 외부 형태만 비교해요.",
        "answer": false,
        "explanation": "외부 형태 외에 생리 기능이나 세포 구조, 분자 서열도 계통형질로 사용해요.",
        "bossTalk": {
          "tauntOnWrong": "오늘날에는 염색체, 행동, 핵산 서열 등도 비교할 수 있어요.",
          "hintOnCenter": "오늘날에는 염색체, 행동, 핵산 서열 등도 비교할 수 있어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "8-characters-ox-3",
        "nodeId": "8-characters",
        "conceptKey": "f06",
        "attackType": "normal",
        "prompt": "외형으로 구분하기 어려운 종을 비교할 때 구애 신호 등의 행동은 어떤 정보도 주지 못한다.",
        "answer": false,
        "explanation": "행동도 관찰 가능한 형질이라 구별에 기여할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "날개나 털의 모양과 더불어 실제 행동도 관찰할 수 있어요.",
          "hintOnCenter": "날개나 털의 모양과 더불어 실제 행동도 관찰할 수 있어요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "8-characters-ox-4",
        "nodeId": "8-characters",
        "conceptKey": "f06",
        "attackType": "normal",
        "prompt": "생김새가 거의 같은 종을 구분하는 데 구애 행동 같은 행동형질이 도움이 될 수 있어요.",
        "answer": true,
        "explanation": "겉모습이 비슷해도 구애 신호가 다르면 두 집단을 구분할 실마리가 생겨요.",
        "bossTalk": {
          "tauntOnWrong": "행동형질은 형태만으로 구분하기 어려운 종에 대한 추가 정보를 줘요.",
          "hintOnCenter": "행동형질은 형태만으로 구분하기 어려운 종에 대한 추가 정보를 줘요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "8-molecular-phylogeny": [
      {
        "id": "8-molecular-phylogeny-ox-1",
        "nodeId": "8-molecular-phylogeny",
        "conceptKey": "f07",
        "attackType": "normal",
        "prompt": "분자계통학은 염기서열뿐 아니라 단백질의 아미노산 서열도 비교할 수 있다.",
        "answer": true,
        "explanation": "DNA·RNA와 단백질을 각각 비교 가능한 분자형질로 이용해요.",
        "bossTalk": {
          "tauntOnWrong": "핵산과 단백질의 읽는 단위를 구별해요.",
          "hintOnCenter": "핵산과 단백질의 읽는 단위를 구별해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "8-molecular-phylogeny-ox-2",
        "nodeId": "8-molecular-phylogeny",
        "conceptKey": "f07",
        "attackType": "normal",
        "prompt": "분자계통학에서는 핵산 염기서열만 이용하고 단백질 아미노산 서열은 이용할 수 없어요.",
        "answer": false,
        "explanation": "분자계통학에서는 DNA나 RNA의 염기서열뿐 아니라 단백질의 아미노산 서열도 비교해요.",
        "bossTalk": {
          "tauntOnWrong": "단백질의 아미노산 서열도 분자형질에 해당해요.",
          "hintOnCenter": "단백질의 아미노산 서열도 분자형질에 해당해요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ]
  },
  "chapterBoss": {
    "chapterId": "8",
    "name": "판게아 계통수룡",
    "subtitle": "8장 종분화와 대진화 종합 결전",
    "avatarEmoji": "🦖",
    "themeColor": "#facc15",
    "introLine": "8장 종분화, 화석·대진화, 분류와 계통을 기출 OX 10문항으로 점검해 보세요.",
    "defeatLine": "8장 종분화와 대진화 전 범위를 깔끔하게 정리했어요!",
    "loot": {
      "id": "loot-ch8-final",
      "name": "판게아 계통수룡의 황금 화석왕관",
      "emoji": "👑",
      "rarity": "legendary",
      "summary": "8장 완전 정복! 생식적 격리 → 종분화 → 화석·연대·대진화 → 린네·분자계통수"
    },
    "questions": [
      {
        "id": "ch8-final-ox-1",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "생물학적 종 개념은 자연 상태에서 교배해 생식력 있는 자손을 낳는지로 종을 판단하므로, 무성생식 생물이나 화석 집단에는 적용하기 어렵다.",
        "answer": true,
        "explanation": "마이어의 생물학적 종 개념은 유성생식과 자연 교배 여부를 기준으로 하므로 무성생식·멸종 집단에는 한계가 있어요.",
        "bossTalk": {
          "tauntOnWrong": "교배와 자손 생식력 기준을 무성생식이나 화석에 적용할 수 있는지 살펴보세요.",
          "hintOnCenter": "생물학적 종 개념의 판정 기준과 적용 한계를 함께 떠올려 보세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "ch8-final-ox-2",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "두 종이 서로 교배해 잡종 F₁을 낳았더라도, F₁이 감수분열 이상으로 정상 배우자를 만들지 못하면 접합 후 격리인 잡종 불임에 해당한다.",
        "answer": true,
        "explanation": "수정란이 형성된 뒤 F₁은 생존하지만 정상 배우자를 만들지 못하는 노새(2n=63) 등이 잡종 불임이에요.",
        "bossTalk": {
          "tauntOnWrong": "잡종 출생만으로 같은 종이 아니며, F₁ 번식 실패는 접합 후 격리인 잡종 불임이에요.",
          "hintOnCenter": "F₁ 생존 실패(생존불능), F₁ 번식 실패(불임), F₂ 저하(붕괴)를 구분해 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "ch8-final-ox-3",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "같은 지역에 살면서 구애 울음이나 섬광 신호가 달라 교배가 일어나지 않는 것은 기계적 격리에 해당한다.",
        "answer": false,
        "explanation": "구애 신호의 차이는 행동적 격리이고, 생식기관이나 꽃 구조의 물리적 불일치가 기계적 격리예요.",
        "bossTalk": {
          "tauntOnWrong": "신호 불일치(행동적 격리)와 구조 불일치(기계적 격리)를 구분해요.",
          "hintOnCenter": "반딧불이 섬광이나 개구리 울음이 행동인지 구조인지 생각해 보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "ch8-final-ox-4",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "4배체 식물(배우자 2벌)과 같은 계통의 2배체 식물(배우자 1벌)이 교배해 생긴 3배체는 홀수 벌 수 때문에 정상 감수분열이 곤란해 동소적 격리가 생길 수 있다.",
        "answer": true,
        "explanation": "부모의 배우자 벌 수(2벌 + 1벌)가 합쳐져 3배체가 되며, 3벌의 불균등 분리로 생식력이 저하돼 유전자 교류가 끊겨요.",
        "bossTalk": {
          "tauntOnWrong": "부모 벌 수가 아니라 배우자 벌 수(2벌 + 1벌 = 3벌)로 계산해 보세요.",
          "hintOnCenter": "홀수 염색체 벌 수가 감수분열 짝짓기에 어떤 영향을 주는지 확인해요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "ch8-final-ox-5",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "화석에서 직접 관찰할 수 있는 자료는 구조·형태·흔적이며, 발자국 배열로 무리 이동을 추정하는 것은 간접 추론에 해당한다.",
        "answer": true,
        "explanation": "화석 자체의 형태와 위치는 직접 자료이고, 이를 바탕으로 행동·생태·후각 등을 해석하는 것은 간접 추론이에요.",
        "bossTalk": {
          "tauntOnWrong": "화석이 직접 남긴 구조·흔적과 그로부터 추론한 행동을 구분해요.",
          "hintOnCenter": "발자국 크기·배열(직접)과 무리 이동 해석(간접)의 차이를 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "ch8-final-ox-6",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "반감기가 5,730년인 탄소-14가 초기의 25%만 남아 있다면 반감기가 4회 지난 것으로 계산한다.",
        "answer": false,
        "explanation": "매 반감기마다 남은 양의 절반씩 줄어드므로 100% → 50%(1회) → 25%(2회), 즉 반감기 2회(약 11,460년)예요.",
        "bossTalk": {
          "tauntOnWrong": "1 → ½ → ¼로 두 번 절반이 되었으므로 반감기 2회예요.",
          "hintOnCenter": "100%에서 절반씩 몇 번 줄어들면 25%가 되는지 세어 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "ch8-final-ox-7",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "상어(어류), 펭귄(조류), 돌고래(포유류)가 모두 유선형 몸을 지닌 것은 공통조상에서 유선형을 물려받은 상동형질의 대표 사례이다.",
        "answer": false,
        "explanation": "서로 먼 계통이 비슷한 해양 환경에 독립적으로 적응한 수렴진화이며, 유선형 몸은 상사형질의 사례예요.",
        "bossTalk": {
          "tauntOnWrong": "겉모습과 기능이 닮아도 기원이 독립적이면 상동이 아니라 상사(수렴진화)예요.",
          "hintOnCenter": "세 척추동물 계통의 공통조상이 해양 유선형이었는지, 각자 적응했는지 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "ch8-final-ox-8",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "단속평형설에서의 오랜 정체기는 형태 변화가 비교적 안정적임을 뜻하며, 그 기간 동안 유전적 변화가 전혀 일어나지 않는다는 의미는 아니다.",
        "answer": true,
        "explanation": "단속평형설의 정체는 화석 형태상의 상대적 안정을 말하며, 분자·유전적 변화가 완전히 0임을 뜻하지 않아요.",
        "bossTalk": {
          "tauntOnWrong": "형태의 상대적 안정과 모든 유전 변화의 부재를 구분해요.",
          "hintOnCenter": "화석에서 관찰되는 형태 정체와 유전 수준 변화를 나눠서 보세요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "ch8-final-ox-9",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "호미오 유전자(Hox 유전자 등)는 다른 유전자의 발현을 조절하는 전사인자를 암호화하여 몸의 부위 정체성과 체형 변화에 관여한다.",
        "answer": true,
        "explanation": "진화발달생물학에서 호미오 유전자는 전사인자를 암호화해 발현 위치·시기 변화만으로 큰 형태 변화를 이끌 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "호미오 유전자는 구조 재료 자체가 아니라 발현을 조절하는 전사인자를 암호화해요.",
          "hintOnCenter": "Hox 유전자가 배 발생에서 어떤 분자를 암호화해 작용하는지 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "ch8-final-ox-10",
        "nodeId": "chapter:8",
        "attackType": "normal",
        "prompt": "우즈의 rRNA 서열 비교에 따른 생명의 세 영역 모형에서는 고세균영역이 진핵생물영역보다 세균영역에 더 가깝게 분기한다.",
        "answer": false,
        "explanation": "교재의 세 영역 계통 모형에서 고세균영역은 세균영역보다 진핵생물영역과 더 가까운 가지로 연결돼요.",
        "bossTalk": {
          "tauntOnWrong": "이름에 세균이 들어 있어도 rRNA 계통수에서 고세균은 진핵생물과 더 가까워요.",
          "hintOnCenter": "세균·고세균·진핵생물 세 영역 계통수의 분기점을 떠올려 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ]
  }
};
