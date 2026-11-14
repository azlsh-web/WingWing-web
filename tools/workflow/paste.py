"""웹 AI(Gemini·ChatGPT)가 파일 대신 채팅에 쓴 결과를 장별 파일로 나눠 받은것/에 저장한다 (docs/WORKFLOW.md).

    1. AI 답 아래의 복사 버튼을 누른다 (마크다운 그대로 복사된다)
    2. python -I tools/workflow/paste.py 과목/오픈소스SW입문/Work/맡김/01_2026-11-15_뼈대_1장-3장

나누는 기준
- `=== 파일: 1장/뼈대.md ===` 줄 (zip을 못 만든 AI의 채팅 답을 살릴 때 — 비상용) — 그 줄부터 다음 구분 줄까지가 한 파일
- 구분 줄이 없고 결과가 장마다 뼈대 하나면 `# N장 …` 줄로 나눈다
같은 이름이 있으면 덮지 않고 묻지도 않고 멈춘다(사람이 지우고 다시). 클립보드 대신 파일로 주려면 `--파일 <경로>`.
"""
import re
import subprocess
import sys
sys.stdout.reconfigure(errors="replace")  # Windows 콘솔(cp949)에 없는 글자(—, 이모지)로 죽지 않게
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MARK = re.compile(r"^\s*=+\s*파일\s*:\s*(\S+?)\s*=+\s*$")


def clipboard() -> str:
    # Windows: PowerShell Get-Clipboard (한글이 깨지지 않게 UTF-8로)
    out = subprocess.run(
        ["powershell", "-NoProfile", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw"],
        capture_output=True, check=True,
    ).stdout
    return out.decode("utf-8")


def split(text: str, chapters: list[str], outputs: list[str]) -> dict[str, str]:
    files: dict[str, list[str]] = {}
    cur: str | None = None
    for line in text.splitlines():
        m = MARK.match(line)
        if m:
            cur = m.group(1).strip("`")
            files[cur] = []
        elif cur:
            files[cur].append(line)
    if not files and outputs == ["뼈대.md"]:
        for line in text.splitlines():
            m = re.match(r"^#\s+(\d+장)\b", line)
            if m and m.group(1) in chapters:
                cur = f"{m.group(1)}/뼈대.md"
                files[cur] = []
            if cur:
                files[cur].append(line)
    return {k: "\n".join(v).strip() + "\n" for k, v in files.items()}


def main() -> None:
    argv = sys.argv[1:]
    src = None
    if "--파일" in argv:
        i = argv.index("--파일")
        src = Path(argv[i + 1])
        argv = argv[:i] + argv[i + 2:]
    folder = (ROOT / argv[0]).resolve() if not Path(argv[0]).is_absolute() else Path(argv[0])
    chapters = sorted(p.name for p in (folder / "보낸것").iterdir() if p.is_dir())
    log = (folder / "기록.md").read_text(encoding="utf-8")
    m = re.search(r"결과 파일: 장마다 (.+)", log)
    outputs = [o.strip() for o in m.group(1).split(",")] if m else []
    text = src.read_text(encoding="utf-8") if src else clipboard()
    files = split(text, chapters, outputs)
    if not files:
        raise SystemExit("나눌 곳을 못 찾았어요 — 답에 `=== 파일: 1장/뼈대.md ===` 줄이 있는지, 복사 버튼으로 복사했는지 봐 주세요")
    got = folder / "받은것"
    saved = []
    for name, body in files.items():
        ch, _, fname = name.partition("/")
        if ch not in chapters or (outputs and fname not in outputs):
            print(f"  건너뜀: {name} (이 맡김의 장·결과 파일이 아니에요)")
            continue
        dst = got / ch / fname
        if dst.exists():
            raise SystemExit(f"이미 있어요: {dst} — 지우고 다시 실행해 주세요")
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_text(body, encoding="utf-8")
        saved.append(f"{name} ({len(body.splitlines())}줄)")
    missing = [f"{c}/{o}" for c in chapters for o in outputs if not (got / c / o).exists()]
    print("저장: " + ", ".join(saved))
    if missing:
        print("아직 없음: " + ", ".join(missing) + " — AI에 \"계속\"이라고 하고 다시 복사해 실행하면 이어서 저장해요")


if __name__ == "__main__":
    main()
