/** 생명과학 7장(진화 사상과 소진화) 기출·전범위 기반 순수 OX + 전리품 도감 데이터 (55개 세부 개념 100% 반영) */
import bossFixedWorld from '../assets/boss-7-fixed-world.webp';
import bossEarlyEvidence from '../assets/boss-7-early-evidence.webp';
import bossEarlyTheories from '../assets/boss-7-early-theories.webp';
import bossCh7Final from '../assets/boss-ch7-final.webp';
import type { ChapterBattlePack } from '../types';

export const ch7BattlePack: ChapterBattlePack = {
  "chapterId": "7",
  "nodeBosses": {
    "7-fixed-world": {
      "nodeId": "7-fixed-world",
      "name": "고정 사다리 석상",
      "subtitle": "변하지 않는 위계의 수호자",
      "avatarEmoji": "🏛️",
      "introLine": "‘고정된 자연과 과학 혁명’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘고정된 자연과 과학 혁명’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#60a5fa",
      "loot": {
        "id": "loot-7-fixed",
        "name": "황금 사다리 조각",
        "emoji": "🪜",
        "rarity": "common",
        "summary": "아리스토텔레스 사다리 = 고정된 위계표 (계통수 X)"
      },
      "avatarUrl": bossFixedWorld
    },
    "7-early-evidence": {
      "nodeId": "7-early-evidence",
      "name": "흔적발가락 멧돼지",
      "subtitle": "대륙·뼈·지층 단서의 파수꾼",
      "avatarEmoji": "🐗",
      "introLine": "‘분포·몸 구조·지층의 단서’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘분포·몸 구조·지층의 단서’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#a78bfa",
      "loot": {
        "id": "loot-7-early-ev",
        "name": "흔적 발가락 화석",
        "emoji": "🦴",
        "rarity": "common",
        "summary": "흔적기관 = 조상 기능 감소 (현재 다른 기능 가능)"
      },
      "avatarUrl": bossEarlyEvidence
    },
    "7-early-theories": {
      "nodeId": "7-early-theories",
      "name": "기린목 연금술사",
      "subtitle": "용불용설과 긴 지질 시간의 시험관",
      "avatarEmoji": "🦒",
      "introLine": "‘라마르크와 지질학자들의 변화 설명’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘라마르크와 지질학자들의 변화 설명’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#34d399",
      "loot": {
        "id": "loot-7-early-th",
        "name": "지질 시간 모래시계",
        "emoji": "⏳",
        "rarity": "rare",
        "summary": "허튼 점진주의 · 라이엘 동일과정설 → 다윈의 긴 지질 시간"
      },
      "avatarUrl": bossEarlyTheories
    },
    "7-beagle": {
      "nodeId": "7-beagle",
      "name": "갈라파고스 거북 선장",
      "subtitle": "비글호 항해의 기록관",
      "avatarEmoji": "🐢",
      "introLine": "‘비글호 항해의 세 관찰’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘비글호 항해의 세 관찰’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#38bdf8",
      "loot": {
        "id": "loot-7-beagle",
        "name": "비글호 항해 나침반",
        "emoji": "🧭",
        "rarity": "rare",
        "summary": "비슷한 서식지 ≠ 가까운 혈연 · 같은 대륙 조상이 핵심"
      }
    },
    "7-darwin-selection": {
      "nodeId": "7-darwin-selection",
      "name": "생존경쟁 핀치 군단",
      "subtitle": "자연선택의 집행관",
      "avatarEmoji": "🐦",
      "introLine": "‘다윈의 관찰에서 자연선택까지’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘다윈의 관찰에서 자연선택까지’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#facc15",
      "loot": {
        "id": "loot-7-darwin",
        "name": "갈라파고스 핀치 깃털",
        "emoji": "🪶",
        "rarity": "epic",
        "summary": "선택은 개체에, 진화는 개체군에! 필요에 의한 변이 X"
      }
    },
    "7-tree-of-life": {
      "nodeId": "7-tree-of-life",
      "name": "분기점 거목",
      "subtitle": "계통수의 가지를 지키는 고목",
      "avatarEmoji": "🌳",
      "introLine": "‘생명의 계통수와 공통조상’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘생명의 계통수와 공통조상’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#4ade80",
      "loot": {
        "id": "loot-7-tree",
        "name": "분기점 공통조상 씨앗",
        "emoji": "🌱",
        "rarity": "common",
        "summary": "분기점 = 공통조상 · 현생 말단끼리 조상·후손 X"
      }
    },
    "7-synthesis": {
      "nodeId": "7-synthesis",
      "name": "종합론 설계자",
      "subtitle": "다윈과 멘델을 엮은 통계 학자",
      "avatarEmoji": "🧬",
      "introLine": "‘멘델 유전학과 현대적 종합론’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘멘델 유전학과 현대적 종합론’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#818cf8",
      "loot": {
        "id": "loot-7-syn",
        "name": "멘델 × 다윈 종합 노트",
        "emoji": "📓",
        "rarity": "rare",
        "summary": "소진화 vs 대진화 = 속도 아니라 변화의 수준(규모)"
      }
    },
    "7-evidence-observations": {
      "nodeId": "7-evidence-observations",
      "name": "시조새 모기 사냥꾼",
      "subtitle": "살충제와 화석 기록의 감시자",
      "avatarEmoji": "🦖",
      "introLine": "‘적응·화석·분포의 진화 증거’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘적응·화석·분포의 진화 증거’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#fb923c",
      "loot": {
        "id": "loot-7-ev-obs",
        "name": "시조새 깃털 화석",
        "emoji": "🦖",
        "rarity": "epic",
        "summary": "시조새 = 깃털+공룡골격 · DDT 저항성은 기존 변이 선택"
      }
    },
    "7-evidence-homology": {
      "nodeId": "7-evidence-homology",
      "name": "상동뼈 박쥐 기사",
      "subtitle": "뼈·배아·시토크롬 c의 수호자",
      "avatarEmoji": "🦇",
      "introLine": "‘뼈·배아·분자에 남은 공통조상’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘뼈·배아·분자에 남은 공통조상’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#f472b6",
      "loot": {
        "id": "loot-7-hom",
        "name": "시토크롬 c 서열 결정",
        "emoji": "💎",
        "rarity": "epic",
        "summary": "상동 = 공통 기원(기능 달라도 O) · 서열 차이 적을수록 가까움"
      }
    },
    "7-microevolution": {
      "nodeId": "7-microevolution",
      "name": "내성 세균 군주",
      "subtitle": "개체군 빈도 변화의 지배자",
      "avatarEmoji": "🦠",
      "introLine": "‘소진화의 단위와 기준’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘소진화의 단위와 기준’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#22d3ee",
      "loot": {
        "id": "loot-7-micro",
        "name": "플레밍 푸른곰팡이 배지",
        "emoji": "🧫",
        "rarity": "common",
        "summary": "소진화 = 개체군 내 세대 간 대립유전자 빈도 변화 (개체 수 X)"
      }
    },
    "7-variation-form": {
      "nodeId": "7-variation-form",
      "name": "줄무늬 달팽이 마법사",
      "subtitle": "연속과 불연속 변이의 환술사",
      "avatarEmoji": "🐌",
      "introLine": "‘표현형 변이와 다형성’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘표현형 변이와 다형성’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#c084fc",
      "loot": {
        "id": "loot-7-varf",
        "name": "줄무늬 달팽이 껍데기",
        "emoji": "🐚",
        "rarity": "common",
        "summary": "정량(연속) vs 정성(불연속·다형성) · 표현형 차이 = 유전 단정 X"
      }
    },
    "7-variation-source": {
      "nodeId": "7-variation-source",
      "name": "교차 돌연변이 슬라임",
      "subtitle": "유전변이 원천의 연금술사",
      "avatarEmoji": "🧪",
      "introLine": "‘변이의 발생과 조사’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘변이의 발생과 조사’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#2dd4bf",
      "loot": {
        "id": "loot-7-vars",
        "name": "교차 염색체 조각",
        "emoji": "🧬",
        "rarity": "rare",
        "summary": "새 대립유전자 = 돌연변이 · 교차는 기존 조합 재배열"
      }
    },
    "7-frequency": {
      "nodeId": "7-frequency",
      "name": "금어초 사본 회계사",
      "subtitle": "분모 N과 2N의 깐깐한 장부지기",
      "avatarEmoji": "🌸",
      "introLine": "‘유전자 풀과 두 가지 빈도’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘유전자 풀과 두 가지 빈도’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#fb7185",
      "loot": {
        "id": "loot-7-freq",
        "name": "금어초 분홍 꽃잎",
        "emoji": "🌸",
        "rarity": "rare",
        "summary": "유전자형 분모 N · 대립유전자 사본 분모 2N (p+q=1)"
      }
    },
    "7-hardy-weinberg-matrix": {
      "nodeId": "7-hardy-weinberg-matrix",
      "name": "하디-바인베르그 퍼즐 골렘",
      "subtitle": "p² · 2pq · q² 계산의 시험관",
      "avatarEmoji": "🔢",
      "introLine": "‘하디–바인베르그 배우자 조합’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘하디–바인베르그 배우자 조합’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#facc15",
      "loot": {
        "id": "loot-7-hw",
        "name": "2pq 황금 주사위",
        "emoji": "🎲",
        "rarity": "epic",
        "summary": "열성 표현형 = q²(≠q) · 이형접합 2pq · 우성 표현형 p²+2pq"
      }
    },
    "7-equilibrium": {
      "nodeId": "7-equilibrium",
      "name": "평형 천칭 심판관",
      "subtitle": "다섯 가지 가정의 수호자",
      "avatarEmoji": "⚖️",
      "introLine": "‘유전적 평형 조건과 이탈 판정’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘유전적 평형 조건과 이탈 판정’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#93c5fd",
      "loot": {
        "id": "loot-7-eq",
        "name": "멘델 집단 평형 천칭",
        "emoji": "⚖️",
        "rarity": "rare",
        "summary": "평형 5조건(무작위 교배 O) · 한 세대 이탈 ≠ p·q 변화 증명"
      }
    },
    "7-mechanisms": {
      "nodeId": "7-mechanisms",
      "name": "다섯 요인 오케스트라",
      "subtitle": "평형을 깨는 다섯 악기의 지휘자",
      "avatarEmoji": "🎭",
      "introLine": "‘평형을 깨는 다섯 요소’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘평형을 깨는 다섯 요소’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#e879f9",
      "loot": {
        "id": "loot-7-mech",
        "name": "다섯 요인 지휘봉",
        "emoji": "🪄",
        "rarity": "common",
        "summary": "빈도 변화 결과만으로 원인 확정 X · 사건 단서(이동·우연·번식) 확인"
      }
    },
    "7-origin-and-flow": {
      "nodeId": "7-origin-and-flow",
      "name": "꽃가루 밀수업자",
      "subtitle": "돌연변이와 유전자 확산의 경계인",
      "avatarEmoji": "🌬️",
      "introLine": "‘돌연변이와 유전자 확산’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘돌연변이와 유전자 확산’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#6ee7b7",
      "loot": {
        "id": "loot-7-flow",
        "name": "유전자 확산 꽃가루 병",
        "emoji": "🏺",
        "rarity": "common",
        "summary": "외부 집단 기존 유전자 유입 = 유전자 확산 · 집단 간 차이 감소"
      }
    },
    "7-drift": {
      "nodeId": "7-drift",
      "name": "폭풍 도마뱀 표류자",
      "subtitle": "우연과 병목·창시자 효과의 화신",
      "avatarEmoji": "🦎",
      "introLine": "‘유전적 부동: 병목과 창시자 효과’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘유전적 부동: 병목과 창시자 효과’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#f97316",
      "loot": {
        "id": "loot-7-drift",
        "name": "무인도 도마뱀 깃발",
        "emoji": "🚩",
        "rarity": "epic",
        "summary": "병목(급감)·창시자(소수 이주) = 부동 · 개체 수 회복 ≠ 다양성 복원"
      }
    },
    "7-selection-patterns": {
      "nodeId": "7-selection-patterns",
      "name": "세 갈래 분포 사냥꾼",
      "subtitle": "방향성 · 안정화 · 분단성 선택의 추적자",
      "avatarEmoji": "🦀",
      "introLine": "‘적응도와 자연선택의 세 양식’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘적응도와 자연선택의 세 양식’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#f59e0b",
      "loot": {
        "id": "loot-7-sel",
        "name": "세 갈래 분포 석판",
        "emoji": "🪨",
        "rarity": "epic",
        "summary": "방향성(평균 이동) · 안정화(분산 감소) · 분단성(양 극단) · 적응도=자손 기여"
      }
    },
    "7-mating": {
      "nodeId": "7-mating",
      "name": "화려한 공작 귀족",
      "subtitle": "성선택과 근친교배의 사교계 왕",
      "avatarEmoji": "🦚",
      "introLine": "‘성선택과 선택적 교배’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘성선택과 선택적 교배’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#a855f7",
      "loot": {
        "id": "loot-7-mat",
        "name": "화려한 공작 깃털",
        "emoji": "🦚",
        "rarity": "rare",
        "summary": "근친교배 = 동형접합↑ 이형접합↓ · 비무작위 교배만으로 p·q 변화 필수 X"
      }
    },
    "7-maintained-variation": {
      "nodeId": "7-maintained-variation",
      "name": "말라리아 적혈구 방패병",
      "subtitle": "변이 유지의 숨은 수호자 · 참고",
      "avatarEmoji": "🛡️",
      "introLine": "‘가려진 열성·이형접합자 이점·중립변이’ 핵심 개념을 OX로 확인해 보세요.",
      "defeatLine": "‘가려진 열성·이형접합자 이점·중립변이’의 모든 세부 개념 OX를 완료했어요!",
      "themeColor": "#ef4444",
      "loot": {
        "id": "loot-7-mv",
        "name": "Hbᴬ/Hbˢ 적혈구 방패",
        "emoji": "🛡️",
        "rarity": "rare",
        "summary": "이형접합자 이점은 환경 의존(말라리아) · 중립변이도 부동으로 변화"
      }
    }
  },
  "nodeQuestions": {
    "7-fixed-world": [
      {
        "id": "7-fixed-world-ox-1",
        "nodeId": "7-fixed-world",
        "conceptKey": "a01",
        "attackType": "normal",
        "prompt": "아리스토텔레스의 자연 분류에는 생물 사이의 공통 조상에서 갈라져 나온 관계가 제시되지 않는다.",
        "answer": true,
        "explanation": "종마다 고정된 특징을 가진다는 관점에서 단순함과 복잡함을 기준으로 배열했어요.",
        "bossTalk": {
          "tauntOnWrong": "사다리 모형과 계통수에서 각각 무엇을 표현하는지 보세요.",
          "hintOnCenter": "사다리 모형과 계통수에서 각각 무엇을 표현하는지 보세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-fixed-world-ox-2",
        "nodeId": "7-fixed-world",
        "conceptKey": "a01",
        "attackType": "normal",
        "prompt": "아리스토텔레스는 생물이 고정된 특징을 가져 변하지 않는다고 믿었다.",
        "answer": true,
        "explanation": "무기물부터 신까지 사다리 같은 고정된 분류를 만들었어요.",
        "bossTalk": {
          "tauntOnWrong": "아리스토텔레스는 생물이 변하지 않는다고 봤어요.",
          "hintOnCenter": "아리스토텔레스는 생물이 변하지 않는다고 봤어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-fixed-world-ox-3",
        "nodeId": "7-fixed-world",
        "conceptKey": "a02",
        "attackType": "normal",
        "prompt": "자연신학은 현재의 생물종이 공통 조상에서 갈라지며 계속 변한다고 보았다.",
        "answer": false,
        "explanation": "여기서는 창조된 종이 고정된 것으로 해석했어요.",
        "bossTalk": {
          "tauntOnWrong": "창조 이후 종이 유지되는지 달라지는지 확인해요.",
          "hintOnCenter": "창조 이후 종이 유지되는지 달라지는지 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-fixed-world-ox-4",
        "nodeId": "7-fixed-world",
        "conceptKey": "a02",
        "attackType": "normal",
        "prompt": "자연신학에 따르면 종은 시간이 지나며 사라지거나 새로 생길 수 있다.",
        "answer": false,
        "explanation": "종은 신이 만든 그대로 유지된다고 봤어요.",
        "bossTalk": {
          "tauntOnWrong": "자연신학은 종이 변하지도 사라지지도 새로 생기지도 않는다고 봤어요.",
          "hintOnCenter": "자연신학은 종이 변하지도 사라지지도 새로 생기지도 않는다고 봤어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-fixed-world-ox-5",
        "nodeId": "7-fixed-world",
        "conceptKey": "a03",
        "attackType": "normal",
        "prompt": "과학 혁명기의 경험적 관찰은 자연의 모습이 항상 같았다는 가정에 질문을 제기하는 데 기여했다.",
        "answer": true,
        "explanation": "관찰과 실험을 통해 지질·생물 변화의 단서를 검토했어요.",
        "bossTalk": {
          "tauntOnWrong": "분류에 새 표본을 넣는 일과 변화 자체를 검토하는 일을 구분해요.",
          "hintOnCenter": "분류에 새 표본을 넣는 일과 변화 자체를 검토하는 일을 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-fixed-world-ox-6",
        "nodeId": "7-fixed-world",
        "conceptKey": "a03",
        "attackType": "normal",
        "prompt": "베이컨은 관찰·실험·귀납적 추리의 중요성을 확립했다.",
        "answer": true,
        "explanation": "과학 혁명기의 영국 학자예요.",
        "bossTalk": {
          "tauntOnWrong": "베이컨이 확립했어요.",
          "hintOnCenter": "베이컨이 확립했어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-early-evidence": [
      {
        "id": "7-early-evidence-ox-1",
        "nodeId": "7-early-evidence",
        "conceptKey": "a04",
        "attackType": "normal",
        "prompt": "새로운 대륙에서 유럽과 다른 생물이 알려지면 생물의 지역별 분포를 설명할 문제가 생긴다.",
        "answer": true,
        "explanation": "탐험에서 알게 된 생물의 분포가 비교의 출발점이 돼요.",
        "bossTalk": {
          "tauntOnWrong": "지역이 다르다는 단서와 해부 구조의 단서를 구분해요.",
          "hintOnCenter": "지역이 다르다는 단서와 해부 구조의 단서를 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-early-evidence-ox-2",
        "nodeId": "7-early-evidence",
        "conceptKey": "a04",
        "attackType": "normal",
        "prompt": "생물지리학은 생물의 해부학적 구조를 비교하는 학문이다.",
        "answer": false,
        "explanation": "생물지리학은 세계적 분포를 연구해요.",
        "bossTalk": {
          "tauntOnWrong": "그건 비교형태학이에요. 생물지리학은 동식물의 분포를 연구해요.",
          "hintOnCenter": "그건 비교형태학이에요. 생물지리학은 동식물의 분포를 연구해요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-early-evidence-ox-3",
        "nodeId": "7-early-evidence",
        "conceptKey": "a05",
        "attackType": "normal",
        "prompt": "성체에서 크게 줄어든 기관의 구조는 조상과의 관계를 검토하는 자료가 될 수 없다.",
        "answer": false,
        "explanation": "조상에게 더 발달한 구조에 대응하는 흔적기관은 공통 기원을 검토하는 데 쓰여요.",
        "bossTalk": {
          "tauntOnWrong": "오늘의 기능만으로 기관의 역사까지 판단할 수 있는지 생각해요.",
          "hintOnCenter": "오늘의 기능만으로 기관의 역사까지 판단할 수 있는지 생각해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-early-evidence-ox-4",
        "nodeId": "7-early-evidence",
        "conceptKey": "a05",
        "attackType": "normal",
        "prompt": "흔적기관은 조상에서 하던 주된 기능이 줄어든 구조이며, 다른 기능이 남아 있을 수도 있다.",
        "answer": true,
        "explanation": "뷔퐁은 이런 구조를 생물이 변할 수 있다는 근거로 봤어요.",
        "bossTalk": {
          "tauntOnWrong": "흔적기관은 조상에서의 기능이 줄어든 구조예요.",
          "hintOnCenter": "흔적기관은 조상에서의 기능이 줄어든 구조예요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-early-evidence-ox-5",
        "nodeId": "7-early-evidence",
        "conceptKey": "a06",
        "attackType": "normal",
        "prompt": "퀴비에는 지층 사이에서 화석군이 급격히 바뀌는 사실에 주목했다.",
        "answer": true,
        "explanation": "급격한 멸종과 교체를 큰 사건으로 설명하려 했어요.",
        "bossTalk": {
          "tauntOnWrong": "같은 과정이 오랫동안 누적된다는 관점과 비교해요.",
          "hintOnCenter": "같은 과정이 오랫동안 누적된다는 관점과 비교해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-early-evidence-ox-6",
        "nodeId": "7-early-evidence",
        "conceptKey": "a06",
        "attackType": "normal",
        "prompt": "퀴비에는 지층 사이의 경계가 느리고 점진적인 지질 과정의 흔적이라고 주장했다.",
        "answer": false,
        "explanation": "퀴비에는 많은 종을 멸종시킨 천재지변의 흔적이라고 봤어요.",
        "bossTalk": {
          "tauntOnWrong": "그건 허튼의 점진주의예요. 퀴비에는 천재지변이 경계를 만들었다고 봤어요.",
          "hintOnCenter": "그건 허튼의 점진주의예요. 퀴비에는 천재지변이 경계를 만들었다고 봤어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-early-theories": [
      {
        "id": "7-early-theories-ox-1",
        "nodeId": "7-early-theories",
        "conceptKey": "a07",
        "attackType": "normal",
        "prompt": "부모가 연습으로 얻은 근육의 발달이 그대로 자손에게 유전된다는 주장은 오늘날 일반적인 진화 원리로 받아들인다.",
        "answer": false,
        "explanation": "라마르크가 설명한 획득형질의 유전은 일반적 원리로 받아들여지지 않아요.",
        "bossTalk": {
          "tauntOnWrong": "유전되는 변이와 살아가며 개인에게 생긴 변화에 표시해 보세요.",
          "hintOnCenter": "유전되는 변이와 살아가며 개인에게 생긴 변화에 표시해 보세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-early-theories-ox-2",
        "nodeId": "7-early-theories",
        "conceptKey": "a07",
        "attackType": "normal",
        "prompt": "오늘날에도 획득형질의 유전은 진화의 주요 메커니즘으로 받아들여진다.",
        "answer": false,
        "explanation": "다만 다윈 진화론의 초석이 됐어요.",
        "bossTalk": {
          "tauntOnWrong": "오늘날 이 메커니즘은 진화를 일으키지 않는다고 봐요.",
          "hintOnCenter": "오늘날 이 메커니즘은 진화를 일으키지 않는다고 봐요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-early-theories-ox-3",
        "nodeId": "7-early-theories",
        "conceptKey": "a08",
        "attackType": "normal",
        "prompt": "작은 침식 작용이 장기간 계속돼 큰 계곡을 만든다는 설명은 동일과정설의 사고와 부합한다.",
        "answer": true,
        "explanation": "현재 관찰되는 작용이 오래 반복되면 큰 지형 변화를 만들 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "변화의 크기와 과정이 걸린 시간을 따로 봐요.",
          "hintOnCenter": "변화의 크기와 과정이 걸린 시간을 따로 봐요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-early-theories-ox-4",
        "nodeId": "7-early-theories",
        "conceptKey": "a08",
        "attackType": "normal",
        "prompt": "지질학자들의 연구로 지구의 나이가 수천 년이 아니라 수백만 년 이상이라고 추정하게 되었다.",
        "answer": true,
        "explanation": "느린 과정이 쌓이려면 아주 오랜 시간이 필요해요.",
        "bossTalk": {
          "tauntOnWrong": "점진주의·동일과정설은 지구가 아주 오래됐다고 보게 했어요.",
          "hintOnCenter": "점진주의·동일과정설은 지구가 아주 오래됐다고 보게 했어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-beagle": [
      {
        "id": "7-beagle-ox-1",
        "nodeId": "7-beagle",
        "conceptKey": "b01",
        "attackType": "normal",
        "prompt": "비글호 항해는 다윈이 남아메리카와 섬의 실제 생물을 관찰할 기회를 주지 않았다.",
        "answer": false,
        "explanation": "그는 항해에서 여러 지역의 생물과 화석을 직접 비교할 자료를 얻었어요.",
        "bossTalk": {
          "tauntOnWrong": "이 연구에 항해 전저술과 항해 중 관찰 중 어느 내용이 들어 있는지 확인해요.",
          "hintOnCenter": "이 연구에 항해 전저술과 항해 중 관찰 중 어느 내용이 들어 있는지 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-beagle-ox-2",
        "nodeId": "7-beagle",
        "conceptKey": "b01",
        "attackType": "normal",
        "prompt": "다윈은 비글호 항해 중 파타고니아에서 화석을, 브라질 열대우림에서 동식물을 조사했다.",
        "answer": true,
        "explanation": "1831~1836년 지구를 일주했어요.",
        "bossTalk": {
          "tauntOnWrong": "다윈이 항해 중 어디에서 무엇을 조사했는지 개념 박스에서 확인해 보세요.",
          "hintOnCenter": "다윈이 항해 중 어디에서 무엇을 조사했는지 개념 박스에서 확인해 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-beagle-ox-3",
        "nodeId": "7-beagle",
        "conceptKey": "b02",
        "attackType": "normal",
        "prompt": "같은 지역의 화석과 현생종이 비슷하면 후속 계통이 과거 집단과 연결됐을 가능성을 검토할 수 있다.",
        "answer": true,
        "explanation": "지리적으로 같은 지역의 옛 생물과 현재 생물을 함께 비교해요.",
        "bossTalk": {
          "tauntOnWrong": "닮았다는 사실과 어느 화석이 직접 조상인지 단정하는 일을 구분해요.",
          "hintOnCenter": "닮았다는 사실과 어느 화석이 직접 조상인지 단정하는 일을 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-beagle-ox-4",
        "nodeId": "7-beagle",
        "conceptKey": "b02",
        "attackType": "normal",
        "prompt": "다윈은 멸종한 글립토돈과 현생 아르마딜로가 닮은 것을 보고 두 집단의 진화적 관계를 생각했다.",
        "answer": true,
        "explanation": "화석이 같은 지역의 현생종을 닮았어요.",
        "bossTalk": {
          "tauntOnWrong": "두 집단의 관계를 생각하게 된 관찰이에요.",
          "hintOnCenter": "두 집단의 관계를 생각하게 된 관찰이에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-beagle-ox-5",
        "nodeId": "7-beagle",
        "conceptKey": "b03",
        "attackType": "normal",
        "prompt": "다윈의 관찰에서는 같은 기후의 남미와 유럽 동물이 남미 내부의 동물보다 언제나 더 비슷했다.",
        "answer": false,
        "explanation": "남미 생물끼리 지리적으로 이어지는 유사성이 관찰됐어요.",
        "bossTalk": {
          "tauntOnWrong": "비슷한 환경과 대륙 내 가까운 관계가 주는 예측을 구분해요.",
          "hintOnCenter": "비슷한 환경과 대륙 내 가까운 관계가 주는 예측을 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-beagle-ox-6",
        "nodeId": "7-beagle",
        "conceptKey": "b03",
        "attackType": "normal",
        "prompt": "다윈은 남미의 뉴트리아가 영국의 비버보다 남미의 다른 설치류와 더 닮았다는 것을 관찰했다.",
        "answer": true,
        "explanation": "공통조상에게서 유사성을 물려받았기 때문이에요.",
        "bossTalk": {
          "tauntOnWrong": "같은 물가에 살아도 뉴트리아는 남미 설치류와 더 닮았어요.",
          "hintOnCenter": "같은 물가에 살아도 뉴트리아는 남미 설치류와 더 닮았어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-beagle-ox-7",
        "nodeId": "7-beagle",
        "conceptKey": "b04",
        "attackType": "normal",
        "prompt": "대륙과 닮은 섬 생물이 섬마다 다른 형태를 가진다는 관찰은 정착 뒤 분화를 검토하게 한다.",
        "answer": true,
        "explanation": "대륙과의 유사성과 섬 사이의 차이를 함께 설명해야 해요.",
        "bossTalk": {
          "tauntOnWrong": "닮음만 보지 말고 어느 섬에서 어떤 차이가 있는지도 확인해요.",
          "hintOnCenter": "닮음만 보지 말고 어느 섬에서 어떤 차이가 있는지도 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-beagle-ox-8",
        "nodeId": "7-beagle",
        "conceptKey": "b04",
        "attackType": "normal",
        "prompt": "다윈은 갈라파고스 생물이 유럽 대륙에서 건너왔다고 보았다.",
        "answer": false,
        "explanation": "남미 대륙에서 와서 섬마다 고립된 뒤 변했다고 봤어요.",
        "bossTalk": {
          "tauntOnWrong": "남미 대륙 조상의 후손이라고 봤어요.",
          "hintOnCenter": "남미 대륙 조상의 후손이라고 봤어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-darwin-selection": [
      {
        "id": "7-darwin-selection-ox-1",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b05",
        "attackType": "normal",
        "prompt": "사육자가 일정한 유전 형질을 가진 개체를 반복해서 번식시키면 집단의 형질 비율이 바뀔 수 있다.",
        "answer": true,
        "explanation": "사람이 선택한 형질의 개체가 더 많이 번식해 세대가 지나며 비율이 바뀔 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "개체의 훈련 효과와 번식에 참여하는 비율의 차이를 구분해요.",
          "hintOnCenter": "개체의 훈련 효과와 번식에 참여하는 비율의 차이를 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-darwin-selection-ox-2",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b05",
        "attackType": "normal",
        "prompt": "인위선택은 사람이 원하는 형질을 가진 개체끼리 골라 교배하는 과정이다.",
        "answer": true,
        "explanation": "다윈은 이것이 자연에서는 어떻게 일어날지 고민했어요.",
        "bossTalk": {
          "tauntOnWrong": "농부·사육자의 선택적 교배가 인위선택이에요.",
          "hintOnCenter": "농부·사육자의 선택적 교배가 인위선택이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-darwin-selection-ox-3",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b06",
        "attackType": "normal",
        "prompt": "맬서스의 인구론에서 무한한 자원과 제한 없는 번식이 생존경쟁을 일으킨다.",
        "answer": false,
        "explanation": "자원의 증가가 인구 증가를 따라가지 못하는 데에서 경쟁이 제기돼요.",
        "bossTalk": {
          "tauntOnWrong": "경쟁 설명에 자원이 충분한지 부족한지를 확인해요.",
          "hintOnCenter": "경쟁 설명에 자원이 충분한지 부족한지를 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-darwin-selection-ox-4",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b06",
        "attackType": "normal",
        "prompt": "맬서스는 인구가 식량 공급보다 빠르게 늘 수 있어 한정된 식량을 두고 경쟁이 생긴다고 보았다.",
        "answer": true,
        "explanation": "다윈은 이를 자연의 생물에게 적용했어요.",
        "bossTalk": {
          "tauntOnWrong": "『인구론』의 핵심 주장이에요.",
          "hintOnCenter": "『인구론』의 핵심 주장이에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-darwin-selection-ox-5",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b07",
        "attackType": "normal",
        "prompt": "다윈의 추론은 개체 사이에 차이가 있고 그중 일부가 유전된다는 관찰을 함께 요구한다.",
        "answer": true,
        "explanation": "유전되는 변이가 번식 성공에 영향을 주면 세대마다 누적될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "변이가 있다는 사실과 변이가 전달된다는 사실을 각각 확인해요.",
          "hintOnCenter": "변이가 있다는 사실과 변이가 전달된다는 사실을 각각 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-darwin-selection-ox-6",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b07",
        "attackType": "normal",
        "prompt": "다윈의 자연선택 논증에서 개체들이 한정된 자원을 두고 경쟁한다는 진술은 관찰에 해당한다.",
        "answer": false,
        "explanation": "자손이 태어나는데도 개체군이 끝없이 커지지 않고 먹이와 자원이 한정되어 있다는 점이 관찰이에요. 다윈은 이 사실을 연결해 생존에 필요한 자원을 두고 경쟁이 일어난다고 추론했어요.",
        "bossTalk": {
          "tauntOnWrong": "‘관찰’은 다윈이 논증의 출발점으로 삼은 사실을 가리켜요. 개념 박스의 표에서 자손 수, 개체군 크기, 자원에 관한 항목이 어느 칸에 놓였는지 확인해 보세요.",
          "hintOnCenter": "‘관찰’은 다윈이 논증의 출발점으로 삼은 사실을 가리켜요. 개념 박스의 표에서 자손 수, 개체군 크기, 자원에 관한 항목이 어느 칸에 놓였는지 확인해 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-darwin-selection-ox-7",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b08",
        "attackType": "normal",
        "prompt": "한 집단이 여러 환경에 정착하면 환경마다 유리한 형질이 달라 분기가 일어날 수 있다.",
        "answer": true,
        "explanation": "환경에 따른 상대적 번식 이점의 차이는 집단별 다른 변화로 이어질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "선택의 환경 의존성과 한 방향으로의 필연적 진보를 구분해요.",
          "hintOnCenter": "선택의 환경 의존성과 한 방향으로의 필연적 진보를 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-darwin-selection-ox-8",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b08",
        "attackType": "normal",
        "prompt": "서로 다른 환경의 개체군에 서로 다른 변화가 누적되는 것을 진화적 분기라고 한다.",
        "answer": true,
        "explanation": "진화적 분기(evolutionary divergence)의 뜻이에요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 진화적 분기(evolutionary divergence)의 뜻이에요.",
          "hintOnCenter": "진화적 분기(evolutionary divergence)의 뜻이에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-darwin-selection-ox-9",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b10",
        "attackType": "normal",
        "prompt": "같은 형질은 어떤 환경에서도 같은 번식 이점을 가진다.",
        "answer": false,
        "explanation": "하나의 형질도 환경에 따라 생존과 자손 수에 주는 영향이 달라요.",
        "bossTalk": {
          "tauntOnWrong": "이점이 실험 환경에 따라 유지되는지 비교해요.",
          "hintOnCenter": "이점이 실험 환경에 따라 유지되는지 비교해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-darwin-selection-ox-10",
        "nodeId": "7-darwin-selection",
        "conceptKey": "b10",
        "attackType": "normal",
        "prompt": "다윈은 진화가 한 개체 안에서 일어나는 변화라고 보았다.",
        "answer": false,
        "explanation": "집단 안에서 성공적인 변이가 늘어나는 과정이에요.",
        "bossTalk": {
          "tauntOnWrong": "다윈은 진화가 개체군 안에서 일어난다고 봤어요.",
          "hintOnCenter": "다윈은 진화가 개체군 안에서 일어난다고 봤어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-tree-of-life": [
      {
        "id": "7-tree-of-life-ox-1",
        "nodeId": "7-tree-of-life",
        "conceptKey": "b09",
        "attackType": "normal",
        "prompt": "계통수의 분기점은 현생 종 가운데 가장 복잡한 종을 표시한다.",
        "answer": false,
        "explanation": "분기점은 여러 갈래가 공유하는 조상 관계를 나타내요.",
        "bossTalk": {
          "tauntOnWrong": "지금의 종은 끝부분에 배치되며 분기점과 역할이 달라요.",
          "hintOnCenter": "지금의 종은 끝부분에 배치되며 분기점과 역할이 달라요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-tree-of-life-ox-2",
        "nodeId": "7-tree-of-life",
        "conceptKey": "b09",
        "attackType": "normal",
        "prompt": "생명의 계통수에서 꼭대기까지 닿지 않는 가지는 멸종한 집단을 나타낸다.",
        "answer": true,
        "explanation": "가지가 갈라지는 곳은 공통조상이에요.",
        "bossTalk": {
          "tauntOnWrong": "끝까지 이어지지 않은 가지 = 멸종이에요.",
          "hintOnCenter": "끝까지 이어지지 않은 가지 = 멸종이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-synthesis": [
      {
        "id": "7-synthesis-ox-1",
        "nodeId": "7-synthesis",
        "conceptKey": "c01",
        "attackType": "normal",
        "prompt": "멘델의 유전 설명은 형질을 이루는 유전요소가 세대를 거쳐 전달될 수 있다는 틀을 준다.",
        "answer": true,
        "explanation": "전달 단위를 알면 자연선택으로 변이의 비율이 달라지는 과정도 설명할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "유전요소의 전달과 개체가 환경에서 얻은 특징을 구분해요.",
          "hintOnCenter": "유전요소의 전달과 개체가 환경에서 얻은 특징을 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-synthesis-ox-2",
        "nodeId": "7-synthesis",
        "conceptKey": "c01",
        "attackType": "normal",
        "prompt": "20세기 초 유전학자들은 특성의 빠르고 갑작스러운 변화를 돌연변이로 설명했다.",
        "answer": true,
        "explanation": "갑작스러운 변화 = 유전자의 돌연변이로 설명했어요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 갑작스러운 변화 = 유전자의 돌연변이로 설명했어요.",
          "hintOnCenter": "갑작스러운 변화 = 유전자의 돌연변이로 설명했어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-synthesis-ox-3",
        "nodeId": "7-synthesis",
        "conceptKey": "c02",
        "attackType": "normal",
        "prompt": "같은 연못 집단의 대립유전자 비율을 여러 해 추적하는 연구는 개체군 유전학에 해당한다.",
        "answer": true,
        "explanation": "대상은 집단이며 핵심은 시간에 따른 유전 구성의 변화예요.",
        "bossTalk": {
          "tauntOnWrong": "한 표본의 일생 변화와 여러 세대의 비율 비교를 구별해요.",
          "hintOnCenter": "한 표본의 일생 변화와 여러 세대의 비율 비교를 구별해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-synthesis-ox-4",
        "nodeId": "7-synthesis",
        "conceptKey": "c02",
        "attackType": "normal",
        "prompt": "개체군 유전학은 개체군이 오랜 시간에 걸쳐 유전적으로 어떻게 변하는지 연구한다.",
        "answer": true,
        "explanation": "개체군(집단) 유전학의 정의예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 개체군(집단) 유전학의 정의예요.",
          "hintOnCenter": "개체군(집단) 유전학의 정의예요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-synthesis-ox-5",
        "nodeId": "7-synthesis",
        "conceptKey": "c03",
        "attackType": "normal",
        "prompt": "현대적 종합론은 자연선택과 유전이 경쟁한다고 보아 둘을 함께 설명하지 않았다.",
        "answer": false,
        "explanation": "현대적 종합론은 자연선택과 멘델 유전을 연결해 설명했어요.",
        "bossTalk": {
          "tauntOnWrong": "새 변이의 유전 방식과 그 비율이 바뀌는 기작을 따로 확인한 뒤 연결해요.",
          "hintOnCenter": "새 변이의 유전 방식과 그 비율이 바뀌는 기작을 따로 확인한 뒤 연결해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-synthesis-ox-6",
        "nodeId": "7-synthesis",
        "conceptKey": "c03",
        "attackType": "normal",
        "prompt": "현대적 종합론에 따르면 대진화는 소진화의 점진적 축적으로 일어난다.",
        "answer": true,
        "explanation": "두 단계를 연결하려 했어요.",
        "bossTalk": {
          "tauntOnWrong": "현대적 종합론은 대진화를 소진화의 축적으로 봐요.",
          "hintOnCenter": "현대적 종합론은 대진화를 소진화의 축적으로 봐요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-synthesis-ox-7",
        "nodeId": "7-synthesis",
        "conceptKey": "c04",
        "attackType": "normal",
        "prompt": "한 집단에서 세대별 대립유전자 빈도를 재는 연구와 여러 종 계통의 형성·소멸을 비교하는 연구는 관찰 규모가 다르다.",
        "answer": true,
        "explanation": "앞의 연구는 집단 내부를, 뒤는 종과 계통에 걸친 규모를 다뤄요.",
        "bossTalk": {
          "tauntOnWrong": "서로 다른 규모에서 모두 진화 변화를 연구할 수 있어요.",
          "hintOnCenter": "서로 다른 규모에서 모두 진화 변화를 연구할 수 있어요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-synthesis-ox-8",
        "nodeId": "7-synthesis",
        "conceptKey": "c04",
        "attackType": "normal",
        "prompt": "거대한 공룡의 출현과 갑작스러운 멸종은 소진화의 예이다.",
        "answer": false,
        "explanation": "대진화의 예예요.",
        "bossTalk": {
          "tauntOnWrong": "종 수준 이상의 대규모 변화라서 대진화예요.",
          "hintOnCenter": "종 수준 이상의 대규모 변화라서 대진화예요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-evidence-observations": [
      {
        "id": "7-evidence-observations-ox-1",
        "nodeId": "7-evidence-observations",
        "conceptKey": "c05",
        "attackType": "normal",
        "prompt": "시간에 따른 유전 형질 비율 변화만 확인하면 번식 성공의 차이를 측정하지 않아도 자연선택이 유일한 원인으로 확정된다.",
        "answer": false,
        "explanation": "부동·이동 등 다른 원인도 빈도를 바꿀 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "선택의 증거는 환경과 형질별 번식 성공의 차이를 함께 물어요.",
          "hintOnCenter": "선택의 증거는 환경과 형질별 번식 성공의 차이를 함께 물어요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-evidence-observations-ox-2",
        "nodeId": "7-evidence-observations",
        "conceptKey": "c05",
        "attackType": "normal",
        "prompt": "자연선택은 수백만 년에 걸쳐서만 작동하고 짧은 기간에는 일어나지 않는다.",
        "answer": false,
        "explanation": "모기의 DDT 저항성은 약 1년 반 만에 크게 늘었어요.",
        "bossTalk": {
          "tauntOnWrong": "DDT 저항성처럼 단기간에도 작동해요.",
          "hintOnCenter": "DDT 저항성처럼 단기간에도 작동해요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-evidence-observations-ox-3",
        "nodeId": "7-evidence-observations",
        "conceptKey": "c06",
        "attackType": "normal",
        "prompt": "화석이 퇴적층의 다른 높이에서 나왔다면 시기별 형태의 변화라는 가설을 대조하는 데 쓰일 수 있다.",
        "answer": true,
        "explanation": "연대 맥락이 있는 옛 형태를 비교할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "층서와 시대 비교가 가능한지 확인한 뒤 해석해요.",
          "hintOnCenter": "층서와 시대 비교가 가능한지 확인한 뒤 해석해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-evidence-observations-ox-4",
        "nodeId": "7-evidence-observations",
        "conceptKey": "c06",
        "attackType": "normal",
        "prompt": "시조새 화석은 새의 진화가 공룡에서 시작되었음을 보여 주는 증거이다.",
        "answer": true,
        "explanation": "화석기록은 조상과 후손의 연속물이에요.",
        "bossTalk": {
          "tauntOnWrong": "시조새는 공룡과 새의 형질을 함께 가져요.",
          "hintOnCenter": "시조새는 공룡과 새의 형질을 함께 가져요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-evidence-observations-ox-5",
        "nodeId": "7-evidence-observations",
        "conceptKey": "c07",
        "attackType": "normal",
        "prompt": "지리적 장애물의 형성 시점과 종의 분포 변화는 역사생물지리학에서 다룰 수 없다.",
        "answer": false,
        "explanation": "지리적 역사가 종의 분포와 고립을 이해하는 데 쓰여요.",
        "bossTalk": {
          "tauntOnWrong": "이 연구는 종이 어느 지역에 살았는지와 어떤 지리 변화가 있었는지 연결해요.",
          "hintOnCenter": "이 연구는 종이 어느 지역에 살았는지와 어떤 지리 변화가 있었는지 연결해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-evidence-observations-ox-6",
        "nodeId": "7-evidence-observations",
        "conceptKey": "c07",
        "attackType": "normal",
        "prompt": "바다 섬의 종들이 가까운 육지의 종을 닮는 것은 공통조상을 가졌기 때문이라고 해석한다.",
        "answer": true,
        "explanation": "역사생물지리학의 설명이에요.",
        "bossTalk": {
          "tauntOnWrong": "역사생물지리학은 분포를 진화 역사로 설명해요.",
          "hintOnCenter": "역사생물지리학은 분포를 진화 역사로 설명해요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-evidence-homology": [
      {
        "id": "7-evidence-homology-ox-1",
        "nodeId": "7-evidence-homology",
        "conceptKey": "c08",
        "attackType": "normal",
        "prompt": "두 종의 기관이 같은 기능을 하면 기원이 달라도 상동형질이다.",
        "answer": false,
        "explanation": "상동성은 공통 조상 구조에서 유래했는지로 판단해요.",
        "bossTalk": {
          "tauntOnWrong": "현재 쓰임새와 형성 기원의 단서를 나누어 봐요.",
          "hintOnCenter": "현재 쓰임새와 형성 기원의 단서를 나누어 봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-evidence-homology-ox-2",
        "nodeId": "7-evidence-homology",
        "conceptKey": "c08",
        "attackType": "normal",
        "prompt": "상동형질은 공통조상에게서 물려받은 형질이라서 기능도 반드시 같다.",
        "answer": false,
        "explanation": "돼지 다리와 박쥐 날개처럼 기능은 달라요.",
        "bossTalk": {
          "tauntOnWrong": "상동형질은 기능이 달라도 기본 구조가 같아요.",
          "hintOnCenter": "상동형질은 기능이 달라도 기본 구조가 같아요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-evidence-homology-ox-3",
        "nodeId": "7-evidence-homology",
        "conceptKey": "c09",
        "attackType": "normal",
        "prompt": "성체 모양이 크게 달라도 배아 시기의 공통 구조가 공통 기원 연구에 참고될 수 있다.",
        "answer": true,
        "explanation": "배 발생 단계의 구조와 순서를 서로 비교할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "배아에서 나타나는 구조와 성체에서 기능하는 구조를 구분해요.",
          "hintOnCenter": "배아에서 나타나는 구조와 성체에서 기능하는 구조를 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-evidence-homology-ox-4",
        "nodeId": "7-evidence-homology",
        "conceptKey": "c09",
        "attackType": "normal",
        "prompt": "척추동물의 초기 배아가 서로 비슷한 것은 공통조상에서 진화했다는 비교발생학의 증거이다.",
        "answer": true,
        "explanation": "비교발생학의 증거예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 비교발생학의 증거예요.",
          "hintOnCenter": "비교발생학의 증거예요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-evidence-homology-ox-5",
        "nodeId": "7-evidence-homology",
        "conceptKey": "c10",
        "attackType": "normal",
        "prompt": "같은 조건에서 비교한 유전자 서열의 차이가 더 많다는 사실은 항상 더 최근 공통 조상을 뜻한다.",
        "answer": false,
        "explanation": "같은 비교 조건에서는 차이가 적은 쌍이 가까운 유연관계를 지지할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "자료가 기준으로 삼은 것은 같은 자리 수인지 서로 다른 자리 수인지 확인해요.",
          "hintOnCenter": "자료가 기준으로 삼은 것은 같은 자리 수인지 서로 다른 자리 수인지 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-evidence-homology-ox-6",
        "nodeId": "7-evidence-homology",
        "conceptKey": "c10",
        "attackType": "normal",
        "prompt": "시토크롬 c의 아미노산 서열은 진화적으로 가까운 종일수록 사람과 더 비슷하다.",
        "answer": true,
        "explanation": "침팬지 0개, 효모 56개가 달라요.",
        "bossTalk": {
          "tauntOnWrong": "가까울수록 차이가 적어요.",
          "hintOnCenter": "가까울수록 차이가 적어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-microevolution": [
      {
        "id": "7-microevolution-ox-1",
        "nodeId": "7-microevolution",
        "conceptKey": "d01",
        "attackType": "normal",
        "prompt": "한 개체의 색이 자라는 동안 바뀌었어도 그것만으로 집단에서 소진화가 일어났다고 할 수 없다.",
        "answer": true,
        "explanation": "세대 사이 개체군의 대립유전자 빈도 변화가 필요한 판단이에요.",
        "bossTalk": {
          "tauntOnWrong": "개인의 발달과 세대별 집단 비교를 따로 봐요.",
          "hintOnCenter": "개인의 발달과 세대별 집단 비교를 따로 봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-microevolution-ox-2",
        "nodeId": "7-microevolution",
        "conceptKey": "d01",
        "attackType": "normal",
        "prompt": "개체군은 같은 시기, 같은 지역에 사는 같은 종의 개체 집단이다.",
        "answer": true,
        "explanation": "개체군(population)의 정의예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 개체군(population)의 정의예요.",
          "hintOnCenter": "개체군(population)의 정의예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-microevolution-ox-3",
        "nodeId": "7-microevolution",
        "conceptKey": "d01",
        "attackType": "normal",
        "prompt": "한 개체군의 전체 개체 수(N)가 두 배로 늘어났다면 대립유전자 빈도가 그대로여도 소진화가 일어났다고 판정한다.",
        "answer": false,
        "explanation": "소진화는 개체 수의 증감이 아니라 세대 간 같은 좌위의 대립유전자 빈도 변화로 판정해요.",
        "bossTalk": {
          "tauntOnWrong": "개체 수 변화와 대립유전자 빈도 변화를 구분해서 확인해 보세요.",
          "hintOnCenter": "개체 수 변화와 대립유전자 빈도 변화를 구분해서 확인해 보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      }
    ],
    "7-variation-form": [
      {
        "id": "7-variation-form-ox-1",
        "nodeId": "7-variation-form",
        "conceptKey": "e01",
        "attackType": "normal",
        "prompt": "표현형 변이에는 행동과 기능의 차이는 포함되지 않고 외형만 포함된다.",
        "answer": false,
        "explanation": "관찰할 수 있는 차이는 형태뿐 아닌 기능과 행동도 포함해요.",
        "bossTalk": {
          "tauntOnWrong": "관찰하는 대상이 생물의 겉모양 하나로 제한되는지 살펴봐요.",
          "hintOnCenter": "관찰하는 대상이 생물의 겉모양 하나로 제한되는지 살펴봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-variation-form-ox-2",
        "nodeId": "7-variation-form",
        "conceptKey": "e01",
        "attackType": "normal",
        "prompt": "표현형 변이 가운데 유전적 바탕이 있는 것만 세대를 넘어 전해져 진화의 재료가 된다.",
        "answer": true,
        "explanation": "환경으로 생긴 변이는 유전되지 않아요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 환경으로 생긴 변이는 유전되지 않아요.",
          "hintOnCenter": "환경으로 생긴 변이는 유전되지 않아요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-variation-form-ox-3",
        "nodeId": "7-variation-form",
        "conceptKey": "e02",
        "attackType": "normal",
        "prompt": "개체별 몸길이가 최소값에서 최대값까지 여러 중간값을 보이면 정량적 변이에 해당할 수 있다.",
        "answer": true,
        "explanation": "몸길이를 수치로 재고 연속적인 분포를 관찰해요.",
        "bossTalk": {
          "tauntOnWrong": "형질을 두 범주로 구획하는 자료와 비교해요.",
          "hintOnCenter": "형질을 두 범주로 구획하는 자료와 비교해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-variation-form-ox-4",
        "nodeId": "7-variation-form",
        "conceptKey": "e02",
        "attackType": "normal",
        "prompt": "정량적 변이의 그래프에서 곡선이 넓고 낮을수록 개체 사이의 변이가 크다.",
        "answer": true,
        "explanation": "넓고 낮은 곡선 = 변이가 커요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 넓고 낮은 곡선 = 변이가 커요.",
          "hintOnCenter": "넓고 낮은 곡선 = 변이가 커요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-variation-form-ox-5",
        "nodeId": "7-variation-form",
        "conceptKey": "e03",
        "attackType": "normal",
        "prompt": "서로 이어지는 중간값이 많은 키의 분포는 정성적 변이의 대표 관측이다.",
        "answer": false,
        "explanation": "연속적인 크기 차이는 정량적 분포에 가까워요.",
        "bossTalk": {
          "tauntOnWrong": "형질이 어느 지점에서 끊어져 두 범주가 되는지를 봐요.",
          "hintOnCenter": "형질이 어느 지점에서 끊어져 두 범주가 되는지를 봐요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-variation-form-ox-6",
        "nodeId": "7-variation-form",
        "conceptKey": "e03",
        "attackType": "normal",
        "prompt": "한 개체군에 구별되는 형태가 둘 이상 있는 것을 다형성이라고 한다.",
        "answer": true,
        "explanation": "유럽정원달팽이 껍데기가 예예요.",
        "bossTalk": {
          "tauntOnWrong": "다형성의 정의예요.",
          "hintOnCenter": "다형성의 정의예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-variation-source": [
      {
        "id": "7-variation-source-ox-1",
        "nodeId": "7-variation-source",
        "conceptKey": "e04",
        "attackType": "normal",
        "prompt": "같은 유전형의 식물도 서로 다른 빛 환경에서 잎 크기가 다를 수 있다.",
        "answer": true,
        "explanation": "환경에 따라 관찰되는 표현형이 달라질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "표현형이 달라졌다는 관측이 유전자 변화까지 뜻하는지 구분해요.",
          "hintOnCenter": "표현형이 달라졌다는 관측이 유전자 변화까지 뜻하는지 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-variation-source-ox-2",
        "nodeId": "7-variation-source",
        "conceptKey": "e04",
        "attackType": "normal",
        "prompt": "표현형 변이는 유전적 차이로만 생긴다.",
        "answer": false,
        "explanation": "유전, 환경, 또는 둘의 상호작용으로 생겨요.",
        "bossTalk": {
          "tauntOnWrong": "환경과 상호작용도 원인이에요.",
          "hintOnCenter": "환경과 상호작용도 원인이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-variation-source-ox-3",
        "nodeId": "7-variation-source",
        "conceptKey": "e05",
        "attackType": "normal",
        "prompt": "유성생식에서 재조합은 기존 대립유전자들의 새로운 조합을 만드는 데 기여한다.",
        "answer": true,
        "explanation": "기존 대립유전자 자체를 새로 만들지 않고도 구성이 달라질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "새 대립유전자 생성과 조합의 변경을 구분하세요.",
          "hintOnCenter": "새 대립유전자 생성과 조합의 변경을 구분하세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-variation-source-ox-4",
        "nodeId": "7-variation-source",
        "conceptKey": "e05",
        "attackType": "normal",
        "prompt": "감수분열 중 상동염색체의 교차는 새로운 대립유전자를 만든다.",
        "answer": false,
        "explanation": "재배열이지 새 대립유전자가 아니에요.",
        "bossTalk": {
          "tauntOnWrong": "교차는 기존 대립유전자를 재배열해요. 새 대립유전자는 돌연변이로 생겨요.",
          "hintOnCenter": "교차는 기존 대립유전자를 재배열해요. 새 대립유전자는 돌연변이로 생겨요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-variation-source-ox-5",
        "nodeId": "7-variation-source",
        "conceptKey": "e06",
        "attackType": "normal",
        "prompt": "개체 한 마리의 겉모양만 살펴보아도 개체군 전체의 유전적 변이를 빠짐없이 알 수 있다.",
        "answer": false,
        "explanation": "표본 여러 개의 유전적 차이를 비교해야 집단 내 변이를 추정할 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "표현형에 잘 나타나지 않는 차이와 표본 크기도 고려해요.",
          "hintOnCenter": "표현형에 잘 나타나지 않는 차이와 표본 크기도 고려해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-variation-source-ox-6",
        "nodeId": "7-variation-source",
        "conceptKey": "e06",
        "attackType": "normal",
        "prompt": "1980년대 분자생물학의 발전으로 유전적 변이를 직접 조사할 수 있게 되었다.",
        "answer": true,
        "explanation": "1960년대엔 단백질 다형성으로 추론했어요.",
        "bossTalk": {
          "tauntOnWrong": "1980년대부터 직접 조사했어요.",
          "hintOnCenter": "1980년대부터 직접 조사했어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "7-frequency": [
      {
        "id": "7-frequency-ox-1",
        "nodeId": "7-frequency",
        "conceptKey": "f01",
        "attackType": "normal",
        "prompt": "한 개체군의 유전자 풀에는 여러 개체와 여러 유전자 위치의 대립유전자가 포함된다.",
        "answer": true,
        "explanation": "개별 개체의 유전형 하나가 아니라 집단에 모인 전체를 말해요.",
        "bossTalk": {
          "tauntOnWrong": "한 개체의 대립유전자 두 개와 집단 전체를 구분해요.",
          "hintOnCenter": "한 개체의 대립유전자 두 개와 집단 전체를 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-frequency-ox-2",
        "nodeId": "7-frequency",
        "conceptKey": "f01",
        "attackType": "normal",
        "prompt": "유전자 풀은 한 개체군이 가진 모든 유전자 위치의 대립유전자 총합이다.",
        "answer": true,
        "explanation": "유전자 풀(gene pool)의 정의예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 유전자 풀(gene pool)의 정의예요.",
          "hintOnCenter": "유전자 풀(gene pool)의 정의예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-frequency-ox-3",
        "nodeId": "7-frequency",
        "conceptKey": "f02",
        "attackType": "normal",
        "prompt": "AA, Aa, aa의 비율이 각각 0.48, 0.36, 0.16이면 A의 빈도는 0.66이다.",
        "answer": true,
        "explanation": "AA는 두 개, Aa는 하나의 A를 제공하므로 0.48+0.36÷2예요.",
        "bossTalk": {
          "tauntOnWrong": "AA 비율과 A 사본의 비율을 섞지 않도록 분모를 확인해요.",
          "hintOnCenter": "AA 비율과 A 사본의 비율을 섞지 않도록 분모를 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-frequency-ox-4",
        "nodeId": "7-frequency",
        "conceptKey": "f02",
        "attackType": "normal",
        "prompt": "대립유전자 빈도는 그 대립유전자 수를 전체 개체 수 N으로 나눈 값이다.",
        "answer": false,
        "explanation": "전체 대립유전자 수 2N으로 나눠요.",
        "bossTalk": {
          "tauntOnWrong": "2배체는 개체마다 대립유전자가 2개라서 2N으로 나눠요.",
          "hintOnCenter": "2배체는 개체마다 대립유전자가 2개라서 2N으로 나눠요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-hardy-weinberg-matrix": [
      {
        "id": "7-hardy-weinberg-matrix-ox-1",
        "nodeId": "7-hardy-weinberg-matrix",
        "conceptKey": "f03",
        "attackType": "normal",
        "prompt": "두 대립유전자 빈도가 0.8과 0.2인 평형 집단에서 이형접합체 비율은 0.32다.",
        "answer": true,
        "explanation": "이형접합체 예상값에는 양쪽 조합을 세는 2가 들어가요.",
        "bossTalk": {
          "tauntOnWrong": "pq, 2pq, p² 중 어느 것이 이형접합체인지 확인해요.",
          "hintOnCenter": "pq, 2pq, p² 중 어느 것이 이형접합체인지 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-hardy-weinberg-matrix-ox-2",
        "nodeId": "7-hardy-weinberg-matrix",
        "conceptKey": "f03",
        "attackType": "normal",
        "prompt": "하디-바인베르그 평형에서 이형접합자의 빈도가 2pq인 것은 우성 대립유전자를 어느 부모에게서 받는지 두 경우가 있기 때문이다.",
        "answer": true,
        "explanation": "정자·난자 중 어느 쪽에서 받는지 두 경우라서 2pq예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 정자·난자 중 어느 쪽에서 받는지 두 경우라서 2pq예요.",
          "hintOnCenter": "정자·난자 중 어느 쪽에서 받는지 두 경우라서 2pq예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-hardy-weinberg-matrix-ox-3",
        "nodeId": "7-hardy-weinberg-matrix",
        "conceptKey": "f03",
        "attackType": "normal",
        "prompt": "하디–바인베르그 평형 상태의 완전 우성 형질에서 우성 표현형을 나타내는 개체의 비율은 p²과 같다.",
        "answer": false,
        "explanation": "완전 우성에서는 동형접합체(p²)와 이형접합체(2pq)가 모두 우성 표현형을 나타내므로 우성 표현형 비율은 p² + 2pq예요.",
        "bossTalk": {
          "tauntOnWrong": "우성 표현형에 포함되는 유전자형이 AA 하나인지, AA와 Aa 둘 다인지 확인해 보세요.",
          "hintOnCenter": "우성 표현형에 포함되는 유전자형이 AA 하나인지, AA와 Aa 둘 다인지 확인해 보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      }
    ],
    "7-equilibrium": [
      {
        "id": "7-equilibrium-ox-1",
        "nodeId": "7-equilibrium",
        "conceptKey": "f04",
        "attackType": "normal",
        "prompt": "작은 개체군이 빠르게 표본 오차를 경험하는 것은 하디–바인베르크의 고전적 평형 조건이다.",
        "answer": false,
        "explanation": "충분히 큰 집단이 조건이라 우연한 표본 변화의 영향이 작아야 해요.",
        "bossTalk": {
          "tauntOnWrong": "개체군 크기가 우연에 주는 영향을 확인해요.",
          "hintOnCenter": "개체군 크기가 우연에 주는 영향을 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-equilibrium-ox-2",
        "nodeId": "7-equilibrium",
        "conceptKey": "f04",
        "attackType": "normal",
        "prompt": "하디-바인베르그 평형이 유지되려면 개체군이 무한히 커야 한다.",
        "answer": true,
        "explanation": "작으면 유전적 부동이 일어나요.",
        "bossTalk": {
          "tauntOnWrong": "다섯 조건 중 하나예요.",
          "hintOnCenter": "다섯 조건 중 하나예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-equilibrium-ox-3",
        "nodeId": "7-equilibrium",
        "conceptKey": "f05",
        "attackType": "normal",
        "prompt": "표현형 색의 개인차가 확인된 사실만으로 여러 세대 사이 대립유전자 빈도의 변화를 확정할 수 있다.",
        "answer": false,
        "explanation": "두 세대의 유전 구성을 직접 비교할 자료가 필요해요.",
        "bossTalk": {
          "tauntOnWrong": "다양한 집단인지와 어느 방향으로 변했는지는 서로 다른 질문이에요.",
          "hintOnCenter": "다양한 집단인지와 어느 방향으로 변했는지는 서로 다른 질문이에요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-equilibrium-ox-4",
        "nodeId": "7-equilibrium",
        "conceptKey": "f05",
        "attackType": "normal",
        "prompt": "개체군의 대립유전자 빈도가 세대에 따라 변하면 소진화가 일어나고 있다고 본다.",
        "answer": true,
        "explanation": "평형에서 벗어나면 소진화가 일어나는 거예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 평형에서 벗어나면 소진화가 일어나는 거예요.",
          "hintOnCenter": "평형에서 벗어나면 소진화가 일어나는 거예요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-mechanisms": [
      {
        "id": "7-mechanisms-ox-1",
        "nodeId": "7-mechanisms",
        "conceptKey": "g01",
        "attackType": "normal",
        "prompt": "돌연변이와 유전자 확산은 집단에 없는 대립유전자를 나중에 늘릴 수 있지만 그 대립유전자가 들어오는 방식은 다르다.",
        "answer": true,
        "explanation": "한쪽은 새로 생기고 다른 쪽은 이미 있던 것이 이동해요.",
        "bossTalk": {
          "tauntOnWrong": "생성과 유입을 같은 과정으로 이름 붙이지 않도록 구분해요.",
          "hintOnCenter": "생성과 유입을 같은 과정으로 이름 붙이지 않도록 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-mechanisms-ox-2",
        "nodeId": "7-mechanisms",
        "conceptKey": "g01",
        "attackType": "normal",
        "prompt": "선택적 교배는 주로 대립유전자 빈도보다 유전자형 빈도에 영향을 준다.",
        "answer": true,
        "explanation": "근친교배는 동형접합 비율을 높여요.",
        "bossTalk": {
          "tauntOnWrong": "표 7.3의 내용이에요.",
          "hintOnCenter": "표 7.3의 내용이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-mechanisms-ox-3",
        "nodeId": "7-mechanisms",
        "conceptKey": "g01",
        "attackType": "normal",
        "prompt": "어느 개체군에서 세대 간 대립유전자 빈도가 변했다면 추가 단서가 없어도 자연선택이 원인이라고 확정할 수 있다.",
        "answer": false,
        "explanation": "대립유전자 빈도 변화는 자연선택 외에 유전적 부동, 유전자 확산, 돌연변이 등으로도 일어나므로 사건의 단서를 함께 확인해야 해요.",
        "bossTalk": {
          "tauntOnWrong": "빈도 변화라는 결과 하나만으로 다섯 가지 기작 가운데 원인을 하나로 확정할 수 있는지 살펴보세요.",
          "hintOnCenter": "빈도 변화라는 결과 하나만으로 다섯 가지 기작 가운데 원인을 하나로 확정할 수 있는지 살펴보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      }
    ],
    "7-origin-and-flow": [
      {
        "id": "7-origin-and-flow-ox-1",
        "nodeId": "7-origin-and-flow",
        "conceptKey": "g02",
        "attackType": "normal",
        "prompt": "돌연변이는 항상 새로운 환경에서 유리한 방향으로만 생긴다.",
        "answer": false,
        "explanation": "돌연변이 자체와 그 뒤에 선택되는 결과는 별개의 과정이에요.",
        "bossTalk": {
          "tauntOnWrong": "새 변화 발생이 환경에 좋을 필요가 있는지 검토해요.",
          "hintOnCenter": "새 변화 발생이 환경에 좋을 필요가 있는지 검토해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-origin-and-flow-ox-2",
        "nodeId": "7-origin-and-flow",
        "conceptKey": "g02",
        "attackType": "normal",
        "prompt": "중립돌연변이는 개체에게 해도 이로움도 주지 않는 돌연변이이다.",
        "answer": true,
        "explanation": "중립돌연변이의 정의예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 중립돌연변이의 정의예요.",
          "hintOnCenter": "중립돌연변이의 정의예요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-origin-and-flow-ox-3",
        "nodeId": "7-origin-and-flow",
        "conceptKey": "g03",
        "attackType": "normal",
        "prompt": "꽃가루가 개체군의 경계를 넘어 다른 집단의 식물과 수정하면 대립유전자가 옮겨 갈 수 있다.",
        "answer": true,
        "explanation": "배우자가 이동해 번식에 참여한다는 조건이 충족돼요.",
        "bossTalk": {
          "tauntOnWrong": "단순한 이동과 실제로 번식에 참여했는지를 구분해요.",
          "hintOnCenter": "단순한 이동과 실제로 번식에 참여했는지를 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-origin-and-flow-ox-4",
        "nodeId": "7-origin-and-flow",
        "conceptKey": "g03",
        "attackType": "normal",
        "prompt": "유전자 확산은 개체군 사이의 유전적 차이를 크게 만든다.",
        "answer": false,
        "explanation": "새 변이를 들여오지만 개체군끼리는 비슷해져요.",
        "bossTalk": {
          "tauntOnWrong": "유전자 확산은 개체군 사이의 차이를 줄여요.",
          "hintOnCenter": "유전자 확산은 개체군 사이의 차이를 줄여요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-drift": [
      {
        "id": "7-drift-ox-1",
        "nodeId": "7-drift",
        "conceptKey": "g04",
        "attackType": "normal",
        "prompt": "대립유전자 비율을 무작위로 바꾸는 유전적 부동은 집단이 클수록 일반적으로 강하게 드러난다.",
        "answer": false,
        "explanation": "작은 집단에서는 우연히 포함되거나 제외되는 개체가 큰 비중을 차지해요.",
        "bossTalk": {
          "tauntOnWrong": "표본 크기와 통계적 흔들림의 관계를 확인하세요.",
          "hintOnCenter": "표본 크기와 통계적 흔들림의 관계를 확인하세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-drift-ox-2",
        "nodeId": "7-drift",
        "conceptKey": "g04",
        "attackType": "normal",
        "prompt": "유전적 부동은 큰 개체군보다 작은 개체군에서 영향이 크다.",
        "answer": true,
        "explanation": "작은 개체군일수록 우연의 영향이 커요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 작은 개체군일수록 우연의 영향이 커요.",
          "hintOnCenter": "작은 개체군일수록 우연의 영향이 커요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-drift-ox-3",
        "nodeId": "7-drift",
        "conceptKey": "g05",
        "attackType": "normal",
        "prompt": "병목을 겪은 집단에서 개체 수가 다시 늘어도 사라진 대립유전자가 자동으로 돌아오는 것은 아니다.",
        "answer": true,
        "explanation": "남은 구성원만 번식하면 잃은 원래 변이가 되돌아오지 않을 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "개체 수의 회복과 유전 변이의 회복을 따로 추적해요.",
          "hintOnCenter": "개체 수의 회복과 유전 변이의 회복을 따로 추적해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-drift-ox-4",
        "nodeId": "7-drift",
        "conceptKey": "g05",
        "attackType": "normal",
        "prompt": "병목현상 뒤에 개체 수가 다시 늘어나면 유전적 변이도 원래대로 회복된다.",
        "answer": false,
        "explanation": "유전적 변이는 크게 줄어든 채로 남아요.",
        "bossTalk": {
          "tauntOnWrong": "개체 수가 늘어도 잃은 대립유전자는 돌아오지 않아요.",
          "hintOnCenter": "개체 수가 늘어도 잃은 대립유전자는 돌아오지 않아요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-drift-ox-5",
        "nodeId": "7-drift",
        "conceptKey": "g06",
        "attackType": "normal",
        "prompt": "창시자 집단은 모집단 전체의 대립유전자 비율을 항상 정확히 복제한다.",
        "answer": false,
        "explanation": "처음 정착한 표본이 작으면 모집단과 다른 조합을 가질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "정착자 수와 그들이 대표하는 유전자 풀의 범위를 확인해요.",
          "hintOnCenter": "정착자 수와 그들이 대표하는 유전자 풀의 범위를 확인해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-drift-ox-6",
        "nodeId": "7-drift",
        "conceptKey": "g06",
        "attackType": "normal",
        "prompt": "창시자 효과로 원래 개체군에서 드물던 대립유전자가 새 개체군에서 높은 빈도로 나타날 수 있다.",
        "answer": true,
        "explanation": "작은 표본이라 빈도가 크게 달라질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 작은 표본이라 빈도가 크게 달라질 수 있어요.",
          "hintOnCenter": "작은 표본이라 빈도가 크게 달라질 수 있어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-drift-ox-7",
        "nodeId": "7-drift",
        "conceptKey": "g07",
        "attackType": "normal",
        "prompt": "보전 대상 집단이 회복된 개체 수와 함께 유전적 다양성도 추적할 이유가 있다.",
        "answer": true,
        "explanation": "개체 수가 늘더라도 병목에서 없어진 변이가 그대로일 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "마릿수와 서로 다른 대립유전자의 수가 같은 지표인지 확인해요.",
          "hintOnCenter": "마릿수와 서로 다른 대립유전자의 수가 같은 지표인지 확인해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-drift-ox-8",
        "nodeId": "7-drift",
        "conceptKey": "g07",
        "attackType": "normal",
        "prompt": "멸종위기종은 병목현상으로 유전적 변이가 줄어 질병과 환경 변화에 취약해질 수 있다.",
        "answer": true,
        "explanation": "치타가 예예요.",
        "bossTalk": {
          "tauntOnWrong": "보존생물학에서 중요한 점이에요.",
          "hintOnCenter": "보존생물학에서 중요한 점이에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-selection-patterns": [
      {
        "id": "7-selection-patterns-ox-1",
        "nodeId": "7-selection-patterns",
        "conceptKey": "g08",
        "attackType": "normal",
        "prompt": "한 환경에서 생존 기간이 가장 길면 자손을 남기지 못해도 상대적 적응도가 항상 가장 높다.",
        "answer": false,
        "explanation": "적응도의 비교에서는 해당 환경에서 남긴 번식 가능한 자손 수가 중요해요.",
        "bossTalk": {
          "tauntOnWrong": "오래 사는 것과 세대에 기여한 자손을 구분해요.",
          "hintOnCenter": "오래 사는 것과 세대에 기여한 자손을 구분해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-selection-patterns-ox-2",
        "nodeId": "7-selection-patterns",
        "conceptKey": "g08",
        "attackType": "normal",
        "prompt": "자연선택은 대립유전자에 직접 작용하는 것이 아니라 개체의 표현형에 작용한다.",
        "answer": true,
        "explanation": "살아남아 번식한 개체의 대립유전자가 전해져요.",
        "bossTalk": {
          "tauntOnWrong": "선택되는 것은 개체의 표현형이에요.",
          "hintOnCenter": "선택되는 것은 개체의 표현형이에요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-selection-patterns-ox-3",
        "nodeId": "7-selection-patterns",
        "conceptKey": "g09",
        "attackType": "normal",
        "prompt": "양극단에서 중간 형태보다 번식 성공이 높다면 분단 선택과 부합한다.",
        "answer": true,
        "explanation": "분포에서 두 극단 쪽이 강화돼요.",
        "bossTalk": {
          "tauntOnWrong": "중간이 가장 유리한 안정화 선택과 자료 패턴을 비교해요.",
          "hintOnCenter": "중간이 가장 유리한 안정화 선택과 자료 패턴을 비교해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-selection-patterns-ox-4",
        "nodeId": "7-selection-patterns",
        "conceptKey": "g09",
        "attackType": "normal",
        "prompt": "분단성 선택은 양쪽 극단의 표현형을 늘려 다형성을 촉진한다.",
        "answer": true,
        "explanation": "양극단이 늘어나요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 양극단이 늘어나요.",
          "hintOnCenter": "양극단이 늘어나요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-mating": [
      {
        "id": "7-mating-ox-1",
        "nodeId": "7-mating",
        "conceptKey": "g10",
        "attackType": "normal",
        "prompt": "포식자에게 잘 보이는 장식은 어떤 경우에도 집단에서 늘 수 없다.",
        "answer": false,
        "explanation": "짝 선택에서 받는 번식 이점이 다른 손실보다 크면 장식이 퍼질 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "살아남은 비율과 짝을 얻어 남긴 자손을 비교해요.",
          "hintOnCenter": "살아남은 비율과 짝을 얻어 남긴 자손을 비교해요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-mating-ox-2",
        "nodeId": "7-mating",
        "conceptKey": "g10",
        "attackType": "normal",
        "prompt": "성적 이형성의 가장 흔한 원인은 성선택이다.",
        "answer": true,
        "explanation": "공작의 화려한 꼬리가 예예요.",
        "bossTalk": {
          "tauntOnWrong": "성선택이 수컷·암컷의 차이를 만들어요.",
          "hintOnCenter": "성선택이 수컷·암컷의 차이를 만들어요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-mating-ox-3",
        "nodeId": "7-mating",
        "conceptKey": "g11",
        "attackType": "normal",
        "prompt": "친족 사이 교배가 잦아지면 이형접합 상태가 줄고 동형접합 상태가 늘 수 있다.",
        "answer": true,
        "explanation": "가까운 개체들이 공유한 대립유전자가 한 자손에게 함께 전해질 기회가 늘어요.",
        "bossTalk": {
          "tauntOnWrong": "새 대립유전자 발생과 유전자형 조합의 변경을 구별해요.",
          "hintOnCenter": "새 대립유전자 발생과 유전자형 조합의 변경을 구별해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-mating-ox-4",
        "nodeId": "7-mating",
        "conceptKey": "g11",
        "attackType": "normal",
        "prompt": "근친교배를 하면 이형접합자의 빈도가 늘어난다.",
        "answer": false,
        "explanation": "그래서 열성 표현형이 더 자주 드러나요.",
        "bossTalk": {
          "tauntOnWrong": "동형접합자가 늘고 이형접합자는 줄어요.",
          "hintOnCenter": "동형접합자가 늘고 이형접합자는 줄어요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ],
    "7-maintained-variation": [
      {
        "id": "7-maintained-variation-ox-1",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h01",
        "attackType": "normal",
        "prompt": "열성 대립유전자는 이형접합 상태에서도 언제나 표현형에 그대로 드러난다.",
        "answer": false,
        "explanation": "완전 열성인 경우 이형접합에선 우성 형질이 관찰될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "대립유전자의 존재 여부와 표현형에 드러나는지를 나누어요.",
          "hintOnCenter": "대립유전자의 존재 여부와 표현형에 드러나는지를 나누어요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-maintained-variation-ox-2",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h01",
        "attackType": "normal",
        "prompt": "2배체 생물에서 열성 대립유전자는 이형접합 상태에서 자연선택으로부터 보호받을 수 있다.",
        "answer": true,
        "explanation": "표현형에 거의 드러나지 않아요.",
        "bossTalk": {
          "tauntOnWrong": "우성 대립유전자에 가려져 보호받아요.",
          "hintOnCenter": "우성 대립유전자에 가려져 보호받아요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-maintained-variation-ox-3",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h02",
        "attackType": "normal",
        "prompt": "한 집단에서 두 표현형이 여러 세대 동안 안정적인 비율로 유지되면 평형다형성의 단서가 될 수 있다.",
        "answer": true,
        "explanation": "다형성과 그 빈도의 세대 간 지속이 모두 관찰해야 할 부분이에요.",
        "bossTalk": {
          "tauntOnWrong": "현재 어느 쪽이 더 흔한지와 유지되는지를 구분해요.",
          "hintOnCenter": "현재 어느 쪽이 더 흔한지와 유지되는지를 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-maintained-variation-ox-4",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h02",
        "attackType": "normal",
        "prompt": "평형다형성은 두 가지 이상의 표현형이 안정적인 비율로 여러 세대 동안 유지되는 것이다.",
        "answer": true,
        "explanation": "평형다형성의 정의예요.",
        "bossTalk": {
          "tauntOnWrong": "다시 확인해 보세요. 평형다형성의 정의예요.",
          "hintOnCenter": "평형다형성의 정의예요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "7-maintained-variation-ox-5",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h03",
        "attackType": "normal",
        "prompt": "어떤 환경에서 이형접합체의 적응도가 두 동형접합체보다 높으면 두 대립유전자가 유지될 수 있다.",
        "answer": true,
        "explanation": "중간 조합의 번식 이점이 각각의 대립유전자를 집단에 남기는 데 기여해요.",
        "bossTalk": {
          "tauntOnWrong": "두 대립유전자 중 하나가 모든 환경에서 우세하다고 단정하지 않아요.",
          "hintOnCenter": "두 대립유전자 중 하나가 모든 환경에서 우세하다고 단정하지 않아요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "7-maintained-variation-ox-6",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h03",
        "attackType": "normal",
        "prompt": "Hb^A/Hb^S 이형접합자는 말라리아가 흔한 지역에서 상대적 적응도가 높다.",
        "answer": true,
        "explanation": "이형접합자 이점이에요.",
        "bossTalk": {
          "tauntOnWrong": "말라리아에 더 잘 견뎌요.",
          "hintOnCenter": "말라리아에 더 잘 견뎌요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "7-maintained-variation-ox-7",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h04",
        "attackType": "normal",
        "prompt": "선택적으로 중립인 변이의 빈도는 세대를 지나도 절대 바뀔 수 없다.",
        "answer": false,
        "explanation": "선택 차이가 없더라도 유전적 부동처럼 다른 기작이 비율을 흔들 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "선택에 미치는 효과가 없는 것과 빈도가 고정되는 것을 구분해요.",
          "hintOnCenter": "선택에 미치는 효과가 없는 것과 빈도가 고정되는 것을 구분해요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "7-maintained-variation-ox-8",
        "nodeId": "7-maintained-variation",
        "conceptKey": "h04",
        "attackType": "normal",
        "prompt": "중립변이 가설에 따르면 일부 유전적 변이는 자연선택으로 보존되지도 제거되지도 않는다.",
        "answer": true,
        "explanation": "선택적 중립성이에요.",
        "bossTalk": {
          "tauntOnWrong": "중립변이 가설의 내용이에요.",
          "hintOnCenter": "중립변이 가설의 내용이에요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      }
    ]
  },
  "chapterBoss": {
    "chapterId": "7",
    "name": "다윈-하디 대군주",
    "subtitle": "7장 진화 사상과 소진화 종합 결전",
    "avatarEmoji": "👑",
    "introLine": "7장 진화 사상과 소진화 핵심 개념을 기출 OX 10문항으로 점검해 보세요.",
    "defeatLine": "7장 진화 사상과 소진화 전 범위를 깔끔하게 정리했어요!",
    "questions": [
      {
        "id": "ch7-final-ox-1",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "상동형질은 공통조상에서 유래해 기본 구조가 같지만 현재 기능이 다를 수 있고, 상사형질은 기원은 다르지만 비슷한 환경 적응으로 기능이 유사해진 것이다.",
        "answer": true,
        "explanation": "상동성은 현재 기능의 일치보다 공통 기원이 판단 기준이에요.",
        "bossTalk": {
          "tauntOnWrong": "상동형질은 공통 기원, 상사형질은 독립 기원과 유사 기능으로 구분해요.",
          "hintOnCenter": "돼지 앞다리·박쥐 날개(상동)와 독립적으로 진화한 구조(상사)의 차이를 보세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "ch7-final-ox-2",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "살충제에 노출된 개체가 필요에 의해 저항성 유전자를 새로 만들고 그 결과 개체 수가 증가했다면 자연선택에 의한 소진화이다.",
        "answer": false,
        "explanation": "변이는 노출 전부터 존재하며(필요에 의한 생성 X), 소진화는 개체 수 증가가 아니라 세대 간 대립유전자 빈도 변화로 판정해요.",
        "bossTalk": {
          "tauntOnWrong": "기존 변이의 존재 여부와 개체군 빈도 변화 기준 두 가지를 함께 확인해요.",
          "hintOnCenter": "변이가 언제 생기는지와 소진화의 판정 단위가 무엇인지 살펴보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "ch7-final-ox-3",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "하디–바인베르그 평형 조건에서 비무작위 교배가 일어나면 한 세대의 유전자형 비율은 평형에서 이탈할 수 있지만, 그것만으로 세대 간 p·q 변화가 증명되지는 않는다.",
        "answer": true,
        "explanation": "비무작위 교배는 유전자형 비율을 바꿀 수 있으나, 대립유전자 빈도(p, q) 자체는 유지될 수 있어요.",
        "bossTalk": {
          "tauntOnWrong": "한 세대의 유전자형 평형 이탈과 세대 간 대립유전자 빈도 변화를 구분해요.",
          "hintOnCenter": "근친교배에서 동형접합 비율과 대립유전자 빈도 p·q가 각각 어떻게 변하는지 보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "ch7-final-ox-4",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "하디–바인베르그 평형 집단(N=1,000)에서 완전 열성 표현형(aa)이 160개체라면, 이형접합체(Aa) 예상 개체 수는 480개체이다.",
        "answer": true,
        "explanation": "q² = 160/1,000 = 0.16이므로 q = 0.4, p = 0.6이고, 2pq = 0.48 × 1,000 = 480개체예요.",
        "bossTalk": {
          "tauntOnWrong": "열성 표현형 비율 0.16은 q가 아니라 q²예요. 제곱근으로 q를 먼저 구해 보세요.",
          "hintOnCenter": "q² = 0.16에서 q, p, 2pq 순으로 계산해 보세요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "ch7-final-ox-5",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "병목현상과 창시자 효과는 모두 우연한 표본 추출에 의한 유전적 부동이며, 이후 개체 수가 회복되어도 소실된 대립유전자가 자동으로 복원되지는 않는다.",
        "answer": true,
        "explanation": "기존 집단 급감(병목)과 소수의 새 정착(창시자) 모두 유전적 부동이며, 사라진 대립유전자는 개체 수 회복만으로 돌아오지 않아요.",
        "bossTalk": {
          "tauntOnWrong": "개체 수 회복과 유전적 다양성(대립유전자) 복원은 별개예요.",
          "hintOnCenter": "병목 이후 개체 수가 늘어난 치타 집단의 유전적 다양성을 떠올려 보세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "ch7-final-ox-6",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "감수분열의 교차는 새로운 대립유전자를 만들어 내고, 다른 집단에 이미 있던 대립유전자가 이주로 들어오는 것도 돌연변이에 해당한다.",
        "answer": false,
        "explanation": "새 대립유전자 생성은 돌연변이, 기존 조합 재배열은 교차, 다른 집단에서 유입되는 것은 유전자 확산이에요.",
        "bossTalk": {
          "tauntOnWrong": "생성(돌연변이), 조합 변경(교차), 외부 유입(유전자 확산)을 각각 구분해요.",
          "hintOnCenter": "새 대립유전자를 만드는 과정과 이미 있는 것을 섞거나 옮기는 과정을 나눠 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      },
      {
        "id": "ch7-final-ox-7",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "세 표현형 중 중간형의 평균 자손 수가 양쪽 극단보다 꾸준히 많다면 여러 세대에 걸쳐 분포 폭이 줄어드는 안정화 선택이 예상된다.",
        "answer": true,
        "explanation": "중간형의 상대적 적응도가 가장 높으면 양쪽 극단이 줄고 분산이 감소하는 안정화 선택이 일어나요.",
        "bossTalk": {
          "tauntOnWrong": "어느 표현형의 번식 이점이 가장 높은지에 따라 방향성·안정화·분단성을 구분해요.",
          "hintOnCenter": "중간형이 유리할 때 분포의 평균과 폭이 어떻게 바뀌는지 확인해 보세요.",
          "panicOnHit": "정확한 판단이에요!"
        }
      },
      {
        "id": "ch7-final-ox-8",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "동일한 조건에서 시토크롬 c의 아미노산 서열을 비교할 때, 두 종이 계통적으로 가까울수록 서열 차이가 더 크게 나타난다.",
        "answer": false,
        "explanation": "같은 조건에서 비교할 때 계통적으로 가까울수록 아미노산 서열 차이가 적게 나타나요(침팬지 0 < 개 13 < 효모 56).",
        "bossTalk": {
          "tauntOnWrong": "가까운 계통일수록 공통조상에서 갈라진 시간이 짧아 서열 차이가 적어요.",
          "hintOnCenter": "사람과 침팬지·개·효모의 시토크롬 c 아미노산 차이 수를 비교해 보세요.",
          "panicOnHit": "개념의 기준을 분명하게 짚었어요."
        }
      },
      {
        "id": "ch7-final-ox-9",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "유전자 확산이 활발해지면 집단 안에는 새로운 변이가 유입되고, 두 집단 사이의 유전적 차이는 감소하는 경향을 보인다.",
        "answer": true,
        "explanation": "개체나 배우자의 이동과 번식으로 대립유전자가 섞이면 집단 간 유전적 차이가 줄어드는 경향이 있어요.",
        "bossTalk": {
          "tauntOnWrong": "두 집단 사이에 유전자가 계속 섞이면 서로의 유전 구성이 닮아 가요.",
          "hintOnCenter": "지속적인 이주와 번식이 집단 간 차이를 키우는지 줄이는지 생각해 보세요.",
          "panicOnHit": "정확해요! 핵심 개념을 잘 파악했어요."
        }
      },
      {
        "id": "ch7-final-ox-10",
        "nodeId": "chapter:7",
        "attackType": "normal",
        "prompt": "근친교배가 지속되면 이형접합 비율이 증가하고 동형접합 비율이 감소하여 열성 표현형의 노출이 줄어든다.",
        "answer": false,
        "explanation": "근친교배는 동형접합 비율을 높이고 이형접합 비율을 낮추어 숨어 있던 열성 표현형의 노출을 증가시켜요.",
        "bossTalk": {
          "tauntOnWrong": "가까운 혈연 간 교배는 동형접합 증가, 이형접합 감소로 이어져요.",
          "hintOnCenter": "동형접합과 이형접합 비율의 변화 방향을 다시 확인해 보세요.",
          "panicOnHit": "맞아요. 다음 문항으로 이어가요."
        }
      }
    ],
    "themeColor": "#facc15",
    "loot": {
      "id": "loot-ch7-final",
      "name": "소진화 대군주의 황금 DNA 왕관",
      "emoji": "👑",
      "rarity": "legendary",
      "summary": "7장 완전 정복! 유전 변이 → 자연선택·부동·확산 → 세대 간 대립유전자 빈도 변화"
    },
    "avatarUrl": bossCh7Final
  }
};
