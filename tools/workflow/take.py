"""맡긴 일(<과목>/Work/맡김/<폴더>)의 결과를 쓰기로 했을 때 Work/<장>/으로 옮긴다 (docs/WORKFLOW.md).

    python -I tools/workflow/take.py 과목/생명과학/Work/맡김/05_2026-11-14_펫쌤_7장-8장

받은것/<장>/<파일> 또는 받은것/<장>_<파일>(다운로드 이름 그대로)을 읽는다.
Work/<장>/에 같은 이름 파일이 있으면 지우지 않고 그 맡김 폴더의 덮어쓴_이전/<장>/으로 옮겨 둔다.
옮긴 뒤 기록.md 끝에 옮긴 파일을 적는다. 검사는 `npm run workflow -- check <과목> <장>`.
"""
import json
import re
import shutil
import zipfile
from pathlib import PurePosixPath
import sys
sys.stdout.reconfigure(errors="replace")  # Windows 콘솔(cp949)에 없는 글자(—, 이모지)로 죽지 않게
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def unzip(folder: Path, got: Path) -> None:
    """AI가 돌려준 zip(보낸 zip 말고 이 폴더의 다른 zip)을 받은것/에 푼다. 안의 구조가 받은것/<장>/이든 <장>/이든 된다."""
    for z in sorted(folder.glob("*.zip")):
        with zipfile.ZipFile(z) as zf:
            if z.name == "보낸것.zip" or "README.md" in zf.namelist():  # 보낸 zip(맨 위 README.md)은 건너뛴다
                continue
            for info in zf.infolist():
                parts = PurePosixPath(info.filename).parts
                if info.is_dir() or not info.filename.endswith(".md") or ".." in parts:
                    continue
                # 받은것/1장/x.md, 1장/x.md, 1장/지금/x.md 모두 → 받은것/1장/x.md (장 이름은 경로에서 찾는다)
                chapter = next((p for p in parts if re.fullmatch(r"\d+장", p)), None)
                if not chapter:
                    continue
                dst = got / chapter / parts[-1]
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(zf.read(info))
        print(f"풀었어요: {z.name}")


DATE_LINE = re.compile(r"^▸\s+\S+\s+(?:설명|강조)\s+(\d{4}-\d{2}-\d{2})\s*$", re.M)
LECTURE_DATE = re.compile(r"(\d{2})(\d{2})[월화수목금토일]")


def link_lectures(subject_dir: Path, chapters: list[str]) -> list[str]:
    """펫쌤·강조에 달린 수업 날짜를 보고 과목.json의 장 ↔ 수업을 잇는다 (새 수업이 어느 장을 다뤘는지는 AI가 판단했다)."""
    cfg_path = subject_dir / "Work" / "과목.json"
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    year = cfg["subject"].get("termYear", datetime.now().year)
    files = {}
    for f in sorted((subject_dir / "BaseData" / "수업전사본").glob("*.txt")):
        m = LECTURE_DATE.search(f.stem)
        if m:
            files[f"{year}-{m[1]}-{m[2]}"] = f"BaseData/수업전사본/{f.name}"
    linked = []
    for c in chapters:
        ch = cfg["chapters"].get(c)
        if ch is None:
            continue
        work = subject_dir / "Work" / c
        dates = {d for f in work.glob("*.md") if f.name.startswith("펫쌤_") or f.name == "강조.md" for d in DATE_LINE.findall(f.read_text(encoding="utf-8"))}
        for d in sorted(dates):
            if d in files and d not in ch.setdefault("lectures", {}):
                ch["lectures"][d] = files[d]
                linked.append(f"{c} ← {d}")
    if linked:
        cfg_path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return linked


def main() -> None:
    folder = (ROOT / sys.argv[1]).resolve() if not Path(sys.argv[1]).is_absolute() else Path(sys.argv[1])
    work = folder.parents[1]  # <과목>/Work
    got = folder / "받은것"
    unzip(folder, got)
    chapters = [p.name for p in (folder / "보낸것").iterdir() if p.is_dir() and re.fullmatch(r"\d+장", p.name)]
    moved: list[str] = []
    for c in chapters:
        found = {p.name: p for p in (got / c).glob("*.md")} if (got / c).exists() else {}
        found.update({p.name[len(c) + 1:]: p for p in got.glob(f"{c}_*.md")})
        for name, src in sorted(found.items()):
            dst = work / c / name
            if dst.exists():
                if dst.read_bytes() == src.read_bytes():
                    continue
                keep = folder / "덮어쓴_이전" / c / name
                keep.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(dst), keep)
            dst.parent.mkdir(parents=True, exist_ok=True)  # 뼈대처럼 첫 결과면 장 폴더가 아직 없다
            shutil.copy2(src, dst)
            moved.append(f"{c}/{name}")
    linked = link_lectures(work.parent, chapters)
    with (folder / "기록.md").open("a", encoding="utf-8") as f:
        f.write(f"- {datetime.now():%Y-%m-%d %H:%M} Work로 옮김: {', '.join(moved) or '(바뀐 것 없음)'}\n")
        if linked:
            f.write(f"- 수업 연결: {', '.join(linked)}\n")
    print("\n".join(moved) or "옮길 새 결과가 없어요")
    for l in linked:
        print(f"수업 연결: {l}")


if __name__ == "__main__":
    main()
