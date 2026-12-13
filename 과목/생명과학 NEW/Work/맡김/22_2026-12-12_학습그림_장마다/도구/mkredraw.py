# 다시그릴것.txt에서 Gemini에 보낼 글(zip 없음)을 만든다.
# usage: python -I mkredraw.py <장> <tag 예: 다시4> [이름 …(빼면 전부)]  → prompts/r_<장>_<tag>.txt
import json, re, sys
from pathlib import Path
G = Path(__file__).parent
W = Path(r"C:/Users/azlsh/orca/workspaces/WingWing-web/make-more-image/과목/생명과학 NEW/Work/맡김/22_2026-12-12_학습그림_장마다")
ch, tag = sys.argv[1], sys.argv[2]
only = sys.argv[3:]
fl = json.loads((W / f"{ch}장/그림목록.json").read_text(encoding="utf-8"))
items = []
for ln in (W / f"{ch}장/받은것/다시그릴것.txt").read_text(encoding="utf-8").splitlines():
    m = re.match(rf"\s*-\s*(i{ch}-[a-z]\d+-\d+)\s*:\s*(.*)", ln)
    if not m or (only and m.group(1) not in only): continue
    n, rest = m.groups()
    if "고칠 점" not in rest and n in fl:  # 고칠 점만 적힌 줄은 그림목록의 그릴 모습을 붙인다
        e = fl[n]; rest = f"{e['제목']} · {e['키워드']} | 그림: {e['그림']} / 고칠 점: {rest}"
    items.append(f"- {n}: {rest}")
if only: assert len(items) == len(only), (len(items), only)
N = len(items); ex = items[0][2:].split(":")[0]
p = f"""[결과_{ch}장_{tag}] 대학 생명과학 학습 사이트 그림 중 아래 {N}장을 같은 이름으로 다시 그려 줘. 줄마다 그릴 모습과 고칠 점이 적혀 있어. 목록에 없는 그림은 그리지 마.

그리는 규칙:
- 반드시 그림 생성 기능으로 그려. 코드(matplotlib·PIL·SVG·HTML)로 그리거나 글자만 넣은 그림은 안 돼.
- 흰 바탕의 깨끗한 교재 일러스트로. 책장을 찍은 사진처럼(책 가장자리·종이 그림자·뒷면 글자 비침) 그리지 마.
- 그림 안에 그림 이름({ex} 같은 것)이나 제목 글자를 쓰지 마. 이름은 채팅 글로만 적어.
- 이름 줄 바로 아래에는 목록에서 그 이름 줄의 내용만 그려. 다른 줄의 그림을 당겨 그리거나 순서를 밀리게 하지 마.
- 실제 생물·기관은 사실적으로. 과정은 단계가 화살표로 이어지게, 비교는 나란히.
- 이름표는 가리키는 부분에 짧은 한글(2~6자)만, 가는 선으로, 선 끝이 그 부분에 정확히 닿게. 문장·설명 글·영어 문단·숫자 표는 넣지 마. 같은 것에 이름표를 두 번 달지 마.
- 목록에 없는 숫자·이름을 지어내지 마. 개수가 적힌 것(염색체 수 등)은 정확히 세어 맞춰. 가로 4:3. 말풍선·장식 글자 없이 공부용으로 정확하게.
돌려주기:
- 파일·zip·코드 실행은 쓰지 마(파일 동기화 오류가 나서 필요 없어). 이름 한 줄 → 그 그림 → 다음 이름 한 줄 → 그 그림 순서로 하나씩 보여 줘. 그림을 먼저 몰아 보여 주고 이름을 나중에 적지 마.
- 한 답에 다 못 그리면 마지막에 `{ch}장 N/{N}장, 다음은 <이름>`이라고 한 줄 적어. 내가 "계속"이라고 하면 다음 그림부터 이어 가.
- 묻거나 계획만 보여 주지 말고 바로 시작해.

""" + "\n".join(items) + "\n"
out = G / "prompts" / f"r_{ch}_{tag}.txt"
out.write_text(p, encoding="utf-8")
print(out.name, N, " ".join(i[2:].split(":")[0] for i in items))
