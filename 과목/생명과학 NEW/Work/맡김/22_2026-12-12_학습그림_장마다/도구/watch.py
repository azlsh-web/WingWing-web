# 채팅마다 탭을 붙여 두고 지켜본다: 답이 끝나면 바로 그림을 꺼내고(네트워크 없음) 남은 게 있으면 곧장 "계속".
# 탭 하나에 채팅을 여럿 줄 세울 수 있다(앞 채팅을 다 받으면 다음 채팅으로 앱 안 이동).
# Google에 가는 동작은 채팅 맞추기와 "계속" 보내기뿐이고, 전역 throttle로 GAP초 이상 벌린다.
# usage: python -I watch.py <page>=<chat>[,<chat>...] ...
import json, re, subprocess, sys, time
from pathlib import Path
import importlib.util
S = Path(r"C:/Users/azlsh/AppData/Local/Temp/claude/16295c3866fd3641/9f34dff7-448c-460a-ab0a-27a96e6b0ecc/scratchpad/gem")
spec = importlib.util.spec_from_file_location("hv", S / "harvest2.py"); hv = importlib.util.module_from_spec(spec); spec.loader.exec_module(hv)
O = hv.O
WORKER = {"8": "ctx_6c714c76cc04", "9": "ctx_2aeae49c3f95", "12": "ctx_05299f993737", "14": "ctx_5856281d3379"}
STATUS = S / "watch_status.json"
import os
NOSEND = bool(os.environ.get("NOSEND"))  # 한도 걸렸을 때: 한 바퀴 받기만 하고 끝
common = (S.parent / "hand" / "common2.txt").read_text(encoding="utf-8")

pages = {}
state = {}
for a in sys.argv[1:]:
    page, cids = a.split("=")
    pages[page] = cids.split(",")
    for cid in pages[page]:
        state[cid] = {"page": page, "kind": None, "sent_n": -1, "done": False, "sends": 0, "note": "대기", "got": 0, "total": 0}


def handoff(ch, text):
    ctx = WORKER.get(ch)
    if not ctx: return
    f = S / f"_ho_{ch}.txt"; f.write_text(text, encoding="utf-8")
    subprocess.run([O, "orchestration", "send", "--to", f"dispatch:{ctx}", "--type", "handoff",
                    "--subject", f"{ch}장 새 그림 점검", "--body-file", str(f), "--json"], capture_output=True, timeout=60)


def save():
    out = {}
    for k, v in state.items():
        d = {x: v[x] for x in ("page", "done", "sends", "note", "got", "total")}
        if v["kind"]: d["ch"], d["tag"] = v["kind"][0], v["kind"][1]
        out[k] = d
    STATUS.write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding="utf-8")


def prompt_names(cid):
    """newchats.txt에 이 채팅으로 보낸 글이 있으면 (이름들, tag). 이름은 마지막 글, tag는 머리말 [결과_N장_tag]가 있는 가장 최근 글."""
    f = S / "newchats.txt"
    if not f.exists(): return None
    stems = [ln.split()[0] for ln in f.read_text(encoding="utf-8").splitlines() if ln.endswith(" " + cid)]
    names, tag = None, None
    for stem in reversed(stems):
        p = S / "prompts" / f"{stem}.txt"
        if not stem.startswith("r_") or not p.exists(): continue
        t = p.read_text(encoding="utf-8")
        if names is None:
            seen = []
            for ln in t.splitlines():
                m = re.match(r"\s*-\s*(i\d+-[a-z]\d+-\d+)\s*:", ln)
                if m and m.group(1) not in seen: seen.append(m.group(1))
            names = seen or None
        m = re.search(r"\[결과_\d+장_([^\]\s]+)\]", t)
        if m and tag is None: tag = m.group(1)
    return (names, tag) if names else None


