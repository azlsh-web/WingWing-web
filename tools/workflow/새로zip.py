"""장 하나를 처음부터 만드는 Gemini zip (생명과학 NEW 7~14장 "새로_N장"과 같은 모양) — docs/WORKFLOW.md.

    py -I tools/workflow/새로zip.py "생명과학 NEW" 15장 --장이름 "동물 영양, 배설, 내분비" \
        --전사본 2026-12-07:389 --전사본 2026-12-10 \
        [--뺌 "17.9 더 큰 규모에서 종부유도의 변이:404-411"] [--메모 "수업 메모 한 줄"]

  --전사본 날짜[:첫줄[-끝줄]]   과목.json lectures의 그 날짜 전사본. 줄을 주면 그 범위만(나머지는 다른 장)
  --뺌 "절 제목:쪽-쪽"   시험 범위에서 뺀 절. 노트에서 그 절을 지우고 README에 적는다
  --뺀그림 17.25         그 절에만 있는 교재 그림(사람이 쪽 PDF를 보고 정한다)
결과: Work/맡김/<번호>_<날짜>_새로_<장>/ — 생명과학NEW_<장>.zip · <장>_쪽.pdf(따로 올림) · 보낸것/ · 기록.md
olefile·fitz·PIL이 필요하다(py 런처의 파이썬).
"""
import io
import json
import re
import shutil
import subprocess
import sys
import zipfile
from datetime import date
from pathlib import Path

import fitz
from PIL import Image

sys.stdout.reconfigure(errors="replace")
ROOT = Path(__file__).resolve().parents[2]
TOOLS = ROOT / "tools" / "workflow"
GUIDES = ["개념.md", "설명.md", "문제.md", "도식.md"]
CHECKS = ["점검.py", "노트점검.py", "도식점검.py", "기준점검.py"]


def arg_list(argv, name):
    return [argv[i + 1] for i, a in enumerate(argv) if a == name]


def guide_version(name):
    m = re.search(r"판 (\d+)", (TOOLS / "지시서" / name).read_text(encoding="utf-8"))
    return m.group(1) if m else "?"


def strip_sections(md, titles):
    """노트 md에서 시험 범위 밖 절(제목 줄부터 같은 층 이상 다음 제목 전까지)을 지운다."""
    out, cut = [], None
    for line in md.splitlines():
        m = re.match(r"(#+)\s*(.*)", line)
        if m:
            level = len(m.group(1))
            if cut is not None and level <= cut:
                cut = None
            if any(m.group(2).replace(" ", "").startswith(t.replace(" ", "")) for t in titles):
                cut = level
        if cut is None:
            out.append(line)
    return "\n".join(out)


