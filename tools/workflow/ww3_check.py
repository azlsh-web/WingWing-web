# -*- coding: utf-8 -*-
"""WingWing III 결과 점검 — 출제 세션이 돌려주기 전에 오류 0 · 빠짐 0을 만든다.

python -I tools/workflow/ww3_check.py <맡김>/<장> <OX|3지|5지>
  읽는 것: <장>/결과/<유형>.md, 개념표.json, 그림목록.json, WingWing1.md, 새그림/ · 새그림.md
  오류(반드시 0): 형식 · 선지 수 · 정답 하나 · 해설 빈칸 · 없는 개념 키 · 없는 그림 키 · 빠진 개념/사실 줄 · HTML 태그
  경고(읽고 판단): WingWing I과 거의 같은 문제 · 같은 파일 안 중복 · 정답 쏠림 · 안내 문구 해설 · 그림 문제 비율

결과 파일 모양은 문제.md와 같다(src/core/workflow/format.ts parseQuizzes). OX는 Q 줄 다음에 `# 줄2`(덮는 사실 줄, 여러 개면 `# 줄2 줄3`).
"""
import difflib
import json
import re
import sys
from collections import Counter
from pathlib import Path

QHEAD = re.compile(r'^Q\s+(ox|mc3|mc5)\s*\|\s*(.+)$')
CHOICE = re.compile(r'^-\s+\[( |x)\]\s+(.+)$')
KEY = re.compile(r'^[\w.-]+$')
FIG = re.compile(r'!\[([^\]]*)\]\(fig:([\w.-]+)\)')
LINEMEMO = re.compile(r'^#\s*((?:줄\d+[\s,]*)+)\s*$')
FORMAT = {'OX': 'ox', '3지': 'mc3', '5지': 'mc5'}
COUNT = {'ox': 2, 'mc3': 3, 'mc5': 5}


def parse(text: str):
    """format.ts parseQuizzes와 같은 규칙 + OX의 '# 줄N' 메모를 읽는다."""
    quizzes, problems = [], []
    cur = None
    qbuf: list[str] = []
    ebuf = None

    def flush():
        nonlocal cur, qbuf, ebuf
        if cur is not None:
            if not cur['question']:
                cur['question'] = '\n'.join(qbuf).strip()
            if ebuf is not None:
                cur['explanation'] = '\n'.join(ebuf).strip()
        cur, qbuf, ebuf = None, [], None

    for i, raw in enumerate(text.replace('\r\n', '\n').split('\n'), 1):
        q = QHEAD.match(raw)
        c = CHOICE.match(raw)
        if raw.startswith('# ') or raw.startswith('#줄'):
            m = LINEMEMO.match(raw)
            if m and cur is not None:
                cur['lines'] += [int(n) for n in re.findall(r'\d+', m.group(1))]
            continue
        if q:
            flush()
            cur = {'format': q.group(1), 'keys': [k for k in re.split(r'[\s,]+', q.group(2)) if k], 'question': '',
                   'choices': [], 'line': i, 'lines': [], 'explanation': ''}
            quizzes.append(cur)
        elif cur is None:
            if raw.strip() and not raw.startswith('#'):
                problems.append((i, '첫 Q 앞에 글이 있어요'))
        elif c:
            if not cur['question']:
                cur['question'] = '\n'.join(qbuf).strip()
            parts = re.split(r'\s+\|\s+', c.group(2))
            last = parts[-1] if len(parts) >= 3 else ''
            review = last if KEY.match(last) else None
            rest = parts[:-1] if review else parts
            if len(rest) < 2:
                problems.append((i, '선지는 "- [ ] 선지 | 해설" 모양이어야 해요'))
            cur['choices'].append({'text': rest[0].strip(), 'explanation': ' | '.join(rest[1:]).strip(), 'review': review, 'answer': c.group(1) == 'x'})
        elif re.match(r'^해설:', raw):
            ebuf = [re.sub(r'^해설:\s*', '', raw)]
        elif ebuf is not None:
            ebuf.append(raw)
        elif cur['choices']:
            if raw.strip():
                problems.append((i, '선지 뒤의 글은 "해설:"로 시작해야 해요'))
        else:
            qbuf.append(raw)
    flush()
    return quizzes, problems


def norm(s: str) -> str:
    return re.sub(r'[^\w]', '', FIG.sub('', s)).lower()


