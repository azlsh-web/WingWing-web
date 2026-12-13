# -*- coding: utf-8 -*-
"""WingWing III 문제집 재료 묶음 만들기 (장마다).

python -I tools/workflow/ww3_prep.py <맡김 폴더> 18 17 ...
  → <맡김>/<장>/개념표.md  (개념 키 · 단원 · 사실 줄 번호 · 그림 키와 설명)
    <맡김>/<장>/개념표.json (점검.py가 읽는 같은 내용)
    <맡김>/<장>/뼈대.md · WingWing1.md(그 장 문제.md) · 웹과제.md(그 장 웹과제 문제·정답·해설)
    <맡김>/<장>/그림목록.md (뼈대에 쓰인 그림 + 교재 그림 + 웹과제 그림, 파일 경로)
그림 파일 내려받기는 ww3_figures.mjs가 한다(키 목록 = 그림목록.json).

사실 줄 = 개념 박스의 정의 줄(**용어** — …)과 '- ' 줄, 표의 내용 행. OX는 이 줄마다 하나씩(사용자 2026-12-13).
"""
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NEW = ROOT / '과목' / '생명과학 NEW' / 'Work'
BASE = ROOT / '과목' / '생명과학' / 'BaseData'
FIG = re.compile(r'!\[([^\]]*)\]\(fig:([\w.-]+)\)')


def boxes(chapter: int):
    text = (NEW / f'{chapter}장' / '뼈대.md').read_text(encoding='utf-8')
    path: list[str] = []
    group = ''
    out = []
    cur = None
    for line in text.split('\n'):
        h = re.match(r'^(#{1,6})\s+(.+?)\s*(?:\{[^}]*\})?\s*$', line)
        if h:
            depth = len(h.group(1))
            path = path[:depth - 1] + [h.group(2)]
            cur = None
            continue
        if line.startswith('> '):
            group = line[2:].strip()
            cur = None
            continue
        m = re.match(r'^▸\s+(\S+)\s*(?:\{([^}]*)\})?', line)
        if m:
            cur = {'key': m.group(1), 'pages': m.group(2) or '', 'unit': ' › '.join(path[1:]), 'group': group,
                   'title': '', 'facts': [], 'figures': [], 'excluded': False, 'text': []}
            out.append(cur)
            continue
        if cur is None:
            continue
        cur['text'].append(line)
        if '[시험 제외' in line:
            cur['excluded'] = True
        for alt, key in FIG.findall(line):
            cur['figures'].append({'key': key, 'alt': alt})
        if FIG.search(line):
            continue
        t = re.match(r'^\*\*([^*]+)\*\*', line)
        if t and not cur['title']:
            cur['title'] = t.group(1).strip()
            cur['facts'].append(line.strip())
        elif line.startswith('- '):
            cur['facts'].append(line[2:].strip())
        elif line.startswith('|') and not re.match(r'^\|[\s:|-]+\|\s*$', line):
            cur['facts'].append(line.strip())
    for b in out:
        b['text'] = '\n'.join(b['text']).strip()
        # 표 머리 행은 사실이 아니라 칸 이름 — 표의 첫 행을 머리로 보고 뺀다
        rows = [i for i, f in enumerate(b['facts']) if f.startswith('|')]
        if rows:
            b['header'] = b['facts'][rows[0]]
            del b['facts'][rows[0]]
    return [b for b in out if not b['excluded']]


def web_assignment(chapter: int) -> str:
    data = json.loads((BASE / '기출' / '웹과제.json').read_text(encoding='utf-8'))
    lines = [f'# {chapter}장 웹과제 (실제 수업 웹과제 — 말투·유형·난이도의 기준)\n']
    for q in data['quizzes']:
        if q['chapter'] != chapter:
            continue
        lines.append(f"## {q['pastExamLabel']}  (관련 개념: {', '.join(q.get('blockKeys', []))})")
        if q.get('figure') or q.get('capture'):
            lines.append(f"(원본 캡처: {q.get('capture', '')} {q.get('figure', '')})")
        lines.append(q['question'].strip())
        for i, c in enumerate(q['choices']):
            mark = '정답' if i == q['answerIndex'] else '    '
            lines.append(f"{i + 1}. [{mark}] {c['text']}")
        if q.get('explanation'):
            lines.append(f"해설: {q['explanation']}")
        lines.append('')
    return '\n'.join(lines)


def textbook_figures(chapter: int):
    root = BASE / '교재' / '기말 챕터별 그림 M.N 모음'
    found = [d for d in root.iterdir() if d.is_dir() and d.name.startswith(f'{chapter}장 ')]
    return sorted(found[0].glob('*.png')) if found else []


def web_figures(chapter: int):
    return sorted((BASE / '기출' / '웹과제 그림').glob(f'{chapter}-*.png'))


