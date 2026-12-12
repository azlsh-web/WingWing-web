"""🖼️ 학습 그림 zip: 시험 범위 모든 장의 개념을 Gemini에게 zip 하나로 보내고, 그림을 zip 하나로 받는다.

어떤 말에 그림이 필요한지는 Gemini가 개념 글을 읽고 고른다. 굵은 글씨를 기계로 뽑으면 제목·문장이 섞이고,
사용자가 원하는 것은 '읽어서는 모습이 안 떠오르는 말'(두삭동물이 모래 속에 묻혀 사는 모습 · 턱 없는 무악류의 입 등)이기 때문이다.
교재 그림(fig:c…)이 이미 보여 주는 것은 빼라고 사용자가 정해서, 교재 그림 파일을 함께 넣어 Gemini가 직접 보고 판단하게 한다.

  python -I tools/workflow/학습그림.py <Work 폴더(뼈대.md · 그림/ 있는 곳)> <출력 폴더> [장 …]

출력: <출력 폴더>/학습그림.zip(README.md · 그림점검.py · 개념키.json · <장>/뼈대.md · <장>/교재그림/c*.jpg) · 붙여넣을말.txt
받은 결과.zip: 목록.md + 그림/<장>/i<장>-<개념키>-<n>.png
"""
import json
import re
import sys
import zipfile
from pathlib import Path

CUT = "(수업에서 뺌)"
FIG_C = re.compile(r"!\[([^\]]*)\]\(fig:(c[^)\s]+)\)")
HERE = Path(__file__).resolve().parent


def read_concepts(path: Path):
    """시험 범위 개념 [(키, 제목, [교재 그림 키])]. 수업에서 뺀 제목·소주제 아래와 [시험 제외] 개념은 뺀다."""
    items, cur = [], None
    cut_level, cut_quote = None, False
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.rstrip()
        h = re.match(r"^(#{1,6})\s", line)
        if h:
            level = len(h.group(1))
            if cut_level is not None and level <= cut_level:
                cut_level = None
            if CUT in line and cut_level is None:
                cut_level = level
            cut_quote, cur = False, None
            continue
        if line.startswith(">"):
            cut_quote, cur = CUT in line, None
            continue
        m = re.match(r"^▸\s*(\S+)", line)
        if m:
            cur = None
            if cut_level is None and not cut_quote:
                cur = {"키": m.group(1), "제목": None, "교재그림": [], "글": []}
                items.append(cur)
            continue
        if cur is None or not line.strip():
            continue
        cur["교재그림"] += [k for _, k in FIG_C.findall(line)]
        if cur["제목"] is None:
            b = re.search(r"\*\*(.+?)\*\*", line)
            cur["제목"] = (b.group(1) if b else line).strip()
        cur["글"].append(line)
    return [it for it in items if "[시험 제외" not in "\n".join(it["글"])]


