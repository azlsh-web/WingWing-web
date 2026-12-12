"""학습 그림 넣기: 받은 그림을 사이트에 올릴 WebP로 줄이고, 뼈대.md 개념 끝에 그림 줄을 넣는다 (2026-12-12).

  python -I tools/workflow/학습그림넣기.py <맡김/22/장 폴더> <과목 Work 폴더>
  예) python -I tools/workflow/학습그림넣기.py "과목/생명과학 NEW/Work/맡김/22_2026-12-12_학습그림_장마다/17장" "과목/생명과학 NEW/Work"

- 그림: <장 폴더>/받은것/풀림/그림/<장>/<이름>.png → <장 폴더>/받은것/webp/<이름>.webp
  긴 변 1200px · 품질 75 (1387장 ≈ 109MB — 무료 저장소 1GB 전체를 같이 쓰므로 1600px 대신 1200px, DECISIONS 2026-12-12)
  맡김 안의 webp는 git에 안 올라간다(.gitignore). 반영 뒤엔 Supabase가 보관한다.
- 뼈대: 개념마다 그 개념의 그림을 목록 순서대로 개념 끝에 모은다 (사용자가 고른 자리, 2026-12-12).
  `![키워드](fig:이름)` — 이미 있는 줄은 건너뛰니 여러 번 돌려도 된다.
- 다음: npm run workflow -- learning-figures <과목 이름> <webp 폴더> --yes  →  apply <과목> <장> --no-follow
"""
import json
import re
import shutil
import struct
import subprocess
import sys
from pathlib import Path

MAX_PX = 1200
QUALITY = 75
HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*(?:\{([^}]*)\})?\s*$")
ITEM = re.compile(r"^▸\s+(\S+)\s*(?:\{([^}]*)\})?\s*$")
GROUP = re.compile(r"^>\s*(\S.*?)\s*$")
FENCE = re.compile(r"^\s*(```|~~~)")


def png_width(path: Path) -> int | None:
    head = path.read_bytes()[:24]
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    w, h = struct.unpack(">II", head[16:24])
    return max(w, h)


def to_webp(src: Path, dst: Path, cwebp: str) -> None:
    if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
        return
    long_side = png_width(src)
    args = [cwebp, "-quiet", "-q", str(QUALITY)]
    if long_side is None or long_side > MAX_PX:
        args += ["-resize", str(MAX_PX), "0"]  # 4:3 가로가 긴 변 — 받을 때 점검이 4:3을 확인했다
    subprocess.run(args + [str(src), "-o", str(dst)], check=True)
    head = dst.read_bytes()[:12]
    if head[:4] != b"RIFF" or head[8:12] != b"WEBP":
        sys.exit(f"WebP가 아니에요: {dst.name}")


def item_ends(lines: list[str]) -> dict[str, int]:
    """개념 키 → 그 개념 글이 끝나는 줄 번호(다음 제목 · ▸ · 소주제 전, 끝 빈 줄 제외). 뼈대 읽기(src/core/workflow/format.ts)와 같은 경계."""
    def is_group(i: int) -> bool:
        if not GROUP.match(lines[i]):
            return False
        for j in range(i + 1, len(lines)):
            if lines[j].strip():
                return bool(ITEM.match(lines[j]))
        return False

    ends: dict[str, int] = {}
    current: str | None = None
    in_code = False
    for i, raw in enumerate(lines):
        if FENCE.match(raw):
            in_code = not in_code
            continue
        if in_code:
            continue
        it = ITEM.match(raw)
        if it or HEADING.match(raw) or is_group(i):
            if current is not None:
                ends[current] = i
            current = it.group(1) if it else None
    if current is not None:
        ends[current] = len(lines)
    for key, end in ends.items():
        while end > 0 and not lines[end - 1].strip():
            end -= 1
        ends[key] = end
    return ends


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    folder, work = Path(sys.argv[1]), Path(sys.argv[2])
    chapter = folder.name
    names: dict[str, dict] = json.loads((folder / "그림목록.json").read_text(encoding="utf-8"))
    src_dir = folder / "받은것" / "풀림" / "그림" / chapter
    sources: dict[str, Path] = {}
    for name in names:
        found = [p for p in (src_dir / f"{name}.{ext}" for ext in ("png", "jpg", "jpeg", "webp")) if p.exists()]
        if found:
            sources[name] = found[0]
    missing = [n for n in names if n not in sources]
    if missing:
        sys.exit(f"받은 그림이 {len(missing)}장 모자라요 (먼저 학습그림받기.py): {', '.join(missing[:10])}")

    cwebp = shutil.which("cwebp")
    if not cwebp:
        sys.exit("cwebp가 없어요 (msys64 ucrt64의 libwebp)")
    out_dir = folder / "받은것" / "webp"
    out_dir.mkdir(exist_ok=True)
    for name, src in sources.items():
        to_webp(src, out_dir / f"{name}.webp", cwebp)
    total = sum((out_dir / f"{n}.webp").stat().st_size for n in names)

    skeleton = work / chapter / "뼈대.md"
    text = skeleton.read_text(encoding="utf-8")
    newline = "\r\n" if "\r\n" in text else "\n"
    lines = text.replace("\r\n", "\n").split("\n")
    ends = item_ends(lines)
    by_concept: dict[str, list[str]] = {}
    for name, info in names.items():
        if f"(fig:{name})" in text:
            continue
        alt = info["키워드"].replace("[", "(").replace("]", ")")
        by_concept.setdefault(info["개념"], []).append(f"![{alt}](fig:{name})")
    unknown = [k for k in by_concept if k not in ends]
    if unknown:
        sys.exit(f"뼈대에 없는 개념: {', '.join(unknown)}")
    # 뒤에서부터 넣어야 앞 개념의 줄 번호가 안 밀린다
    for key in sorted(by_concept, key=lambda k: ends[k], reverse=True):
        at = ends[key]
        lines[at:at] = by_concept[key]
    added = sum(len(v) for v in by_concept.values())
    if added:
        skeleton.write_text(newline.join(lines), encoding="utf-8", newline="")

    print(f"{chapter} 그림 {len(names)}장 → {out_dir} ({total / 1048576:.1f}MB, 긴 변 {MAX_PX}px)")
    print(f"뼈대 그림 줄 {added}개를 개념 {len(by_concept)}개 끝에 넣었어요 (이미 있던 줄 {len(names) - added}개)")


if __name__ == "__main__":
    main()
