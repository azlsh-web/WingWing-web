"""맡긴 일의 결과를 숫자로 평가하고 평가표에 한 줄 남긴다 — 지시서를 고친 게 실제로 나아졌는지 판끼리 견주려고 (docs/WORKFLOW.md).

    python -I tools/workflow/평가.py 과목/생명과학/Work/맡김/05_2026-11-14_펫쌤_7장-8장            숫자만 (토큰 적게)
    python -I tools/workflow/평가.py 과목/생명과학/Work/맡김/05_... --표본                           + 장마다 항목 3개를 세 쌤 나란히 (사람·Claude가 읽을 것)
    python -I tools/workflow/평가.py 과목/생명과학/Work/맡김/05_... --기록 "판정: 씀 · 딱쌤 습니다체 다듬음"   평가표.md에 한 줄 추가

받은것/<장>/펫쌤_<쌤>.md (또는 받은것/<장>_펫쌤_<쌤>.md)를 읽는다. 지시서 판은 보낸것/<장>/지시서_펫쌤.md 둘째 줄("> 판 N").
지표 (낮을수록 좋은 것 ↓, 높을수록 좋은 것 ↑):
  빠짐↓        쌤마다 뼈대 단원·항목 중 브릿지·설명이 없는 수
  겹침↓        같은 항목에서 두 쌤의 같은 문장 비율(앞 14글자), 쌤 쌍 중 가장 큰 값 — 검사기 오류 기준 40%
  딱_습니다↓   딱쌤의 '~니다' 문장 수 (해요체로 통일)
  다정_답↑     다정쌤 설명 중 질문 뒤에 답(빈 줄 뒤 글)이 이어지는 비율
  야야_존댓말↓ 야야쌤의 '~요.' 문장 수
  기호↓        마크다운 강조·표·기호(**, |, →, =) 수 — 듣기 설명이라 쓰지 않는다
  길이         쌤마다 설명 평균 글자 수 (딱 < 야야 < 다정 이 자연스럽다)
"""
import re
import sys
sys.stdout.reconfigure(errors="replace")  # Windows 콘솔(cp949)에 없는 글자(—, 이모지)로 죽지 않게
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VOICES = ["딱쌤", "다정쌤", "야야쌤"]
HEAD = re.compile(r"^▸\s+(\S+)\s+(브릿지|설명)")


def parse(text: str) -> dict[tuple[str, str], str]:
    out: dict[tuple[str, str], list[str]] = {}
    cur = None
    for line in text.replace("\r", "").split("\n"):
        m = HEAD.match(line)
        if m:
            cur = (m[1], m[2])
            out[cur] = []
        elif cur and not line.startswith("▸"):
            out[cur].append(line)
    return {k: "\n".join(v).strip() for k, v in out.items()}


def skeleton_keys(text: str) -> tuple[list[str], list[str]]:
    """(항목 키 목록, 단원마다 첫 항목 키)"""
    items, firsts, new_unit = [], [], False
    for line in text.split("\n"):
        if line.startswith("#"):
            new_unit = True
        m = re.match(r"^▸\s+(\S+)", line)
        if m:
            items.append(m[1])
            if new_unit:
                firsts.append(m[1])
            new_unit = False
    return items, firsts


def sentences(md: str) -> list[str]:
    return [re.sub(r"[\s.?!,]", "", x)[:14] for x in re.split(r"(?<=[.?!])\s+", md) if len(re.sub(r"[\s.?!,]", "", x)) >= 18]


def overlap(a: dict, b: dict) -> float:
    total = same = 0
    for k, text in a.items():
        sa, sb = sentences(text), set(sentences(b.get(k, "")))
        total += len(sa)
        same += sum(x in sb for x in sa)
    return same / total if total else 0.0


def find(folder: Path, chapter: str, voice: str) -> Path | None:
    for p in [folder / "받은것" / chapter / f"펫쌤_{voice}.md", folder / "받은것" / f"{chapter}_펫쌤_{voice}.md"]:
        if p.exists():
            return p
    return None


