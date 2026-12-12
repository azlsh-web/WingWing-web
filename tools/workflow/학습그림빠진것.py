"""🖼️ 학습 그림 빠진 것만: 받은 그림을 뺀 나머지만 다시 그리게 하는 zip을 만든다 (2026-12-12).

Gemini '컴퓨터' 작업 공간은 한 채팅에서 100장쯤 넘게 그리면 "File sync error"로 zip을 못 묶었다(8 · 9 · 12 · 14장).
그래서 빠진 그림을 한 채팅에 최대 50장씩 나누고, 한 답이 끝날 때마다 그 답에서 그린 것을 바로 zip으로 주게 한다
— 중간에 꼬여도 이미 받은 zip은 남는다. 그림 이름은 원래 목록과 같아서 받은 zip은 같은 장의 받은것/에 넣으면 된다.

  python -I tools/workflow/학습그림빠진것.py <22 폴더>/<장> [<Work 폴더>]
  (먼저 학습그림받기.py로 받은것/풀림을 최신으로)

출력: <장>/빠진것<k>/학습그림_<장>_빠진것<k>.zip · 붙여넣을말.txt
"""
import json
import re
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
MAX = 50
EXT = (".png", ".jpg", ".jpeg", ".webp")

README = """# 이 zip을 받은 AI(Gemini)에게 — 생명과학 {ch}장 학습 그림(빠진 것 {part}), 이 파일이 지시의 전부입니다

이 채팅은 **{ch}장 그림 중 이 목록의 {total}장만** 맡습니다(나머지는 이미 받았습니다). **묻거나 계획만 보여 주지 말고 바로 시작**합니다.

## 무슨 일인가
대학 생명과학 학습 사이트의 개념 글 옆에 붙일 그림입니다. `그림목록.md`의 **줄마다 그림 한 장**을 만듭니다.
무엇을 그릴지는 이미 정해져 있습니다. 줄을 빼거나 합치거나 새로 고르지 말고 **목록 그대로, 목록 순서대로** 그립니다.
각 줄의 `그림:` 뒤가 그림에 보여야 할 모습이고, 사실이 헷갈리면 `{ch}장/뼈대.md`에서 그 개념(`▸ <개념 키>` 아래 글)을 읽고 맞춥니다.

## 그림 만들기
- **반드시 그림 생성 기능(Imagen · Nano Banana)으로** 만듭니다. 코드(matplotlib · PIL · SVG · HTML · 도형)로 그리거나, 다른 그림을 복사하거나, 글자만 넣은 그림은 안 됩니다.
  이 환경에서 그림을 만들 수 없으면 대신할 방법을 찾지 말고 바로 멈춰서 "그림 생성 불가"라고만 말합니다.
- 생생하게: 실제 생물·기관을 사진처럼 사실적인 교재 일러스트로. 생물은 사는 곳에서 실제 모습으로, 과정은 단계가 화살표로 이어지게, 비교는 나란히.
- 이름표: 가리키는 부분에 **짧은 한글**(2~6자) 이름표만, 가는 선으로. 문장·설명 글·영어 문단·숫자 표는 넣지 않습니다. 한글 철자는 목록과 똑같이.
- 사실은 목록과 뼈대.md 글 안에서만. 글에 없는 숫자·이름을 지어내지 않습니다.
- 가로 4:3, 긴 변 1024px 이상, PNG. 귀여운 캐릭터·말풍선·장식 글자 없이 공부용으로 정확하게. 모든 그림을 같은 그림체로.
- 뒤로 갈수록 대충 그리지 않습니다. 마지막 그림도 첫 그림과 같은 정성으로.

## 저장과 돌려주기 — 답마다 바로 zip
- 그림마다 목록 맨 앞의 이름 그대로: `결과/그림/{ch}장/<이름>.png` (예: `결과/그림/{ch}장/{example}.png`).
- **한 답이 끝날 때마다(멈출 때마다)** 그 답에서 새로 그린 그림만 `결과_{ch}장_빠진것{part}_<차례>.zip`(차례 1, 2, 3…)으로 묶어 다운로드 링크를 주고,
  `{ch}장 N/{total}장, 다음은 <이름>`이라고 한 줄 적습니다. 사람이 "계속"이라고 하면 다음 그림부터 이어 갑니다.
- 다 그리면 `python 그림점검.py 결과 그림목록.json`을 돌려 마지막 두 줄을 붙입니다.
- zip을 못 묶으면(파일 동기화 오류 등) 다른 방법을 오래 찾지 말고, 그 답에서 그린 그림을 **이름을 바로 위에 적어** 채팅에 그대로 보여 줍니다.
"""

