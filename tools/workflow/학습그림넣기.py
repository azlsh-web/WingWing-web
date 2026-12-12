"""학습 그림 넣기: 받은 그림을 사이트에 올릴 WebP로 줄이고, 뼈대.md 개념 끝에 그림 줄을 넣는다 (2026-12-12).

  python -I tools/workflow/학습그림넣기.py <맡김/22/장 폴더> <과목 Work 폴더> [--partial]
  예) python -I tools/workflow/학습그림넣기.py "과목/생명과학 NEW/Work/맡김/22_2026-12-12_학습그림_장마다/17장" "과목/생명과학 NEW/Work"

- --partial: 받은 것부터 먼저 넣는다(사용자 12-13 — 다 모일 때까지 기다리지 않음). 아직 안 받은 그림과
  받은것/다시그릴것.txt에 이름이 있는 그림은 건너뛴다. 나중에 받으면 같은 명령을 다시 돌리면 된다.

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


def redraw_names(folder: Path) -> set[str]:
    """지금 다시 그리라고 맡긴 그림 이름 (받은것/다시그릴것.txt — _1회차 같은 옛 목록은 이미 다시 받은 것).
    받은것에 그 목록보다 나중에 들어온 zip · 그림이 있으면 아직 점검 전이라 멈춘다 (점검 안 한 그림이 들어가면 안 됨)."""
    got = folder / "받은것"
    f = got / "다시그릴것.txt"
    received = [p for p in got.iterdir() if p.is_file() and p.suffix.lower() in (".zip", ".png", ".jpg", ".jpeg", ".webp")]
    if not f.exists():
        if received:
            sys.exit(f"{got}에 다시그릴것.txt가 없어요 — 받은 그림 점검이 끝났는지 먼저 확인")
        return set()
    newest = max(received, key=lambda p: p.stat().st_mtime, default=None)
    if newest and newest.stat().st_mtime > f.stat().st_mtime:
        sys.exit(f"{newest.name}이 다시그릴것.txt보다 나중에 들어왔어요 — 점검이 끝나 목록을 새로 쓴 뒤 넣기")
    return set(re.findall(rf"\bi{re.escape(folder.name.rstrip('장'))}-[a-z]\d+-\d+\b", f.read_text(encoding="utf-8")))


def main() -> None:
    args = [a for a in sys.argv[1:] if a != "--partial"]
    partial = len(args) != len(sys.argv) - 1
    if len(args) != 2:
        sys.exit(__doc__)
    folder, work = Path(args[0]), Path(args[1])
    chapter = folder.name
    names: dict[str, dict] = json.loads((folder / "그림목록.json").read_text(encoding="utf-8"))
    src_dir = folder / "받은것" / "풀림" / "그림" / chapter
    sources: dict[str, Path] = {}
    for name in names:
        found = [p for p in (src_dir / f"{name}.{ext}" for ext in ("png", "jpg", "jpeg", "webp")) if p.exists()]
        if found:
            sources[name] = found[0]
    missing = [n for n in names if n not in sources]
    if not partial and missing:
        sys.exit(f"받은 그림이 {len(missing)}장 모자라요 (먼저 학습그림받기.py, 받은 것만 넣으려면 --partial): {', '.join(missing[:10])}")
    # 다 받았을 때(장 끝)는 받기 세션이 "빠진 것 0 · 다시 0"을 알린 뒤라 목록을 보지 않는다
    redraw = redraw_names(folder) & set(sources) if partial else set()
    for name in redraw:
        del sources[name]

    cwebp = shutil.which("cwebp")
    if not cwebp:
        sys.exit("cwebp가 없어요 (msys64 ucrt64의 libwebp)")
    out_dir = folder / "받은것" / "webp"
    out_dir.mkdir(exist_ok=True)
    for name, src in sources.items():
        to_webp(src, out_dir / f"{name}.webp", cwebp)
    # 다시 그릴 것의 옛 WebP가 남아 있으면 learning-figures가 폴더째 올려 버린다
    for name in redraw:
        (out_dir / f"{name}.webp").unlink(missing_ok=True)
    total = sum((out_dir / f"{n}.webp").stat().st_size for n in sources)

    skeleton = work / chapter / "뼈대.md"
    text = skeleton.read_text(encoding="utf-8")
    newline = "\r\n" if "\r\n" in text else "\n"
    lines = text.replace("\r\n", "\n").split("\n")
    # 이미 있는 그림 줄은 빼고 목록 순서대로 다시 모은다 — 나눠 받아 여러 번 넣어도 개념 안 순서가 목록 순서
    present = {n for n in names if f"(fig:{n})" in text}
    fig_line = re.compile(r"^!\[[^\]]*\]\(fig:(i\d+-[a-z]\d+-\d+)\)$")
    lines = [ln for ln in lines if not ((m := fig_line.match(ln)) and m.group(1) in names)]
    ends = item_ends(lines)
    by_concept: dict[str, list[str]] = {}
    for name, info in names.items():
        if name not in sources and name not in present:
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
    new_text = newline.join(lines)
    if new_text != text:
        skeleton.write_text(new_text, encoding="utf-8", newline="")
    shown = sum(len(v) for v in by_concept.values())

    print(f"{chapter} 그림 {len(sources)}/{len(names)}장 → {out_dir} ({total / 1048576:.1f}MB, 긴 변 {MAX_PX}px)")
    print(f"뼈대 그림 줄 {shown}개가 개념 {len(by_concept)}개 끝에 있어요 (새로 {shown - len(present)}개)")
    if missing or redraw:
        print(f"건너뜀: 아직 안 받음 {len(missing)} · 다시 그릴 것 {len(redraw)} ({', '.join(sorted(redraw))})")


if __name__ == "__main__":
    main()
