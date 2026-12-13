# 앱 안에서 '새 채팅'을 눌러(페이지 새로 열기 없음) 글 메시지 하나를 보낸다. zip 올리기 없음.
# usage: HP=<page> python -I newchat2.py <prompt file> [...]   → 새 채팅 id를 newchats.txt에 적는다
import json, os, re, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
S = Path(r"C:/Users/azlsh/AppData/Local/Temp/claude/16295c3866fd3641/9f34dff7-448c-460a-ab0a-27a96e6b0ecc/scratchpad/gem")
import importlib.util
spec = importlib.util.spec_from_file_location("hv", S / "harvest2.py"); hv = importlib.util.module_from_spec(spec); spec.loader.exec_module(hv)

for pf in sys.argv[1:]:
    text = Path(pf).read_text(encoding="utf-8")
    hv.sorry_check()
    hv.ev(hv.OPEN_MENU)
    hv.throttle()
    ok = hv.ev("(()=>{const a=[...document.querySelectorAll('a')].find(a=>a.getAttribute('aria-label')==='새 채팅'); if(!a) return 0; a.click(); return 1})()")
    time.sleep(6)
    if ok not in (1, "1") or hv.num(hv.ev("document.querySelectorAll('user-query').length")) != 0:
        hv.log(Path(pf).name, "새 채팅 못 엶"); continue
    if not hv.send(text):
        hv.log(Path(pf).name, "보내기 실패"); continue
    for _ in range(12):
        time.sleep(5)
        u = hv.ev("location.href") or ""
        m = re.search(r"/app/([0-9a-f]{16})", u)
        if m: break
    cid = m.group(1) if m else "?"
    with open(S / "newchats.txt", "a", encoding="utf-8") as f:
        f.write(f"{Path(pf).stem} {cid}\n")
    hv.log(f"새 채팅 {Path(pf).stem} → {cid}")
