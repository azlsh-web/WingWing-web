# WingWing III — Orca 플로팅 창의 Gemini 탭 하나를 다루는 도구 (장 세션용).
# 페이지를 새로 열지 않는다(goto · 새로고침 금지 — 로봇 확인을 부른다). 채팅 바꾸기는 앱 안에서만.
# Google에 가는 동작(새 채팅 · 올리기 · 보내기)은 모든 장 세션이 함께 GAP초 이상 벌린다(잠금 파일).
# 로봇 확인 화면이 보이면 STOP 파일을 만들고 종료 코드 5로 멈춘다 → 장 세션은 Lead에게 알리고 기다린다.
#
#   python -I gemq.py mode   <page>                    모드를 Neon · 사고 수준 높음으로 맞춘다
#   python -I gemq.py new    <page>                    앱 안에서 새 채팅(모드 맞춤 포함)
#   python -I gemq.py send   <page> <글.txt> [파일…]   (파일이 있으면 먼저 올리고) 글을 보낸다 → 답 번호
#   python -I gemq.py wait   <page> [최대초]            답이 끝날 때까지 기다린다 → {"state": done|busy|limit|error, "tail": …}
#   python -I gemq.py grab   <page> <저장.md> [--append] [--index N]
#                                                     마지막(또는 N번째) 답의 코드 블록 글을 파일로(없으면 답 글 전체)
#   python -I gemq.py where  <page>                    지금 채팅 주소 · 답 수 · 모드
#   python -I gemq.py open   <page> <채팅id>            앱 안에서 그 채팅으로 이동
import json, os, re, subprocess, sys, time
from pathlib import Path

O = r"C:/Users/azlsh/AppData/Local/Programs/orca/resources/bin/orca.exe"
S = Path(os.environ.get("GEMQ_DIR", r"C:/Users/azlsh/AppData/Local/Temp/ww3_gemq"))
S.mkdir(parents=True, exist_ok=True)
GAP = int(os.environ.get("GAP", "40"))


def log(*a):
    with open(S / "gemq.log", "a", encoding="utf-8") as f:
        f.write(time.strftime("[%H:%M:%S] ") + " ".join(str(x) for x in a) + "\n")


def stop_check():
    if (S / "STOP").exists():
        print(json.dumps({"state": "stop", "why": "로봇 확인 또는 Lead가 멈춤(STOP 파일). Lead에게 알리고 기다린다."}, ensure_ascii=False))
        sys.exit(5)


def throttle():
    stop_check()
    lock = S / "net.lock"
    while True:
        try:
            lock.mkdir(); break
        except FileExistsError:
            try:
                if time.time() - lock.stat().st_mtime > GAP + 60: lock.rmdir(); continue
            except OSError: pass
            time.sleep(2)
    try:
        f = S / "last_net"
        last = int(f.read_text().strip() or 0) if f.exists() else 0
        w = last + GAP - int(time.time())
        if w > 0: time.sleep(w)
        f.write_text(str(int(time.time())))
    finally:
        lock.rmdir()
    stop_check()


def orca(*args, timeout=300):
    # 사용자가 Orca에서 한글 입력 중이면 클릭 · 키 입력이 잠깐 거절된다 → 조금 뒤 다시
    for _ in range(40):
        r = subprocess.run([O, *args, "--worktree", "all", "--json"], capture_output=True, timeout=timeout)
        out = r.stdout.decode("utf-8", "replace")
        try:
            d = json.loads(out)
        except Exception:
            return {"ok": False, "raw": out[-300:]}
        if not d.get("ok") and "input method" in json.dumps(d.get("error") or {}):
            time.sleep(3); continue
        return d
    return d


def ev(P, expr, timeout=300):
    d = orca("eval", "--page", P, "--expression", expr, timeout=timeout)
    return (d.get("result") or {}).get("result")


def num(v):
    try: return int(v)
    except Exception: return -1


def snap(P):
    r = subprocess.run([O, "snapshot", "--page", P, "--worktree", "all", "--interactive"], capture_output=True, timeout=120)
    return r.stdout.decode("utf-8", "replace")


def ref(text, pattern):
    m = re.search(pattern + r'[^\n]*?\[[^\]]*ref=(e\d+)', text)
    return m.group(1) if m else None


def sorry_check(P):
    v = ev(P, "(/\\/sorry\\//.test(location.href) || /비정상적인 트래픽|unusual traffic|로봇이 아닙니다|not a robot/i.test(document.body.innerText.slice(0,3000))) ? 1 : 0")
    if v in (1, "1"):
        (S / "STOP").touch(); log(P[:8], "로봇 확인 화면 — 모두 멈춤")
        print(json.dumps({"state": "stop", "why": "로봇 확인 화면. Lead에게 알리고 기다린다."}, ensure_ascii=False))
        sys.exit(5)


def queries(P):
    return num(ev(P, "document.querySelectorAll('user-query').length"))


