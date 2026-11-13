"""펫쌤 설명·문제 단계를 다른 AI(ChatGPT 등)에 맡길 zip을 만든다 (docs/WORKFLOW.md).

    python -I tools/workflow/make_zip.py 생명과학 8장          펫쌤 설명 + 문제
    python -I tools/workflow/make_zip.py 생명과학 7장 --펫쌤   펫쌤 설명만 다시 (예전 결과는 이전_펫쌤.md로)
    python -I tools/workflow/make_zip.py 생명과학 7장 8장     여러 장을 zip 하나로 (장별 폴더, 한 번에 맡기기)
    python -I tools/workflow/make_zip.py 생명과학 7장 8장 --도파민   🔥 도파민 펫쌤 (교과서 펫쌤을 사실 기준으로 같이)

넣는 것: 0_먼저읽기.md(붙여 넣을 프롬프트) · 지시서 2개 · 뼈대.md · 그 장 수업 전사본 · Work/<장>/연습문제.md(있으면)
결과: <과목>/Work/<장>/zip/<장>_펫쌤_문제.zip  — AI가 준 펫쌤.md·문제.md는 <과목>/Work/<장>/에 넣고 check로 검사한다.
"""
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

PROMPT = """# {subject} {chapter} — 펫쌤 설명 · 문제 만들기

이 zip의 파일만 보고 두 파일을 만들어 **다운로드할 수 있는 파일**로 주세요.

1. `지시서_펫쌤.md`를 따라 `펫쌤.md`를 만든다. 자료는 `뼈대.md`와 `전사본_*.txt`뿐이다.
   - 전사본에는 다른 장(앞·뒤 장) 수업도 섞여 있다. **뼈대.md에 있는 항목에 해당하는 부분만** 쓴다.
   - 머리줄 날짜는 그 내용이 나온 전사본 파일 이름의 날짜.
2. `지시서_문제.md`를 따라 `문제.md`를 만든다. 자료는 `뼈대.md`, 방금 만든 `펫쌤.md`, (있으면) `연습문제.md`.
   - **뼈대.md의 항목마다 OX 1개 · 3지 1개 · 5지 1개씩**(항목 {items}개 → OX·3지 각 {items}개 이상). 항목 순서대로, 항목마다 OX → 3지 → 5지.
   - 길면 소단원(###)별로 나눠 써도 된다. 마지막에 한 파일로 합쳐 준다.

지킬 것
- 형식은 지시서의 예시와 똑같이. 머리줄·선지 줄 모양이 다르면 검사기가 거부한다.
- 항목 키는 뼈대.md에 있는 것만 쓴다. 뼈대.md는 고치지 않는다.
- 파일 두 개(`펫쌤.md`, `문제.md`)를 따로 준다. 길어서 한 번에 못 쓰면 이어서 써 달라고 하면 된다.
"""


PROMPT_SUPP = """# {subject} {chapter} — 펫쌤 설명(듣기 설명) 만들기

이 zip의 파일만 보고 `펫쌤.md` 하나를 만들어 **다운로드할 수 있는 파일**로 주세요.

- `지시서_펫쌤.md`를 그대로 따른다. 자료는 `뼈대.md`, `전사본_*.txt`, `이전_펫쌤.md`(예전 결과, 수업 보정 참고용).
- 단원 {units}개마다 브릿지 1개, 항목 {items}개마다 풀어 설명 1개(빠짐없이). 전사본에 나온 항목은 날짜를 붙여 보정, 강조는 수업에서 짚은 것만.
- 전사본에는 다른 장 수업도 섞여 있다. 뼈대.md에 있는 내용만 쓴다.
- 길면 단원별로 나눠 써도 된다. 마지막에 한 파일로 합쳐 준다.

지킬 것
- 머리줄 모양은 지시서 예시와 똑같이(`▸ 키 브릿지`, `▸ 키 설명 [날짜]`, `▸ 키 강조 날짜`). 다르면 검사기가 거부한다.
- 항목 키는 뼈대.md에 있는 것만. 뼈대.md는 고치지 않는다.
"""


PROMPT_HYPE = """# {subject} {chapter} — 🔥 도파민 펫쌤 만들기

이 zip의 파일만 보고 `펫쌤_도파민.md` 하나를 만들어 **다운로드할 수 있는 파일**로 주세요.

- `지시서_펫쌤_도파민.md`를 그대로 따른다. 자료는 `뼈대.md`, `교과서_펫쌤.md`(사실의 기준), `전사본_*.txt`.
- 단원 {units}개마다 브릿지 1개, 항목 {items}개마다 설명 1개(빠짐없이). 강조는 쓰지 않는다.
- **반말**로 쓴다(친한 선배가 옆에서 말하듯: "~야", "~거든", "~지?"). 사실은 교과서_펫쌤.md와 같게.
- 머리줄 모양은 교과서 펫쌤과 똑같이(`▸ 키 브릿지`, `▸ 키 설명 [날짜]`). 다르면 검사기가 거부한다.
- 길면 단원별로 나눠 써도 된다. 마지막에 한 파일로 합쳐 준다.
"""