def main():
    argv = sys.argv[1:]
    if len(argv) < 2:
        sys.exit(__doc__)
    subject, chapter = argv[0], argv[1]
    n = chapter.rstrip("장")
    title = arg_list(argv, "--장이름")[0]
    memo = " ".join(arg_list(argv, "--메모"))
    excluded = []  # (제목, 첫쪽, 끝쪽)
    for s in arg_list(argv, "--뺌"):
        t, pages = s.rsplit(":", 1)
        a, b = pages.split("-")
        excluded.append((t.strip(), int(a), int(b)))

    sdir = ROOT / "과목" / subject
    cfg = json.loads((sdir / "Work" / "과목.json").read_text(encoding="utf-8"))
    ch = cfg["chapters"][chapter]
    fr, th = ch["materials"]["교재"]["from"], ch["materials"]["교재"]["through"]
    mat = cfg["materials"]["교재"]
    offset = mat["pageOffset"]
    book = (sdir / mat["file"]).resolve()
    short = ch["notes"]["short"]

    jobs = sdir / "Work" / "맡김"
    num = max(int(p.name[:2]) for p in jobs.iterdir() if p.is_dir() and p.name[:2].isdigit()) + 1
    out = jobs / f"{num:02d}_{date.today().isoformat()}_새로_{chapter}"
    sent = out / "보낸것"
    cdir = sent / chapter
    (cdir / "그림").mkdir(parents=True)

    # 지시서 · 점검 · 피드백 (지금 저장소에 있는 판)
    (sent / "지시서").mkdir()
    for g in GUIDES:
        shutil.copy(TOOLS / "지시서" / g, sent / "지시서" / g)
    for c in CHECKS:
        shutil.copy(TOOLS / c, sent / c)
    prev = sorted(p for p in jobs.glob("*_새로_*") if (p / "보낸것" / "학습피드백.md").exists())[-1]
    shutil.copy(prev / "보낸것" / "학습피드백.md", sent / "학습피드백.md")
    lec_dir = (sdir / list(ch["lectures"].values())[0]).resolve().parent
    common = subprocess.run([sys.executable, "-I", "-X", "utf8", str(TOOLS / "기준점검.py"), "--흔한말", str(lec_dir)],
                            capture_output=True).stdout.decode("utf-8")
    (sent / "흔한말.txt").write_text(common, encoding="utf-8")

    # 전사본 — 날짜[:첫줄]
    lec_notes = []
    for spec in arg_list(argv, "--전사본"):
        day, _, first = spec.partition(":")
        text = (sdir / ch["lectures"][day]).resolve().read_text(encoding="utf-8").splitlines()
        if first:  # "첫줄" 또는 "첫줄-끝줄" — 한 녹음에 두 장이 이어질 때
            a, _, b = first.partition("-")
            text = text[int(a) - 1:int(b) if b else None]
            lec_notes.append(f"{day[5:].replace('-', '/')} 수업은 {a}째 줄부터" + (f" {b}째 줄까지" if b else "") + "(나머지는 다른 장)")
        (cdir / f"수업전사본_{day}.txt").write_text("\n".join(text) + "\n", encoding="utf-8")

    # 교재 그림 — 기말 그림 모음의 png → jpg, 시험 범위 밖 쪽의 그림은 뺀다
    fig_src = book.parent / "기말 챕터별 그림 M.N 모음" / f"{chapter} 그림 {n}.N"
    skip_figs = set(arg_list(argv, "--뺀그림"))
    figs = []
    for png in sorted(fig_src.glob("*.png")):
        no = png.stem.split(".")[1]
        key = f"c{n}-{no}"
        if f"{n}.{int(no)}" in skip_figs:
            continue
        Image.open(png).convert("RGB").save(cdir / "그림" / f"{key}.jpg", quality=90)
        figs.append((key, f"그림 {n}.{int(no)}"))

    # 쪽 PDF — 교재 쪽 + (있으면) 기출 사진
    pdf = fitz.open()
    src = fitz.open(book)
    pdf.insert_pdf(src, from_page=fr + offset - 1, to_page=th + offset - 1)
    book_pages = th - fr + 1
    exam_dir = (sdir / ch["notes"]["file"]).resolve().parent.parent / "기출" / chapter
    shots = sorted(exam_dir.glob("*.png")) if exam_dir.is_dir() else []
    for png in shots:
        img = fitz.open(png)
        pdf.insert_pdf(fitz.open("pdf", img.convert_to_pdf()))
    pdf.save(out / f"{chapter}_쪽.pdf", garbage=3, deflate=True)

    # 자료.md — 교재 안내 + 노트(시험 범위 밖 절은 지움)
    note = (sdir / ch["notes"]["file"]).resolve().read_text(encoding="utf-8")
    note = strip_sections(note, [t for t, _, _ in excluded])
    (cdir / "자료.md").write_text(
        f"# {subject} {chapter} — 가공한 글\n\n## 교재 {fr}-{th} — 쪽 PDF로\n\n"
        f"교재는 스캔본이라 글을 뽑지 않았다. 함께 올린 `{chapter}_쪽.pdf`의 1~{book_pages}쪽이 교재 {fr}~{th}쪽이다"
        f"(PDF n쪽 = 교재 {fr - 1}+n쪽). **쪽을 직접 읽는다.** 출처는 책에 찍힌 쪽으로 `{{교재 {fr}}}`처럼 쓴다.\n\n"
        f"## {short} 1\n\n교수님 강의노트(수업 슬라이드를 옮긴 것) — **개념 박스의 목차 순서는 이것을 따른다.**\n\n{note}\n",
        encoding="utf-8")

    # 기출.md
    exam_md = sorted(exam_dir.glob("*.md")) if exam_dir.is_dir() else []
    if exam_md or shots:
        body = "\n\n".join(re.sub(r"\[원본 캡처\]\([^)]*\)\n?", "", p.read_text(encoding="utf-8")) for p in exam_md)
        (cdir / "기출.md").write_text(
            f"# {chapter} 기출·연습문제 (출제 경향 참고 — 베끼지 않는다)\n\n"
            + (f"기출 사진 {len(shots)}장은 쪽 PDF 뒤쪽({book_pages + 1}~{book_pages + len(shots)}쪽)에 있다.\n\n" if shots else "")
            + body + "\n", encoding="utf-8")

    # 그림목록.md
    lines = [f"# {chapter} 쓸 수 있는 그림", "",
             f"그림은 두 가지다. 교재 그림은 `{chapter}_쪽.pdf`에서 눈으로 볼 수 있고, 파일은 zip의 `{chapter}/그림/`에 있다. 목록에 없는 키는 쓰지 않는다. 필요한 그림이 없으면 `지시서/도식.md`대로 **새로 그린다**(개수 제한 없음).",
             "", f"## 1. 교재 그림 — `fig:c{n}-<번호>` ({len(figs)}개)", "",
             f"교재에 번호가 붙은 그림을 잘라 둔 것이다. `c{n}-03` = 교재 그림 {n}.3. 쪽 PDF의 교재 쪽에서 그 번호의 그림과 캡션을 찾아 확인한다.", ""]
    lines += [f"- `fig:{k}` · `{chapter}/그림/{k}.jpg` — {cap}" for k, cap in figs]
    lines += ["", f"## 2. 게임 도식 — `fig:g{n}-NN` (0개)", "", "이 장은 게임 도식이 없다.", "",
              f"## 쪽 PDF 지도 (`{chapter}_쪽.pdf`, {book_pages + len(shots)}쪽)", "", f"- 1~{book_pages}쪽: 교재 {fr}~{th}쪽"]
    if shots:
        lines.append(f"- {book_pages + 1}~{book_pages + len(shots)}쪽: 기출 사진 {len(shots)}장")
    (cdir / "그림목록.md").write_text("\n".join(lines) + "\n", encoding="utf-8")

    # 장 README
    (cdir / "README.md").write_text(
        f"# {chapter} — 만들기\n\n이 폴더는 자료다(고치지 않는다). 할 일은 맨 위 `README.md`에 있다. 결과는 `<결과 폴더>/{chapter}/`에 만든다.\n\n"
        f"- 장 첫 줄(바꾸지 않음): `# {chapter} {title} {{교재 {fr}-{th}, {short} 1}}`\n"
        f"- 출처는 `{{교재 199}}`처럼 자료 이름 + 책에 찍힌 쪽. 노트에서 온 내용은 `{{{short} 1}}`처럼 함께 단다.\n",
        encoding="utf-8")

    # 작업.json · 점검.json
    job = {"작업": "만들기", "과목": subject, "번호": num, "범위": [chapter], "종류": {chapter: ["개념", "설명", "문제"]}}
    (sent / "작업.json").write_text(json.dumps(job, ensure_ascii=False, indent=1), encoding="utf-8")
    check = {"작업": "만들기", "장": {chapter: {"종류": ["개념", "설명", "문제"], "자료": {"교재": [fr, th]},
                                             "그림": [k for k, _ in figs], "쪽pdf": []}}}
    (sent / "점검.json").write_text(json.dumps(check, ensure_ascii=False, indent=1), encoding="utf-8")

    # 맨 위 README — 앞 장 zip의 README에서 장만 바꾼다(지시는 같다)
    old = (prev / "보낸것" / "README.md").read_text(encoding="utf-8")
    pch = prev.name.split("_")[-1]
    old_title = re.search(rf"\*\*{pch} (.+?)\*\* 장을", old).group(1)
    readme = old.replace(f"{pch} {old_title}", f"{chapter} {title}").replace(pch, chapter)
    readme = re.sub(r"지시서\(개념 판 \d+, 설명 판 \d+, 문제 판 \d+, 도식 판 \d+\)",
                    f"지시서(개념 판 {guide_version('개념.md')}, 설명 판 {guide_version('설명.md')}, 문제 판 {guide_version('문제.md')}, 도식 판 {guide_version('도식.md')})", readme)
    lec_line = "수업 메모: " + " ".join(filter(None, [memo, *(s + "." for s in lec_notes)]))
    readme = re.sub(r"^수업 메모: .*$", lec_line.replace("\\", "\\\\"), readme, flags=re.M)
    readme = readme.replace("목차는 노트 제목 그대로(노트가 없으면 교재 제목)", "목차는 노트 제목 그대로(노트에 없는 교재 절은 교재 제목으로 보탠다)")
    if excluded:
        ex = "\n".join(f"- **{t}** (교재 {a}~{b}쪽)" for t, a, b in excluded)
        readme = readme.replace("## 하는 순서",
                                f"## 시험 범위 — 이 절은 만들지 않는다\n{ex}\n\n시험에서 빠진 절이다. 개념·도식·설명·문제 어디에도 만들지 않고(제목째 뺀다), 그 쪽의 그림도 쓰지 않는다(그림목록에서 뺐다). 노트에서도 지웠다.\n\n## 하는 순서", 1)
    (sent / "README.md").write_text(readme, encoding="utf-8")

    # zip
    zpath = out / f"{subject.replace(' ', '')}_{chapter}.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(sent.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(sent).as_posix())
    (out / "받은것").mkdir()
    (out / "기록.md").write_text(
        f"# {num:02d} 기록 — {chapter} 새로 만들기\n\n## {date.today().isoformat()} 보냄\n"
        f"- 지시서: 개념 판 {guide_version('개념.md')} · 설명 판 {guide_version('설명.md')} · 문제 판 {guide_version('문제.md')} · 도식 판 {guide_version('도식.md')} · 점검 넷\n"
        f"- 입력: 노트 {ch['notes']['file'].split('/')[-1]}(hwp → 노트hwp.py) · 교재 {fr}~{th} · 전사본 {', '.join(arg_list(argv, '--전사본'))} · 교재 그림 {len(figs)} · 기출 사진 {len(shots)}\n"
        + (f"- 시험 범위에서 뺌: {', '.join(t for t, _, _ in excluded)}\n" if excluded else "")
        + (f"- {memo}\n" if memo else ""), encoding="utf-8")
    print(f"{out}\n  zip {zpath.stat().st_size // 1024}KB · 쪽 PDF {(out / f'{chapter}_쪽.pdf').stat().st_size // 1024}KB ({book_pages + len(shots)}쪽) · 그림 {len(figs)} · 전사본 {len(arg_list(argv, '--전사본'))}")


if __name__ == "__main__":
    main()