def main() -> None:
    argv = sys.argv[1:]
    folder = Path(argv[0]) if Path(argv[0]).is_absolute() else ROOT / argv[0]
    sample = "--표본" in argv
    note = argv[argv.index("--기록") + 1] if "--기록" in argv else None
    # 장 폴더만 (버튼 하나 zip에는 수업/·지시서/도 있다)
    chapters = sorted(p.name for p in (folder / "보낸것").iterdir() if p.is_dir() and re.fullmatch(r"\d+장", p.name))
    # 지시서 판: 기록.md의 "지시서: 판 N" → 없으면 보낸 지시서 둘째 줄
    log_text = (folder / "기록.md").read_text(encoding="utf-8") if (folder / "기록.md").exists() else ""
    guide = next((g for g in (folder / "보낸것" / chapters[0] / "지시서_펫쌤.md", folder / "보낸것" / "지시서" / "펫쌤.md") if g.exists()), folder / "보낸것" / "지시서" / "펫쌤.md")
    m = re.search(r"지시서:\s*판\s*(\d+)", log_text) or (re.search(r"판\s*(\d+)", guide.read_text(encoding="utf-8").split("\n")[1]) if guide.exists() else None)
    version = f"판{m[1]}" if m else "판?"

    rows = []
    for c in chapters:
        # 새 장은 뼈대를 이번에 받았다 — 보낸 뼈대가 없으면 받은 뼈대로 잰다
        sk = next((p for p in (folder / "보낸것" / c / "뼈대.md", folder / "받은것" / c / "뼈대.md") if p.exists()), None)
        if sk is None:
            print(f"{c}  뼈대 없음 — 건너뜀")
            continue
        items, firsts = skeleton_keys(sk.read_text(encoding="utf-8"))
        V = {}
        for v in VOICES:
            p = find(folder, c, v)
            V[v] = parse(p.read_text(encoding="utf-8")) if p else {}
        if not any(V.values()):  # 버튼 하나: 할 일이 없던 장은 펫쌤을 돌려받지 않는다 — 빠짐으로 세지 않는다
            print(f"{c}  펫쌤 돌려받지 않음")
            continue
        missing = sum(1 for v in VOICES for k in items if (k, "설명") not in V[v]) + sum(1 for v in VOICES for k in firsts if (k, "브릿지") not in V[v])
        pairs = {f"{a[0]}-{b[0]}": overlap(V[a], V[b]) for i, a in enumerate(VOICES) for b in VOICES[i + 1:]}
        ttak = sum(len(re.findall(r"니다[.?]", t)) for t in V["딱쌤"].values())
        asks = [t for (k, kind), t in V["다정쌤"].items() if kind == "설명" and "?" in t]
        answered = sum(1 for t in asks if re.search(r"\?\s*\n\s*\n\s*\S", t))
        yaya = sum(len(re.findall(r"요[.?!]", t)) for t in V["야야쌤"].values())
        symbols = sum(len(re.findall(r"\*\*|\||→|=", t)) for v in VOICES for t in V[v].values())
        length = {v: round(sum(len(t) for (k, kind), t in V[v].items() if kind == "설명") / max(1, sum(1 for k in V[v] if k[1] == "설명"))) for v in VOICES}
        row = {"장": c, "빠짐": missing, "겹침": max(pairs.values()), "딱_습니다": ttak, "다정_답": answered / len(asks) if asks else 0.0,
               "야야_존댓말": yaya, "기호": symbols, "길이": length}
        rows.append(row)
        print(f"{c}  빠짐 {missing} · 겹침 {' '.join(f'{k} {v:.0%}' for k, v in pairs.items())} · 딱_습니다 {ttak} · 다정_답 {answered}/{len(asks)} · 야야_존댓말 {yaya} · 기호 {symbols} · 길이 딱 {length['딱쌤']} 다정 {length['다정쌤']} 야야 {length['야야쌤']}")
        if sample:
            pick = [items[0], items[len(items) // 2], items[-1]]
            for k in pick:
                print(f"\n── {c} {k}")
                for v in VOICES:
                    print(f"[{v}] {V[v].get((k, '설명'), '(없음)')}")
            print()

    if note is not None:
        table = folder.parent / "평가표.md"
        if not table.exists():
            table.write_text(
                "# 맡긴 일 평가표\n\n지시서를 고친 게 나아졌는지 판끼리 견준다. `tools/workflow/평가.py <시행 폴더> --기록 \"판정 · 메모\"`로 한 줄씩 쌓는다.\n"
                "겹침↓ 40% 넘으면 검사기 오류 · 딱_습니다↓ · 다정_답↑ · 야야_존댓말↓ · 기호↓ · 길이 = 딱/다정/야야 설명 평균 글자\n\n"
                "| 시행 | 지시서 | 맡긴 곳 | 장 | 빠짐 | 겹침 | 딱_습니다 | 다정_답 | 야야_존댓말 | 기호 | 길이 | 판정 · 메모 |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n",
                encoding="utf-8")
        log = (folder / "기록.md").read_text(encoding="utf-8") if (folder / "기록.md").exists() else ""
        who = re.search(r"맡긴 곳:\s*(.+)", log)
        with table.open("a", encoding="utf-8") as f:
            for r in rows:
                L = r["길이"]
                f.write(f"| {folder.name.split('_')[0]} | {version} | {who[1].strip() if who else '?'} | {r['장']} | {r['빠짐']} | {r['겹침']:.0%} | {r['딱_습니다']} | {r['다정_답']:.0%} | {r['야야_존댓말']} | {r['기호']} | {L['딱쌤']}/{L['다정쌤']}/{L['야야쌤']} | {note} |\n")
        with (folder / "기록.md").open("a", encoding="utf-8") as f:
            f.write(f"- {datetime.now():%Y-%m-%d %H:%M} 평가표에 적음: {note}\n")
        print(f"평가표에 적었어요: {table}")


if __name__ == "__main__":
    main()
