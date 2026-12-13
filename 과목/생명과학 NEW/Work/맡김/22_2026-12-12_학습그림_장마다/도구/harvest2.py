# 플로팅 창 Gemini 탭 하나로 한 바퀴: 옆 목록의 그림 채팅을 앱 안 이동(페이지 새로 열기 없음)으로 돌며
#  ① 채팅에 보인 그림을 이름대로 꺼내(blob → PNG, 네트워크 없음) 받은것/결과_<장>장_대화에서_<tag>.zip
#  ② 답이 멈췄고 남은 그림이 있으면 "계속"(zip 말고 그림+이름으로) 보내기
# Google에 가는 동작(채팅 바꾸기·보내기)은 GAP초 이상 벌린다. 로봇 확인이 보이면 STOP 만들고 멈춘다.
import base64, json, os, re, subprocess, sys, time, zipfile
from pathlib import Path

O = r"C:/Users/azlsh/AppData/Local/Programs/orca/resources/bin/orca.exe"
S = Path(r"C:/Users/azlsh/AppData/Local/Temp/claude/16295c3866fd3641/9f34dff7-448c-460a-ab0a-27a96e6b0ecc/scratchpad/gem")
W = Path(r"C:/Users/azlsh/orca/workspaces/WingWing-web/make-more-image/과목/생명과학 NEW/Work/맡김/22_2026-12-12_학습그림_장마다")
P = os.environ.get("HP", "80ed3523-1f75-4d32-bb6f-d1a04024df71")
GAP = int(os.environ.get("GAP", "90"))
EV = S / "harvest.log"
BLOBS = (S / "blobs.js").read_text(encoding="utf-8")
SKIP = set((S / "hv_skip.txt").read_text(encoding="utf-8").split()) if (S / "hv_skip.txt").exists() else set()


def log(*a):
    with open(EV, "a", encoding="utf-8") as f:
        f.write(time.strftime("[%H:%M:%S] ") + " ".join(str(x) for x in a) + "\n")


def stop_check():
    if (S / "STOP").exists():
        log("STOP 파일 — 멈춤"); sys.exit(5)


def throttle():
    stop_check()
    lock = S / "net.lock"
    while True:
        try:
            lock.mkdir(); break
        except FileExistsError:
            # 잠금을 쥔 채 죽은 프로세스가 남긴 잠금은 GAP+60초 뒤 치운다
            try:
                if time.time() - lock.stat().st_mtime > GAP + 60: lock.rmdir(); continue
            except OSError: pass
            time.sleep(2)
    try:
        last = int((S / "last_net").read_text().strip() or 0) if (S / "last_net").exists() else 0
        w = last + GAP - int(time.time())
        if w > 0: time.sleep(w)
        (S / "last_net").write_text(str(int(time.time())))
    finally:
        lock.rmdir()
    stop_check()


def orca(*args, timeout=300):
    r = subprocess.run([O, *args, "--worktree", "all", "--json"], capture_output=True, timeout=timeout)
    out = r.stdout.decode("utf-8", "replace")
    try:
        return json.loads(out)
    except Exception:
        return {"ok": False, "raw": out[-300:]}


def ev(expr, timeout=300):
    d = orca("eval", "--page", P, "--expression", expr, timeout=timeout)
    return (d.get("result") or {}).get("result")


def num(v):
    try:
        return int(v)
    except Exception:
        return -1


def sorry_check():
    v = ev("(/\\/sorry\\//.test(location.href) || /비정상적인 트래픽|unusual traffic/.test(document.body.innerText.slice(0,3000))) ? 1 : 0")
    if v in (1, "1"):
        (S / "STOP").touch(); log("로봇 확인 화면 — 모두 멈춤"); sys.exit(5)


OPEN_MENU = "(async()=>{ if (document.querySelectorAll('a[href*=app]').length > 3) return 1; const b=[...document.querySelectorAll('button')].find(b=>/사이드바 열기|기본 메뉴/.test(b.getAttribute('aria-label')||'')); b?.click(); await new Promise(r=>setTimeout(r,1500)); return document.querySelectorAll('a[href*=app]').length })()"


def sidebar():
    ev(OPEN_MENU)
    r = ev("JSON.stringify([...document.querySelectorAll('a[href*=\"/app/\"]')].map(a=>a.getAttribute('href').split('/app/')[1]?.slice(0,16)).filter(Boolean).slice(0,30))")
    return json.loads(r) if isinstance(r, str) else []