def mode(P):
    s = snap(P)
    m = re.search(r'button "모드 선택 도구 열기, 현재 ([^"]*?) 모드 사용 중"', s)
    cur = m.group(1) if m else "?"
    if "Neon" in cur and "높음" in cur:
        return cur
    def click(pattern):
        r = ref(snap(P), pattern)
        if r: orca("click", "--page", P, "--element", r); time.sleep(1.5)
        return bool(r)

    def menu_open():
        if not ref(snap(P), r'menuitem "사고 수준'):
            click(r'button "모드 선택 도구 열기')

    if "Neon" not in cur:
        menu_open()
        click(r'menuitemradio "[^"]*Neon')  # 고르면 메뉴가 닫힌다
    for _ in range(2):
        menu_open()
        s = snap(P)
        if not re.search(r'menuitemradio "[^"]*높음', s):
            click(r'menuitem "사고 수준')
        if click(r'menuitemradio "[^"]*높음'):
            break
    if ref(snap(P), r'menuitem "사고 수준'):
        orca("keypress", "--page", P, "--key", "Escape")
    m = re.search(r'button "모드 선택 도구 열기, 현재 ([^"]*?) 모드 사용 중"', snap(P))
    return m.group(1) if m else "?"


OPEN_MENU = "(async()=>{ if (document.querySelector('a[aria-label=\"새 채팅\"]')) return 1; const b=[...document.querySelectorAll('button')].find(b=>/사이드바 열기|기본 메뉴/.test(b.getAttribute('aria-label')||'')); b?.click(); await new Promise(r=>setTimeout(r,1500)); return document.querySelector('a[aria-label=\"새 채팅\"]') ? 1 : 0 })()"


def new_chat(P):
    sorry_check(P)
    if queries(P) == 0:
        return mode(P)
    ev(P, OPEN_MENU)
    throttle()
    ok = ev(P, "(()=>{const a=document.querySelector('a[aria-label=\"새 채팅\"]'); if(!a) return 0; a.click(); return 1})()")
    time.sleep(6)
    if ok not in (1, "1") or queries(P) != 0:
        raise SystemExit("새 채팅을 못 열었다")
    return mode(P)


def upload(P, files):
    base = num(ev(P, "document.querySelectorAll('[role=progressbar], mat-progress-spinner, .loading-spinner').length"))
    s = snap(P)
    r = ref(s, r'button "업로드 및 도구"')
    if not r: raise SystemExit("업로드 버튼이 없다")
    orca("click", "--page", P, "--element", r); time.sleep(1.5)
    s = snap(P)
    r = ref(s, r'menuitem "파일\.')
    if not r: raise SystemExit("파일 올리기 메뉴가 없다")
    throttle()
    d = orca("upload", "--page", P, "--element", r, "--files", ",".join(str(Path(f).resolve()) for f in files), timeout=300)
    if not d.get("ok"): raise SystemExit(f"올리기 실패: {json.dumps(d, ensure_ascii=False)[:300]}")
    # 올린 파일이 다 붙을 때까지(진행 표시가 사라질 때까지) 기다린다
    for _ in range(60):
        time.sleep(3)
        busy = ev(P, "document.querySelectorAll('[role=progressbar], mat-progress-spinner, .loading-spinner').length")
        if num(busy) <= max(base, 0): break  # 페이지에 늘 있는 진행 표시 하나는 빼고 센다
    time.sleep(3)


LIMIT_BANNER = "(/한도에 도달했습니다|한도에 도달함/.test(document.body.innerText) ? 1 : 0)"


def limit_check(P):
    """Gemini 앱 한도에 걸리면 모드가 '자동'으로 내려가 낮은 모델로 계속 답한다 → 보내지 않고 멈춘다(12-13 사고)."""
    cur = (re.search(r'현재 ([^"]*?) 모드 사용 중', snap(P)) or [None, "?"])[1]
    if ev(P, LIMIT_BANNER) in (1, "1") or not ("Neon" in cur and "높음" in cur):
        m = re.search(r"오후 \d+:\d+|오전 \d+:\d+", ev(P, "document.body.innerText.match(/[^\\n]*초기화[^\\n]*/)?.[0] || ''") or "")
        print(json.dumps({"state": "limit", "mode": cur, "reset": m.group(0) if m else "?"}, ensure_ascii=False))
        log(P[:8], "한도 · 모드", cur); sys.exit(6)


def send(P, text, files=()):
    sorry_check(P)
    limit_check(P)
    if files: upload(P, files)
    s = snap(P)
    r = ref(s, r'textbox "Gemini 프롬프트 입력"') or ref(s, r'textbox')
    if not r: raise SystemExit("입력칸이 없다")
    before = queries(P)
    throttle()
    orca("fill", "--page", P, "--element", r, "--value", text)
    time.sleep(1)
    orca("keypress", "--page", P, "--key", "Enter")
    for _ in range(10):
        time.sleep(3)
        if queries(P) > before: break
    after = queries(P)
    if after <= before: raise SystemExit("보내기 실패(메시지가 안 올라감)")
    log(P[:8], f"보냄 {len(text)}자 · 파일 {len(files)}")
    return after


