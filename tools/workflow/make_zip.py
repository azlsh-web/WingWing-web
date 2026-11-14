"""뼈대·펫쌤 설명·강조·문제 단계를 다른 AI(ChatGPT·Gemini·Codex 등)에 맡길 zip을 만든다 (docs/WORKFLOW.md).

    python -I tools/workflow/make_zip.py 오픈소스SW입문 1장 2장 3장 --뼈대   자료만 있는 새 장: 뼈대(목차·항목)
    python -I tools/workflow/make_zip.py 생명과학 9장           새 장: 펫쌤 세 쌤 + 문제
    python -I tools/workflow/make_zip.py 생명과학 7장 8장 --펫쌤  펫쌤 세 쌤만 다시
    python -I tools/workflow/make_zip.py 생명과학 7장 8장 --강조  수업 강조만 (전사본에서, 펫쌤과 따로)
    (뒤에 --메모 "Gemini에 맡김"처럼 붙이면 기록.md에 남는다)

맡길 때마다 새 폴더를 만든다 — 시행마다 무엇을 보냈고 무엇을 받았는지 따로 남긴다:
    과목/<과목>/Work/맡김/<번호>_<날짜>_<종류>_<장들>/
        <과목>_<종류>.zip  AI에 이것만 올린다(프롬프트 없이). 맨 위 README.md가 지시의 전부
        보낸것/        같은 내용을 풀어 둔 것 (폴더를 직접 여는 AI용)
        받은것/<장>/   결과를 넣는 곳 (AI가 직접 저장하거나, 받은 파일을 사람이 넣는다)
        기록.md        언제 · 무엇을 · 누구에게 · 결과는 어땠는지
결과를 쓰기로 하면 `python -I tools/workflow/take.py <그 폴더>`로 Work/<장>/에 옮기고 check로 검사한다.
"""
import json
import re
import sys
import zipfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
GUIDE = ROOT / "tools" / "workflow" / "지시서"
PETS = ["펫쌤_딱쌤.md", "펫쌤_다정쌤.md", "펫쌤_야야쌤.md"]

# 종류마다: 결과 파일 · 넣을 지시서 · 장별 README.md
KINDS = {
    "뼈대": {"outputs": ["뼈대.md"], "guides": ["뼈대.md"]},
    "펫쌤_문제": {"outputs": [*PETS, "문제.md"], "guides": ["펫쌤.md", "문제.md"]},
    "펫쌤": {"outputs": PETS, "guides": ["펫쌤.md"]},
    "강조": {"outputs": ["강조.md"], "guides": ["강조.md"]},
}

