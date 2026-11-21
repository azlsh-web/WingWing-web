"""실습 장 뼈대 만들기 (오픈소스SW입문 "실습" 장, 2026-11-20 L8).

과목/<과목>/Work/실습/틀_<MMDD요일>.md 의 {{T a-b}} 자리에
기록/실습_<MMDD요일>_터미널.txt 의 a~b번째 명령(프롬프트 줄 + 그 출력)을 코드 블록으로 넣고,
날짜 순서대로 이어 Work/실습/뼈대.md 를 만든다. 항목 설명은 사람이 틀에 쓰고, 터미널 글은 실제로 다시 한 기록 그대로 쓰기 위해서다.

    python -I tools/workflow/practice_build.py 오픈소스SW입문
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROMPT = re.compile(r"^[\w.-]+@[\w.-]+:\S*?\$ ")
# PC Git Bash(MSYS2) 프롬프트는 두 줄: "user@PC UCRT64 ~/경로 (브랜치)" 다음 줄 "$ 명령"
PROMPT_PC = re.compile(r"^[\w.-]+@[\w.-]+ (UCRT64|MINGW64|MINGW32|MSYS|CLANG64) ")
SLOT = re.compile(r"^\{\{T (\d+)-(\d+)\}\}\s*$")
SGR = re.compile(r"\x1b\[[0-9;]*m")
# 색(SGR)만 남기고 창 제목(OSC)·붙여넣기 모드 같은 나머지 제어 문자는 지운다
NOISE = re.compile(r"\x1b\][^\x07]*\x07|\x1b\[[0-9;?]*[A-Za-ln-z]|\x07")


def commands(log: str) -> list[list[str]]:
    """명령 하나 = 프롬프트 줄부터 다음 프롬프트 줄 전까지. 1번부터 센다.
    기록은 실제 터미널 색(ANSI)을 담고 있고, 사이트가 그 색 그대로 그린다(src/ui Terminal)."""
    out: list[list[str]] = []
    for raw in log.splitlines():
        line = NOISE.sub("", raw)
        plain = SGR.sub("", line)
        if PROMPT.match(plain):
            # ~/practice/lab1030 → ~/lab1030 : 수업 화면과 같은 경로로 보이게
            out.append([line.replace("~/practice", "~", 1)])
        elif PROMPT_PC.match(plain):
            # 프롬프트 앞 빈 줄(PS1 맨 앞 줄바꿈)은 앞 명령 끝에서 떼어 이 명령 앞에 둔다 — 화면처럼 명령 사이가 한 줄 띄어 보임
            if out and out[-1][-1] == "":
                out[-1].pop()
            out.append(["", line])
        elif out:
            out[-1].append(line)
    return out


def build(subject: str) -> None:
    work = ROOT / "과목" / subject / "Work" / "실습"
    parts = ["# 실습", ""]
    frames = sorted(work.glob("틀_*.md"), key=lambda p: p.stem[2:6])
    for frame in frames:
        day = frame.stem[2:]
        cmds = commands((work / "기록" / f"실습_{day}_터미널.txt").read_text(encoding="utf-8"))
        for line in frame.read_text(encoding="utf-8").splitlines():
            m = SLOT.match(line)
            if not m:
                parts.append(line)
                continue
            a, b = int(m.group(1)), int(m.group(2))
            if not (1 <= a <= b <= len(cmds)):
                sys.exit(f"{frame.name}: {{{{T {a}-{b}}}}} 범위가 기록(명령 {len(cmds)}개) 밖이에요")
            parts.append("```console")
            block = [ln for c in cmds[a - 1 : b] for ln in c]
            parts.extend(block[1:] if block and block[0] == "" else block)
            parts.append("```")
        parts.append("")
    (work / "뼈대.md").write_text("\n".join(parts).rstrip() + "\n", encoding="utf-8")
    print(f"{work / '뼈대.md'} - 날짜 {len(frames)}개")


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "오픈소스SW입문")
