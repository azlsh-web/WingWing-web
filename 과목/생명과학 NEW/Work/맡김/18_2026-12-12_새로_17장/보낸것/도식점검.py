# -*- coding: utf-8 -*-
"""
도식 글자 점검 — 새로 그린 SVG에서 글자가 칸 밖으로 넘치거나 서로·원 테두리와 겹치는 곳을 어림으로 찾는다.
(WingWing 🪄, 2026-12-09: Gemini가 그린 도식에서 글자 넘침이 가장 흔한 흠이라, 그림을 못 보는 AI도 스스로 잡게 하려고)

    python 도식점검.py <결과 폴더 또는 도식 폴더>

글자 폭은 어림이다: 한글·한자 = 글자 크기 1.0배, 영문·숫자·기호 = 0.6배, 공백 = 0.3배(맑은 고딕 기준).
transform은 translate만 따라간다. 걸린 곳이 없으면 "도식 경고 0". 경고는 고칠 곳 후보일 뿐, 사이트가 거부하지는 않는다.
"""
import os
import re
import sys
import xml.etree.ElementTree as ET

NS = '{http://www.w3.org/2000/svg}'
warns = []


def num(v, d=0.0):
    try:
        return float(re.match(r'\s*(-?[\d.]+)', str(v)).group(1))
    except (AttributeError, ValueError, TypeError):
        return d


def char_w(c, fs):
    o = ord(c)
    if c == ' ':
        return 0.3 * fs
    if 0x1100 <= o <= 0x11FF or 0x3000 <= o <= 0x9FFF or 0xAC00 <= o <= 0xD7AF or 0xFF00 <= o <= 0xFFEF:
        return 1.0 * fs
    if c in '①②③④⑤⑥⑦⑧⑨⑩→←↑↓↔·×':
        return 0.9 * fs
    return 0.6 * fs


def text_w(s, fs):
    return sum(char_w(c, fs) for c in s)


def translate(el):
    m = re.search(r'translate\(\s*(-?[\d.]+)[\s,]*(-?[\d.]*)\s*\)', el.get('transform', ''))
    return (float(m.group(1)), float(m.group(2) or 0)) if m else (0.0, 0.0)


def walk(el, dx, dy, fs, anchor, shapes, texts):
    tx, ty = translate(el)
    dx, dy = dx + tx, dy + ty
    tag = el.tag.replace(NS, '')
    fs = num(el.get('font-size'), fs) if el.get('font-size') else fs
    m = re.search(r'font-size\s*:\s*([\d.]+)', el.get('style', ''))
    if m:
        fs = float(m.group(1))
    anchor = el.get('text-anchor', anchor)
    if tag == 'rect' and el.get('width', '') not in ('100%',):
        w, h = num(el.get('width')), num(el.get('height'))
        if w and h:
            shapes.append(('rect', dx + num(el.get('x')), dy + num(el.get('y')), w, h, stroke_w(el)))
    elif tag in ('circle', 'ellipse'):
        cx, cy = dx + num(el.get('cx')), dy + num(el.get('cy'))
        rx = num(el.get('r')) if tag == 'circle' else num(el.get('rx'))
        ry = num(el.get('r')) if tag == 'circle' else num(el.get('ry'))
        if rx and ry:
            shapes.append(('ellipse', cx, cy, rx, ry, stroke_w(el)))
    elif tag == 'text':
        x, y = num(el.get('x')), num(el.get('y'))
        lines = []
        if (el.text or '').strip():
            lines.append([x, y, el.text.strip(), fs, anchor])
        cx, cy = x, y
        for t in el:
            if t.tag.replace(NS, '') != 'tspan':
                continue
            tfs = num(t.get('font-size'), fs) if t.get('font-size') else fs
            nx = num(t.get('x'), None) if t.get('x') is not None else None
            ny = num(t.get('y'), None) if t.get('y') is not None else None
            cy = ny if ny is not None else cy + num(t.get('dy'), 0)
            s = ''.join(t.itertext()).strip()
            if nx is not None or ny is not None or t.get('dy') or not lines:
                cx = nx if nx is not None else cx
                lines.append([cx, cy, s, tfs, t.get('text-anchor', anchor)])
            else:  # 같은 줄에 이어 붙는 tspan
                lines[-1][2] += s
            if (t.tail or '').strip():
                lines[-1][2] += t.tail.strip()
        for lx, ly, s, lfs, la in lines:
            if not s:
                continue
            w = text_w(s, lfs)
            x0 = lx - w / 2 if la == 'middle' else lx - w if la == 'end' else lx
            texts.append((s, dx + x0, dy + ly - 0.8 * lfs, w, lfs))
    for ch in el:
        if ch.tag.replace(NS, '') != 'text' or tag != 'text':
            walk(ch, dx, dy, fs, anchor, shapes, texts)