CHAPTER_PROMPT = {
    "뼈대": """# {subject} {chapter} — 뼈대(목차 + 필기 항목) 만들기

- `지시서_뼈대.md`를 처음부터 끝까지 읽고 `뼈대.md` 하나를 만든다.
- 자료: {sources}. 이 장의 자료 범위는 {ranges}이고, 출처 쪽은 이 범위 안에서 `{{자료이름 쪽}}`으로 단다(예: `{{{first_source} 3}}`).
- `자료글.md`는 PDF에서 뽑은 쪽별 글이다(그림 속 글자는 빠진다). 그림·표·코드 화면은 PDF 쪽을 직접 보고 읽는다.
- 그림을 넣을 때는 `그림목록.md`에 있는 키만 쓴다(키 하나 = 슬라이드 한 쪽 전체).

지킬 것
- 형식은 지시서 예시와 똑같이. 머리줄 모양이 다르면 검사기가 거부한다.
- 자료에 없는 내용을 지어내지 않는다.
""",
    "펫쌤_문제": """# {subject} {chapter} — 펫쌤 세 쌤 설명 · 문제 만들기

1. `지시서_펫쌤.md`를 처음부터 끝까지 읽고 `펫쌤_딱쌤.md` · `펫쌤_다정쌤.md` · `펫쌤_야야쌤.md`를 만든다. 자료는 `뼈대.md`와 `전사본_*.txt`.
   - 쌤 파일마다 단원 {units}개마다 브릿지 1개, 항목 {items}개마다 설명 1개(빠짐없이).
   - **세 쌤은 따로 처음부터 쓴다.** 한 원고에서 말끝만 바꾸거나 질문을 끼워 만들지 않고, 스크립트·치환으로 문장을 만들지 않는다.
2. `지시서_문제.md`를 따라 `문제.md`를 만든다. 자료는 `뼈대.md`, (있으면) `연습문제.md`.
   - **뼈대.md의 항목마다 OX 1개 · 3지 1개 · 5지 1개씩**. 항목 순서대로, 항목마다 OX → 3지 → 5지.

지킬 것
- 형식은 지시서의 예시와 똑같이. 머리줄·선지 줄 모양이 다르면 검사기가 거부한다.
- 항목 키는 뼈대.md에 있는 것만 쓴다. 뼈대.md는 고치지 않는다.
- 전사본에는 다른 장 수업도 섞여 있다. 뼈대.md에 있는 내용만 쓴다.
""",
    "펫쌤": """# {subject} {chapter} — 펫쌤 세 쌤(딱쌤·다정쌤·야야쌤) 설명 만들기

- `지시서_펫쌤.md`를 처음부터 끝까지 읽고 그대로 따른다. 자료는 `뼈대.md`와 `전사본_*.txt`뿐이다.
- 결과: `펫쌤_딱쌤.md`, `펫쌤_다정쌤.md`, `펫쌤_야야쌤.md`. 강조는 이번 작업이 아니다.
- 쌤 파일마다 단원 {units}개마다 브릿지 1개, 항목 {items}개마다 설명 1개(빠짐없이). 전사본에 나온 항목은 날짜를 붙이고, 세 쌤 모두 같은 날짜를 붙인다.
- **세 쌤은 따로 처음부터 쓴다.** 딱쌤을 다 쓴 뒤 다정쌤은 딱쌤 글을 보지 않고 뼈대와 전사본에서 다시 시작해 다정쌤의 흐름으로, 야야쌤도 그렇게. 한 원고에서 말끝만 바꾸거나 질문 한 줄을 끼워 만들지 않는다. **프로그램·스크립트·찾아 바꾸기로 문장을 만들지 않는다**(코드는 개수·머리줄 점검에만).
- 다 쓰면 같은 항목 세 개를 나란히 놓고 읽어 본다. 말끝을 가려도 누가 말하는지 알 수 있어야 한다. 같은 문장이 겹치면 다시 쓴다.
- 전사본에는 다른 장 수업도 섞여 있다. 뼈대.md에 있는 내용만 쓴다. 길면 단원별로 나눠 써도 되고, 마지막에 쌤마다 한 파일로 합친다.

지킬 것
- 머리줄 모양은 지시서 예시와 똑같이(`▸ 키 브릿지`, `▸ 키 설명 [날짜]`). 다르면 검사기가 거부한다.
- 항목 키는 뼈대.md에 있는 것만. 뼈대.md는 고치지 않는다.
""",
    "강조": """# {subject} {chapter} — 수업 강조 만들기

- `지시서_강조.md`를 처음부터 끝까지 읽고 `강조.md` 하나를 만든다. 자료는 `뼈대.md`와 `전사본_*.txt`.
- 전사본에서 교수님이 실제로 짚은 것만, 그 말이 나온 전사본 날짜를 붙여서. 없는 것은 만들지 않는다.
- 전사본에는 다른 장 수업도 섞여 있다. 뼈대.md({items}개 항목)에 있는 항목에 해당하는 것만.
- 머리줄은 `▸ 키 강조 날짜` 모양 그대로. 항목 키는 뼈대.md에 있는 것만.
""",
}

TOP = """# 이 zip을 받은 AI에게 — 이 파일이 지시의 전부입니다

사람은 이 zip만 올리고 아무 말도 하지 않습니다. 묻거나 요약하지 말고, 이 파일대로 바로 끝까지 만들어 주세요.

## 할 일: {subject} {chapters} — {title}

1. 장 폴더({folders})를 앞 장부터 차례로 엽니다.
2. 각 폴더의 `README.md`를 읽고, 그 폴더의 자료와 지시서만으로 만듭니다. 장끼리 자료를 섞지 않습니다.
3. 결과 파일: 장마다 {outputs}

## 돌려주는 방법 — 반드시 zip 파일 하나

- 결과는 **`받은것.zip` 파일 하나**로 돌려줍니다. 사람은 이 zip을 내려받아 그대로 넣습니다.
- zip 안 구조: `받은것/<장>/<파일>` (예: `받은것/{first}/{first_out}`). 파일 이름·구조를 바꾸지 않습니다.
- 채팅에 결과 본문을 쓰지 않습니다. 직접 zip을 만들 수 없으면 코드 실행 기능으로 파일을 쓰고 zip으로 묶습니다.
- 마지막 답은 zip 다운로드 링크와 한두 줄 요약(장마다 무엇을 몇 개 만들었는지)뿐입니다.
- 폴더를 직접 열고 저장할 수 있는 환경(Codex 등)이면 이 폴더 옆 `받은것/<장>/`에 같은 이름으로 저장해도 됩니다.
"""