def open_chat(cid):
    """앱 안에서 채팅 바꾸기(옆 목록 링크 누르기). 페이지를 새로 열지 않는다. 화면 내용이 실제로 바뀐 뒤에 돌아온다."""
    cur = ev("location.href") or ""
    if cur.split("?")[0].endswith("/app/" + cid) and num(ev("document.querySelectorAll('user-query').length")) > 0:
        return True
    ev(OPEN_MENU)
    ev("(()=>{window.__hvMark=document.querySelector('user-query'); return 1})()")
    throttle()
    ok = ev(f"(()=>{{const a=document.querySelector('a[href$=\"/app/{cid}\"]'); if(!a) return 0; a.click(); return 1}})()")
    if ok not in (1, "1"):  # 옆 목록에 없으면(오래 연 탭) 앱 라우터로 이동: pushState + popstate, 페이지 새로 열기 없음
        ev(f"(()=>{{history.pushState({{}}, '', '/u/1/app/{cid}'); window.dispatchEvent(new PopStateEvent('popstate', {{state:{{}}}})); return 1}})()")
    for _ in range(24):
        time.sleep(5)
        sorry_check()
        ch = ev(f"(()=>{{const q=document.querySelector('user-query'); return (q && q!==window.__hvMark && location.href.includes('{cid}')) ? 1 : 0}})()")
        if ch in (1, "1"):
            time.sleep(6); return True
    log(cid, "채팅이 안 열림(불러오기 실패)"); return False


QUERIES = "JSON.stringify([...document.querySelectorAll('user-query')].map(q=>q.innerText.replace(/\\s+/g,' ').slice(0,400)))"
STAT = ("(() => { const rs=document.querySelectorAll('model-response'); const t=(rs[rs.length-1]?.innerText||'');"
        " const busy=!![...document.querySelectorAll('button')].find(b=>/중지|Stop/.test(b.getAttribute('aria-label')||''));"
        " return JSON.stringify({n: rs.length, busy, tail: t.slice(-400)}) })()")


def redraw_names(ch):
    f = W / f"{ch}장" / "받은것" / "다시그릴것.txt"
    if not f.exists(): return []
    lines = f.read_text(encoding="utf-8").splitlines()[1:]  # 첫 줄은 Gemini에 붙여 넣는 말
    seen = []
    for ln in lines:
        m = re.match(rf"\s*-\s*(i{ch}-[a-z]\d+-\d+)\b", ln)
        if m and m.group(1) not in seen: seen.append(m.group(1))
    return seen


def classify(qs, seen=()):
    """첫 메시지로 어떤 채팅인지: (장, tag, 이름목록, minK) 또는 None. 메시지로 모르면 답에 나온 그림 이름으로 맞춘다."""
    if not qs: return None
    m = re.search(r"(?:결과|학습그림)_(\d+)장_빠진것(\d)", " ".join(qs[:2]))
    if m:
        ch, k = m.group(1), m.group(2)
        nf = S / f"n_{ch}_{k}.txt"
        if nf.exists(): return ch, f"빠진것{k}", nf.read_text(encoding="utf-8").split(), 0
    last = None
    for i, q in enumerate(qs):
        m = re.search(r"결과_(\d+)장_다시(\d*)", q)
        if m and "다시 그려" in q: last = (i, m.group(1), "다시" + (m.group(2) or "1"))
    if last:
        i, ch, tag = last
        names = redraw_names(ch)
        if names: return ch, tag, names, i
    seen = set(seen); best = None
    for nf in S.glob("n_*_*.txt"):
        _, ch, k = nf.stem.split("_")
        names = nf.read_text(encoding="utf-8").split()
        hit = len(seen & set(names))
        if hit >= 3 and (not best or hit > best[0]): best = (hit, ch, f"빠진것{k}", names)
    if best: return best[1], best[2], best[3], 0
    return None


def harvest(cid, ch, tag, names, min_k):
    want = set(names)
    out = S / f"hv_{ch}_{tag}"; out.mkdir(exist_ok=True)
    kf = out / "k.json"; got = json.loads(kf.read_text(encoding="utf-8")) if kf.exists() else {}
    items = json.loads(ev(BLOBS.replace("__SRC__", "null")) or "[]")
    pick = {}
    for it in items:
        if it.get("name") in want and it["k"] >= min_k and it.get("w", 0) >= 800:
            pick[it["name"]] = it
    new = 0
    for n, it in pick.items():
        if n in got and got[n] >= it["k"] and (out / f"{n}.png").exists(): continue
        try:
            d = json.loads(ev(BLOBS.replace("__SRC__", json.dumps(it["src"]))))
            assert d.get("name") == n, d.get("err") or d.get("name")
            (out / f"{n}.png").write_bytes(base64.b64decode(d["b64"])); got[n] = it["k"]; new += 1
        except Exception as e:
            log(ch, tag, n, "꺼내기 실패", repr(e)[:120])
    kf.write_text(json.dumps(got, ensure_ascii=False), encoding="utf-8")
    if new:
        write_zip(ch, tag)
    return new, got


