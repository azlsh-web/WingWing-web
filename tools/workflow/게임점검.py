"""🎮 게임.md 점검 (지시서/게임.md 판 2) — 형식 · 빠짐 · 겹침 · 자료에 없는 숫자 · 대사 첫마디 반복 · 장끼리 두께.

    python 게임점검.py <결과 폴더> [<자료 폴더>]

<결과 폴더>/<장>/게임.md 를 <자료 폴더>/<장>/뼈대.md · 문제.md 와 견준다.
자료 폴더를 빼면 이 파일이 있는 폴더(받은 zip의 맨 위)를 쓴다. 저장소에서는 `과목/<과목>/Work`를 준다.
마지막 줄 "오류 0"이 돌려줘도 되는 상태다. 반영 도구(src/core/workflow/game.ts)도 같은 모양을 읽는다.
"""
import re
import sys
import unicodedata
from pathlib import Path

sys.stdout.reconfigure(errors="replace")  # Windows 콘솔에서 이모지로 죽지 않게

TALK = ["등장", "격파", "오답", "힌트", "적중"]
CHAPTER_FIELDS = ["보스", "그림", *TALK, "전리품", "안내원", "배경", "큰 질문", "큰 그림", "흐름", "사례"]
UNIT_FIELDS = ["소보스", "그림", *TALK, "전리품", "안내원", "잇기", "정리"]
ITEM_FIELDS = ["몹", "그림", *TALK, "왜"]
RARITY = ["보통", "희귀", "영웅", "전설"]
LIST_FIELDS = {"사례", "정리"}  # 다음 줄부터 "- " 줄이 붙는 칸
FIELD = re.compile(r"^(보스|소보스|몹|그림|등장|격파|오답|힌트|적중|전리품|안내원|배경|큰 질문|큰 그림|흐름|사례|다음 장|잇기|정리|왜):\s*(.*)$")
HEAD = re.compile(r"^(#{2,6})\s+(.+?)\s*$")


def norm(s: str) -> str:
    return re.sub(r"[\s*=`.,!?·'\"‘’“”()~-]+", "", s)


def grams(s: str) -> set[str]:
    t = norm(s)
    return {t[i:i + 2] for i in range(len(t) - 1)}


def similar(a: str, b: str) -> float:
    """글자 두 개씩 묶음의 겹침 (0~1). 말만 조금 바꾼 문장은 0.6을 넘는다"""
    A, B = grams(a), grams(b)
    return len(A & B) / max(1, len(A | B))


NUM = re.compile(r"\d[\d,]*(?:\.\d+)?")


def numbers(s: str) -> set[str]:
    return {n.replace(",", "") for n in NUM.findall(s.replace("{,}", ","))}


def opener(s: str) -> str:
    """대사 첫마디: 첫 띄어쓰기 · 느낌표 · 물음표까지"""
    m = re.match(r"^[^\s!?…]+[!?…]*", s.strip())
    return m[0] if m else ""


def has_emoji(word: str) -> bool:
    return any(unicodedata.category(ch) == "So" or 0x1F000 <= ord(ch) <= 0x1FAFF for ch in word)


def skeleton_units(text: str) -> list[tuple[str, list[str]]]:
    """뼈대.md → [(단원 제목, [항목 키…])]. 항목이 바로 붙은 제목만, (수업에서 뺌) 단원은 뺀다"""
    units: list[tuple[str, list[str]]] = []
    cur = None
    for line in text.splitlines():
        m = HEAD.match(line)
        if m:
            cur = m[2]
            continue
        if line.startswith("▸ ") and cur is not None:
            key = line.split()[1]
            if not units or units[-1][0] != cur:
                units.append((cur, []))
            units[-1][1].append(key)
    return [(t, ks) for t, ks in units if not re.search(r"\(수업에서 뺌\)\s*$", t)]


def existing_ox(text: str) -> dict[str, list[str]]:
    """문제.md의 OX 문장 {키: [문장]}"""
    out: dict[str, list[str]] = {}
    lines = text.splitlines()
    for i, line in enumerate(lines):
        m = re.match(r"^Q ox \| (\S+)", line)
        if m and i + 1 < len(lines):
            for k in m[1].split():
                out.setdefault(k, []).append(lines[i + 1].strip())
    return out


