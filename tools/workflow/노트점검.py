# -*- coding: utf-8 -*-
"""
노트 점검 — 강의노트의 제목·소주제(> 문장)가 개념 박스에 글자 그대로 있는지, 노트에서 줄 그은(~~) 곳이
"(수업에서 뺌)"으로 표시되고 그 아래 항목에 문제가 없는지 본다.
(WingWing 🪄, 2026-12-09: 반영 도구는 이 검사를 하는데 점검.py에는 없어서, 소주제가 빠진 결과가 네 번이나 통과했다)

    python 노트점검.py <결과 폴더>

받은 zip 맨 위의 <장>/자료.md 안 "## 노트N 1" 아래가 강의노트다. 노트가 없는 장은 건너뛴다.
비교할 때 띄어쓰기·굵게(**)·취소선(~~)·"(수업에서 뺌)"은 보지 않는다(반영 도구 src/core/workflow/format.ts sameLabel과 같다).
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SKIP = {'교재연습문제', '연습문제'}  # 개념으로 옮기지 않는 노트 묶음
errors = []


def norm(s):
    return re.sub(r'[\s*~_`]', '', s.replace('(수업에서 뺌)', ''))


def note_lines(ch):
    try:
        t = open(os.path.join(HERE, ch, '자료.md'), encoding='utf-8').read()
    except FileNotFoundError:
        return None
    m = re.search(r'^## 노트\S* 1\s*$', t, re.M)
    if not m:
        return None
    out, first = [], True
    for raw in t[m.end():].split('\n'):
        mm = re.match(r'^(#{1,6}|>)\s*(.*?)\s*$', raw)
        if not mm or not mm.group(2):
            continue
        if raw.startswith('#') and first:  # 노트 맨 첫 제목 = 장 제목
            first = False
            continue
        label = mm.group(2)
        if norm(label) in SKIP:
            continue
        out.append((label, raw.startswith('>'), '~~' in label))
    return out


def check(root, ch):
    notes = note_lines(ch)
    if notes is None:
        return
    con = open(os.path.join(root, ch, '개념.md'), encoding='utf-8-sig').read().replace('\r\n', '\n')
    lines = con.split('\n')
    # 개념의 제목·소주제 줄: 정규화한 글 → (줄 번호, 원래 줄)
    have = {}
    for i, raw in enumerate(lines):
        mm = re.match(r'^(#{1,6}|>)\s*(.*?)\s*(\{[^}]*\})?\s*$', raw)
        if mm and mm.group(2):
            have.setdefault(norm(mm.group(2)), (i, raw))
    prob = open(os.path.join(root, ch, '문제.md'), encoding='utf-8-sig').read()
    asked = {re.split(r'[\s,]+', ks.strip())[0] for ks in re.findall(r'^Q \w+ \| (.+)$', prob, re.M)}
    for label, is_group, struck in notes:
        shown = ('> ' if is_group else '') + label.replace('~~', '')
        if norm(label) not in have:
            err(ch, f'노트 {"소주제가" if is_group else "제목이"} 개념.md에 없음: "{shown}" → 글자 그대로 넣기' + (' (끝에 " (수업에서 뺌)")' if struck else ''))
            continue
        i, raw = have[norm(label)]
        if is_group and not raw.startswith('>'):
            err(ch, f'소주제는 "> 문장" 한 줄로: 지금 "{raw.strip()[:40]}"')
        if struck:
            if '(수업에서 뺌)' not in raw:
                err(ch, f'노트에서 줄 그은 곳인데 "(수업에서 뺌)" 표시가 없음: "{raw.strip()[:50]}"')
            # 그 소주제·제목 아래 항목들(다음 같은 급 이상 제목이나 다음 소주제까지)에 문제가 없어야 한다
            lvl = len(re.match(r'^(#*)', raw).group(1)) or 99
            keys = []
            for raw2 in lines[i + 1:]:
                h = re.match(r'^(#+)\s', raw2)
                if raw2.startswith('>') and is_group:
                    break
                if h and (is_group or len(h.group(1)) <= lvl):
                    break
                k = re.match(r'^▸ (\w+)', raw2)
                if k:
                    keys.append(k.group(1))
            bad = [k for k in keys if k in asked]
            if bad:
                err(ch, f'"(수업에서 뺌)" 아래 항목인데 문제가 있음: {", ".join(bad)} → 그 항목의 문제를 모두 뺀다(설명은 둔다)')


def err(ch, msg):
    errors.append(f'{ch}: {msg}')


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    root = sys.argv[1]
    cfg = json.load(open(os.path.join(HERE, '점검.json'), encoding='utf-8'))
    for ch in cfg.get('장', {}):
        if os.path.isdir(os.path.join(root, ch)):
            check(root, ch)
    for e in errors:
        print(e)
    print(f'노트 오류 {len(errors)}' if errors else '노트 오류 0')
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