def add_chapter(z: zipfile.ZipFile, base: Path, cfg: dict, subject: str, chapter: str, only_supp: bool, prefix: str, hype: bool = False) -> int:
    """한 장의 자료를 zip에 담는다 (prefix = 여러 장이면 "7장/")"""
    ch = cfg["chapters"][chapter]
    work = base / "Work" / chapter
    skeleton = (work / "뼈대.md").read_text(encoding="utf-8")
    items = sum(1 for line in skeleton.splitlines() if line.startswith("▸ "))
    units = sum(1 for line in skeleton.splitlines() if line.startswith("### "))
    guide = ROOT / "tools" / "workflow" / "지시서"
    if hype:
        z.writestr(prefix + "0_먼저읽기.md", PROMPT_HYPE.format(subject=subject, chapter=chapter, items=items, units=units))
        z.write(work / "펫쌤.md", prefix + "교과서_펫쌤.md")
        z.write(guide / "펫쌤_도파민.md", prefix + "지시서_펫쌤_도파민.md")
        z.writestr(prefix + "뼈대.md", skeleton)
        for date, path in ch["lectures"].items():
            z.write(base / path, f"{prefix}전사본_{date}.txt")
        return items
    if only_supp:
        z.writestr(prefix + "0_먼저읽기.md", PROMPT_SUPP.format(subject=subject, chapter=chapter, items=items, units=units))
        if (work / "펫쌤.md").exists():
            z.write(work / "펫쌤.md", prefix + "이전_펫쌤.md")
    else:
        z.writestr(prefix + "0_먼저읽기.md", PROMPT.format(subject=subject, chapter=chapter, items=items))
        z.write(guide / "문제.md", prefix + "지시서_문제.md")
    z.write(guide / "펫쌤.md", prefix + "지시서_펫쌤.md")
    z.writestr(prefix + "뼈대.md", skeleton)
    for date, path in ch["lectures"].items():
        z.write(base / path, f"{prefix}전사본_{date}.txt")
    if not only_supp and (work / "연습문제.md").exists():
        z.write(work / "연습문제.md", prefix + "연습문제.md")
    return items


MULTI = """# {subject} {chapters} — 한 번에 만들기

폴더({folders})마다 `0_먼저읽기.md`가 있어요. 각 폴더의 자료만 보고, 그 폴더의 0_먼저읽기.md와 지시서대로 만들어 주세요.
결과는 **다운로드할 수 있는 파일**로: {outputs} (또는 그 파일들을 담은 zip).
- 앞 장부터 차례로. 길어서 한 번에 못 쓰면 이어서 써 달라고 하면 돼요.
- 장끼리 자료를 섞지 않아요(각 장의 결과에는 그 장 뼈대의 키만).
"""


def main() -> None:
    """python -I tools/workflow/make_zip.py <과목> <장> [<장> …] [--펫쌤]  — 장이 여럿이면 zip 하나에 장별 폴더로"""
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    only_supp = "--펫쌤" in sys.argv[1:]
    hype = "--도파민" in sys.argv[1:]
    subject, chapters = args[0], args[1:]
    base = ROOT / subject
    cfg = json.loads((base / "Work" / "과목.json").read_text(encoding="utf-8"))
    kind = "도파민" if hype else "펫쌤" if only_supp else "펫쌤_문제"
    multi = len(chapters) > 1
    out = (base / "Work" / "zip" / f"{subject}_{'-'.join(chapters)}_{kind}.zip") if multi else (base / "Work" / chapters[0] / "zip" / f"{chapters[0]}_{kind}.zip")
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        total = 0
        for c in chapters:
            total += add_chapter(z, base, cfg, subject, c, only_supp, f"{c}/" if multi else "", hype)
        if multi:
            names = ["펫쌤_도파민.md"] if hype else ["펫쌤.md"] if only_supp else ["펫쌤.md", "문제.md"]
            outputs = ", ".join(f"`{c}_{n}`" for c in chapters for n in names)
            z.writestr("0_먼저읽기.md", MULTI.format(subject=subject, chapters="·".join(chapters), folders=", ".join(f"`{c}/`" for c in chapters), outputs=outputs))
    print(f"{out} ({out.stat().st_size // 1024}KB, 항목 {total}개)")


if __name__ == "__main__":
    main()