def parse(text: str) -> dict:
    """게임.md → {'title', 'head': {칸}, 'units': [{'title', 'fields', 'items': [{'key', 'fields', 'ox'}]}]}. 형식 오류는 'errors'에"""
    doc: dict = {"title": "", "head": {}, "units": [], "errors": []}
    target: dict = doc["head"]
    last: str | None = None
    ox: list | None = None
    for no, raw in enumerate(text.splitlines(), 1):
        line = raw.rstrip()
        if not line.strip():
            continue
        if line.startswith("# "):
            doc["title"] = line[2:].strip()
            continue
        m = HEAD.match(line)
        if m:
            unit = {"title": m[2], "fields": {}, "items": [], "line": no}
            doc["units"].append(unit)
            target, last, ox = unit["fields"], None, None
            continue
        if line.startswith("▸ "):
            if not doc["units"]:
                doc["errors"].append(f"{no}줄: 단원 제목 없이 항목이 나왔어요")
                continue
            item = {"key": line.split()[1] if len(line.split()) > 1 else "", "fields": {}, "ox": [], "line": no}
            doc["units"][-1]["items"].append(item)
            target, last, ox = item["fields"], None, item["ox"]
            continue
        m = FIELD.match(line)
        if m:
            name, value = m[1], m[2].strip()
            if name in target:
                doc["errors"].append(f"{no}줄: '{name}:'이 두 번 나왔어요")
            target[name] = [value] if name in LIST_FIELDS else value
            last = name
            continue
        m = re.match(r"^([OX])\)\s*(.+)$", line)
        if m and ox is not None:
            ox.append({"answer": m[1], "text": m[2].strip(), "why": "", "line": no})
            last = None
            continue
        m = re.match(r"^→\s*(.+)$", line)
        if m and ox:
            if ox[-1]["why"]:
                doc["errors"].append(f"{no}줄: 풀이(→)가 두 줄이에요")
            ox[-1]["why"] = m[1].strip()
            continue
        if line.startswith("- ") and last in LIST_FIELDS:
            target[last].append(line[2:].strip())
            continue
        doc["errors"].append(f"{no}줄: 모르는 줄 — {line[:40]}")
    return doc


def check_talk(where: str, f: dict, errs: list[str], seen_talk: dict[str, str]) -> None:
    for t in TALK:
        v = f.get(t, "")
        if len(v) > 45:
            errs.append(f"{where} {t}: 45자 넘음 ({len(v)}자)")
        if v:
            n = norm(v)
            if n in seen_talk:
                errs.append(f"{where} {t}: {seen_talk[n]}와 같은 대사")
            seen_talk[n] = f"{where} {t}"


def check_name(where: str, value: str, errs: list[str], names: dict[str, str], sub: bool) -> None:
    name, _, subtitle = value.partition("|")
    parts = name.split(maxsplit=1)
    if len(parts) < 2 or not has_emoji(parts[0]):
        errs.append(f"{where}: 이모지 하나 + 이름이 아니에요 — {value[:30]}")
        return
    if sub and not subtitle.strip():
        errs.append(f"{where}: '이름 | 부제' 모양이 아니에요")
    key = norm(parts[1])
    if len(parts[1]) > 14:
        errs.append(f"{where}: 이름이 길어요 ({len(parts[1])}자)")
    if key in names:
        errs.append(f"{where}: 이름 '{parts[1].strip()}'이 {names[key]}와 겹쳐요")
    names[key] = where


def check_loot(where: str, value: str, errs: list[str], allowed: list[str]) -> None:
    parts = [p.strip() for p in value.split("|")]
    if len(parts) != 3 or not has_emoji(parts[0].split()[0] if parts[0] else ""):
        errs.append(f"{where} 전리품: '이모지 이름 | 희귀도 | 한 문장' 모양이 아니에요")
    elif parts[1] not in allowed:
        errs.append(f"{where} 전리품: 희귀도는 {'·'.join(allowed)} 중 하나 (지금 '{parts[1]}')")


def check_picture(where: str, value: str, errs: list[str]) -> None:
    if not 20 <= len(value) <= 160:
        errs.append(f"{where} 그림: 20~160자로 (지금 {len(value)}자)")


