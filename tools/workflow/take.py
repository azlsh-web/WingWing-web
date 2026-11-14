"""맡긴 일(<과목>/Work/맡김/<폴더>)의 결과를 쓰기로 했을 때 Work/<장>/으로 옮긴다 (docs/WORKFLOW.md).

    python -I tools/workflow/take.py 과목/생명과학/Work/맡김/05_2026-11-14_펫쌤_7장-8장

받은것/<장>/<파일> 또는 받은것/<장>_<파일>(다운로드 이름 그대로)을 읽는다.
Work/<장>/에 같은 이름 파일이 있으면 지우지 않고 그 맡김 폴더의 덮어쓴_이전/<장>/으로 옮겨 둔다.
옮긴 뒤 기록.md 끝에 옮긴 파일을 적는다. 검사는 `npm run workflow -- check <과목> <장>`.
"""
import shutil
import zipfile
from pathlib import PurePosixPath
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def unzip(folder: Path, got: Path) -> None:
    """AI가 돌려준 zip(보낸 zip 말고 이 폴더의 다른 zip)을 받은것/에 푼다. 안의 구조가 받은것/<장>/이든 <장>/이든 된다."""
    for z in sorted(folder.glob("*.zip")):
        if z.name == "보낸것.zip" or "README.md" in zipfile.ZipFile(z).namelist():  # 보낸 zip(맨 위 README.md)은 건너뛴다
            continue
        with zipfile.ZipFile(z) as zf:
            for info in zf.infolist():
                if info.is_dir() or not info.filename.endswith(".md"):
                    continue
                parts = [p for p in PurePosixPath(info.filename).parts if p not in ("받은것", ".")]
                if ".." in parts or len(parts) < 2:
                    continue  # 장 폴더 없는 파일, 밖으로 나가는 경로는 무시
                dst = got.joinpath(*parts[-2:])
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(zf.read(info))
        print(f"풀었어요: {z.name}")


def main() -> None:
    folder = (ROOT / sys.argv[1]).resolve() if not Path(sys.argv[1]).is_absolute() else Path(sys.argv[1])
    work = folder.parents[1]  # <과목>/Work
    got = folder / "받은것"
    unzip(folder, got)
    chapters = [p.name for p in (folder / "보낸것").iterdir() if p.is_dir()]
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
    with (folder / "기록.md").open("a", encoding="utf-8") as f:
        f.write(f"- {datetime.now():%Y-%m-%d %H:%M} Work로 옮김: {', '.join(moved) or '(바뀐 것 없음)'}\n")
    print("\n".join(moved) or "옮길 새 결과가 없어요")


if __name__ == "__main__":
    main()
