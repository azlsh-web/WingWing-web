# -*- coding: utf-8 -*-
"""
기준 점검 — 사용자가 처음부터 정한 내용 기준 두 가지를 숫자로 잰다 (형식 점검은 점검.py·노트점검.py).
판 1 · 2026-12-09 · 생명과학 NEW 다시 만들기: 5차까지 형식만 맞추고 이 두 기준을 재지 않아 그림 없는 항목·전사본에서 빠진 내용이 남았다.

  ① 개념 박스마다 그림 — 항목(▸)마다 그림(fig:)이 1개 이상, 쓸 수 있는 그림(교재 그림·게임 도식)은 모두 쓰거나 뺀 이유를 적는다.
     개수 제한은 없다. 한 항목에 필요한 만큼 넣고, 맞는 그림이 없으면 새로 그린다(지시서/도식.md).
  ② 펫쌤 설명 = 수업 전사본을 빠짐없이 — 전사본에 3번 넘게 나온 내용 낱말이 쌤마다(그 쌤 설명 + 개념) 들어 있어야 한다.
     교수님 예시·비유·사례 이름이 여기서 잡힌다. 내용이 아닌 낱말(잡담·출석·시험 안내·음성 인식 오류·다른 장 내용)만 뺀다.

뺀 것은 결과의 <장>/기준_뺀것.md에 한 줄씩 적는다 (없으면 파일을 만들지 않아도 된다):
    - 낱말 출석: 잡담
    - 낱말 주말: 잡담
    - 그림 c13-01: 옛 심전도 사진이라 개념과 무관

    python 기준점검.py <결과 폴더> [보낸 자료 폴더]

보낸 자료 폴더(기본: 이 파일이 있는 곳)에는 점검.json과 <장>/수업전사본_*.txt가 있다.
낱말은 띄어쓰기로 자른 뒤 끝의 조사를 떼어 센다. 음성 인식 오타가 섞인 어림이라 "낱말 목록"은 후보이고, 판단은 읽고 한다.
"""
import json
import os
import re
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
SAMS = ['딱쌤', '다정쌤', '야야쌤']
MIN_COUNT = 3

# 끝에 붙는 조사 — 긴 것부터 뗀다
JOSA = sorted(set('''
에서는 에서도 에서의 으로는 으로도 으로서 으로써 에게서 이라고 이라는 이라서 이라도 이면서 이에요 입니다 이었고 이었는데
에서 으로 에게 한테 까지 부터 처럼 보다 라고 라는 이랑 하고 이고 이나 이며 에는 에도 에의 와는 과는 만큼 마다 밖에 조차 이란 란
은 는 이 가 을 를 에 로 와 과 도 만 의 랑 요 야 여
'''.split()), key=len, reverse=True)

# 말끝 — 이렇게 끝나는 낱말은 서술어로 보고 세지 않는다(명사도 일부 걸리지만, 후보 목록을 짧게 두는 쪽을 고른다)
VERB_END = re.compile(r'(습니다|니다|어요|아요|여요|에요|예요|죠|지요|는데|은데|니까|으니|려고|면서|도록|어서|아서|해서|하고|했고|했다|했던|하는|하면|해야|해도|한다|된다|되는|되고|돼서|됐|했|있는|있고|있어|없는|없고|같은|같고|같아|거든|잖아|네요|군요|는지|던|겠|을게|를게|볼게|할게|다가|다고|자고|라도'
                      r'|[하되지이오가내쉬우리기]게|[지하되오가이으기]면|[어아]지|었|았|을까|ㄹ까|은|운|한|던|는)$')

STOP = set('''
이제 그래서 그러니까 그러면 그런데 그리고 그러고 근데 그럼 그냥 그거 그게 그건 이거 이게 이건 저거 저게 여기 거기 저기 이렇게 저렇게 그렇게
우리 여러분 저희 제가 저는 내가 너무 진짜 되게 약간 이런 그런 저런 어떤 무슨 뭐가 뭔가 뭐냐 한번 다시 계속 지금 오늘 다음 시간 이번 저번
얘기 정도 부분 내용 경우 때문 하나 둘 셋 가지 이것 그것 저것 같이 많이 조금 아주 정말 다른 모든 각각 서로 바로 먼저 나중 항상 보통 일단 사실
네 예 아 어 음 응 좀 막 뭐 왜 또 더 잘 안 못 다 즉 혹은 또는 및 등 것 거 수 때 데 중 쪽 번 개 분 점 말 듯 게 걸 건 걔 얘 쟤
교수님 선생님 학생 학생들 여러분들 출석 시험 문제 정답 퀴즈 질문 강의 수업 교재 슬라이드 페이지 그림 책 영상 사진 화면 감사 감사합니다 수고
있다 없다 하다 되다 이다 아니 아니라 아니고 맞아 맞죠 그렇죠 그렇지 알겠 모르 보시 보면 보세 생각 이해 기억 설명 정리 확인 중요 공부
'''.split())


def read(path):
    try:
        with open(path, encoding='utf-8-sig') as f:
            return f.read().replace('\r\n', '\n')
    except FileNotFoundError:
        return None


def stem(tok):
    for j in JOSA:
        if tok.endswith(j) and len(tok) - len(j) >= 1:
            return tok[:-len(j)]
    return tok


def words(text):
    text = re.sub(r'\[[0-9.]+-[0-9.]+\]', ' ', text)
    out = Counter()
    for tok in re.findall(r'[가-힣A-Za-z0-9]+', text):
        if re.fullmatch(r'[0-9]+[가-힣]?', tok) or len(tok) < 2:
            continue
        if VERB_END.search(tok):
            continue
        s = stem(tok)
        if len(s) < 2 or s in STOP or VERB_END.search(s):
            continue
        out[s] += 1
    return out


