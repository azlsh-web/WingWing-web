"""🖼️ 학습 그림 zip: 키워드목록.md의 줄마다 그림 한 장을 Gemini 그림 생성으로 만들게 하는 zip을 **장마다 하나씩** 만든다.

키워드는 사람이 확인한 키워드목록.md가 정한다(읽어서 모습이 안 떠오르는 말 · 그림이면 더 쉬운 것, 교재 그림이 보여 주는 것도 포함).
Gemini는 고르지 않고 목록대로 그리기만 한다 — 고르게 하면 장마다 촘촘함이 달라진다.
장마다 다른 Gemini 채팅에 맡긴다(사용자 12-12): 한 채팅에 여러 장을 주면 "다음 장부터 계속"이 섞여 장이 덜 끝난 채 넘어간다.
목록의 개념 키가 지금 뼈대.md와 다르면(지운 절 · 바뀐 키) 멈춘다.

  python -I tools/workflow/학습그림.py <Work 폴더> <키워드목록.md> <출력 폴더> [장 …]

출력: <출력 폴더>/<장>/학습그림_<장>.zip(README.md · 그림목록.md · 그림목록.json · 그림점검.py · <장>/뼈대.md)
      · 붙여넣을말.txt · 그림목록.json · 받은것/(받은 결과 zip을 넣는 곳)
받기: python -I tools/workflow/학습그림받기.py <출력 폴더>/<장>
"""
import json
import re
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent


def read_list(path: Path):
    """키워드목록.md → {장: [(개념키, 제목, [(키워드, 그림에 보일 것)])]}"""
    out, ch, cur = {}, None, None
    for n, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        m = re.match(r"^#\s+(\d+)장\s", raw)
        if m:
            ch, cur = int(m.group(1)), None
            out.setdefault(ch, [])
            continue
        m = re.match(r"^- ([a-z]+\d+) (.+)$", raw)
        if m and ch is not None:
            cur = (m.group(1), m.group(2).strip(), [])
            out[ch].append(cur)
            continue
        m = re.match(r"^  - (.+?) → (.+)$", raw)
        if m:
            if cur is None:
                sys.exit(f"{path.name} {n}줄: 개념 줄(- a01 …) 없이 키워드가 나옴")
            cur[2].append((m.group(1).strip(), m.group(2).strip()))
    return out


def skeleton_keys(path: Path):
    """뼈대의 개념 키. '[시험 제외 …]'가 붙은 개념은 시험 범위가 아니라 뺀다."""
    parts = re.split(r"^▸\s*", path.read_text(encoding="utf-8"), flags=re.M)[1:]
    return [p.split()[0] for p in parts if "[시험 제외" not in p.split("\n▸")[0]]


README = """# 이 zip을 받은 AI(Gemini)에게 — 생명과학 {ch}장 학습 그림, 이 파일이 지시의 전부입니다

이 채팅은 **{ch}장 하나만** 맡습니다(다른 장은 다른 채팅이 합니다). 그림은 모두 **{total}장**입니다.
사람은 이 zip을 올리고 한 줄만 붙여 넣습니다. **묻거나 계획만 보여 주지 말고 바로 시작**합니다.
한 답에 다 못 하면 `{ch}장 N/{total}장, 다음은 <이름>`처럼 한 줄로 말하고, 사람이 "계속"이라고 하면 그다음 그림부터 이어 갑니다.

## 무슨 일인가
대학 생명과학 학습 사이트의 개념 글 옆에 붙일 그림입니다. `그림목록.md`의 **줄마다 그림 한 장**을 만듭니다 — 개념 {concepts}개, 그림 {total}장.
무엇을 그릴지는 이미 정해져 있습니다. 줄을 빼거나 합치거나 새로 고르지 말고 **목록 그대로, 목록 순서대로** 그립니다.
각 줄의 `그림:` 뒤가 그림에 보여야 할 모습이고, 사실이 헷갈리면 `{ch}장/뼈대.md`에서 그 개념(`▸ <개념 키>` 아래 글)을 읽고 맞춥니다.

## 그림 만들기
- **반드시 그림 생성 기능(Imagen · Nano Banana)으로** 만듭니다. 코드(matplotlib · PIL · SVG · HTML · 도형)로 그리거나, 다른 그림을 복사하거나, 글자만 넣은 그림은 안 됩니다.
  이 환경에서 그림을 만들 수 없으면 대신할 방법을 찾지 말고 바로 멈춰서 "그림 생성 불가"라고만 말합니다.
- 생생하게: 실제 생물·기관을 사진처럼 사실적인 교재 일러스트로. 생물은 사는 곳에서 실제 모습으로, 과정은 단계가 화살표로 이어지게, 비교는 나란히.
- 이름표: 가리키는 부분에 **짧은 한글**(2~6자) 이름표만, 가는 선으로. 문장·설명 글·영어 문단·숫자 표는 넣지 않습니다. 한글 철자는 목록과 똑같이.
- 사실은 목록과 뼈대.md 글 안에서만. 글에 없는 숫자·이름을 지어내지 않습니다.
- 가로 4:3, 긴 변 1024px 이상, PNG. 귀여운 캐릭터·말풍선·장식 글자·워터마크 없이 공부용으로 정확하게. 모든 그림을 같은 그림체로.
- 뒤로 갈수록 대충 그리지 않습니다. 마지막 그림도 첫 그림과 같은 정성으로.

## 저장과 돌려주기
- 그림마다 목록 맨 앞의 이름 그대로: `결과/그림/{ch}장/<이름>.png` (예: `결과/그림/{ch}장/{example}.png`).
- **{total}장을 모두 그린 뒤** `python 그림점검.py 결과 그림목록.json`을 돌려 **오류 0**을 만듭니다(빠진 그림 · 크기 · 코드로 그린 그림을 잡습니다).
- 그다음 `결과` 폴더의 `그림/`을 `결과_{ch}장.zip` 하나로 묶어 다운로드 링크를 주고, 점검의 마지막 두 줄만 붙입니다.
- 중간에 사람이 "지금까지 묶어 줘"라고 하면 그때까지 그린 것을 같은 방법으로 묶어 주고, "계속"이라고 하면 이어서 그립니다.
"""