def _rank(tag):
    m = re.match(r"다시(\d+)", tag or "")
    return int(m.group(1)) if m else 0


def redrawn_after(ch, tag):
    """이 묶음보다 나중 다시 그리기 글에 들어간 이름: 그 이름의 이 묶음 그림은 불합격한 옛 그림이라 zip에서 뺀다.
    (받기 도구가 zip을 수정 시각 순서로 덮어써서, 옛 그림이 든 zip을 나중에 다시 쓰면 고친 그림이 되돌아갔다)"""
    r0, names = _rank(tag), set()
    for f in (S / "prompts").glob(f"r_{ch}*.txt"):
        if not re.fullmatch(rf"r_{ch}(_.*)?", f.stem): continue
        t = f.read_text(encoding="utf-8")
        m = re.search(rf"\[결과_{ch}장_([^\]\s]+)\]", t)
        rk = _rank(m.group(1)) if m else 3  # 머리말 없는 이어 보내기(r_8_c04)는 다시3 채팅
        if rk <= r0: continue
        names |= set(re.findall(rf"^\s*-\s*(i{ch}-[a-z]\d+-\d+)\s*:", t, re.M))
    return names


def write_zip(ch, tag):
    out = S / f"hv_{ch}_{tag}"
    z = W / f"{ch}장" / "받은것" / f"결과_{ch}장_대화에서_{tag}.zip"; tmp = z.with_suffix(".tmp")
    skip = redrawn_after(ch, tag)
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_STORED) as zf:
        for p in sorted(out.glob("i*.png")):
            if p.stem not in skip: zf.write(p, p.name)
    os.replace(tmp, z)
    return skip


def send(text):
    snap = subprocess.run([O, "snapshot", "--page", P, "--worktree", "all", "--interactive"], capture_output=True, timeout=120).stdout.decode("utf-8", "replace")
    m = re.search(r'textbox "Gemini 프롬프트 입력" \[ref=(e\d+)', snap) or re.search(r'textbox[^\[]*\[ref=(e\d+)', snap)
    if not m: log("입력칸 없음"); return False
    before = num(ev("document.querySelectorAll('user-query').length"))
    throttle()
    orca("fill", "--page", P, "--element", m.group(1), "--value", text)
    orca("keypress", "--page", P, "--key", "Enter")
    time.sleep(6)
    after = num(ev("document.querySelectorAll('user-query').length"))
    return after > before


def main():
    sorry_check()
    res = []
    for cid in sidebar():
        if cid in SKIP: continue
        if not open_chat(cid): continue
        seen = json.loads(ev("JSON.stringify([...document.querySelectorAll('model-response')].map(r=>r.innerText).join(' ').match(/i\\d+-[a-z]\\d+-\\d+/g)||[])") or "[]")
        kind = classify(json.loads(ev(QUERIES) or "[]"), seen)
        if not kind:
            SKIP.add(cid); (S / "hv_skip.txt").write_text("\n".join(sorted(SKIP)), encoding="utf-8"); continue
        ch, tag, names, mk = kind
        new, got = harvest(cid, ch, tag, names, mk)
        st = json.loads(ev(STAT) or "{}")
        rem = [n for n in names if n not in got]
        tail = st.get("tail", "").replace("\n", " ")
        state = "그리는 중" if st.get("busy") else ("다 받음" if not rem else "멈춤")
        if state == "멈춤" and os.environ.get("RESUME") != "1" and re.search(r"할당량|한도에 도달|사용량 한도", tail):
            state = "한도"
        if state == "멈춤" and os.environ.get("NOSEND") != "1":
            msg = (f"계속. 아직 안 그린 그림이 {len(rem)}장 남았어 ({rem[0]} ~ {rem[-1]}, 그림목록.md 순서). 묻지 말고 이어서 그려. "
                   f"zip은 만들지 마(파일 동기화 오류가 나서 필요 없어). 그림마다 바로 위 줄에 이름({rem[0]} 같은)만 적어서 채팅에 보여 줘. "
                   f"이미 보여 준 그림은 다시 그리지 마.")
            state = "계속 보냄" if send(msg) else "계속 못 보냄"
        if state == "다 받음":
            SKIP.add(cid); (S / "hv_skip.txt").write_text("\n".join(sorted(SKIP)), encoding="utf-8")
        log(f"{ch}장 {tag} ({cid[:6]}): 새로 {new} · 받음 {len(got)}/{len(names)} · {state}")
        res.append({"ch": ch, "tag": tag, "cid": cid, "new": new, "got": len(got), "total": len(names), "state": state})
    (S / "harvest_last.json").write_text(json.dumps(res, ensure_ascii=False, indent=0), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