def squash(text):
    return re.sub(r'\s+', '', text or '')


def items(concept):
    """개념.md → [(키, 본문)] — ▸ 줄부터 다음 ▸·제목·소주제 줄 전까지"""
    out, key, buf = [], None, []
    for line in concept.split('\n'):
        m = re.match(r'^▸\s+(\w+)', line)
        if m or re.match(r'^(#{1,6}\s|>)', line):
            if key:
                out.append((key, '\n'.join(buf)))
            key, buf = (m.group(1), []) if m else (None, [])
            continue
        if key:
            buf.append(line)
    if key:
        out.append((key, '\n'.join(buf)))
    return out


def excused(path):
    text = read(path) or ''
    w = {m.group(1) for m in re.finditer(r'^-\s*낱말\s+(\S+?)\s*:', text, re.M)}
    f = {m.group(1) for m in re.finditer(r'^-\s*그림\s+(\S+?)\s*:', text, re.M)}
    return w, f


def common_words(src):
    """흔한말.txt — 이 과목의 수업 전사본 절반 이상에 나온 낱말(말버릇·수업 진행 말). 장의 내용 낱말이 아니라 뺀다."""
    return set((read(os.path.join(src, '흔한말.txt')) or '').split())


def make_common(folder):
    docs = [words(read(os.path.join(folder, f)) or '') for f in sorted(os.listdir(folder)) if f.endswith('.txt')]
    df = Counter(w for d in docs for w in d)
    cut = max(3, (len(docs) + 1) // 2)
    return sorted(w for w, n in df.items() if n >= cut)


def check(root, src, ch, cfg, report):
    base = os.path.join(root, ch)
    concept = read(os.path.join(base, '개념.md'))
    if concept is None:
        return
    errs = []
    ex_words, ex_figs = excused(os.path.join(base, '기준_뺀것.md'))

    # ① 그림
    its = items(concept)
    per = [(k, re.findall(r'\(fig:([\w-]+)\)', body)) for k, body in its]
    bare = [k for k, f in per if not f]
    used = {x for _, f in per for x in f}
    for s in SAMS:
        used |= set(re.findall(r'\(fig:([\w-]+)\)', read(os.path.join(base, f'설명_{s}.md')) or ''))
    have = [k for k in cfg.get('그림', [])]
    unused = [k for k in have if k not in used and k not in ex_figs]
    drawn = len(json.loads(read(os.path.join(base, '도식.json')) or '[]'))
    for k in bare:
        errs.append(f'개념 {k}: 그림이 없어요 → 맞는 그림을 넣거나 새로 그린다(지시서/도식.md)')
    for k in unused:
        errs.append(f'그림 {k}: 쓰지 않았어요 → 맞는 항목에 넣거나, 기준_뺀것.md에 "- 그림 {k}: 이유"')

    # ② 전사본
    lec = ''.join(read(os.path.join(src, ch, f)) or '' for f in sorted(os.listdir(os.path.join(src, ch)))
                  if f.startswith('수업전사본') and f.endswith('.txt')) if os.path.isdir(os.path.join(src, ch)) else ''
    common = common_words(src)
    cand = {w: n for w, n in words(lec).items() if n >= MIN_COUNT and w not in common}
    miss_by = {}
    for s in SAMS:
        text = squash(concept + (read(os.path.join(base, f'설명_{s}.md')) or ''))
        miss = sorted((w for w in cand if w not in text and w not in ex_words), key=lambda w: -cand[w])
        miss_by[s] = miss
        for w in miss:
            errs.append(f'{s}: 전사본 낱말 "{w}"({cand[w]}번)이 설명·개념에 없어요 → 교수님이 그 낱말로 하신 내용을 설명에 넣거나, 내용이 아니면 기준_뺀것.md에 "- 낱말 {w}: 이유"')

    n = len(its) or 1
    figs = sum(len(f) for _, f in per)
    report.append(f'{ch}: 항목 {len(its)} · 그림 없는 항목 {len(bare)} · 항목당 그림 {figs / n:.1f} · 새 도식 {drawn} · 안 쓴 그림 {len(unused)} (뺀 이유 {len(ex_figs)})'
                  f' | 전사본 낱말 {len(cand)} 중 빠짐 ' + ' · '.join(f'{s} {len(miss_by[s])}' for s in SAMS)
                  + f' (뺀 이유 {len(ex_words)})')
    if miss_by.get('딱쌤'):
        report.append('   빠진 낱말 예: ' + ', '.join(f'{w}({cand[w]})' for w in miss_by['딱쌤'][:15]))
    return errs


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    if sys.argv[1] == '--흔한말':  # zip을 만들 때: python 기준점검.py --흔한말 <과목 전사본 폴더> > 흔한말.txt
        print('\n'.join(make_common(sys.argv[2])))
        return
    root = sys.argv[1]
    src = sys.argv[2] if len(sys.argv) > 2 else HERE
    cfg = json.loads(read(os.path.join(src, '점검.json')) or '{}')
    errors, report = [], []
    for ch, c in cfg.get('장', {}).items():
        if os.path.isdir(os.path.join(root, ch)):
            errors += [f'{ch}: {e}' for e in (check(root, src, ch, c, report) or [])]
    for e in errors:
        print(e)
    print()
    for r in report:
        print(r)
    print(f'기준 오류 {len(errors)}' if errors else '기준 오류 0')
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