TITLES = {"뼈대": "뼈대(목차 + 필기 항목) 만들기", "펫쌤_문제": "펫쌤 세 쌤 설명 · 문제 만들기", "펫쌤": "펫쌤 세 쌤 설명 만들기", "강조": "수업 강조 만들기"}


def skeleton_files(base: Path, cfg: dict, subject: str, chapter: str) -> dict[str, bytes]:
    """뼈대 단계: 원본 PDF + 쪽별 글 + 그림 목록. 슬라이드 쪽은 그림으로 뽑아 BaseData에 둔다(반영할 때 쓰인 그림만 올린다).
    친구들도 자료만 넣고 이 zip을 AI에 넘기면 되게 — 사람이 그림을 오리거나 노트를 옮겨 적지 않는다."""
    import fitz  # PyMuPDF

    ch = cfg["chapters"][chapter]
    files: dict[str, bytes] = {"지시서_뼈대.md": (GUIDE / "뼈대.md").read_bytes()}
    text: list[str] = []
    figs: list[str] = []
    fig_cfg = ch.get("figures")
    if fig_cfg and len(ch["materials"]) > 1:
        raise SystemExit(f"{chapter}: 그림 키는 자료 하나인 장만 만들 수 있어요")
    for short, rng in ch["materials"].items():
        m = cfg["materials"][short]
        src = base / m["file"]
        files[f"{short}.pdf"] = src.read_bytes()
        doc = fitz.open(src)
        offset = m.get("pageOffset", 0) or 0
        fig_dir = base / fig_cfg["dir"] if fig_cfg else None
        if fig_dir:
            fig_dir.mkdir(parents=True, exist_ok=True)
        for page in range(rng["from"], rng["through"] + 1):
            p = doc[page - 1 + offset]
            body = p.get_text().strip()
            text.append(f"## {short} {page}\n\n{body or '(글자 없음 — 그림만 있는 쪽)'}\n")
            if fig_dir:
                png = fig_dir / f"p{page:02d}.png"
                if not png.exists():
                    # 쪽 전체 폭 ≈ 1300px (WORKFLOW 그림 확대율 규칙)
                    p.get_pixmap(matrix=fitz.Matrix(1300 / p.rect.width, 1300 / p.rect.width)).save(png)
                first = next((ln.strip() for ln in body.splitlines() if ln.strip() and "CC-BY" not in ln and not ln.startswith("20")), "")
                figs.append(f"- `fig:{fig_cfg['prefix']}p{page:02d}` — {short} {page}쪽 {first[:40]}")
    files["자료글.md"] = (f"# {subject} {chapter} 자료 쪽별 글\n\n" + "\n".join(text)).encode("utf-8")
    files["그림목록.md"] = (
        "# 쓸 수 있는 그림\n\n키 하나 = 슬라이드 한 쪽 전체. 그 쪽의 그림·표·코드 화면이 개념 이해에 필요할 때만 항목 끝에 `![설명](fig:키)`로 넣는다.\n\n"
        + ("\n".join(figs) or "(없음)") + "\n"
    ).encode("utf-8")
    ranges = ", ".join(f"{s} {r['from']}-{r['through']}" for s, r in ch["materials"].items())
    files["README.md"] = CHAPTER_PROMPT["뼈대"].format(
        subject=subject, chapter=chapter, sources=", ".join(f"`{s}.pdf`" for s in ch["materials"]), ranges=ranges,
        first_source=next(iter(ch["materials"])),
    ).encode("utf-8")
    return files


def chapter_files(base: Path, cfg: dict, subject: str, chapter: str, kind: str) -> tuple[dict[str, bytes], int]:
    """한 장에 넣을 파일 {zip 안 경로: 내용}과 항목 수"""
    ch = cfg["chapters"][chapter]
    if kind == "뼈대":
        return skeleton_files(base, cfg, subject, chapter), 0
    work = base / "Work" / chapter
    skeleton = (work / "뼈대.md").read_text(encoding="utf-8")
    items = sum(1 for line in skeleton.splitlines() if line.startswith("▸ "))
    units = sum(1 for line in skeleton.splitlines() if line.startswith("### "))
    files: dict[str, bytes] = {
        "README.md": CHAPTER_PROMPT[kind].format(subject=subject, chapter=chapter, items=items, units=units).encode("utf-8"),
        "뼈대.md": skeleton.encode("utf-8"),
    }
    for g in KINDS[kind]["guides"]:
        files[f"지시서_{g}"] = (GUIDE / g).read_bytes()
    for date, path in ch["lectures"].items():
        files[f"전사본_{date}.txt"] = (base / path).read_bytes()
    if kind == "펫쌤_문제" and (work / "연습문제.md").exists():
        files["연습문제.md"] = (work / "연습문제.md").read_bytes()
    return files, items


