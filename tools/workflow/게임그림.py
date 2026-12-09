"""🎮 게임 그림 프롬프트: 게임.md의 `그림:`·`안내원:`(장 머리)·`배경:` 줄을 Gemini 그림 생성에 붙여 넣을 말로 묶는다.

캐릭터(보스·안내원·소보스·몹)는 16마리씩 4×4 시트 한 장, 배경은 장마다 한 장.
받은 시트는 칸을 똑같이 잘라 목록.json의 키(game7-a01 …, src/core/workflow/game.ts gameFigureKey)로 넣는다.

  python -I tools/workflow/게임그림.py "과목/생명과학 NEW/Work" <출력 폴더> [장 …]
"""
import json
import math
import re
import sys
from pathlib import Path

PER_SHEET = 16
COLS = 4

STYLE = (
    "모든 칸을 같은 그림체로: 밝고 선명한 색의 2D 판타지 게임 몬스터 일러스트, 깔끔한 외곽선, 부드러운 명암. "
    "칸마다 캐릭터 하나만 전신으로 칸 가운데에, 둘레는 아무것도 없는 흰 여백. "
    "칸 크기는 모두 같고, 칸 사이에 선·테두리를 긋지 않는다. 그림 안에 글자·숫자·번호·말풍선을 넣지 않는다."
)
BG_STYLE = (
    "2D 판타지 게임의 탐험 맵 배경, 밝고 선명한 색, 위에서 비스듬히 내려다본 시점. "
    "캐릭터·사람·글자·숫자·테두리 없이 지형만. 가로 16:9."
)


def read_chapter(path: Path, chapter: int):
    """(키, 이름, 그림 설명) 목록과 배경 설명. 순서 = 보스 → 안내원 → 단원마다 소보스 → 몹"""
    chars, bg = [], None
    head, unit, item = True, None, None
    pending = None  # 단원 소보스는 첫 항목 키를 알아야 키가 정해진다
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if re.match(r"^#{2,6}\s", line):  # 단원 = ## ~ ###### (game.ts HEAD와 같게)
            if pending:
                sys.exit(f"{chapter}장 '{unit}': 소보스는 있는데 항목(▸)이 없습니다")
            head, unit, item, pending = False, line.lstrip("#").strip(), None, None
            continue
        m = re.match(r"^▸\s*(\S+)", line)
        if m:
            item = m.group(1)
            if pending:
                chars.append((f"game{chapter}-u-{item}", *pending))
                pending = None
            continue
        key, _, value = line.partition(":")
        value = value.strip()
        if head:
            if key == "보스":
                name = value.split("|")[0].strip()
            elif key == "그림":
                chars.append((f"game{chapter}-boss", name, value))
            elif key == "안내원":
                chars.append((f"game{chapter}-guide", f"{chapter}장 안내원", value))
            elif key == "배경":
                bg = value
        elif item is None:
            if key == "소보스":
                name = value.split("|")[0].strip()
            elif key == "그림":
                pending = (name, value)
        else:
            if key == "몹":
                name = value.split("|")[0].strip()
            elif key == "그림":
                chars.append((f"game{chapter}-{item}", name, value))
    if pending:
        sys.exit(f"{chapter}장 '{unit}': 소보스는 있는데 항목(▸)이 없습니다")
    return chars, bg


def grid(n: int):
    cols = min(COLS, n)
    return cols, math.ceil(n / cols)


def sheet_prompt(cells):
    cols, rows = grid(len(cells))
    lines = [
        f"그림 한 장을 그려 줘. 정사각형에 가까운 한 장을 가로 {cols}칸 × 세로 {rows}칸, 모두 {len(cells)}칸으로 나눠 "
        f"칸마다 아래 캐릭터를 하나씩 그린다. 순서는 맨 윗줄 왼쪽부터 오른쪽으로, 그다음 줄로.",
        STYLE,
        "",
    ]
    lines += [f"{i}. {name} — {desc}" for i, (_, name, desc) in enumerate(cells, 1)]
    return "\n".join(lines)


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    work, out = Path(sys.argv[1]), Path(sys.argv[2])
    chapters = [int(c) for c in sys.argv[3:]] or sorted(
        int(p.name[:-1]) for p in work.iterdir() if re.fullmatch(r"\d+장", p.name) and (p / "게임.md").exists()
    )
    chars, bgs = [], []
    for c in chapters:
        got, bg = read_chapter(work / f"{c}장" / "게임.md", c)
        chars += got
        if bg:
            bgs.append((f"game{c}-bg", c, bg))

    keys = [k for k, _, _ in chars]
    if len(keys) != len(set(keys)):
        sys.exit("키가 겹칩니다: " + ", ".join(sorted({k for k in keys if keys.count(k) > 1})))

    out.mkdir(parents=True, exist_ok=True)
    sheets = [chars[i:i + PER_SHEET] for i in range(0, len(chars), PER_SHEET)]
    listing = {"시트": [], "배경": []}
    md = [
        "# 🎮 게임 그림 붙여 넣을 말",
        "",
        f"캐릭터 {len(chars)} = 시트 {len(sheets)}장, 배경 {len(bgs)}장. "
        "Gemini 그림 생성에 하나씩 붙여 넣고, 받은 그림을 `받은그림/` 폴더에 **시트01.png … · 배경7.png**처럼 이름을 바꿔 저장한다.",
        "칸 수가 틀리거나 글자가 들어가면 같은 말로 다시 뽑는다.",
        "",
    ]
    for n, cells in enumerate(sheets, 1):
        cols, rows = grid(len(cells))
        name = f"시트{n:02d}"
        listing["시트"].append({"파일": name, "가로": cols, "세로": rows, "키": [k for k, _, _ in cells]})
        md += [f"## {name} ({cols}×{rows}, {cells[0][0]} … {cells[-1][0]})", "", "```", sheet_prompt(cells), "```", ""]
    for key, c, desc in bgs:
        name = f"배경{c}"
        listing["배경"].append({"파일": name, "키": key})
        md += [f"## {name}", "", "```", f"그림 한 장을 그려 줘. {BG_STYLE}\n\n{desc}", "```", ""]

    (out / "붙여넣을말.md").write_text("\n".join(md), encoding="utf-8")
    (out / "목록.json").write_text(json.dumps(listing, ensure_ascii=False, indent=1), encoding="utf-8")
    (out / "받은그림").mkdir(exist_ok=True)
    print(f"장 {chapters} · 캐릭터 {len(chars)} · 시트 {len(sheets)} · 배경 {len(bgs)} → {out}")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main()