PASTE = ("zip 안의 README.md를 읽고 그대로 끝까지 해 줘. 이 채팅은 {ch}장 빠진 그림 {total}장만 맡아. "
         "묻지 말고 바로 시작해서 그림목록.md의 줄마다 그림 생성으로 그리고, 한 답이 끝날 때마다 그 답에서 그린 그림을 "
         "결과_{ch}장_빠진것{part}_<차례>.zip으로 묶어 다운로드 링크를 줘.")


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    work = Path(sys.argv[2]) if len(sys.argv) > 2 else folder.parents[2]
    m = re.fullmatch(r"(\d+)장", folder.name)
    if not m:
        sys.exit(f"장 폴더(예: 8장)를 주세요: {folder}")
    ch = int(m.group(1))
    names: dict[str, dict] = json.loads((folder / "그림목록.json").read_text(encoding="utf-8"))
    got_dir = folder / "받은것" / "풀림" / "그림" / f"{ch}장"
    have = {p.stem for p in got_dir.iterdir() if p.suffix.lower() in EXT} if got_dir.exists() else set()
    missing = [n for n in names if n not in have]
    skeleton = work / f"{ch}장" / "뼈대.md"
    if not skeleton.exists():
        sys.exit(f"뼈대 없음: {skeleton}")
    for old in folder.glob("빠진것*/"):
        for f in old.iterdir():
            f.unlink()
        old.rmdir()
    if not missing:
        print(f"{ch}장: 빠진 그림 없음 ({len(have)}/{len(names)})")
        return
    count = -(-len(missing) // MAX)  # 채팅 수, 한 채팅에 MAX장 이하로 고르게
    size = -(-len(missing) // count)
    parts = [missing[i:i + size] for i in range(0, len(missing), size)]
    for k, part in enumerate(parts, 1):
        d = folder / f"빠진것{k}"
        d.mkdir()
        sub = {n: names[n] for n in part}
        md = [f"# {ch}장 그림 목록(빠진 것 {k}) — 줄마다 그림 한 장, `이름 | 키워드 | 그림: 보여야 할 모습`", ""]
        concept = None
        for n, info in sub.items():
            if info["개념"] != concept:
                concept = info["개념"]
                md.append(f"## {concept} {info['제목']}")
            md.append(f"- {n} | {info['키워드']} | 그림: {info['그림']}")
        with zipfile.ZipFile(d / f"학습그림_{ch}장_빠진것{k}.zip", "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("README.md", README.format(ch=ch, part=k, total=len(sub), example=part[0]))
            z.writestr("그림목록.md", "\n".join(md) + "\n")
            z.writestr("그림목록.json", json.dumps(sub, ensure_ascii=False, indent=1))
            z.write(HERE / "그림점검.py", "그림점검.py")
            z.write(skeleton, f"{ch}장/뼈대.md")
        (d / "붙여넣을말.txt").write_text(PASTE.format(ch=ch, total=len(sub), part=k) + "\n", encoding="utf-8")
        print(f"{ch}장 빠진것{k}: {len(sub)}장 ({part[0]} ~ {part[-1]}) → {d}")
    print(f"{ch}장: 받은 {len(have)} · 빠진 {len(missing)}장 → 채팅 {len(parts)}개")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.stdout.reconfigure(encoding="utf-8")
    main()
