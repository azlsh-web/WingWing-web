"""🖼️ 학습 그림 zip: 장마다 뼈대.md의 개념(▸)과 키워드를 Gemini 그림 생성에 맡길 zip으로 묶는다.

키워드 = 굵은 글씨(표 제목 빼고) + '한글(영어)'로 적힌 용어. 개념 하나가 칸 하나(키워드가 많으면 4개씩 나눠 여러 칸),
3×3 시트 한 장에 9칸. 창(Gemini 채팅) 하나에 시트 SHEETS_PER_WINDOW장까지 — 넘으면 창을 나눈다.
'(수업에서 뺌)'이 붙은 제목·소주제 아래 개념은 시험 범위가 아니라서 뺀다.

  python -I tools/workflow/학습그림.py "과목/생명과학 NEW/Work" <출력 폴더> [장 …]

출력: <창>/<창>.zip(지시서.md · 시트목록.md) · 붙여넣을말.md · 목록.json(시트 칸 → 그림 키 i<장>-<개념>-<n>)
받은 시트는 칸을 잘라 목록.json의 키대로 넣는다(게임그림자르기.mjs와 같은 방식).
"""
import json
import re
import sys
import zipfile
from pathlib import Path

COLS = ROWS = 3
PER_SHEET = COLS * ROWS
LABELS_PER_CELL = 4
SHEETS_PER_WINDOW = 6

BOLD = re.compile(r"\*\*(.+?)\*\*")
ENG = re.compile(r"\(([A-Za-z][A-Za-z0-9 ,.'’/-]*)\)")
FIG = re.compile(r"!\[[^\]]*\]\([^)]*\)")
CUT = "(수업에서 뺌)"


def label_of(term: str) -> str:
    """'구심성 뉴런(afferent neuron, 감각뉴런)' → '구심성 뉴런'"""
    return re.split(r"\s*[(（]", term)[0].replace("*", "").strip(" :·")


def eng_terms(line: str):
    """'…와 대륙이동(continental drift)' → 대륙이동 (괄호 바로 앞 낱말 하나)"""
    found = []
    for m in ENG.finditer(line):
        words = line[: m.start()].rstrip().split()
        if not words:
            continue
        term = words[-1].strip("*,·:;\"'“”‘’[]")
        # '현대적 종합론' · '다발성 경화증'처럼 -적 · -성으로 꾸미는 낱말은 붙인다
        if len(words) >= 2 and re.fullmatch(r"[가-힣]+(적|성)", words[-2].strip("*")):
            term = f"{words[-2].strip('*')} {term}"
        if re.fullmatch(r"[가-힣][가-힣 ·-]*", term) and len(term) >= 2:
            found.append(term)
    return found


def is_term(t: str) -> bool:
    """굵은 글씨 중 용어가 아닌 강조 문구('pH가 약 7.2로 낮아지면서' · '98.5%' · '코·입 → 인두')를 거른다."""
    if not t or any(s in t for s in "$%→=~") or " nm" in t or re.search(r"\d", t) and not re.search(r"[A-Za-z가-힣]{2}", t):
        return False
    if len(t.split()) >= 4 or len(t) > 16:
        return False
    if re.search(r"(면서|하며|이며|으며|지며|느리며|고|혀|져|어|아|면|로|게|다|요|니|인가)$", t) and not re.search(r"(효소|소고|도고)$", t):
        return False
    return t not in {"대부분", "주요 기능"}