def fix_ext(d: Path):
    """내려받은 사이트 그림의 확장자를 실제 형식(JPEG·PNG·WebP)에 맞춘다 — 그림을 여는 도구가 확장자로 형식을 고르기 때문."""
    figs = json.loads((d / '그림목록.json').read_text(encoding='utf-8'))
    for f in figs:
        p = d / f['file']
        if not p.exists():
            continue
        head = p.read_bytes()[:12]
        ext = '.jpg' if head[:3] == b'\xff\xd8\xff' else '.png' if head[:4] == b'\x89PNG' else '.webp' if head[8:12] == b'WEBP' else p.suffix
        if ext != p.suffix:
            p.rename(p.with_suffix(ext))
            f['file'] = str(Path(f['file']).with_suffix(ext)).replace('\\', '/')
    (d / '그림목록.json').write_text(json.dumps(figs, ensure_ascii=False, indent=1), encoding='utf-8')
    md = (d / '그림목록.md').read_text(encoding='utf-8').split('\n')
    files = {f['key']: f['file'] for f in figs}
    for i, line in enumerate(md):
        m = re.match(r'^\| `([\w.-]+)` \|', line)
        if m and m.group(1) in files:
            md[i] = re.sub(r'\| [^|]+ \|$', f'| {files[m.group(1)]} |', line)
    (d / '그림목록.md').write_text('\n'.join(md), encoding='utf-8')


def main():
    if sys.argv[1] == '--fix-ext':
        for d in sys.argv[2:]:
            fix_ext(Path(d))
        return
    out = Path(sys.argv[1])
    for chapter in map(int, sys.argv[2:]):
        d = out / f'{chapter}장'
        d.mkdir(parents=True, exist_ok=True)
        bs = boxes(chapter)
        shutil.copy(NEW / f'{chapter}장' / '뼈대.md', d / '뼈대.md')
        shutil.copy(NEW / f'{chapter}장' / '문제.md', d / 'WingWing1.md')
        (d / '웹과제.md').write_text(web_assignment(chapter), encoding='utf-8')
        md = [f'# {chapter}장 개념표 — 개념 {len(bs)}개 · 사실 줄 {sum(len(b["facts"]) for b in bs)}개',
              '', '개념 키(▸ a01)마다 3지 1문제 · 5지 1문제 이상, 사실 줄(줄1, 줄2 …)마다 OX 1문제 이상.', '']
        for b in bs:
            md.append(f'## {b["key"]} {b["title"]}  — {b["unit"]}' + (f' / 소주제: {b["group"]}' if b['group'] else '') + f'  {{{b["pages"]}}}')
            if b.get('header'):
                md.append(f'(표 칸 이름: {b["header"]})')
            for i, f in enumerate(b['facts'], 1):
                md.append(f'- 줄{i}: {f}')
            if b['figures']:
                md.append('- 그림: ' + ' · '.join(f'`{g["key"]}` {g["alt"]}' for g in b['figures']))
            md.append('')
        (d / '개념표.md').write_text('\n'.join(md), encoding='utf-8')
        (d / '개념표.json').write_text(json.dumps([{k: v for k, v in b.items() if k != 'text'} for b in bs], ensure_ascii=False, indent=1), encoding='utf-8')
        # 그림 목록: 뼈대 그림(사이트에 이미 올라간 키) + 교재 그림(원본 PNG) + 웹과제 그림
        figs = [{'key': g['key'], 'alt': g['alt'], 'concept': b['key'], 'file': f'그림/{g["key"]}.webp', 'kind': 'site'} for b in bs for g in b['figures']]
        (d / '그림').mkdir(exist_ok=True)
        for p in textbook_figures(chapter):
            key = f'tb{chapter}-{p.stem.split(".")[-1]}'
            shutil.copy(p, d / '그림' / f'{key}.png')
            figs.append({'key': key, 'alt': f'교재 그림 {p.stem}', 'concept': '', 'file': f'그림/{key}.png', 'kind': 'textbook', 'source': str(p.relative_to(ROOT))})
        for p in web_figures(chapter):
            key = f'web-{p.stem}'
            shutil.copy(p, d / '그림' / f'{key}.png')
            figs.append({'key': key, 'alt': f'웹과제 그림 {p.stem}', 'concept': '', 'file': f'그림/{key}.png', 'kind': 'web', 'source': str(p.relative_to(ROOT))})
        (d / '그림목록.json').write_text(json.dumps(figs, ensure_ascii=False, indent=1), encoding='utf-8')
        lines = [f'# {chapter}장 쓸 수 있는 그림 {len(figs)}장', '',
                 '문제에 넣을 땐 `![설명](fig:<키>)`. 파일을 직접 열어 보고, 그림 속 글자가 정답을 알려 주지 않는지 확인한다.', '',
                 '| 키 | 종류 | 개념 | 설명 | 파일 |', '|---|---|---|---|---|']
        kind = {'site': '사이트 그림(교재 c·g / 도식 d / 학습 i)', 'textbook': '교재 그림 원본', 'web': '웹과제 그림'}
        for f in figs:
            lines.append(f"| `{f['key']}` | {kind[f['kind']]} | {f['concept']} | {f['alt']} | {f['file']} |")
        (d / '그림목록.md').write_text('\n'.join(lines), encoding='utf-8')
        print(f'{chapter}장: 개념 {len(bs)} · 사실 줄 {sum(len(b["facts"]) for b in bs)} · 그림 {len(figs)}')


if __name__ == '__main__':
    main()
