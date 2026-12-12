"""🖼️ 학습 그림 점검: 결과 폴더(목록.md · 그림/<장>/)가 개념키.json의 모든 개념을 빠짐없이 다뤘는지, 그림 파일이 진짜 그림인지 본다.

  python 그림점검.py <결과 폴더> [개념키.json]

Gemini가 돌려주기 전에 오류 0을 만들고, 받은 뒤 Claude가 같은 점검으로 다시 잰다.
"""
import hashlib
import json
import re
import struct
import sys
from pathlib import Path

LINE = re.compile(r"^-\s*(i(\d+)-([A-Za-z0-9]+)-(\d+))\s*\|\s*(.+?)\s*\|\s*왜:\s*(.+?)\s*\|\s*그림:\s*(.+?)\s*$")
NONE = re.compile(r"^-\s*없음:\s*(.+)$")
EXT = (".png", ".jpg", ".jpeg", ".webp")


def size_of(data: bytes):
    """PIL 없이 가로·세로 (PNG · JPEG · WebP). 모르면 None."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            m = data[i + 1]
            if m in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", data[i + 5:i + 9])
                return w, h
            i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        if data[12:16] == b"VP8X":
            return 1 + int.from_bytes(data[24:27], "little"), 1 + int.from_bytes(data[27:30], "little")
        if data[12:16] == b"VP8 ":
            w, h = struct.unpack("<HH", data[26:30])
            return w & 0x3FFF, h & 0x3FFF
    return None


def colors_of(path: Path):
    """줄인 그림의 색 수 — 코드로 그린 그림(단색 도형)은 아주 적다. PIL이 없으면 None."""
    try:
        from PIL import Image
    except ImportError:
        return None
    with Image.open(path) as im:
        im = im.convert("RGB").resize((256, 192))
        return len(set(im.getdata()))


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    res = Path(sys.argv[1])
    keyfile = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent / "개념키.json"
    want = json.loads(keyfile.read_text(encoding="utf-8"))
    errors, warns = [], []
    listing = res / "목록.md"
    if not listing.exists():
        sys.exit(f"오류: {listing} 없음")

    got, chap, cur, used = {}, None, None, {}
    for n, raw in enumerate(listing.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line:
            continue
        m = re.match(r"^##\s+(\d+장)\s*$", line)
        if m:
            chap, cur = m.group(1), None
            got.setdefault(chap, {})
            continue
        m = re.match(r"^###\s+(\S+)", line)
        if m:
            if chap is None:
                errors.append(f"{n}줄: 장(## N장) 앞에 개념이 있음")
                continue
            cur = m.group(1)
            if cur in got[chap]:
                errors.append(f"{chap} {cur}: 개념이 두 번 나옴")
            got[chap][cur] = {"그림": [], "없음": None}
            continue
        if cur is None:
            continue
        entry = got[chap][cur]
        m = NONE.match(line)
        if m:
            entry["없음"] = m.group(1).strip()
            if len(entry["없음"]) < 10:
                errors.append(f"{chap} {cur}: '없음' 이유가 너무 짧음")
            continue
        m = LINE.match(line)
        if not m:
            errors.append(f"{n}줄: 모양이 다름 → '- i<장>-<개념>-<n> | 키워드 | 왜: … | 그림: …'")
            continue
        key, cnum, ckey, _, kw, why, cap = m.groups()
        if f"{cnum}장" != chap or ckey != cur:
            errors.append(f"{n}줄 {key}: 장·개념 키가 제목({chap} {cur})과 다름")
        if key in used:
            errors.append(f"{key}: 키가 두 번 나옴")
        used[key] = chap
        if len(why) < 8:
            errors.append(f"{key}: '왜'가 너무 짧음")
        if len(cap) < 10:
            errors.append(f"{key}: '그림' 설명이 너무 짧음")
        entry["그림"].append((key, kw))

    # 빠짐없이: 개념키.json의 모든 개념이 순서대로 다뤄졌나
    summary = []
    for chap, concepts in want.items():
        have = got.get(chap, {})
        if not have:
            errors.append(f"{chap}: 목록에 장이 없음")
        wanted = [c["키"] for c in concepts]
        for k in wanted:
            e = have.get(k)
            if e is None:
                errors.append(f"{chap} {k}: 개념이 목록에 없음")
            elif not e["그림"] and not e["없음"]:
                errors.append(f"{chap} {k}: 그림도 '없음:'도 없음")
            elif e["그림"] and e["없음"]:
                errors.append(f"{chap} {k}: 그림이 있는데 '없음:'도 있음")
        for k in have:
            if k not in wanted:
                errors.append(f"{chap} {k}: 개념키.json에 없는 개념")
        nimg = sum(len(e["그림"]) for e in have.values())
        nnone = sum(1 for e in have.values() if e["없음"])
        if wanted and nnone / len(wanted) > 0.2:
            warns.append(f"{chap}: '없음' 개념이 {nnone}/{len(wanted)} — 그림이 도움 될 말을 더 찾아볼 것")
        summary.append(f"{chap} 개념 {len(wanted)} · 그림 {nimg} · 없음 {nnone}")

    # 그림 파일: 목록과 한 장씩 맞고, 진짜 그림인가
    folder = res / "그림"
    files = {}
    if folder.is_dir():
        for f in folder.rglob("*"):
            if f.is_file():
                if f.suffix.lower() not in EXT:
                    errors.append(f"{f.relative_to(res)}: PNG·JPG·WebP만 (SVG·HTML 금지)")
                    continue
                files[f.stem] = f
    else:
        errors.append("그림/ 폴더 없음")
    hashes = {}
    for key, chap in used.items():
        f = files.get(key)
        if f is None:
            errors.append(f"{key}: 그림 파일 없음 (그림/{chap}/{key}.png)")
            continue
        if f.parent.name != chap:
            errors.append(f"{key}: 그림/{chap}/ 폴더에 있어야 함")
        data = f.read_bytes()
        h = hashlib.sha1(data).hexdigest()
        if h in hashes:
            errors.append(f"{key}: {hashes[h]}와 똑같은 파일")
        hashes[h] = key
        if len(data) < 40_000:
            errors.append(f"{key}: 파일이 너무 작음({len(data) // 1000}KB) — 그림 생성으로 만든 그림인지")
        wh = size_of(data)
        if wh is None:
            errors.append(f"{key}: 그림 파일로 읽히지 않음")
        elif max(wh) < 1024:
            errors.append(f"{key}: {wh[0]}×{wh[1]} — 긴 변 1024px 이상")
        c = colors_of(f)
        if c is not None and c < 300:
            errors.append(f"{key}: 색이 {c}개뿐 — 코드로 그린 그림 같음, 그림 생성으로 다시")
    for stem, f in files.items():
        if stem not in used:
            errors.append(f"{f.relative_to(res)}: 목록에 없는 그림")

    for e in errors:
        print("오류:", e)
    for w in warns:
        print("경고:", w)
    print("\n".join(summary))
    print(f"그림 {len(used)}장 · 없음 {sum(1 for ch in got.values() for e in ch.values() if e['없음'])}개")
    print(f"오류 {len(errors)} · 경고 {len(warns)}")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.stdout.reconfigure(encoding="utf-8")
    main()