def read_chapter(path: Path):
    """개념 목록: (키, 제목, 키워드[], 본문 줄[]). 수업에서 뺀 곳은 건너뛴다."""
    items, cur = [], None
    cut_level = None  # 뺀 제목의 # 개수
    cut_quote = False  # 뺀 소주제(>) 아래
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip()
        h = re.match(r"^(#{1,6})\s", line)
        if h:
            level = len(h.group(1))
            if cut_level is not None and level <= cut_level:
                cut_level = None
            if CUT in line and cut_level is None:
                cut_level = level
            cut_quote, cur = False, None
            continue
        if line.startswith(">"):
            cut_quote, cur = CUT in line, None
            continue
        m = re.match(r"^▸\s*(\S+)", line)
        if m:
            cur = None
            if cut_level is None and not cut_quote:
                cur = {"키": m.group(1), "제목": None, "줄": []}
                items.append(cur)
            continue
        if cur is None or not line.strip() or FIG.fullmatch(line.strip()):
            continue
        if cur["제목"] is None:
            b = BOLD.search(line)
            cur["제목"] = label_of(b.group(1)) if b else line.strip()
        cur["줄"].append(FIG.sub("", line).strip())

    seen = set()
    out = []
    for it in items:
        text = "\n".join(it["줄"])
        if "[시험 제외" in text:
            continue
        bold = [b for b in BOLD.findall("\n".join(it["줄"][1:])) if not b.startswith("표 ")]
        terms = [label_of(b) for b in bold]
        for l in it["줄"]:
            terms += eng_terms(BOLD.sub(lambda x: x.group(1), l))
        labels = []
        for t in terms:
            # '유전자형 빈도' 다음의 '빈도', 제목 '유전자 확산' 안의 '확산'처럼 이미 있는 말의 일부는 뺀다
            if not is_term(t) or t == it["제목"] or any(t in s for s in seen | set(labels)):
                continue
            if t in it["제목"] and len(t) <= 2:
                continue
            labels.append(t)
        seen.update(labels)
        out.append((it["키"], it["제목"], labels, it["줄"]))
    return out


def cells_of(chapter: int, items):
    cells = []
    for key, title, labels, lines in items:
        groups = [labels[i:i + LABELS_PER_CELL] for i in range(0, len(labels), LABELS_PER_CELL)] or [[]]
        for n, g in enumerate(groups, 1):
            cells.append({"키": f"i{chapter}-{key}-{n}", "개념": key, "제목": title, "이름표": g,
                          "나눔": f"{n}/{len(groups)}" if len(groups) > 1 else "", "글": lines})
    return cells


GUIDE = """# 학습 그림 지시서 — {window}

너는 대학 생명과학 교재의 그림 작가다. 이 zip의 `시트목록.md`에 있는 시트 {n}장을 **시트01부터 차례로 모두** 그린다.
되묻지 말고 바로 시작한다. 한 답에 한 장씩이면 내가 "계속"이라고 할 때 다음 시트를 그린다. 모두 그리면 "끝"이라고 말한다.

## 시트 한 장
- 정사각형 한 장을 가로 {cols}칸 × 세로 {rows}칸, 모두 9칸으로 똑같이 나눈다. 칸 순서는 맨 윗줄 왼쪽 → 오른쪽, 그다음 줄.
  칸이 9개보다 적은 시트는 남는 칸을 흰 여백으로 둔다.
- 맨 위 가운데에 작은 검은 글씨로 시트 이름 한 줄만 쓴다(예: `{window} 시트01`). 다른 곳엔 번호를 쓰지 않는다.
- 칸 사이에 선·테두리를 긋지 않고, 칸마다 둘레에 흰 여백을 넉넉히 둔다(나중에 칸을 잘라 따로 쓴다).
- 가장 높은 해상도로 그린다.

## 칸 하나 = 개념 하나
- 칸마다 그 개념을 처음 배우는 대학생이 **그림만 보고 핵심을 알아보게** 그린다: 구조는 단면·확대, 과정은 화살표 흐름, 비교는 나란히, 사람·사건은 장면으로.
- **이름표**: 칸에 적힌 키워드를 **글자 그대로** 짧은 한글 이름표로 모두 넣고 가는 선으로 가리킨다. 이름표가 없는 칸은 제목의 대상을 그린다.
  필요하면 개념 글에 나온 구조 이름 1~2개를 더 넣어도 된다. 문장·설명 글·영어·숫자 표는 넣지 않는다.
- 사실은 **개념 글에 있는 것만** 그린다. 글에 없는 숫자·이름·구조를 지어내지 않는다.
- 모든 칸을 같은 그림체로: 생생한 색의 교재 일러스트(사진 같은 질감 + 깔끔한 외곽선), 흰 바탕.
- 귀여운 캐릭터·말풍선·장식 글자 없이, 공부용으로 정확하게.

## 되돌려 줄 것
- 그림 파일로 저장해 zip으로 묶을 수 있으면 `시트01.png …` 이름으로 묶어 준다. 안 되면 채팅에 시트를 차례로 보여 주면 된다.
"""


