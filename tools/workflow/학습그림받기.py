"""🖼️ 학습 그림 받기: 장 폴더의 받은것/에 넣은 Gemini 결과(zip 여러 개 · 낱장 그림)를 풀어 그림점검.py로 재고 확인판.html을 만든다.

  python -I tools/workflow/학습그림받기.py <출력 폴더>/<장>      (예: …/22_2026-12-12_학습그림_장마다/7장)

- 받은것/의 zip과 낱장 그림을 오래된 것부터 풀어 같은 이름이면 나중 것이 이긴다(중간에 묶어 받은 zip + 끝에 받은 zip + 다시 그린 낱장을 같이 넣어도 된다).
- 이름이 그림목록.json에 있는 그림만 받은것/풀림/그림/<장>/로 옮긴다. 이름이 다른 그림(Gemini_Generated_Image… 등)은 세어서 알린다.
- 그림점검.py 결과는 받은것/점검.txt, 눈으로 볼 판은 받은것/확인판.html(목록 순서 · 빠진 그림은 빈 칸).
"""
import html
import json
import re
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
EXT = (".png", ".jpg", ".jpeg", ".webp")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    d = Path(sys.argv[1])
    ch = re.fullmatch(r"(\d+)장", d.name)
    if not ch:
        sys.exit(f"장 폴더(예: 7장)를 주세요: {d}")
    chap = f"{ch.group(1)}장"
    want = json.loads((d / "그림목록.json").read_text(encoding="utf-8"))
    got = d / "받은것"
    dest = got / "풀림" / "그림" / chap
    dest.mkdir(parents=True, exist_ok=True)

    placed, unknown, other = {}, [], []
    loose = [p for p in got.iterdir() if p.is_file() and p.suffix.lower() in EXT]
    zips = sorted(got.glob("*.zip"), key=lambda p: p.stat().st_mtime)
    if not loose and not zips:
        sys.exit(f"받은 것 없음: {got}에 결과 zip을 넣어 주세요")

    def put(stem: str, ext: str, data: bytes, src: str):
        if stem in want:
            for old in dest.glob(f"{stem}.*"):
                old.unlink()
            (dest / f"{stem}{ext}").write_bytes(data)
            placed[stem] = src
        elif re.fullmatch(r"i\d+-[a-z]+\d+-\d+", stem):
            other.append(stem)
        else:
            unknown.append(f"{src}:{stem}{ext}")

    # 낱장과 zip을 받은 시각(파일 수정 시각) 순서로 함께 푼다 — 나중에 받은 낱장 그림이 예전 zip에 덮이지 않게 (2026-12-12, 7 · 13장 받기 세션)
    for p in sorted(loose + zips, key=lambda p: p.stat().st_mtime):
        if p.suffix.lower() != ".zip":
            put(p.stem, p.suffix.lower(), p.read_bytes(), p.name)
            continue
        with zipfile.ZipFile(p) as zf:
            for info in zf.infolist():
                name = Path(info.filename)
                if info.is_dir() or name.suffix.lower() not in EXT:
                    continue
                put(name.stem, name.suffix.lower(), zf.read(info), p.name)

    check = subprocess.run(
        [sys.executable, "-I", str(HERE / "그림점검.py"), str(got / "풀림"), str(d / "그림목록.json")],
        capture_output=True, text=True, encoding="utf-8",
    )
    (got / "점검.txt").write_text(check.stdout + check.stderr, encoding="utf-8")
    tail = [l for l in check.stdout.splitlines() if l.strip()][-2:]

    # 확인판: 목록 순서대로, 개념마다 묶어서
    cards, concept = [], None
    for name, v in want.items():
        if v["개념"] != concept:
            concept = v["개념"]
            cards.append(f'<h2>{html.escape(concept)} {html.escape(v.get("제목", ""))}</h2>')
        f = next(dest.glob(f"{name}.*"), None)
        img = (f'<img loading="lazy" src="풀림/그림/{chap}/{html.escape(f.name)}">' if f
               else '<div class="none">없음</div>')
        cards.append(
            f'<figure>{img}<figcaption><b>{html.escape(name)}</b> · {html.escape(v["키워드"])}'
            f'<br><span>{html.escape(v["그림"])}</span></figcaption></figure>'
        )
    board = f"""<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>{chap} 학습 그림 확인판</title>
<style>
body{{font-family:system-ui,'맑은 고딕',sans-serif;margin:24px;background:#fafafa;color:#222}}
.sum{{padding:12px 16px;background:#fff;border:1px solid #ddd;border-radius:8px;margin-bottom:16px;white-space:pre-line}}
h2{{font-size:16px;margin:28px 0 8px;border-bottom:1px solid #ddd;padding-bottom:4px}}
figure{{display:inline-block;vertical-align:top;width:360px;margin:0 12px 16px 0}}
img,.none{{width:360px;height:270px;object-fit:contain;background:#fff;border:1px solid #ddd;border-radius:6px}}
.none{{display:flex;align-items:center;justify-content:center;color:#b00;border-style:dashed}}
figcaption{{font-size:13px;margin-top:4px}} figcaption span{{color:#666}}
</style>
<div class="sum">{chap} 그림 {len(placed)}/{len(want)}장 · 이름 다른 그림 {len(unknown)} · 다른 장 이름 {len(other)}
{html.escape(chr(10).join(tail))}</div>
{''.join(cards)}
</html>"""
    (got / "확인판.html").write_text(board, encoding="utf-8")

    print(f"{chap}: 받은 zip {len(zips)} · 낱장 {len(loose)} → 목록 그림 {len(placed)}/{len(want)}장")
    if unknown:
        print(f"이름이 목록과 다른 그림 {len(unknown)}장 (예: {', '.join(unknown[:3])}) — 이름 없이 받으면 어느 줄 그림인지 알 수 없음")
    if other:
        print(f"다른 장 이름 {len(other)}장 (예: {', '.join(other[:3])}) — 이 장 폴더엔 안 넣음")
    print("\n".join(tail))
    print(f"확인판: {got / '확인판.html'}")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.stdout.reconfigure(encoding="utf-8")
    main()
