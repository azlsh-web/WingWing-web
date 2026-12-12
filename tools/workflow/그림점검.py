"""🖼️ 학습 그림 점검: 결과 폴더의 그림/<장>/<이름>.png가 그림목록.json의 모든 줄을 빠짐없이 그렸는지, 진짜 그림인지 본다.

  python 그림점검.py <결과 폴더> [그림목록.json]

Gemini가 돌려주기 전에 오류 0을 만들고, 받은 뒤 Claude가 같은 점검으로 다시 잰다.
"""
import hashlib
import json
import re
import struct
import sys
from pathlib import Path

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
    keyfile = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent / "그림목록.json"
    want = json.loads(keyfile.read_text(encoding="utf-8"))  # {이름: {장, 개념, 키워드, 그림}}
    errors, warns = [], []
    used = {name: v["장"] for name, v in want.items()}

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
    for chap in sorted(set(used.values()), key=lambda c: int(c[:-1])):
        n = sum(1 for v in used.values() if v == chap)
        ok = sum(1 for k, v in used.items() if v == chap and k in files)
        print(f"{chap} 그림 {ok}/{n}")
    print(f"그림 {sum(1 for k in used if k in files)}/{len(used)}장")
    print(f"오류 {len(errors)} · 경고 {len(warns)}")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.stdout.reconfigure(encoding="utf-8")
    main()