def sheet_md(window: str, sheets):
    md = [f"# {window} 시트 목록", "", f"시트 {len(sheets)}장 · 칸 {sum(len(s) for s in sheets)}개", ""]
    for n, cells in enumerate(sheets, 1):
        md += [f"## 시트{n:02d}", ""]
        for i, c in enumerate(cells, 1):
            labels = " · ".join(c["이름표"]) if c["이름표"] else "(없음 — 제목의 대상을 그린다)"
            part = f" ({c['나눔']}칸째: 이 칸은 아래 이름표만)" if c["나눔"] else ""
            md += [f"### 칸 {i} — {c['제목']}{part}", f"- 이름표: {labels}", "- 개념 글:"]
            md += [f"  {l}" for l in c["글"]]
            md.append("")
    return "\n".join(md)


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    work, out = Path(sys.argv[1]), Path(sys.argv[2])
    chapters = [int(c) for c in sys.argv[3:]] or sorted(
        int(p.name[:-1]) for p in work.iterdir() if re.fullmatch(r"\d+장", p.name) and (p / "뼈대.md").exists()
    )
    out.mkdir(parents=True, exist_ok=True)
    listing, paste, summary = {"창": []}, ["# 🖼️ 학습 그림 — 창마다 붙여 넣을 말", ""], []
    for ch in chapters:
        items = read_chapter(work / f"{ch}장" / "뼈대.md")
        cells = cells_of(ch, items)
        sheets = [cells[i:i + PER_SHEET] for i in range(0, len(cells), PER_SHEET)]
        parts = [sheets[i:i + SHEETS_PER_WINDOW] for i in range(0, len(sheets), SHEETS_PER_WINDOW)]
        # 창을 고르게: 7장 시트 8장이면 6+2가 아니라 4+4
        if len(parts) > 1:
            k = len(parts)
            size = -(-len(sheets) // k)
            parts = [sheets[i:i + size] for i in range(0, len(sheets), size)]
        nkw = sum(len(l) for _, _, l, _ in items) + len(items)
        summary.append(f"{ch}장: 개념 {len(items)} · 키워드 {nkw} · 칸 {len(cells)} · 시트 {len(sheets)} · 창 {len(parts)}")
        for w, group in enumerate(parts, 1):
            window = f"{ch}장-{w}" if len(parts) > 1 else f"{ch}장"
            d = out / window
            d.mkdir(exist_ok=True)
            guide = GUIDE.format(window=window, n=len(group), cols=COLS, rows=ROWS)
            with zipfile.ZipFile(d / f"{window}.zip", "w", zipfile.ZIP_DEFLATED) as z:
                z.writestr("지시서.md", guide)
                z.writestr("시트목록.md", sheet_md(window, group))
            listing["창"].append({"창": window, "시트": [
                {"파일": f"시트{n:02d}", "가로": COLS, "세로": ROWS, "키": [c["키"] for c in s],
                 "이름표": [c["이름표"] or [c["제목"]] for c in s]}
                for n, s in enumerate(group, 1)]})
            paste += [f"## {window} (시트 {len(group)}장)", "", "```",
                      f"첨부한 {window}.zip의 지시서.md대로 시트목록.md의 시트01부터 시트{len(group):02d}까지 그림을 차례로 그려 줘. 되묻지 말고 시트01부터 바로 그려.",
                      "```", ""]
    paste += ["받은 시트는 창마다 받은그림/<창 이름>/ 폴더에 시트01.png …로 저장하거나, 받은 순서 그대로 zip으로 묶어 주면 된다.", ""]
    (out / "붙여넣을말.md").write_text("\n".join(paste), encoding="utf-8")
    (out / "목록.json").write_text(json.dumps(listing, ensure_ascii=False, indent=1), encoding="utf-8")
    print("\n".join(summary))
    print(f"창 {len(listing['창'])} · 시트 {sum(len(w['시트']) for w in listing['창'])} → {out}")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    main()