def stroke_w(el):
    if (el.get('stroke') or 'none') == 'none' and 'stroke:' not in el.get('style', ''):
        return 0.0
    return num(el.get('stroke-width'), 1.0)


def inside_rect(px, py, r, pad=0):
    _, x, y, w, h, _sw = r
    return x - pad <= px <= x + w + pad and y - pad <= py <= y + h + pad


def on_edge(px, py, s):
    """점이 도형 테두리(선 두께 반 + 1) 위에 있거나, 안팎 어느 쪽인지 -1/0/1로"""
    band = s[5] / 2 + 1
    if s[0] == 'rect':
        _, x, y, w, h, _sw = s
        inside = x <= px <= x + w and y <= py <= y + h
        d = min(abs(px - x), abs(px - x - w), abs(py - y), abs(py - y - h)) if (x - band <= px <= x + w + band and y - band <= py <= y + h + band) else 1e9
    else:
        _, cx, cy, rx, ry, _sw = s
        rr = (((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2) ** 0.5
        inside = rr <= 1
        d = abs(rr - 1) * min(rx, ry)
    return 0 if d <= band else (1 if inside else -1)


def check(path):
    name = os.path.basename(path)
    try:
        root = ET.parse(path).getroot()
    except ET.ParseError as e:
        warns.append(f'{name}: SVG를 읽을 수 없음 ({e})')
        return
    vb = [num(v) for v in re.split(r'[\s,]+', root.get('viewBox', '0 0 800 450').strip())]
    W, H = vb[2], vb[3]
    shapes, texts = [], []
    walk(root, 0, 0, 16, 'start', shapes, texts)
    for s, x, y, w, h in texts:
        tag = f'{name}: "{s[:24]}"'
        if x < -2 or x + w > W + 2 or y < -2 or y + h > H + 2:
            warns.append(f'{tag} — 그림 밖으로 나감 (어림 폭 {w:.0f})')
            continue
        cx, cy = x + w / 2, y + h / 2
        # 글자 가운데를 품은 가장 작은 칸(rect)을 찾아 그 안에 들어가는지
        boxes = [r for r in shapes if r[0] == 'rect' and inside_rect(cx, cy, r)]
        container = min(boxes, key=lambda r: r[3] * r[4]) if boxes else None
        if container:
            over = max(container[1] - x, x + w - (container[1] + container[3]))
            if over > 2:
                warns.append(f'{tag} — 칸 밖으로 약 {over:.0f} 넘침 (칸 폭 {container[3]:.0f}, 어림 글자 폭 {w:.0f}) → 칸을 넓히거나 글자를 줄이거나 두 줄로')
                continue
        # 다른 칸·원의 테두리를 가로지르거나 테두리 선 위에 놓였는지 (글자 상자를 7×3 점으로 훑는다)
        pts = [(x + 3 + (w - 6) * i / 6, y + 2 + (h - 4) * j / 2) for i in range(7) for j in range(3)]
        for sh in shapes:
            if sh is container:
                continue
            sides = {on_edge(px, py, sh) for px, py in pts}
            if 0 in sides or (1 in sides and -1 in sides):
                kind = '원' if sh[0] == 'ellipse' else '칸'
                warns.append(f'{tag} — {kind} 테두리에 걸침 → 빈 곳으로 옮기거나 밖에 두고 선으로 이어')
                break
    for i in range(len(texts)):
        for j in range(i + 1, len(texts)):
            a, b = texts[i], texts[j]
            ox = min(a[1] + a[3], b[1] + b[3]) - max(a[1], b[1])
            oy = min(a[2] + a[4], b[2] + b[4]) - max(a[2], b[2])
            if ox > 3 and oy > 3:
                warns.append(f'{name}: "{a[0][:16]}" 와 "{b[0][:16]}" 글자가 겹침')


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    files = []
    for dp, _, fs in os.walk(sys.argv[1]):
        files += [os.path.join(dp, f) for f in fs if f.endswith('.svg')]
    for f in sorted(files):
        check(f)
    for w in warns:
        print(w)
    print(f'도식 {len(files)}개 · 경고 {len(warns)}' if warns else f'도식 {len(files)}개 · 도식 경고 0')
    sys.exit(1 if warns else 0)


if __name__ == '__main__':
    main()