STAT = ("(() => { const rs=document.querySelectorAll('model-response'); const t=(rs[rs.length-1]?.innerText||'');"
        " const busy=!![...document.querySelectorAll('button')].find(b=>/대답 생성 중지|중지|Stop/.test(b.getAttribute('aria-label')||''));"
        " return JSON.stringify({n: rs.length, q: document.querySelectorAll('user-query').length, busy, len: t.length, tail: t.slice(-300)}) })()")
LIMIT = r"한도에 도달|사용량 한도|할당량|한도가 재설정|limit reached|try again later|다시 시도해 주세요"


def wait(P, most=1800):
    t0 = time.time(); last_len = -1; still = 0
    while time.time() - t0 < most:
        sorry_check(P)
        st = json.loads(ev(P, STAT) or "{}")
        if not st.get("busy") and st.get("n", 0) >= st.get("q", 1):
            if st.get("len") == last_len: still += 1
            else: still = 0
            last_len = st.get("len")
            if still >= 1:
                tail = st.get("tail", "")
                state = "limit" if re.search(LIMIT, tail) else ("error" if st.get("len", 0) < 40 else "done")
                if state == "done" and ev(P, LIMIT_BANNER) in (1, "1"):
                    state = "done_then_limit"  # 이 답은 받되, 다음 보내기 전에 한도 — 어느 모델이 썼는지 기록에 남긴다
                return {"state": state, "n": st.get("n"), "len": st.get("len"), "tail": tail.replace("\n", " ")[-200:]}
        time.sleep(15)
    st = json.loads(ev(P, STAT) or "{}")
    return {"state": "busy", "n": st.get("n"), "len": st.get("len"), "tail": st.get("tail", "").replace("\n", " ")[-200:]}


def grab(P, out, append=False, index=-1):
    js = ("(() => { const rs=[...document.querySelectorAll('model-response')]; const r=rs.at(%d); if(!r) return JSON.stringify({err:'답 없음'});"
          " const cs=[...r.querySelectorAll('code-block code, pre code, code-block pre')];"
          " const seen=new Set(); const parts=[]; for (const c of cs) { const t=c.innerText; if (t && !seen.has(t)) { seen.add(t); parts.push(t); } }"
          " return JSON.stringify({blocks: parts.length, text: parts.length ? parts.join('\\n\\n') : r.innerText}) })()") % index
    d = json.loads(ev(P, js) or "{}")
    if d.get("err"): raise SystemExit(d["err"])
    text = d["text"].rstrip() + "\n"
    p = Path(out); p.parent.mkdir(parents=True, exist_ok=True)
    if append and p.exists():
        prev = p.read_text(encoding="utf-8").rstrip()
        text = prev + "\n\n" + text
    p.write_text(text, encoding="utf-8")
    return {"blocks": d["blocks"], "chars": len(d["text"]), "file": str(p), "Q": len(re.findall(r"^Q ", text, re.M))}


def where(P):
    return {"url": ev(P, "location.href"), "queries": queries(P), "mode": (re.search(r'현재 ([^"]*?) 모드', snap(P)) or [None, "?"])[1]}


def open_chat(P, cid):
    sorry_check(P)
    if (ev(P, "location.href") or "").split("?")[0].endswith("/app/" + cid): return True
    ev(P, OPEN_MENU)
    throttle()
    ok = ev(P, f"(()=>{{const a=document.querySelector('a[href$=\"/app/{cid}\"]'); if(!a) return 0; a.click(); return 1}})()")
    if ok not in (1, "1"):
        ev(P, f"(()=>{{history.pushState({{}}, '', '/u/1/app/{cid}'); window.dispatchEvent(new PopStateEvent('popstate', {{state:{{}}}})); return 1}})()")
    for _ in range(24):
        time.sleep(5)
        sorry_check(P)
        if cid in (ev(P, "location.href") or "") and queries(P) > 0: return True
    return False


def main():
    a = sys.argv[1:]
    if len(a) < 2: print(__doc__ or open(__file__, encoding="utf-8").read()[:1500]); sys.exit(2)
    cmd, P = a[0], a[1]
    if cmd == "mode": out = {"mode": mode(P)}
    elif cmd == "new": out = {"mode": new_chat(P), "queries": queries(P)}
    elif cmd == "send": out = {"answer_index": send(P, Path(a[2]).read_text(encoding="utf-8"), a[3:])}
    elif cmd == "wait": out = wait(P, int(a[2]) if len(a) > 2 else 1800)
    elif cmd == "grab":
        idx = int(a[a.index("--index") + 1]) if "--index" in a else -1
        out = grab(P, a[2], "--append" in a, idx)
    elif cmd == "where": out = where(P)
    elif cmd == "open": out = {"ok": open_chat(P, a[2])}
    else: raise SystemExit("모르는 명령")
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