PASTE = ("zip 안의 README.md를 읽고 그대로 끝까지 해 줘. 이 채팅은 {ch}장 그림 {total}장만 맡아. "
         "묻지 말고 바로 시작해서 그림목록.md의 줄마다 그림 생성으로 그리고, {total}장을 다 그리면 결과_{ch}장.zip 다운로드 링크를 줘.")


def check_against_skeleton(work: Path, data):
    problems = []
    for ch, concepts in data.items():
        skel = work / f"{ch}장" / "뼈대.md"
        if not skel.exists():
            problems.append(f"{ch}장: 뼈대.md 없음")
            continue
        want, have = skeleton_keys(skel), [k for k, _, _ in concepts]
        problems += [f"{ch}장 {k}: 뼈대에 있는데 목록에 없음" for k in want if k not in have]
        problems += [f"{ch}장 {k}: 목록에 있는데 뼈대에 없음" for k in have if k not in want]
        problems += [f"{ch}장 {k}: 키워드 0" for k, _, kws in concepts if not kws]
    if problems:
        sys.exit("목록과 뼈대가 안 맞음:\n" + "\n".join(problems))


def build_chapter(work: Path, ch: int, concepts, d: Path):
    """장 하나의 보낼 zip · 붙여 넣을 말 · 그림목록.json · 받은것/"""
    md, keys = [f"# {ch}장 그림 목록 — 줄마다 그림 한 장, `이름 | 키워드 | 그림: 보여야 할 모습`", ""], {}
    for key, title, kws in concepts:
        md.append(f"## {key} {title}")
        for i, (kw, desc) in enumerate(kws, 1):
            name = f"i{ch}-{key}-{i}"
            keys[name] = {"장": f"{ch}장", "개념": key, "제목": title, "키워드": kw, "그림": desc}
            md.append(f"- {name} | {kw} | 그림: {desc}")
    d.mkdir(parents=True, exist_ok=True)
    (d / "받은것").mkdir(exist_ok=True)
    listing = json.dumps(keys, ensure_ascii=False, indent=1)
    readme = README.format(ch=ch, total=len(keys), concepts=len(concepts), example=next(iter(keys)))
    with zipfile.ZipFile(d / f"학습그림_{ch}장.zip", "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("README.md", readme)
        z.writestr("그림목록.md", "\n".join(md) + "\n")
        z.writestr("그림목록.json", listing)
        z.write(HERE / "그림점검.py", "그림점검.py")
        z.write(work / f"{ch}장" / "뼈대.md", f"{ch}장/뼈대.md")
    (d / "그림목록.json").write_text(listing, encoding="utf-8")
    (d / "붙여넣을말.txt").write_text(PASTE.format(ch=ch, total=len(keys)) + "\n", encoding="utf-8")
    return len(concepts), len(keys)


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    work, listing, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    data = read_list(listing)
    only = [int(c.rstrip("장")) for c in sys.argv[4:]]
    if only:
        data = {ch: data[ch] for ch in only}
    check_against_skeleton(work, data)
    total = [0, 0]
    for ch, concepts in data.items():
        nc, nk = build_chapter(work, ch, concepts, out / f"{ch}장")
        total = [total[0] + nc, total[1] + nk]
        print(f"| {ch}장 | 개념 {nc} | 그림 {nk} |")
    print(f"장 {len(data)} · 개념 {total[0]} · 그림 {total[1]} → {out}")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.stdout.reconfigure(encoding="utf-8")
    main()