def main():
    d = Path(sys.argv[1])
    kind = sys.argv[2]
    fmt = FORMAT[kind]
    path = d / '결과' / f'{kind}.md'
    concepts = json.loads((d / '개념표.json').read_text(encoding='utf-8'))
    figs = {f['key'] for f in json.loads((d / '그림목록.json').read_text(encoding='utf-8'))}
    new_dir = d / '새그림'
    new_figs = {p.stem for p in new_dir.glob('*') if p.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp')} if new_dir.exists() else set()
    keys = {c['key']: c for c in concepts}
    errors: list[str] = []
    warns: list[str] = []
    if not path.exists():
        print(f'결과 파일이 없어요: {path}')
        sys.exit(1)
    quizzes, problems = parse(path.read_text(encoding='utf-8'))
    for line, msg in problems:
        errors.append(f'{line}줄: {msg}')

    covered_keys: set[str] = set()
    covered_lines: set[tuple[str, int]] = set()
    answers = Counter()
    with_fig = 0
    for q in quizzes:
        at = f"{q['line']}줄({' '.join(q['keys'])})"
        if q['format'] != fmt:
            errors.append(f'{at}: 이 파일은 {fmt}만 — {q["format"]}가 섞였어요')
        bad = [k for k in q['keys'] if k not in keys]
        if bad:
            errors.append(f'{at}: 개념표에 없는 키 {bad}')
        if not q['question']:
            errors.append(f'{at}: 질문이 비었어요')
        if len(q['choices']) != COUNT[q['format']]:
            errors.append(f'{at}: 선지가 {COUNT[q["format"]]}개여야 해요 (지금 {len(q["choices"])}개)')
        right = [i for i, c in enumerate(q['choices']) if c['answer']]
        if len(right) != 1:
            errors.append(f'{at}: 정답 [x]가 정확히 하나여야 해요')
        else:
            answers[right[0]] += 1
        if q['format'] == 'ox' and [c['text'] for c in q['choices']] != ['O', 'X']:
            errors.append(f'{at}: OX 선지는 "O" 다음 "X" 두 줄이어야 해요')
        for i, c in enumerate(q['choices'], 1):
            if re.search(r'\*\*|\$|==|!\[', c['text']):
                errors.append(f'{at}: {i}번 선지 글에 마크다운(** $ == 그림)이 있어요 — 선지는 그냥 글자로 그려져요(CO₂처럼 유니코드로)')
            if not c['explanation']:
                errors.append(f'{at}: {i}번 선지 해설이 비었어요')
            if c['review'] and c['review'] not in keys:
                errors.append(f'{at}: {i}번 선지 끝 키 {c["review"]}가 개념표에 없어요')
            if re.search(r'개념 ?박스|다시 확인해 보세요|개념표', c['explanation']):
                warns.append(f'{at}: {i}번 선지 해설이 안내 문구예요("개념 박스…확인") — 왜 맞고 틀린지 내용으로')
        if q['format'] == 'mc5' and not q['explanation']:
            errors.append(f'{at}: 5지에는 전체 해설(해설:)이 있어야 해요')
        everything = q['question'] + '\n' + '\n'.join(c['text'] + c['explanation'] for c in q['choices']) + q['explanation']
        if re.search(r'<\/?[A-Za-z][^>]*>|<보기>', everything):
            errors.append(f'{at}: HTML 태그나 <보기>가 있어요 — 〈보기〉처럼 꺾쇠 글자로')
        used = FIG.findall(everything)
        for _, k in used:
            if k not in figs and k not in new_figs:
                errors.append(f'{at}: 그림 키 {k}가 그림목록·새그림에 없어요')
        if used:
            with_fig += 1
        if q['format'] == 'ox':
            if not q['lines']:
                errors.append(f'{at}: OX는 Q 줄 다음에 "# 줄N"(덮는 사실 줄)이 있어야 해요')
            main_key = q['keys'][0] if q['keys'] else ''
            for n in q['lines']:
                if main_key in keys and not 1 <= n <= len(keys[main_key]['facts']):
                    errors.append(f'{at}: {main_key}에는 줄{n}이 없어요 (줄1~{len(keys[main_key]["facts"])})')
                covered_lines.add((main_key, n))
        if q['keys']:
            covered_keys.add(q['keys'][0])

    # 빠짐: OX = 사실 줄마다, 3지 · 5지 = 개념(주 개념 = Q 줄 첫 키)마다
    if fmt == 'ox':
        missing = [f"{c['key']} 줄{n}" for c in concepts for n in range(1, len(c['facts']) + 1) if (c['key'], n) not in covered_lines]
        need = sum(len(c['facts']) for c in concepts)
    else:
        missing = [c['key'] for c in concepts if c['key'] not in covered_keys]
        need = len(concepts)
    for m in missing:
        errors.append(f'빠짐: {m}')

    # WingWing I과 거의 같은 문제 · 파일 안 중복
    old, _ = parse((d / 'WingWing1.md').read_text(encoding='utf-8'))
    old_q = [(norm(o['question']), o) for o in old if o['format'] == fmt]
    seen: dict[str, int] = {}
    for q in quizzes:
        nq = norm(q['question'])
        for no, o in old_q:
            if nq and no and difflib.SequenceMatcher(None, nq, no).ratio() >= 0.85:
                warns.append(f"{q['line']}줄: WingWing I 문제({o['line']}줄)와 거의 같아요 — 다른 각도로")
                break
        if nq in seen:
            warns.append(f"{q['line']}줄: 같은 파일 {seen[nq]}줄과 질문이 같아요")
        seen.setdefault(nq, q['line'])

    total = sum(answers.values())
    if total:
        if fmt == 'ox':
            o = answers[0] / total
            if not 0.35 <= o <= 0.65:
                warns.append(f'정답 O 비율 {o:.0%} — 35~65%로 고르게')
        else:
            top = max(answers.values()) / total
            if top > 0.4:
                warns.append(f'정답 위치가 쏠렸어요 {dict(sorted(answers.items()))} — 고르게')
    print(f'{d.name} {kind}: 문제 {len(quizzes)} · 덮을 것 {need} · 빠짐 {len(missing)} · 오류 {len(errors)} · 경고 {len(warns)} · 그림 문제 {with_fig} · 정답 위치 {dict(sorted(answers.items()))}')
    for e in errors[:80]:
        print('오류', e)
    if len(errors) > 80:
        print(f'… 오류 {len(errors) - 80}개 더')
    for w in warns[:60]:
        print('경고', w)
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
