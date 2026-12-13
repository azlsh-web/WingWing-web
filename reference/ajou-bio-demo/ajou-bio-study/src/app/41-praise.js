  /* ---------------- 도전: praise, and the countdown to the next question ----------------
     A question that is right on its first check in a 도전 (not 문제 보기) gets a praise line that varies (praiseText). With the setting on
     (look.auto seconds, chosen in the 테마 window: 0 = off) a countdown under it moves on to the next question by itself, the last one to the
     result screen. A touch, a key, the wheel, the tab going to the background, the 컨닝 window or its 멈추기 link stops it for good: the line then
     says that › goes on. It never starts after a wrong check or 정답 보기 (the praise only comes with a right first check). */
  const PRAISE = ["정답이에요!", "맞았어요!", "좋아요, 정확해요!", "완벽해요!", "잘했어요!"];
  let auto = null;           // the running countdown: {id, end, timer, tick}

  // The words: a 컨닝 on this question first, then how many first-try rights in a row, else one of five at random (never the same twice running).
  function praiseText(streak, peeked) {
    if (peeked) return "맞았어요! 컨닝한 건 비밀로 할게요.";
    if (streak >= 10) return `${streak}연속… 이 범위는 이제 내 거예요`;
    if (streak >= 5) return `${streak}연속! 오늘 컨디션 최고예요`;
    if (streak >= 3) return `${streak}연속 정답! 흐름 탔어요`;
    const pool = PRAISE.filter(t => t !== run.lastPraise);
    return (run.lastPraise = pool[Math.floor(Math.random() * pool.length)]);
  }
  // Called by check() on the first check of a question in a 도전 (before the card is drawn).
  function praiseStart(id, ok) {
    if (run.kind === "one") return;
    if (!ok) { run.streak = 0; return; }
    run.streak += 1;
    const secs = look.auto;
    run.praise[id] = { text: praiseText(run.streak, (run.peeks[id] || 0) > 0), secs, end: 0, stopped: false };
    if (secs > 0) autoArm(id, secs);
  }

  const autoLeft = () => Math.max(0, Math.ceil((auto.end - Date.now()) / 1000));
  function autoArm(id, secs) {
    autoStop();
    const end = Date.now() + secs * 1000;
    run.praise[id].end = end;
    auto = { id, end, timer: setTimeout(autoFire, secs * 1000), tick: setInterval(autoPaint, 250) };
  }
  // Ends the countdown quietly (leaving the question, the 도전 ending, a new countdown): the question's line stays as a plain one.
  function autoStop() {
    if (!auto) return;
    clearTimeout(auto.timer);
    clearInterval(auto.tick);
    const pr = run && run.praise[auto.id];
    if (pr) pr.stopped = true;
    auto = null;
  }
  // Time is up: on to the next question (or the result screen).
  function autoFire() {
    const a = auto;
    if (!a) return;
    clearTimeout(a.timer);
    clearInterval(a.tick);
    auto = null;
    if (run && !run.done && run.ids[run.i] === a.id) runGo(1);
  }
  // The user did something: stop, and change only the words in place. The card is not redrawn: a button pressed this very moment
  // (› itself, say) must still be there when its click arrives.
  function autoCancel() {
    if (!auto) return;
    autoStop();
    autoPaint();
  }
  function autoPaint() {
    const main = $("main");
    if (!main.querySelector) return;
    const line = main.querySelector(".q-auto"), bar = main.querySelector(".q-auto-bar");
    if (!line) return;
    if (auto) { const t = line.querySelector("[data-auto-t]"); if (t) t.textContent = `${autoLeft()}초 뒤 다음 문제`; return; }
    line.textContent = AUTO_HINT;
    if (bar && bar.remove) bar.remove();
  }
  const AUTO_HINT = " · 다음 문제 ›를 누르면 넘어가요";

  if (typeof document.addEventListener === "function") {
    const stopOnUser = () => { if (auto) autoCancel(); };
    ["pointerdown", "keydown", "wheel", "touchstart"].forEach(t => document.addEventListener(t, stopOnUser, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", () => { if (document.hidden) stopOnUser(); });
  }
