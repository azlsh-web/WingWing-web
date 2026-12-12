# -*- coding: utf-8 -*-
"""
노트 점검 — 강의노트의 제목·소주제(> 문장)가 개념 박스에 글자 그대로 있는지, 노트에서 줄 그은(~~) 곳이
"(수업에서 뺌)"으로 표시되고 그 아래 항목에 문제가 없는지 본다.
(WingWing 🪄, 2026-12-09: 반영 도구는 이 검사를 하는데 점검.py에는 없어서, 소주제가 빠진 결과가 네 번이나 통과했다)
판 2 (12-09): 반영 도구가 개념.md를 읽는 법(src/core/workflow/format.ts readSkeleton)을 그대로 따라 본다 —
  · "> 문장"은 바로 다음 글 줄이 ▸일 때만 소주제다. 소주제 둘을 한 항목 위에 쌓으면 앞의 것은 본문 인용이 되어 "없음"이다.
  · 항목(▸)이 시작되기 전의 "> 줄"은 "항목 밖의 글" 오류다.
  · 아래에 항목도 하위 제목도 없는 제목은 "비었어요" 오류다.
  (5차 결과가 이 셋 때문에 노트 점검 0인데 반영 도구에서 막혔다)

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
    groups = structure(ch, lines)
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
        elif is_group and norm(label) not in groups:
            err(ch, f'{i + 1}째 줄 "{shown[:40]}" 바로 아래가 항목(▸)이 아님 → 이 소주제가 묶는 내용을 자기 항목으로 나눠 그 항목 바로 위에 둔다(항목 하나에 소주제 하나)')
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


def structure(ch, lines):
    """반영 도구처럼 읽는다: 소주제(바로 다음 글 줄이 ▸인 > 줄) 이름 모음을 돌려주고, 항목 밖의 글·빈 제목은 오류로."""
    groups = set()
    heads = []  # (줄 번호, 급, 제목, 항목 수, 하위 제목 수)
    in_item, in_code = False, False
    nxt = lambda i: next((l for l in lines[i + 1:] if l.strip()), '')
    for i, raw in enumerate(lines):
        if re.match(r'^\s*(```|~~~)', raw):
            in_code = not in_code
        if in_code:
            continue
        h = re.match(r'^(#{1,6})\s+(.*?)\s*(\{[^}]*\})?\s*$', raw)
        if h:
            lvl = len(h.group(1))
            for x in reversed(heads):
                if x[1] < lvl:
                    x[4] += 1
                    break
            heads.append([i, lvl, h.group(2), 0, 0])
            in_item = False
            continue
        if raw.startswith('▸'):
            if heads:
                heads[-1][3] += 1
            in_item = True
            continue
        if raw.startswith('>') and re.match(r'^▸', nxt(i)):
            groups.add(norm(raw[1:]))
            continue
        if raw.strip() and not in_item:
            err(ch, f'{i + 1}째 줄이 항목(▸) 밖의 글: "{raw.strip()[:40]}" → 소주제 줄이면 바로 아래에 그 소주제의 항목(▸)을 둔다')
    for i, lvl, label, items, kids in heads[1:]:  # 맨 첫 제목 = 장
        if not items and not kids:
            err(ch, f'{i + 1}째 줄 제목 "{label[:40]}" 아래에 항목이 없음 → 노트의 그 부분을 항목(▸)으로 만든다')
    return groups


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