def next_folder(base: Path, kind: str, chapters: list[str]) -> Path:
    root = base / "Work" / "맡김"
    root.mkdir(parents=True, exist_ok=True)
    nums = [int(p.name.split("_")[0]) for p in root.iterdir() if p.is_dir() and p.name.split("_")[0].isdigit()]
    n = max(nums, default=0) + 1
    span = f"{chapters[0]}" if len(chapters) == 1 else f"{chapters[0]}-{chapters[-1]}"
    return root / f"{n:02d}_{datetime.now():%Y-%m-%d}_{kind}_{span}"


def main() -> None:
    argv = sys.argv[1:]
    memo = ""
    if "--메모" in argv:
        i = argv.index("--메모")
        memo = " ".join(argv[i + 1:])
        argv = argv[:i]
    args = [a for a in argv if not a.startswith("--")]
    kind = "뼈대" if "--뼈대" in argv else "강조" if "--강조" in argv else "펫쌤" if "--펫쌤" in argv else "펫쌤_문제"
    subject, chapters = args[0], args[1:]
    base = ROOT / "과목" / subject  # 과목/<이름>/ (BaseData·Work)
    cfg = json.loads((base / "Work" / "과목.json").read_text(encoding="utf-8"))

    folder = next_folder(base, kind, chapters)
    sent = folder / "보낸것"
    sent.mkdir(parents=True)
    outputs = KINDS[kind]["outputs"]
    total = 0
    all_files: dict[str, bytes] = {}
    for c in chapters:
        files, items = chapter_files(base, cfg, subject, c, kind)
        total += items
        all_files.update({f"{c}/{k}": v for k, v in files.items()})
        (folder / "받은것" / c).mkdir(parents=True)
    all_files["README.md"] = TOP.format(
        subject=subject, chapters="·".join(chapters), title=TITLES[kind], folders=", ".join(f"`{c}/`" for c in chapters),
        outputs=", ".join(f"`{o}`" for o in outputs), first=chapters[0], first_out=outputs[0],
    ).encode("utf-8")

    # 짧고 깨끗한 이름 — 할 일은 안의 README.md가, 어느 시행인지는 맡김 폴더 이름이 말한다
    zip_path = folder / f"{subject}_{kind}.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        # README.md를 맨 앞에 — AI가 zip을 열면 가장 먼저 보이게 (장 폴더 안에서도 README가 먼저)
        order = lambda kv: (kv[0] != "README.md", kv[0].split("/")[0], not kv[0].endswith("/README.md"), kv[0])
        for name, data in sorted(all_files.items(), key=order):
            z.writestr(name, data)
            (sent / name).parent.mkdir(parents=True, exist_ok=True)
            (sent / name).write_bytes(data)
    # 지시서 판(둘째 줄 "> 판 N")을 남겨 평가표에서 판끼리 견준다
    ver = re.search(r"판\s*(\d+)", (GUIDE / KINDS[kind]["guides"][0]).read_text(encoding="utf-8").split("\n")[1])
    (folder / "기록.md").write_text(
        f"# {folder.name}\n\n- 만든 때: {datetime.now():%Y-%m-%d %H:%M}\n- 종류: {TITLES[kind]}\n- 장: {', '.join(chapters)} (항목 {total}개)\n"
        f"- 결과 파일: 장마다 {', '.join(outputs)}\n- 지시서: 판 {ver[1] if ver else '?'} ({KINDS[kind]['guides'][0]})\n- 맡긴 곳: {memo or '(적어 두기)'}\n- 결과: (검사·반영 뒤 적기)\n",
        encoding="utf-8",
    )
    print(f"{zip_path}\n  ({zip_path.stat().st_size // 1024}KB) — 이 zip만 AI에 올리고, 돌려받은 zip을 이 폴더에 넣은 뒤 take.py")


if __name__ == "__main__":
    main()