def check_chapter(ch: str, doc: dict, skel: list[tuple[str, list[str]]], old_ox: dict[str, list[str]], source: str = "") -> tuple[list[str], dict]:
    """source = 뼈대 · 펫쌤 · 문제 글을 이은 것 — 숫자는 여기에 있는 것만 (X 문장의 일부러 틀린 값은 뺀다)"""
    errs = list(doc["errors"])
    names: dict[str, str] = {}
    seen_talk: dict[str, str] = {}
    seen_ox: dict[str, str] = {}
    old = {norm(s): k for k, ss in old_ox.items() for s in ss}

    h = doc["head"]
    if not doc["title"].startswith(ch.replace("장", "")):
        errs.append(f"맨 윗줄은 '# {ch} …' (지금 '{doc['title'][:20]}')")
    for f in CHAPTER_FIELDS + ["다음 장"]:
        if not h.get(f):
            errs.append(f"장 머리: '{f}:' 없음")
    if h.get("보스"):
        check_name("장 보스", h["보스"], errs, names, True)
    if h.get("전리품"):
        check_loot("장 보스", h["전리품"], errs, ["전설"])
    for f in ("그림", "안내원", "배경"):
        if h.get(f):
            check_picture(f"장 머리 {f}" if f != "그림" else "장 보스", h[f], errs)
    check_talk("장 보스", h, errs, seen_talk)
    steps = [s for s in h.get("흐름", "").split("→") if s.strip()]
    if h.get("흐름") and not 4 <= len(steps) <= 6:
        errs.append(f"장 머리 흐름: 4~6단계 (지금 {len(steps)})")
    case = h.get("사례") or []
    if case and (not case[0] or not 2 <= len(case) - 1 <= 5):
        errs.append(f"장 머리 사례: 제목 + '- ' 2~5줄 (지금 {len(case) - 1}줄)")

    want = [t for t, _ in skel]
    got = [u["title"] for u in doc["units"]]
    if got != want:
        missing = [t for t in want if t not in got]
        extra = [t for t in got if t not in want]
        if missing:
            errs.append(f"빠진 단원 {len(missing)}: " + " / ".join(missing[:5]))
        if extra:
            errs.append(f"뼈대에 없는 단원 {len(extra)}: " + " / ".join(extra[:5]))
        if not missing and not extra:
            errs.append("단원 순서가 뼈대와 달라요")

    stats = {"units": 0, "mobs": 0, "ox": 0, "why": [], "sum": []}
    keys_of = dict(skel)
    for u in doc["units"]:
        where = u["title"][:20]
        f = u["fields"]
        stats["units"] += 1
        for name in UNIT_FIELDS:
            if not f.get(name):
                errs.append(f"{where}: '{name}:' 없음")
        if f.get("소보스"):
            check_name(f"{where} 소보스", f["소보스"], errs, names, True)
        if f.get("전리품"):
            check_loot(where, f["전리품"], errs, ["희귀", "영웅"])
        if f.get("그림"):
            check_picture(f"{where} 소보스", f["그림"], errs)
        check_talk(f"{where} 소보스", f, errs, seen_talk)
        if f.get("안내원") and not f["안내원"].rstrip().endswith("?"):
            errs.append(f"{where} 안내원: 질문 한 문장(?로 끝)")
        summary = (f.get("정리") or [""])[1:]
        if f.get("정리") is not None:
            if f["정리"][0]:
                errs.append(f"{where} 정리: '정리:' 줄 뒤는 비우고 다음 줄부터 '- '")
            if not 5 <= len(summary) <= 8:
                errs.append(f"{where} 정리: '- ' 5~8줄 (지금 {len(summary)})")
            stats["sum"].append(len(summary))
        want_keys = keys_of.get(u["title"], [])
        got_keys = [i["key"] for i in u["items"]]
        if want_keys and got_keys != want_keys:
            miss = [k for k in want_keys if k not in got_keys]
            more = [k for k in got_keys if k not in want_keys]
            errs.append(f"{where}: 항목 키가 뼈대와 달라요 (빠짐 {' '.join(miss) or '-'} · 남는 것 {' '.join(more) or '-'}{' · 순서' if not miss and not more else ''})")
        for it in u["items"]:
            w = f"▸ {it['key']}"
            g = it["fields"]
            stats["mobs"] += 1
            for name in ITEM_FIELDS:
                if not g.get(name):
                    errs.append(f"{w}: '{name}:' 없음")
            if g.get("몹"):
                check_name(f"{w} 몹", g["몹"], errs, names, False)
            if g.get("그림"):
                check_picture(f"{w} 몹", g["그림"], errs)
            check_talk(f"{w} 몹", g, errs, seen_talk)
            why = g.get("왜", "")
            if why:
                stats["why"].append(len(why))
                sentences = len(re.findall(r"[.!?다요](?:\s|$)", why))
                if len(why) < 60 or sentences < 2:
                    errs.append(f"{w} 왜: 2~4문장, 60자 이상 (지금 {len(why)}자)")
            ox = it["ox"]
            stats["ox"] += len(ox)
            o = sum(1 for q in ox if q["answer"] == "O")
            if len(ox) < 4 or o < 2 or len(ox) - o < 2:
                errs.append(f"{w}: OX 4개 이상, O·X 둘 이상씩 (지금 O {o} · X {len(ox) - o})")
            for q in ox:
                if not q["why"]:
                    errs.append(f"{w} {q['line']}줄: '→ 풀이' 없음")
                n = norm(q["text"])
                if n in old:
                    errs.append(f"{w} {q['line']}줄: 문제.md({old[n]})에 이미 있는 OX")
                else:
                    near = max(((similar(q["text"], t), k) for k, ts in old_ox.items() for t in ts), default=(0.0, ""))
                    if near[0] >= 0.6:
                        errs.append(f"{w} {q['line']}줄: 문제.md({near[1]}) OX와 거의 같아요 — 다른 면을 묻기")
                if n in seen_ox:
                    errs.append(f"{w} {q['line']}줄: {seen_ox[n]}와 같은 OX")
                seen_ox[n] = w
    # 자료에 없는 숫자: O 문장 · 풀이 · 왜 · 정리 · 사례 (X 문장은 일부러 틀린 값을 쓸 수 있어 뺀다)
    if source:
        have = numbers(source)
        def scan(where: str, text: str) -> None:
            miss = sorted(numbers(text) - have)
            if miss:
                errs.append(f"{where}: 자료(뼈대 · 펫쌤 · 문제)에 없는 숫자 {', '.join(miss[:4])}")
        scan("장 머리 사례", " ".join(h.get("사례") or []))
        for u in doc["units"]:
            scan(f"{u['title'][:20]} 정리", " ".join(u["fields"].get("정리") or []))
            for it in u["items"]:
                scan(f"▸ {it['key']} 왜", it["fields"].get("왜", ""))
                for q in it["ox"]:
                    scan(f"▸ {it['key']} {q['line']}줄", (q["text"] if q["answer"] == "O" else "") + " " + q["why"])
    # 대사 첫마디 반복: 같은 칸(오답 등)의 3분의 1 넘게 같은 말로 시작하면 틀로 찍은 것
    speakers = [doc["head"]] + [u["fields"] for u in doc["units"]] + [it["fields"] for u in doc["units"] for it in u["items"]]
    for t in TALK:
        firsts = [opener(sp[t]) for sp in speakers if sp.get(t)]
        if len(firsts) >= 9:
            word, n = max(((w, firsts.count(w)) for w in set(firsts) if w), key=lambda x: x[1], default=("", 0))
            if n * 3 > len(firsts):
                errs.append(f"{t} 대사 {len(firsts)}개 중 {n}개가 '{word}'로 시작해요 — 첫마디를 개념마다 다르게")
    return errs, stats