def step(cid, st):
    hv.P = st["page"]
    cur = hv.ev("location.href") or ""
    if "/sorry/" in cur: hv.sorry_check()
    if cid not in cur:
        if not hv.open_chat(cid):
            st["note"] = "안 열림"; st["done"] = True; return
    s = json.loads(hv.ev(hv.STAT) or "{}")
    if s.get("busy"):
        st["note"] = "그리는 중"; return
    if st["kind"] is None:
        seen = json.loads(hv.ev("JSON.stringify([...document.querySelectorAll('model-response')].map(r=>r.innerText).join(' ').match(/i\\d+-[a-z]\\d+-\\d+/g)||[])") or "[]")
        st["kind"] = hv.classify(json.loads(hv.ev(hv.QUERIES) or "[]"), seen)
        if not st["kind"]:
            st["note"] = "종류 모름"; st["done"] = True; return
        # 다시 그리기 채팅은 보낸 글에 적은 이름이 기준이다(워커가 다시그릴것.txt를 새로 쓰면 바뀌니까)
        pn = prompt_names(cid)
        if pn: st["kind"] = (st["kind"][0], pn[1] or st["kind"][1], pn[0], st["kind"][3])
    ch, tag, names, mk = st["kind"]
    new, got = hv.harvest(cid, ch, tag, names, mk)
    rem = [n for n in names if n not in got]
    st["got"], st["total"] = len(got), len(names)
    if new: hv.log(f"[지킴] {ch}장 {tag}: 새로 {new} · 받음 {len(got)}/{len(names)}")
    if not rem:
        st["done"] = True; st["note"] = "다 받음"
        hv.log(f"[지킴] {ch}장 {tag}: 다 받음")
        handoff(ch, f"{ch}장 {tag} {len(names)}장을 모두 받았어요: 받은것/결과_{ch}장_대화에서_{tag}.zip. 점검해 주세요.\n\n{common}")
        return
    n_resp = hv.num(s.get("n", 0))
    tail = s.get("tail", "")
    if st["sent_n"] >= 0 and n_resp > st["sent_n"] and re.search(r"한도에 도달|사용량 한도|할당량|한도가 재설정", tail):
        m = re.search(r"(오전|오후)\s*\d+:\d+", tail)
        st["note"] = "한도" + (f" {m.group(0)}" if m else ""); return
    if NOSEND:
        st["note"] = "안 보냄(받기만)"; return
    if n_resp > st["sent_n"]:  # 내 마지막 말에 Gemini가 답을 끝냈다(처음엔 바로) → 계속
        msg = (f"계속. 아직 안 그린 그림이 {len(rem)}장 남았어 ({rem[0]} ~ {rem[-1]}, 목록 순서). 묻지 말고 그림 생성으로 이어서 그려. "
               f"zip·파일·코드는 쓰지 마. 이름 한 줄({rem[0]} 같은) → 그 그림 순서로 하나씩 채팅에 보여 줘. "
               f"그림 안에는 이름 글자를 쓰지 말고, 흰 바탕 일러스트로(책 사진처럼 말고). 이미 보여 준 그림은 다시 그리지 마.")
        if hv.send(msg):
            st["sent_n"] = n_resp; st["sends"] += 1; st["note"] = "계속 보냄"
            hv.log(f"[지킴] {ch}장 {tag}: 계속 보냄 (남은 {len(rem)})")
        else:
            st["note"] = "보내기 실패"
    else:
        st["note"] = "답 기다림"


t0 = time.time()
def add_more():
    """돌아가는 중에 채팅을 더한다: watch_add.txt에 page=chat 줄을 적으면 다음 바퀴에 붙인다(탭의 줄 뒤에 선다)."""
    f = S / "watch_add.txt"
    if not f.exists(): return
    lines = f.read_text(encoding="utf-8").split(); f.unlink()
    for a in lines:
        page, cid = a.split("=")
        if cid in state: continue
        pages.setdefault(page, []).append(cid)
        state[cid] = {"page": page, "kind": None, "sent_n": -1, "done": False, "sends": 0, "note": "대기", "got": 0, "total": 0}
        hv.log(f"[지킴] 채팅 더함 {cid[:6]} (탭 {page[:6]})")


while time.time() - t0 < 6 * 3600:
    hv.stop_check()
    add_more()
    alive = False
    for page, cids in pages.items():
        cid = next((c for c in cids if not state[c]["done"]), None)
        if not cid: continue
        alive = True
        try:
            step(cid, state[cid])
        except SystemExit:
            save(); raise
        except Exception as e:
            hv.log(f"[지킴] {cid[:6]} 오류 {e!r}"[:200])
    save()
    if not alive or NOSEND: break
    time.sleep(45)
hv.log("[지킴] 끝")
print(STATUS.read_text(encoding="utf-8"))
