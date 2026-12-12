"""교수님 강의노트 hwp → 강의노트 md (7~13장 노트 md와 같은 모양) — docs/WORKFLOW.md 1차 가공.

    py -I tools/workflow/노트hwp.py <노트.hwp> <나갈 md>

PDF로 받은 노트는 글꼴 때문에 한글이 깨져 나와서(2026-12-12 생명과학 15·17·18장) hwp 본문을 직접 읽는다.
글은 바꾸지 않고 모양만 맞춘다:
  "15장 …"      → "# #15 …"       (노트 맨 첫 제목 = 장 제목, 검사기가 건너뜀)
  "15.1 …"      → "# 15.1 …"
  "15.1.1 …"    → "## 15.1.1 …"
  들여쓰지 않은 "…다." 문장 · "<묶음>" → "> 문장" (소주제 — 개념 박스에 글자 그대로 들어가야 한다)
  그 밖의 줄    → "- 줄", 들여쓴 줄은 한 칸 아래 "    - 줄"
olefile이 필요하다(py 런처의 파이썬에 있음).
"""
import re
import struct
import sys
import zlib

import olefile

sys.stdout.reconfigure(errors="replace")

# 문단 안 조절 문자: 이 번호들은 뒤에 14바이트가 더 붙은 확장 문자다(HWP 5.0 문서 형식)
EXT = {1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23}
PARA_TEXT = 67


def hwp_lines(path: str) -> list[str]:
    ole = olefile.OleFileIO(path)
    compressed = ole.openstream("FileHeader").read()[36] & 1
    sections = sorted((e for e in ole.listdir() if e[0] == "BodyText"), key=lambda e: int(e[1][7:]))
    out: list[str] = []
    for s in sections:
        data = ole.openstream(s).read()
        if compressed:
            data = zlib.decompress(data, -15)
        i = 0
        while i < len(data):
            head = struct.unpack_from("<I", data, i)[0]
            i += 4
            tag, size = head & 0x3FF, (head >> 20) & 0xFFF
            if size == 0xFFF:
                size = struct.unpack_from("<I", data, i)[0]
                i += 4
            if tag == PARA_TEXT:
                body, j, chars = data[i:i + size], 0, []
                while j + 1 < len(body):
                    c = struct.unpack_from("<H", body, j)[0]
                    if c < 32:
                        if c == 9:
                            chars.append("\t")
                        elif c in (10, 13):
                            chars.append("\n")
                        j += 16 if c in EXT else 2
                        continue
                    chars.append(chr(c))
                    j += 2
                out.extend("".join(chars).split("\n"))
            i += size
    return out


def indent(raw: str) -> int:
    lead = re.match(r"[ \t　]*", raw).group(0)
    return lead.count("\t") * 4 + len(lead.replace("\t", ""))


def to_md(lines: list[str]) -> str:
    md: list[str] = []
    first = True
    for raw in lines:
        raw = raw.replace("ﾠ", "").rstrip()
        text = raw.strip()
        if not text:
            continue
        if first:
            m = re.match(r"(\d+)장\s*(.*)", text)
            md.append(f"# #{m.group(1)} {m.group(2)}" if m else f"# {text}")
            first = False
            continue
        if re.match(r"\d+\.\d+\.\d+\s", text):
            md += ["", f"## {text}", ""]
        elif re.match(r"\d+\.\d+\s", text):
            md += ["", f"# {text}", ""]
        elif indent(raw) == 0 and (re.search(r"다\.?$", text) or re.fullmatch(r"<.+>", text)) and not text.startswith("-"):
            md += ["", f"> {text.strip('<>')}", "> "]
        else:
            body = re.sub(r"^-\s*", "", text)
            # 소주제·제목 바로 아래는 들여써도 첫 단 (기댈 윗줄이 없다)
            top = indent(raw) == 0 or not md or not md[-1].lstrip().startswith("-")
            md.append(("- " if top else "    - ") + body)
    return "\n".join(md).strip() + "\n"


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, dst = sys.argv[1], sys.argv[2]
    md = to_md(hwp_lines(src))
    open(dst, "w", encoding="utf-8").write(md)
    print(f"{dst}: 제목 {len(re.findall(r'^#', md, re.M))} · 소주제 {len(re.findall(r'^> .', md, re.M))} · 줄 {md.count(chr(10))}")


if __name__ == "__main__":
    main()