def main() -> None:
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    result = Path(sys.argv[1])
    source = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent
    chapters = sorted((p.parent.name for p in result.glob("*/게임.md")), key=lambda c: int(re.match(r"\d+", c)[0]) if re.match(r"\d+", c) else 999)
    expected = sorted((p.parent.name for p in source.glob("*/뼈대.md")), key=lambda c: int(re.match(r"\d+", c)[0]) if re.match(r"\d+", c) else 999)
    total = 0
    rows = []
    for c in expected:
        if c not in chapters:
            print(f"{c}: 게임.md 없음")
            total += 1
    for c in chapters:
        sk = source / c / "뼈대.md"
        if not sk.exists():
            print(f"{c}: 자료 폴더에 뼈대.md가 없어요 — {sk}")
            total += 1
            continue
        qz = source / c / "문제.md"
        skel = skeleton_units(sk.read_text(encoding="utf-8"))
        doc = parse((result / c / "게임.md").read_text(encoding="utf-8"))
        text = "\n".join((source / c / f).read_text(encoding="utf-8") for f in ("뼈대.md", "펫쌤_딱쌤.md", "문제.md") if (source / c / f).exists())
        errs, st = check_chapter(c, doc, skel, existing_ox(qz.read_text(encoding="utf-8")) if qz.exists() else {}, text)
        items = sum(len(k) for _, k in skel)
        why = sum(st["why"]) / len(st["why"]) if st["why"] else 0
        rows.append((c, why))
        for e in errs[:40]:
            print(f"{c} · {e}")
        if len(errs) > 40:
            print(f"{c} · …그 밖에 {len(errs) - 40}개")
        total += len(errs)
        print(f"{c}: 단원 {st['units']}/{len(skel)} · 몹 {st['mobs']}/{items} · 새 OX {st['ox']} (몹당 {st['ox'] / max(st['mobs'], 1):.1f}) · 왜 평균 {why:.0f}자 · 정리 평균 {sum(st['sum']) / max(len(st['sum']), 1):.1f}줄 · 오류 {len(errs)}")
    # 뒤 장이 얇아지는 것을 잡는다: 왜 평균이 가장 두꺼운 장의 75% 밑이면 오류
    top = max((w for _, w in rows), default=0)
    for c, w in rows:
        if top and w < top * 0.75:
            print(f"{c}: 왜 평균 {w:.0f}자 — 가장 두꺼운 장({top:.0f}자)보다 많이 얇아요. 다시 쓰기")
            total += 1
    print(f"오류 {total}")
    sys.exit(1 if total else 0)


if __name__ == "__main__":
    main()
