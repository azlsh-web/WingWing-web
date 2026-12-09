# -*- coding: utf-8 -*-
"""
결과 점검 — 사이트가 받을 때 하는 검사와 같은 것을, 결과를 돌려주기 전에 AI가 직접 돌린다.
(WingWing 🪄, 2026-12-08 "AI 왕복 줄이기": 형식이 틀려 같은 일을 다시 맡기는 왕복을 줄이려고)

    python 점검.py <결과 폴더>

같은 폴더의 점검.json(이번 일의 설정)을 읽는다. 오류가 있으면 한 줄씩 보이고 끝 코드 1, 없으면 "오류 0".
오류 0이 될 때까지 결과를 고친 다음 zip으로 묶는다. 사이트 검사(src/core/workflow/check.ts)와 규칙이 같다.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SAMS = ['딱쌤', '다정쌤', '야야쌤']
PART_FILES = {'개념': ['개념.md'], '설명': ['설명_딱쌤.md', '설명_다정쌤.md', '설명_야야쌤.md'], '문제': ['문제.md']}
errors = []


def err(where, msg):
    errors.append(f'{where}: {msg}')


def read(path):
    try:
        with open(path, encoding='utf-8-sig') as f:
            return f.read().replace('\r\n', '\n').replace('\r', '\n')
    except FileNotFoundError:
        return None


def load_json(path, where):
    text = read(path)
    if text is None:
        return None
    try:
        return json.loads(text)
    except ValueError as e:
        err(where, f'JSON을 읽을 수 없어요 ({e})')
        return None


# ───────── 만들기 ─────────

HEADING = re.compile(r'^(#{1,6})\s+(.+?)\s*(?:\{([^}]*)\})?\s*$')
ITEM = re.compile(r'^▸\s+(\S+)\s*(?:\{([^}]*)\})?\s*$')
SUPP = re.compile(r'^▸\s+(\S+)\s+(브릿지|설명|강조)(?:\s+(\d{4}-\d{2}-\d{2}))?\s*$')
QHEAD = re.compile(r'^Q\s+(ox|mc3|mc5)\s*\|\s*(.+)$')
CHOICE = re.compile(r'^-\s+\[( |x)\]\s+(.+)$')
FIG = re.compile(r'\]\(fig:([^)\s]+)\)')
FLAG = re.compile(r'^(?:[-+*]\s+)?\*\*\[(시험 제외|수업 외 보충|선택 학습)([^\]]*)\]\*\*')
CHOICES = {'ox': 2, 'mc3': 3, 'mc5': 5}


def check_sources(where, text, ranges):
    for raw in [s.strip() for s in (text or '').split(',') if s.strip()]:
        m = re.match(r'^(\S+)\s+(\d+)(?:\s*[-–]\s*(\d+))?$', raw)
        if not m:
            err(where, f'출처를 못 읽었어요: "{raw}" — 쪽마다 자료 이름을 붙여요 (예: {{교재 279, 교재 281}})')
            continue
        name, a = m.group(1), int(m.group(2))
        b = int(m.group(3)) if m.group(3) else a
        if name not in ranges:
            err(where, f'모르는 자료 "{name}" (쓸 수 있는 것: {", ".join(ranges)})')
        elif a < ranges[name][0] or b > ranges[name][1] or b < a:
            err(where, f'{name} {raw.split(None, 1)[1]}쪽은 범위({ranges[name][0]}-{ranges[name][1]}) 밖이에요')


def parse_concepts(text, where, ranges, figs):
    """개념 박스 → (항목 키 목록, 단원(항목이 달린 제목) → 키들, 시험 제외 항목)"""
    units, keys, excluded = {}, [], set()
    stack, item_key, buf, in_code, chapters = [], None, [], False, 0
    item_unit = {}

    def flush():
        nonlocal buf
        if item_key is not None:
            body = '\n'.join(buf).strip()
            if not body:
                err(where, f'항목 {item_key}의 본문이 비었어요')
            code = False
            for line in body.split('\n'):
                if re.match(r'^\s*(```|~~~)', line):
                    code = not code
                    continue
                m = FLAG.match(line.strip()) if not code else None
                if m and m.group(1) == '시험 제외' and any(p.strip() == '항목 전체' for p in m.group(2).split('·')):
                    excluded.add(item_key)
            for f in FIG.findall(body):
                if f not in figs:
                    err(where, f'없는 그림 fig:{f} (그림목록.md나 그림.json에 있는 키만)')
        buf = []

    for i, raw in enumerate(text.split('\n'), 1):
        if re.match(r'^\s*(```|~~~)', raw):
            in_code = not in_code
            buf.append(raw)
            continue
        if in_code:
            buf.append(raw)
            continue
        h, it = HEADING.match(raw), ITEM.match(raw)
        if h:
            flush()
            item_key = None
            level = len(h.group(1))
            check_sources(f'{where}:{i}', h.group(3), ranges)
            while stack and stack[-1]['level'] >= level:
                stack.pop()
            node = {'level': level, 'label': h.group(2), 'line': i, 'items': [], 'children': 0,
                    'dropped': re.search(r'\(수업에서 뺌\)\s*$', h.group(2)) is not None or any(s['dropped'] for s in stack)}
            if level == 1:
                chapters += 1
            elif not stack:
                err(f'{where}:{i}', f'"{node["label"]}" 위에 장(#)이 없어요')
            elif stack[-1]['level'] != level - 1:
                err(f'{where}:{i}', f'"{node["label"]}"의 단계가 건너뛰었어요')
            else:
                stack[-1]['children'] += 1
                if stack[-1]['items']:
                    err(f'{where}:{stack[-1]["line"]}', f'"{stack[-1]["label"]}"에 항목과 하위 제목이 함께 있어요 — 항목은 맨 아래 제목에만')
            stack.append(node)
        elif it:
            flush()
            key = it.group(1)
            item_key = key
            check_sources(f'{where}:{i}', it.group(2), ranges)
            if key in keys:
                err(f'{where}:{i}', f'항목 키 {key}가 겹쳐요')
            keys.append(key)
            if not stack:
                err(f'{where}:{i}', f'항목 {key} 위에 제목이 없어요')
                continue
            unit = stack[-1]
            if unit['children']:
                err(f'{where}:{unit["line"]}', f'"{unit["label"]}"에 항목과 하위 제목이 함께 있어요')
            unit['items'].append(key)
            units[unit['line']] = unit
            item_unit[key] = unit['line']
            if unit['dropped']:
                excluded.add(key)
        else:
            buf.append(raw)
    flush()
    if chapters == 0:
        err(where, '장(#)이 없어요')
    return keys, units, item_unit, excluded


def sentences(md):
    out = []
    for s in re.split(r'(?<=[.?!])\s+', md):
        s = re.sub(r'[\s.?!,]', '', s)
        if len(s) >= 18:
            out.append(s[:14])
    return out


def check_explain(ch, texts, keys, units, item_unit, figs):
    by_sam = {}
    for sam in SAMS:
        where = f'{ch}/설명_{sam}.md'
        text = texts.get(sam)
        if text is None:
            continue
        bridged, explained, cur, buf, rows = {}, set(), None, [], {}

        def flush():
            if cur is not None:
                body = '\n'.join(buf).strip()
                if not body:
                    err(f'{where}:{cur[2]}', '본문이 비었어요')
                for f in FIG.findall(body):
                    if f not in figs:
                        err(f'{where}:{cur[2]}', f'없는 그림 fig:{f}')
                rows[f'{cur[1]}:{cur[0]}'] = sentences(body)

        for i, raw in enumerate(text.split('\n'), 1):
            m = SUPP.match(raw)
            if m:
                flush()
                buf = []
                anchor, style = m.group(1), m.group(2)
                cur = (anchor, style, i)
                if anchor not in keys:
                    err(f'{where}:{i}', f'없는 항목 {anchor}에 붙였어요')
                if style == '강조':
                    err(f'{where}:{i}', '설명 파일에는 브릿지·설명만 (강조는 쓰지 않아요)')
                elif style == '브릿지' and anchor in item_unit:
                    u = item_unit[anchor]
                    if u in bridged:
                        err(f'{where}:{i}', f'"{units[u]["label"]}"에 브릿지가 둘이에요 ({bridged[u]}째 줄)')
                    else:
                        bridged[u] = i
                elif style == '설명':
                    explained.add(anchor)
            elif raw.startswith('▸'):
                err(f'{where}:{i}', '"▸ 키 브릿지" 또는 "▸ 키 설명" 모양이 아니에요')
            elif cur is not None:
                buf.append(raw)
            elif raw.strip() and not raw.startswith('#'):
                err(f'{where}:{i}', '첫 ▸ 앞에 글이 있어요')
        flush()
        for u, unit in units.items():
            if u not in bridged:
                err(where, f'"{unit["label"]}"에 브릿지가 없어요')
        for k in keys:
            if k not in explained:
                err(where, f'항목 {k}에 설명이 없어요')
        by_sam[sam] = rows
    for i, a in enumerate(SAMS):
        for b in SAMS[i + 1:]:
            if a not in by_sam or b not in by_sam:
                continue
            total = same = 0
            for k, lst in by_sam[a].items():
                other = set(by_sam[b].get(k, []))
                total += len(lst)
                same += sum(1 for x in lst if x in other)
            if total and same / total > 0.4:
                err(f'{ch}/설명_{b}.md', f'설명_{a}.md와 같은 문장이 {round(same * 100 / total)}%예요 — 쌤마다 따로 처음부터 써요')


def check_quiz(ch, text, keys, excluded, figs):
    where = f'{ch}/문제.md'
    quizzes, cur, qbuf, in_expl = [], None, [], False
    for i, raw in enumerate(text.split('\n'), 1):
        if raw.startswith('# '):
            continue
        q, c = QHEAD.match(raw), CHOICE.match(raw)
        if q:
            if cur is not None and not cur['q']:
                cur['q'] = '\n'.join(qbuf).strip()
            cur = {'fmt': q.group(1), 'keys': [k for k in re.split(r'[\s,]+', q.group(2)) if k], 'q': '', 'choices': [], 'line': i}
            quizzes.append(cur)
            qbuf, in_expl = [], False
        elif cur is None:
            if raw.strip() and not raw.startswith('#'):
                err(f'{where}:{i}', '첫 Q 앞에 글이 있어요')
        elif c:
            if not cur['q']:
                cur['q'] = '\n'.join(qbuf).strip()
            parts = re.split(r'\s+\|\s+', c.group(2))
            if len(parts) < 2:
                err(f'{where}:{i}', '선지는 "- [ ] 선지 | 해설" 모양이어야 해요')
            cur['choices'].append({'text': parts[0].strip(), 'expl': ' | '.join(parts[1:]).strip(), 'answer': c.group(1) == 'x'})
        elif raw.startswith('해설:'):
            in_expl = True
        elif in_expl:
            pass
        elif cur['choices']:
            if raw.strip():
                err(f'{where}:{i}', '선지 뒤의 글은 "해설:"로 시작해야 해요')
        else:
            qbuf.append(raw)
    if cur is not None and not cur['q']:
        cur['q'] = '\n'.join(qbuf).strip()
    covered = {'ox': set(), 'mc3': set(), 'mc5': set()}
    for q in quizzes:
        at = f'{where}:{q["line"]}'
        if any(k in excluded for k in q['keys']) or '[시험 제외' in q['q']:
            err(at, '시험 제외 범위를 묻는 문제는 빼 주세요')
            continue
        if not q['keys']:
            err(at, '묻는 항목 키가 없어요')
        for k in q['keys']:
            if k in keys:
                covered[q['fmt']].add(k)
            else:
                err(at, f'없는 항목 {k}')
        if not q['q']:
            err(at, '지문이 비었어요')
        if len(q['choices']) != CHOICES[q['fmt']]:
            err(at, f'{q["fmt"]}는 선지가 {CHOICES[q["fmt"]]}개여야 해요 (지금 {len(q["choices"])}개)')
        if sum(1 for c in q['choices'] if c['answer']) != 1:
            err(at, '정답 [x]가 정확히 하나여야 해요')
        if q['fmt'] == 'ox' and [c['text'] for c in q['choices']] != ['O', 'X']:
            err(at, 'ox 선지는 O, X 순서여야 해요')
        for n, c in enumerate(q['choices'], 1):
            if not c['expl']:
                err(at, f'{n}번 선지의 해설이 비었어요')
        for f in FIG.findall(q['q']):
            if f not in figs:
                err(at, f'없는 그림 fig:{f}')
    if quizzes:
        for k in keys:
            if k in excluded:
                continue
            missing = [f for f in ('ox', 'mc3', 'mc5') if k not in covered[f]]
            if missing:
                err(where, f'항목 {k}에 {"·".join(missing)} 문제가 없어요')


def check_figures_json(ch, path, pages):
    where = f'{ch}/그림.json'
    data = load_json(path, where)
    if data is None:
        return set()
    if not isinstance(data, list):
        err(where, '목록([ … ])이어야 해요')
        return set()
    names = set()
    for n, row in enumerate(data, 1):
        at = f'{where} {n}째'
        if not isinstance(row, dict):
            err(at, '{"이름", "쪽", "자리", "내용"} 모양이어야 해요')
            continue
        name = str(row.get('이름', '')).strip()
        if not re.match(r'^c[\w-]+$', name):
            err(at, f'이름 "{name}"은 c<장>-03 · c<장>-p12a 모양이어야 해요')
        if name in names:
            err(at, f'이름 {name}이 겹쳐요')
        names.add(name)
        if row.get('쪽') not in pages:
            err(at, f'쪽 {row.get("쪽")}은 이 장의 쪽 PDF 쪽({pages[0]}~{pages[-1]})이 아니에요' if pages else '이 장에는 쪽 PDF가 없어요')
        box = row.get('자리')
        if box is not None and not (isinstance(box, list) and len(box) == 4 and all(isinstance(x, (int, float)) and 0 <= x <= 1000 for x in box) and box[0] < box[2] and box[1] < box[3]):
            err(at, '자리는 0~1000 숫자 넷 [왼, 위, 오른, 아래], 왼 < 오른 · 위 < 아래')
        if not str(row.get('내용', '')).strip():
            err(at, '내용(그림에 보이는 것)이 비었어요')
    return names


def check_fixes(ch, path, ids):
    """교정.json: 교정목록.md의 번호 → 고친 글. 목록에 없는 번호·글이 아닌 값은 오류 (2026-12-08 글자 인식)"""
    where = f'{ch}/교정.json'
    if read(path) is None:
        err(where, f'파일이 없어요 — 교정목록.md의 {len(ids)}곳을 쪽 PDF를 보고 고쳐 {{"번호": "고친 글"}}로 (맞는 곳은 빼고, 고칠 곳이 없으면 {{}})')
        return
    data = load_json(path, where)
    if data is None:
        return
    if not isinstance(data, dict):
        err(where, '{"번호": "고친 글", …} 모양이어야 해요')
        return
    known = set(ids)
    for k, v in data.items():
        if k not in known:
            err(where, f'{k}는 교정목록.md에 없는 번호예요')
        elif not isinstance(v, str):
            err(where, f'{k}의 값은 글("…")이어야 해요 — 지울 줄은 "" ')
        elif len(v) > 300:
            err(where, f'{k}: 고친 글이 너무 길어요 — 그 낱말·줄만 고쳐요')


SVG_BAD = re.compile(r'<\s*(script|foreignObject|image|iframe|a)\b|\bon\w+\s*=|href\s*=|url\(\s*["\']?(?:https?:|data:|//)', re.I)


def check_drawings(ch, base):
    """AI가 새로 그린 도식: <장>/도식/<이름>.svg + <장>/도식.json [{"이름","내용"}]. 사이트가 PNG로 바꿔 fig:<이름>으로 쓴다"""
    where = f'{ch}/도식.json'
    path = os.path.join(base, '도식.json')
    folder = os.path.join(base, '도식')
    svgs = {f[:-4] for f in os.listdir(folder) if f.endswith('.svg')} if os.path.isdir(folder) else set()
    if read(path) is None:
        if svgs:
            err(where, f'도식/ 안에 SVG가 {len(svgs)}개 있는데 도식.json이 없어요')
        return set()
    data = load_json(path, where)
    if not isinstance(data, list):
        if data is not None:
            err(where, '목록([ … ])이어야 해요')
        return set()
    names = set()
    for n, row in enumerate(data, 1):
        at = f'{where} {n}째'
        name = str(row.get('이름', '')).strip() if isinstance(row, dict) else ''
        if not re.match(r'^d\d+-[\w-]+$', name):
            err(at, f'이름 "{name}"은 d<장 번호>-<영문·숫자> 모양이어야 해요 (예: d9-coelom)')
            continue
        if name in names:
            err(at, f'이름 {name}이 겹쳐요')
        names.add(name)
        if not str(row.get('내용', '')).strip():
            err(at, '내용(그림에 그린 것)이 비었어요')
        svg = read(os.path.join(folder, f'{name}.svg'))
        if svg is None:
            err(at, f'도식/{name}.svg 파일이 없어요')
            continue
        if not re.search(r'<svg\b[^>]*viewBox=', svg):
            err(f'{ch}/도식/{name}.svg', '<svg viewBox="…">로 시작해야 해요')
        if SVG_BAD.search(svg):
            err(f'{ch}/도식/{name}.svg', 'script·image·링크·외부 주소·on… 속성은 쓰지 않아요 (도형과 글자만)')
    for extra in sorted(svgs - names):
        err(f'{ch}/도식/{extra}.svg', '도식.json에 없는 파일이에요')
    return names


def check_make(root, cfg):
    for ch, c in cfg['장'].items():
        base = os.path.join(root, ch)
        parts = c['종류']
        for part in parts:
            for f in PART_FILES[part]:
                if read(os.path.join(base, f)) is None:
                    err(f'{ch}/{f}', '파일이 없어요 (이 이름·이 폴더 그대로)')
        for f in os.listdir(base) if os.path.isdir(base) else []:
            if f.endswith('.md') and f not in sum((PART_FILES[p] for p in parts), []) and f not in ('README.md', '기준_뺀것.md'):  # 기준_뺀것.md = 기준점검.py가 읽는 뺀 이유
                err(f'{ch}/{f}', '돌려줄 파일이 아니에요 (요청한 종류만)')
        concept = read(os.path.join(base, '개념.md'))
        if concept is None:
            concept = read(os.path.join(HERE, ch, '현재', '개념.md'))
        if concept is None:
            continue
        figs = set(c.get('그림', []))
        figs |= check_drawings(ch, base)
        fig_json = os.path.join(base, '그림.json')
        if c.get('쪽pdf'):
            if read(fig_json) is None and '개념' in parts:
                err(f'{ch}/그림.json', '파일이 없어요 — 쪽 PDF에서 고른 그림이 없으면 [] 로')
            figs |= check_figures_json(ch, fig_json, c['쪽pdf'])
        if c.get('교정'):
            check_fixes(ch, os.path.join(base, '교정.json'), c['교정'])
        ranges = {k: v for k, v in c['자료'].items()}
        keys, units, item_unit, excluded = parse_concepts(concept, f'{ch}/개념.md', ranges, figs)
        sams = {s: read(os.path.join(base, f'설명_{s}.md')) for s in SAMS}
        if '설명' in parts or any(v is not None for v in sams.values()):
            check_explain(ch, {k: v for k, v in sams.items() if v is not None}, keys, units, item_unit, figs)
        quiz = read(os.path.join(base, '문제.md'))
        if quiz is not None:
            check_quiz(ch, quiz, keys, excluded, figs)


# ───────── 가공 ─────────

def check_read(root, cfg):
    rows = load_json(os.path.join(root, '쪽.json'), '쪽.json')
    figs = load_json(os.path.join(root, '그림.json'), '그림.json') if os.path.exists(os.path.join(root, '그림.json')) else []
    if rows is None:
        err('쪽.json', '파일이 없어요')
        rows = []
    if not isinstance(rows, list) or not isinstance(figs, list):
        err('쪽.json · 그림.json', '목록([ … ])이어야 해요')
        return
    have = {(str(r.get('파일')), int(r.get('쪽') or 1) if str(r.get('쪽', '1')).isdigit() else -1) for r in rows if isinstance(r, dict)}
    by_name = {}
    for n, f in enumerate(figs, 1):
        if not isinstance(f, dict):
            err(f'그림.json {n}째', '{"이름", "파일", "쪽", "자리", "내용"} 모양이어야 해요')
            continue
        name = str(f.get('이름', ''))
        if name in by_name:
            err(f'그림.json {n}째', f'이름 {name}이 겹쳐요')
        by_name[name] = f
        box = f.get('자리')
        if not (isinstance(box, list) and len(box) == 4 and all(isinstance(x, (int, float)) and 0 <= x <= 1000 for x in box) and box[0] < box[2] and box[1] < box[3]):
            err(f'그림.json {name}', '자리는 0~1000 숫자 넷 [왼, 위, 오른, 아래], 왼 < 오른 · 위 < 아래')
        if not str(f.get('내용', '')).strip():
            err(f'그림.json {name}', '내용이 비었어요')
    for page in cfg['쪽']:
        md = os.path.join(root, *page['글'].split('/'))
        text = read(md)
        if text is None:
            err(page['글'], '글이 없어요 — 쪽 그림을 못 보면 함께 올라온 쪽 PDF를 보고 옮겨요 (빼고 돌려주지 않아요)')
            continue
        if (page['파일'], page['쪽']) not in have:
            err(page['글'], f'쪽.json에 {{"파일": "{page["파일"]}", "쪽": {page["쪽"]}, …}} 줄이 없어요')
        for name in FIG.findall(text):
            if name not in by_name:
                err(page['글'], f'그림 {name}이 그림.json에 없어요')


def main():
    # 윈도 한글 콘솔(cp949)에서도 글자가 깨지거나 멈추지 않게
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except AttributeError:
        pass
    if len(sys.argv) < 2:
        print('쓰는 법: python 점검.py <결과 폴더>')
        sys.exit(2)
    root = sys.argv[1]
    cfg = load_json(os.path.join(HERE, '점검.json'), '점검.json')
    if cfg is None:
        print('점검.json이 없어요 — 받은 zip의 맨 위 폴더에서 돌려요')
        sys.exit(2)
    job_sent = load_json(os.path.join(HERE, '작업.json'), '작업.json') or {}
    job = load_json(os.path.join(root, '작업.json'), '작업.json')
    if job is None:
        err('작업.json', '결과 폴더에 없어요 — 받은 작업.json을 그대로 넣어요')
    elif job_sent and (job.get('작업') != job_sent.get('작업') or job.get('번호') != job_sent.get('번호')):
        err('작업.json', '받은 것과 달라요 — 고치지 말고 그대로 넣어요')
    if cfg.get('작업') == '가공':
        check_read(root, cfg)
    else:
        check_make(root, cfg)
    if errors:
        print(f'오류 {len(errors)}개 — 고친 뒤 다시 돌려요')
        for e in errors:
            print(f'- {e}')
        sys.exit(1)
    print('오류 0 — 결과 폴더를 zip으로 묶어 돌려주세요')


if __name__ == '__main__':
    main()