README = """# 이 zip을 받은 AI(Gemini)에게 — 생명과학 학습 그림, 이 파일이 지시의 전부입니다

사람은 이 zip을 올리고 한 줄만 붙여 넣습니다. **묻거나 계획만 보여 주지 말고 바로 시작해서 끝까지** 만든 뒤 `결과.zip` 하나를 주세요.
한 답에 다 못 하면 멈춘 곳을 `결과/목록.md`에 남기고, 사람이 "계속"이라고 하면 그 다음 개념부터 이어 갑니다.

## 무슨 일인가
대학 생명과학 수업의 학습 사이트에는 개념마다 짧은 글이 있습니다(`<장>/뼈대.md`의 `▸ a01` 같은 줄 아래가 개념 하나).
글만 읽어서는 **모습이 떠오르지 않는 말**이 많습니다. 그런 말마다 생생한 그림을 하나씩 붙여 학생이 한눈에 이해하게 하려는 것입니다.

## 이 zip: {chapters} — 개념 {concepts}개
| 장 | 개념 | 교재 그림 |
|---|---|---|
{table}

## 1. 키워드 고르기 — 개념 하나도 빠뜨리지 않고
`개념키.json`의 **모든 개념**을 차례로 읽고, 그 개념 글에서 다음에 해당하는 말을 **전부** 고릅니다. 개수 제한은 없습니다.
- 처음 배우는 대학생이 **읽어서는 무엇인지 모를 말**: 생물 이름(종·무리), 기관·구조 이름, 낯선 현상.
- **그림으로 보면 훨씬 빨리 이해되는 것**: 생김새, 사는 곳·사는 모습, 움직이는 방법, 과정의 순서, 둘의 차이.
- 예: 두삭동물 → 모래 속에 몸을 파묻고 사는 모습 · 무악류 → 턱이 없는 입과 몸의 생김새 · 불가사리 → 잘린 팔에서 몸이 다시 자라나는 재생 모습 · 음압호흡 → 가슴이 부풀며 공기가 빨려 들어오는 모습.
- 사람 이름·연도·정의만 있는 말처럼 그림이 도움 되지 않는 말은 고르지 않습니다.
- **교재 그림이 이미 보여 주는 것은 뺍니다.** 개념 글의 `![…](fig:c7-01)` 줄이 교재 그림이고, 파일은 `<장>/교재그림/c7-01.jpg`입니다. **그림을 직접 열어 보고** 그 키워드가 그 그림에서 분명히 보이면 뺍니다. 교재 그림에 없는 다른 키워드는 그대로 고릅니다.
- `fig:g…` · `fig:d…` 줄은 다른 도식이라 무시합니다.
- 고를 말이 정말 하나도 없는 개념만 `없음:`으로 적고 이유를 씁니다. 이런 개념은 드물어야 합니다.

## 2. 그림 만들기 — 키워드 하나에 그림 하나
- **반드시 그림 생성 기능(Imagen · Nano Banana)으로** 만듭니다. 코드(matplotlib · PIL · SVG · HTML · 도형 그리기)로 그리거나, 다른 그림을 복사하거나, 글자만 넣은 그림은 안 됩니다.
  이 환경에서 그림을 만들 수 없으면 대신할 방법을 찾지 말고 바로 멈춰서 "그림 생성 불가"라고만 말합니다.
- 생생하게: 실제 생물·기관을 사진처럼 사실적인 교재 일러스트로. 생물은 실제 사는 곳에서 실제 모습으로, 과정은 단계가 화살표로 이어지게, 비교는 나란히.
- 대비가 핵심인 두세 말(예: 음압호흡 · 양압호흡)은 한 그림에 나란히 그려도 됩니다. 이때 목록에 키워드를 ` · `로 함께 적습니다.
- 이름표: 가리키는 부분에 **짧은 한글**(2~6자) 이름표만, 가는 선으로. 문장·설명 글·영어 문단·숫자 표는 넣지 않습니다. 한글 철자를 개념 글과 똑같이 씁니다.
- 사실은 개념 글과 일반 대학 교재 지식 안에서만. 글에 없는 숫자를 지어내지 않습니다.
- 가로 4:3, 긴 변 1024px 이상, PNG. 귀여운 캐릭터·말풍선·장식 글자·워터마크 없이 공부용으로 정확하게.

## 3. 저장 — 만들 때마다 바로
- 그림: `결과/그림/<장>/i<장 번호>-<개념 키>-<n>.png` (예: `결과/그림/9장/i9-c04-1.png`, 그 개념의 두 번째 그림은 `-2`).
- 목록: `결과/목록.md`에 개념마다 아래 모양으로 이어 씁니다. 개념 순서는 `개념키.json` 순서 그대로.

```
## 9장
### c04 두삭동물
- i9-c04-1 | 두삭동물 | 왜: 이름만으로는 어떻게 사는 동물인지 떠오르지 않는다 | 그림: 얕은 바다 모래 속에 몸을 묻고 머리 쪽만 내민 창고기
- i9-c04-2 | 척삭 · 신경삭 | 왜: … | 그림: …
### c05 무악류
- 없음: (고를 말이 하나도 없을 때만, 이유를 10자 이상)
```
- `그림:` 뒤는 사이트에서 그림 아래 보일 한 줄 설명입니다(10자 이상).

## 4. 순서
1. 이 README → `개념키.json` → 장 순서대로 `<장>/뼈대.md`를 읽습니다.
2. **장 하나를 끝까지 끝낸 뒤 다음 장**으로 갑니다. 마지막 장도 첫 장과 같은 기준으로 — 뒤로 갈수록 줄이지 않습니다.
3. 다 만들면 `python 그림점검.py 결과`를 돌려 **오류 0**을 만듭니다.
4. `결과` 폴더 안의 `목록.md`와 `그림/`을 `결과.zip` 하나로 묶어 다운로드 링크를 주고, 점검의 마지막 두 줄만 붙입니다. 받은 자료(뼈대·교재그림·README)는 넣지 않습니다.
"""

PASTE = "zip 안의 README.md를 읽고 그대로 끝까지 해 줘. 묻지 말고 바로 시작해서, 그림은 그림 생성으로 만들고, 마지막에 결과.zip 다운로드 링크를 줘."


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    work, out = Path(sys.argv[1]), Path(sys.argv[2])
    chapters = [int(c) for c in sys.argv[3:]] or sorted(
        int(p.name[:-1]) for p in work.iterdir() if re.fullmatch(r"\d+장", p.name) and (p / "뼈대.md").exists()
    )
    out.mkdir(parents=True, exist_ok=True)
    keys, rows, total, missing = {}, [], 0, []
    zpath = out / "학습그림.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for ch in chapters:
            d = work / f"{ch}장"
            concepts = read_concepts(d / "뼈대.md")
            keys[f"{ch}장"] = [{"키": c["키"], "제목": c["제목"], "교재그림": c["교재그림"]} for c in concepts]
            z.write(d / "뼈대.md", f"{ch}장/뼈대.md")
            figs = sorted({k for c in concepts for k in c["교재그림"]})
            for k in figs:
                f = next((p for p in (d / "그림").glob(f"{k}.*")), None) if (d / "그림").is_dir() else None
                if f is None:
                    missing.append(f"{ch}장 {k}")
                    continue
                z.write(f, f"{ch}장/교재그림/{f.name}")
            total += len(concepts)
            rows.append(f"| {ch}장 | {len(concepts)} | {len(figs)} |")
        z.writestr("개념키.json", json.dumps(keys, ensure_ascii=False, indent=1))
        z.write(HERE / "그림점검.py", "그림점검.py")
        names = " · ".join(f"{c}장" for c in chapters)
        z.writestr("README.md", README.format(chapters=names, concepts=total, table="\n".join(rows)))
    (out / "붙여넣을말.txt").write_text(PASTE + "\n", encoding="utf-8")
    print("\n".join(rows))
    print(f"개념 {total} · zip {zpath.stat().st_size / 1e6:.1f}MB → {zpath}")
    if missing:
        sys.exit(f"교재 그림 파일 없음 {len(missing)}: {', '.join(missing[:10])}")


if __name__ == "__main__":
    sys.dont_write_bytecode = True
    sys.stdout.reconfigure(encoding="utf-8")
    main()
