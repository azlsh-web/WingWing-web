  /* ---------------- 펫쌤: the explanation cards (the chat is in 49-petchat.js, the snacks in 49-snack.js) ----------------
     PET (src/pet.js + emphasis.js + lecture-examples.js, joined by build.js) = {unit id: [{key, t?, s, e, x, c, p, em: [{k, text}], ex: [text]}]} in note
     order: one card per sub-concept (a 1·2장 topic, a 3·4장 unit). s one-liner · e 쉬운 설명 · x 예를 들면 · c 헷갈리기 쉬운 점 · p 시험 포인트 ·
     em what the lectures said (k: exam 시험 언급 · stress 강조 · plus 수업 보충 · skip 생략) · ex 수업 속 예시.
     Each box has a 펫쌤 button of its own (20-render.js boxBtn): on, that box has its cards beside it (areas 6 and 9, between its 내 노트 and its 예제).
     petSync() runs after every renderMain and keeps the page's facts (petPage) and the 펫쌤 chat's box (when it is open) up to date; a 도전 only rests the walking 펫쌤.
     What is remembered (PET_KEY): the skin. */
  const PET_KEY = "bio-midterm-workbook-pet-v1";
  const PET_SKINS = [["cat", "고양이쌤"], ["dog", "강아지쌤"], ["owl", "부엉이쌤"], ["cell", "세포쌤"], ["turtle", "거북이쌤"], ["fox", "여우쌤"], ["bear", "곰쌤"], ["dolphin", "돌고래쌤"]];
  const PET_TAG = { exam: "시험 언급", stress: "강조", plus: "수업 보충", skip: "생략", drill: "연습반 강조" };   // drill: 연습반(보충 수업) 기출 풀이에서 짚은 것 (2026-10-15)
  const PET_SAY = {
    rest: "도전 중에는 펫쌤이 쉬어요. 막히면 카드의 ▤ 컨닝을 써 보세요.",
    idle: "개념 페이지를 열면 그 개념을 쉽게 설명해 줄게요",
    none: "이 개념은 아직 설명 카드가 없어요. 아래에서 직접 물어봐도 돼요."
  };
  const PETK = {};                         // card key → card (with u: its unit's id)
  Object.keys(PET).forEach(uid => PET[uid].forEach(c => { c.u = uid; PETK[c.key] = c; }));
  const petS = { open: false, skin: "cat", x: null, y: null };       // what is remembered
  (function loadPet() {
    const c = loadJSON(PET_KEY);
    if (!c || typeof c !== "object") return;
    petS.open = c.open === true;
    if (PET_SKINS.some(([id]) => id === c.skin)) petS.skin = c.skin;
    if (Number.isFinite(c.x) && Number.isFinite(c.y)) { petS.x = c.x; petS.y = c.y; }
  })();
  const petSave = () => saveJSON(PET_KEY, petS);
  let petPage = null;                      // what the page offers now: {key, rest | idle | {d, cards, label, group}}

  /* ---- the eight faces: inline SVG on one 64×64 board, coloured by theme tokens only (CSS .pv-*), eyes blink, closed eyes when resting ---- */
  const PET_FACE = {
    cat: `<g class="pv-ea pv-l"><path class="pv-f" d="M10 31 11.5 9Q12 7 13.8 8L28 16.5z"/><path class="pv-i" d="M14.6 24 15.6 13.2 23.4 18.4z"/></g>` +
      `<g class="pv-ea pv-r"><path class="pv-f" d="M54 31 52.5 9Q52 7 50.2 8L36 16.5z"/><path class="pv-i" d="M49.4 24 48.4 13.2 40.6 18.4z"/></g>` +
      `<ellipse class="pv-f" cx="32" cy="37" rx="23" ry="20"/><circle class="pv-b" cx="16" cy="43.5" r="3.6"/><circle class="pv-b" cx="48" cy="43.5" r="3.6"/>` +
      `<g class="pv-eyes"><ellipse class="pv-k" cx="23.5" cy="35.5" rx="2.7" ry="3.5"/><ellipse class="pv-k" cx="40.5" cy="35.5" rx="2.7" ry="3.5"/><circle class="pv-h" cx="24.5" cy="34" r="1"/><circle class="pv-h" cx="41.5" cy="34" r="1"/></g>` +
      `<path class="pv-s pv-z" d="M19.6 36q3.9 3.6 7.8 0M36.6 36q3.9 3.6 7.8 0"/><path class="pv-n" d="M29.4 41h5.2L32 44.2z"/>` +
      `<path class="pv-s pv-mo" d="M32 44.2v1.5M32 45.7q-2.9 3.2-6 .6M32 45.7q2.9 3.2 6 .6"/><path class="pv-w" d="M8.5 40 2.5 38.5M8.5 44 3 45.5M55.5 40 61.5 38.5M55.5 44 61 45.5"/>`,
    dog: `<g class="pv-ea pv-l"><path class="pv-e" d="M15 20C4 19 2.5 36 5 46c1.6 6 8 5.4 11-1 2.6-5.5 3-14 2-24z"/></g><g class="pv-ea pv-r"><path class="pv-e" d="M49 20C60 19 61.5 36 59 46c-1.6 6-8 5.4-11-1-2.6-5.5-3-14-2-24z"/></g>` +
      `<ellipse class="pv-f" cx="32" cy="35" rx="20.5" ry="20"/><ellipse class="pv-m" cx="32" cy="43.5" rx="11" ry="8.5"/>` +
      `<g class="pv-eyes"><ellipse class="pv-k" cx="23.5" cy="31.5" rx="2.6" ry="3.3"/><ellipse class="pv-k" cx="40.5" cy="31.5" rx="2.6" ry="3.3"/><circle class="pv-h" cx="24.4" cy="30.2" r=".95"/><circle class="pv-h" cx="41.4" cy="30.2" r=".95"/></g>` +
      `<path class="pv-s pv-z" d="M19.8 32q3.7 3.4 7.4 0M36.8 32q3.7 3.4 7.4 0"/><ellipse class="pv-k" cx="32" cy="39.6" rx="4.3" ry="3"/>` +
      `<path class="pv-t pv-mo" d="M29.4 48q2.6 6 5.2 0z"/><path class="pv-s pv-mo" d="M32 42.5v2.6M32 45.1q-3 3.2-6 .5M32 45.1q3 3.2 6 .5"/>`,
    owl: `<g class="pv-ea pv-l"><path class="pv-f" d="M13 22 9 7Q8.6 5.4 10.2 6.2L24 14z"/></g><g class="pv-ea pv-r"><path class="pv-f" d="M51 22 55 7Q55.4 5.4 53.8 6.2L40 14z"/></g><ellipse class="pv-f" cx="32" cy="36" rx="23" ry="24"/>` +
      `<path class="pv-i" d="M32 59.5c-9 0-14-5.5-14-11 0-4.5 5.5-7 14-7s14 2.5 14 7c0 5.5-5 11-14 11z"/>` +
      `<circle class="pv-d" cx="22.5" cy="31" r="9.4"/><circle class="pv-d" cx="41.5" cy="31" r="9.4"/>` +
      `<g class="pv-eyes"><circle class="pv-k" cx="23.4" cy="31.6" r="4"/><circle class="pv-k" cx="40.6" cy="31.6" r="4"/><circle class="pv-h" cx="24.8" cy="30.2" r="1.3"/><circle class="pv-h" cx="42" cy="30.2" r="1.3"/></g>` +
      `<path class="pv-s pv-z" d="M16.6 31.5q5.9 5 11.8 0M35.6 31.5q5.9 5 11.8 0"/><path class="pv-bk" d="M28.4 38.5h7.2L32 45.2z"/>`,
    cell: `<circle class="pv-f" cx="32" cy="32" r="28.5"/><ellipse class="pv-og" cx="12.5" cy="41" rx="5.4" ry="3" transform="rotate(-28 12.5 41)"/><ellipse class="pv-og" cx="52" cy="22" rx="5.4" ry="3" transform="rotate(32 52 22)"/>` +
      `<circle class="pv-og" cx="49" cy="46.5" r="2.2"/><circle class="pv-og" cx="17" cy="19.5" r="2"/><circle class="pv-og" cx="21" cy="52" r="1.8"/><circle class="pv-e" cx="32" cy="31" r="16"/>` +
      `<circle class="pv-b" cx="23" cy="36" r="2.6"/><circle class="pv-b" cx="41" cy="36" r="2.6"/>` +
      `<g class="pv-eyes"><ellipse class="pv-k" cx="26.6" cy="29.5" rx="2.3" ry="3"/><ellipse class="pv-k" cx="37.4" cy="29.5" rx="2.3" ry="3"/><circle class="pv-h" cx="27.4" cy="28.3" r=".85"/><circle class="pv-h" cx="38.2" cy="28.3" r=".85"/></g>` +
      `<path class="pv-s pv-z" d="M23.4 30q3.2 3 6.4 0M34.2 30q3.2 3 6.4 0"/><path class="pv-s pv-mo" d="M27.8 36.2q4.2 4 8.4 0"/>`,
    turtle: `<path class="pv-f" d="M8 44C8 22 19 9 32 9s24 13 24 35c0 8.5-10.5 13.5-24 13.5S8 52.5 8 44z"/>` +
      `<path class="pv-i" d="M21.4 12.4Q32 19.4 42.6 12.4 37.6 9.4 32 9.4T21.4 12.4z"/><path class="pv-i" d="M10.4 29Q17.2 27.4 17.4 16.6 12.4 21.6 10.4 29z"/><path class="pv-i" d="M53.6 29Q46.8 27.4 46.6 16.6 51.6 21.6 53.6 29z"/>` +
      `<path class="pv-w" d="M10.2 29.6Q32 25.2 53.8 29.6"/><path class="pv-i" d="M18 53.4Q20 45 32 45t14 8.4Q40.5 57 32 57t-14-3.6z"/>` +
      `<circle class="pv-b" cx="16.5" cy="41.5" r="3.6"/><circle class="pv-b" cx="47.5" cy="41.5" r="3.6"/>` +
      `<g class="pv-eyes"><ellipse class="pv-k" cx="23.5" cy="35.5" rx="2.6" ry="3.3"/><ellipse class="pv-k" cx="40.5" cy="35.5" rx="2.6" ry="3.3"/><circle class="pv-h" cx="24.4" cy="34.2" r=".95"/><circle class="pv-h" cx="41.4" cy="34.2" r=".95"/></g>` +
      `<path class="pv-s pv-z" d="M19.8 36q3.7 3.4 7.4 0M36.8 36q3.7 3.4 7.4 0"/><circle class="pv-k" cx="30.4" cy="39.8" r=".85"/><circle class="pv-k" cx="33.6" cy="39.8" r=".85"/>` +
      `<path class="pv-s pv-mo" d="M27.6 43q4.4 3.6 8.8 0"/>`,
    fox: `<g class="pv-ea pv-l"><path class="pv-f" d="M13 31 12 8.6Q12.2 6.4 14.2 7.5L29.5 17.5z"/><path class="pv-d" d="M15.8 25.5 15.5 12.6 24.8 18.8z"/></g>` +
      `<g class="pv-ea pv-r"><path class="pv-f" d="M51 31 52 8.6Q51.8 6.4 49.8 7.5L34.5 17.5z"/><path class="pv-d" d="M48.2 25.5 48.5 12.6 39.2 18.8z"/></g>` +
      `<path class="pv-f" d="M32 15C44 15 51 24 56 38.5 51 51 42 57.5 32 57.5S13 51 8 38.5C13 24 20 15 32 15z"/>` +
      `<path class="pv-d" d="M8.8 39Q20.5 37.2 32 45.6 43.5 37.2 55.2 39 50.4 50.6 42 56 37 57.4 32 57.4T22 56Q13.6 50.6 8.8 39z"/>` +
      `<path class="pv-o" d="M32 15C44 15 51 24 56 38.5 51 51 42 57.5 32 57.5S13 51 8 38.5C13 24 20 15 32 15z"/>` +
      `<path class="pv-s" d="M19.4 29.6l6.2 2.1M44.6 29.6l-6.2 2.1"/><circle class="pv-b" cx="17" cy="42.5" r="3.4"/><circle class="pv-b" cx="47" cy="42.5" r="3.4"/>` +
      `<g class="pv-eyes"><ellipse class="pv-k" cx="24" cy="36" rx="2.6" ry="3.2"/><ellipse class="pv-k" cx="40" cy="36" rx="2.6" ry="3.2"/><circle class="pv-h" cx="24.9" cy="34.8" r=".95"/><circle class="pv-h" cx="40.9" cy="34.8" r=".95"/></g>` +
      `<path class="pv-s pv-z" d="M20.3 36.4q3.7 3.2 7.4 0M36.3 36.4q3.7 3.2 7.4 0"/><path class="pv-k" d="M29.3 43.6h5.4L32 46.6z"/>` +
      `<path class="pv-s pv-mo" d="M32 46.6v1.2M32 47.8q-2.6 2.8-5.4.4M32 47.8q2.6 2.8 5.4.4"/>`,
    bear: `<g class="pv-ea pv-l"><circle class="pv-f" cx="14.5" cy="16" r="8"/><circle class="pv-i" cx="14.5" cy="16" r="4.2"/></g><g class="pv-ea pv-r"><circle class="pv-f" cx="49.5" cy="16" r="8"/><circle class="pv-i" cx="49.5" cy="16" r="4.2"/></g>` +
      `<ellipse class="pv-f" cx="32" cy="36" rx="23" ry="21"/><ellipse class="pv-i" cx="32" cy="45" rx="10.5" ry="8"/>` +
      `<circle class="pv-b" cx="15.5" cy="41.5" r="3.6"/><circle class="pv-b" cx="48.5" cy="41.5" r="3.6"/>` +
      `<g class="pv-eyes"><circle class="pv-k" cx="23" cy="33" r="2.9"/><circle class="pv-k" cx="41" cy="33" r="2.9"/><circle class="pv-h" cx="23.9" cy="31.9" r=".95"/><circle class="pv-h" cx="41.9" cy="31.9" r=".95"/></g>` +
      `<path class="pv-s pv-z" d="M19.3 33.4q3.7 3.4 7.4 0M37.3 33.4q3.7 3.4 7.4 0"/><path class="pv-k" d="M28.4 40.4q3.6-1.8 7.2 0-1 3.1-3.6 3.8-2.6-.7-3.6-3.8z"/>` +
      `<path class="pv-s pv-mo" d="M32 44.2v1.6M32 45.8q-2.8 3-5.8.6M32 45.8q2.8 3 5.8.6"/>`,
    dolphin: `<circle class="pv-f" cx="32" cy="33" r="26"/><path class="pv-m" d="M13.4 50.2Q21 41.6 32 41.6t18.6 8.6Q43 58.8 32 58.8t-18.6-8.6z"/>` +
      `<circle class="pv-o" cx="32" cy="33" r="26"/><path class="pv-w" d="M22 34.6q10-5.6 20 0M29 52q3 1.6 6 0"/>` +
      `<circle class="pv-b" cx="14.5" cy="39.5" r="3.6"/><circle class="pv-b" cx="49.5" cy="39.5" r="3.6"/>` +
      `<g class="pv-eyes"><ellipse class="pv-k" cx="23" cy="28.5" rx="2.6" ry="3.2"/><circle class="pv-h" cx="23.9" cy="27.3" r=".95"/><path class="pv-s" d="M38 29.4q3-3.4 6 0"/></g>` +
      `<path class="pv-s pv-z" d="M19.6 29q3.4 3.2 6.8 0M37.6 29q3.4 3.2 6.8 0"/><path class="pv-s pv-mo" d="M22.6 41.2q9.4 7.2 18.8 0"/>`
  };
  /* How a face moves (CSS .pv-*, shell.html): .pv-body breathes, .pv-act inside it is the whole face's move (a hop, a tilt …), .pv-ea are the ears.
     Alone it breathes and blinks. rest: eyes closed, slow breath (a 도전). still: holds still (the 펫쌤 button of each box: there are many; it greets
     on hover). mood: think (a question not answered yet: looks up, head tilted) · joy (just right: ^^ eyes, two hops) · pat (just wrong: eyes shut, nods
     as if patting) · do (its own move once: ears, a turn, a duck …, the 목차 펫쌤 stops for it) · tilt · walk (steps) · held (being dragged).
     Each face blinks out of step with the others. */
  function petFace(skin, rest, still, mood, held) {
    const k = PET_FACE[skin] ? skin : "cat";
    return `<svg class="pv pv-${k}${rest ? " is-rest" : ""}${still ? " is-still" : ""}${mood ? " is-" + mood : ""}" viewBox="0 0 64 64" aria-hidden="true" focusable="false" style="--bd:-${(Math.random() * 5).toFixed(1)}s">` +
      `<g class="pv-body"><g class="pv-act">${held ? PET_LIMBS : ""}${PET_FACE[k]}${held ? petHeldFace(k) : ""}${PET_EMO_MOODS.includes(mood) ? petEmoFace(k, mood) : ""}</g></g></svg>`;
  }
  /* 같이 풀기's 이모티콘 (2026-10-11 사용자), moods of their own: thumbs 따봉 (^^ eyes, a wide open smile, a paw with its thumb up, a sparkle) ·
     smirk 얄밉게 비웃기 (half-shut eyes looking aside, one brow up, a crooked grin, ㅋㅋ) · cry 귀엽게 울기 (eyes squeezed shut, tears dropping, a wobbly mouth) ·
     pout 새침하게 화내기 (brows down, a side glance, puffed cheeks, a pursed mouth, an anger mark). Drawn on each face where its eyes and mouth are (PET_HOLD);
     the face's own eyes and mouth give way (CSS .pv.is-thumbs …). */
  const PET_EMO_MOODS = ["thumbs", "smirk", "cry", "pout"];
  function petEmoFace(k, mood) {
    const [lx, y, rx, my] = PET_HOLD[k] || PET_HOLD.cat;
    const lid = (x, dx) => `<path class="pv-s" d="M${x - 3.4} ${y - 0.4}h6.8"/><path class="pv-k" d="M${x - 2.5 + dx} ${y - 0.4}h5a2.5 2.5 0 0 1-5 0z"/>`;
    if (mood === "thumbs") return `<g class="pv-emo"><path class="pv-s" d="M${lx - 3.3} ${y + 1}q3.3-3.8 6.6 0M${rx - 3.3} ${y + 1}q3.3-3.8 6.6 0"/>` +
      `<path class="pv-tg" d="M26.4 ${my - 1.2}h11.2a5.6 5.6 0 0 1-11.2 0z"/>` +
      `<g class="pv-thumb"><rect class="pv-hf" x="46.5" y="31" width="6.4" height="15" rx="3.2"/><rect class="pv-hf" x="44" y="42" width="15" height="13" rx="4.2"/><path class="pv-s" d="M44.6 47h6.2M44.6 51h6.2"/></g>` +
      `<path class="pv-spark" d="M59 25.5l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z"/></g>`;
    if (mood === "smirk") return `<g class="pv-emo">${lid(lx, 1.4)}${lid(rx, 1.4)}<path class="pv-s" d="M${rx - 3.2} ${y - 6.6}q3.2-2.8 6.6-.6"/>` +
      `<path class="pv-s" d="M27 ${my - 0.4}q6 2.6 10.6-2.6"/><path class="pv-s" d="M37.6 ${my - 3}l.9 1.6"/>` +
      `<text class="pv-tx" x="45" y="13">ㅋ</text><text class="pv-tx pv-tx2" x="53" y="22">ㅋ</text></g>`;
    if (mood === "cry") return `<g class="pv-emo"><path class="pv-s" d="M${lx - 3.4} ${y + 0.8}q3.4-3 6.8 0M${rx - 3.4} ${y + 0.8}q3.4-3 6.8 0"/>` +
      `<path class="pv-tear" d="M${lx} ${y + 3}q-2.2 3.4-2.2 4.8a2.2 2.2 0 0 0 4.4 0q0-1.4-2.2-4.8z"/><path class="pv-tear pv-tear2" d="M${rx} ${y + 3}q-2.2 3.4-2.2 4.8a2.2 2.2 0 0 0 4.4 0q0-1.4-2.2-4.8z"/>` +
      `<path class="pv-s" d="M27.4 ${my + 1.4}q1.15-2 2.3 0t2.3 0 2.3 0 2.3 0"/></g>`;
    if (mood === "pout") return `<g class="pv-emo"><path class="pv-s" d="M${lx - 3.8} ${y - 7}l6.4 2.4M${rx + 3.8} ${y - 7}l-6.4 2.4"/>${lid(lx, -1.6)}${lid(rx, -1.6)}` +
      `<circle class="pv-puff" cx="${lx - 5}" cy="${my - 3.5}" r="4.6"/><circle class="pv-puff" cx="${rx + 5}" cy="${my - 3.5}" r="4.6"/>` +
      `<path class="pv-s" d="M31 ${my - 2.6}q2.6 1.1 0 2.2q2.6 1.1 0 2.2"/>` +
      `<path class="pv-ang" d="M51 7.5q2.4 2.6 0 5.2M53.5 5q2.6 2.4 5.2 0M61.2 7.5q-2.4 2.6 0 5.2M53.5 15.2q2.6-2.4 5.2 0"/></g>`;
    return "";
  }
  /* held (the 목차 펫쌤 being carried, mood "held"): arms and legs come out from behind the face and flail, the eyes squeeze to > <, the mouth wobbles,
     a drop of sweat. Only the 목차 펫쌤 has them (petFace's held). Each limb is an outline stroke with a fill stroke on it, its root under the face. */
  const petLimb = (side, d) => `<g class="pv-lm pv-${side}"><path class="pv-lo" d="${d}"/><path class="pv-lf" d="${d}"/></g>`;
  const PET_LIMBS = `<g class="pv-limbs">${petLimb("al", "M11 42 3.5 46.5")}${petLimb("ar", "M53 42 60.5 46.5")}${petLimb("ll", "M26 53 24 61.5")}${petLimb("lr", "M38 53 40 61.5")}</g>`;
  // where each face's eyes (left x, y, right x) and mouth (y) are
  const PET_HOLD = { cat: [23.5, 35.5, 40.5, 46.5], dog: [23.5, 31.5, 40.5, 46], owl: [23.4, 31.6, 40.6, 49], cell: [26.6, 29.5, 37.4, 37.5], turtle: [23.5, 35.5, 40.5, 44.5],
    fox: [24, 36, 40, 49], bear: [23, 33, 41, 47], dolphin: [23, 28.5, 41, 42.5] };
  function petHeldFace(k) {
    const [lx, y, rx, my] = PET_HOLD[k];
    return `<g class="pv-hold"><path class="pv-s" d="M${lx - 2.4} ${y - 2.8}l3.8 2.8-3.8 2.8M${rx + 2.4} ${y - 2.8}l-3.8 2.8 3.8 2.8"/>` +
      `<path class="pv-s" d="M27.5 ${my}q1.1-1.8 2.25 0t2.25 0 2.25 0 2.25 0"/><path class="pv-sw" d="M53 15q-2.8 3.8-2.8 5.6a2.8 2.8 0 0 0 5.6 0q0-1.8-2.8-5.6z"/></g>` +
      // put down (mood "tease", a moment): 메롱 — the left eye winks shut, the right one stays open, the tongue sticks out under a flat grin
      `<g class="pv-tease"><path class="pv-s" d="M${lx - 3.2} ${y + 0.6}q3.2-3.4 6.4 0"/><circle class="pv-k" cx="${rx}" cy="${y}" r="2.7"/><circle class="pv-h" cx="${rx + 0.9}" cy="${y - 1.2}" r=".95"/>` +
      `<path class="pv-tg" d="M28.6 ${my - 0.6}h6.8v3.4a3.4 3.4 0 0 1-6.8 0z"/><path class="pv-s" d="M26.4 ${my - 0.6}h11.2M32 ${my}v2.6"/></g>` +
      // petted (mood "petted", a click anywhere): a hand strokes the top of its head, a heart floats up (the eyes are the ^^ of joy)
      `<g class="pv-petted"><g class="pv-hand"><rect x="21" y="-1" width="22" height="11" rx="5.5"/><circle cx="25.5" cy="10.6" r="3.2"/><circle cx="32" cy="11.4" r="3.2"/><circle cx="38.5" cy="10.6" r="3.2"/></g>` +
      `<path class="pv-heart" d="M54 12.4c-1.7-3.2-6.4-2.1-5.3 1.5.7 2.1 5.3 4.9 5.3 4.9s4.6-2.8 5.3-4.9c1.1-3.6-3.6-4.7-5.3-1.5z"/></g>`;
  }
  /* A question's number (예제 ck-no, 유제 q-star) is 펫쌤 thinking until it is answered (and not bookmarked), reacts to the answer for a moment
     (joy / pat), then turns into its circle (green / red rim, yellow = 책갈피; the 도전창 draws the plain circle: its 펫쌤 is area 2's, 44-runprog.js).
     petReact(id, ok, redraw): the reaction starts (the caller draws the card right after); redraw() puts the circle back when it ends.
     petMood(id, open): the mood the number has now ("" = the circle). */
  const PET_REACT_MS = 1700;
  let petReacting = {};                    // question id → {ok, until}
  function petReact(id, ok, redraw) {
    const until = Date.now() + PET_REACT_MS;
    petReacting[id] = { ok: !!ok, until };
    setTimeout(() => {
      if (!petReacting[id] || petReacting[id].until !== until) return;
      delete petReacting[id];
      try { redraw(); } catch (e) { /* the card is gone */ }
    }, PET_REACT_MS);
  }
  function petMood(id, open) {
    const r = petReacting[id];
    if (r && r.until > Date.now()) return r.ok ? "joy" : "pat";
    return open ? "think" : "";
  }
  // the number button's inside: the face with the number on its corner, or the circle (ring) with the number in it
  const petNumIn = (mood, no, star) => (mood ? `${petFace(petS.skin, false, false, mood)}<span class="ck-pn">${no}</span>` : `${star}<span>${no}</span>`);
  const petName = () => (PET_SKINS.find(([id]) => id === petS.skin) || PET_SKINS[0])[1];      // this pet's own name (the skin's)
  const petResting = () => !!petPage && petPage.rest === true;

  /* ---- which cards the page has ---- */
  // the box a card explains (what notesBox gets)
  function petCardBox(c) {
    const u = unitById[c.u], t = c.t && ((u && u.topics) || []).find(x => x.name === c.t);
    return t ? { ch: u.ch, unit: u.id, topic: t.id } : { ch: u && u.ch, unit: c.u };
  }
  // the cards of a box, in note order: an N.M.K's units', a topic's one, a unit's all. A unit's card explains the whole unit, so each box of a unit cut into boxes shows it
  // (a 들어가며 piece of such a unit does not), titled by the box it is in (lt); a unit inside a box of another has its cards in the box that holds it.
  // a 들어가며 box's own 펫쌤 card (card.ip, intro-pet.js by build.js: 2026-10-14 사용자): what this N.M.K is about, tied to what came before and after
  const ipCards = (card, u, lt) => (card && card.ip ? [{ key: "ip-" + card.ip.code, u, ip: card.ip, s: card.ip.s, lt }] : []);
  // its flow: an N.M.K's ■ in reading order, or (a chapter's card, code "5") the chapter's N.M.K one step at a time; an N.M.K with no ■ has none
  const ipFlowLab = ip => (ip.code.includes(".") ? "읽는 순서" : "한 단계씩 따라가기");
  function petCardsOfLeaf(l) {
    return l.srcs.flatMap(s => {
      const list = PET[s.u] || [], u = unitById[s.u], card = CARDS[s.u][s.k];
      if (s.t !== undefined) {
        const topic = u && u.topics && u.topics[s.t];
        return topic ? list.filter(c => c.t === topic.name) : []; // 교재 보충으로만 생긴 새 주제에는 기존 펫쌤 카드가 없음
      }
      if (s.part) return hasTopics(u) ? [] : list;
      return [...ipCards(card, s.u, leafFull(l)), ...[...(card.nopet ? [] : list), ...(card.hosts || []).flatMap(h => PET[h] || [])].map(c => ({ ...c, lt: leafFull(l) }))];
    });
  }
  // the cards of several boxes together (a unit cut into boxes has its cards in each of them: a page of several boxes lists each card once)
  const petCardsOfLeaves = ls => ls.flatMap(petCardsOfLeaf).filter((c, i, a) => a.findIndex(x => x.key === c.key) === i);
  // a topic's card is titled by the book's ■ (the first topic of a leaf); the others keep their Notion name
  const petTitleOf = c => {
    const u = unitById[c.u], i = c.t && u && hasTopics(u) ? u.topics.findIndex(x => x.name === c.t) : -1, l = i >= 0 ? leafOfSrc[`t:${u.id}:${i}`] : null;
    return l && l.kind === "item" && l.srcs[0].t === i ? l.name : null;
  };
  function petCardsFor(d) {
    if (d.multi) return petCardsOfLeaves(d.multi.map(k => leafByKey[k]).filter(Boolean));
    if (d.leaf && leafByKey[d.leaf]) return petCardsOfLeaf(leafByKey[d.leaf]);
    if (d.s) { const n = nmkByKey["s:" + d.s]; return n ? petCardsOfLeaves(n.leaves) : []; }
    const list = PET[d.unit] || [], card = d.card !== undefined && d.card !== "" && !hasTopics(unitById[d.unit]) && (CARDS[d.unit] || [])[+d.card];
    if (card) { const l = cardLeaf(d.unit, +d.card); return [...ipCards(card, d.unit, l ? leafFull(l) : "들어가며"), ...(card.nopet ? [] : list), ...(card.hosts || []).flatMap(h => PET[h] || [])]; }       // (a box of a unit: that box's cards)
    if (!d.topic) return list;
    const t = ((unitById[d.unit] || {}).topics || []).find(x => x.id === d.topic);
    return t ? list.filter(c => c.t === t.name) : [];
  }
  const petCardTitle = c => petTitleOf(c) || c.lt || c.t || (unitById[c.u] ? unitLabel(unitById[c.u]) : c.key);
  // a card as plain text, for the prompt (what the student has already been shown)
  function petCardText(c) {
    if (c.ip) return [`〈${petCardTitle(c)}〉`, `한 줄로: ${c.ip.s}`, `앞에서 이어서: ${c.ip.back}`, `큰 그림: ${c.ip.big}`, c.ip.flow.length ? `${ipFlowLab(c.ip)}: ${c.ip.flow.join(" / ")}` : "", `비유로 보면: ${c.ip.x}`, `다음으로: ${c.ip.next}`].filter(Boolean).join("\n");
    if (c.cmd) { const tx = h => String(h).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
      return [`〈${petCardTitle(c)}〉 명령어 표`, ...c.cmd.map(g => `${tx(g.h)}: ${g.rows.map(r => `${tx(r[0])} — ${tx(r[1])}`).join(" / ")}`)].join("\n"); }
    const em = (c.em || []).filter(m => m.k !== "drill").map(m => `${PET_TAG[m.k]}: ${m.text}`), dr = (c.em || []).filter(m => m.k === "drill").map(m => m.text);
    return [`〈${petCardTitle(c)}〉`, `한 줄 요약: ${c.s}`, `쉬운 설명: ${c.e}`, `예를 들면: ${c.x}`, `헷갈리기 쉬운 점: ${c.c}`, `시험 포인트: ${c.p}`,
      em.length ? `강의에서 교수님은: ${em.join(" / ")}` : "", dr.length ? `연습반 강조: ${dr.join(" / ")}` : "", (c.ex || []).length ? `수업 속 예시: ${c.ex.join(" / ")}` : ""].filter(Boolean).map(kxTex).join("\n");      // (미리 그린 수식은 TeX 글자로, 00-setup.js)
  }
  const askCards = d => petCardsFor(d).map(petCardText).join("\n\n");
  // what the current page shows the panel
  function petPageOf() {
    if (run && run.kind !== "one") return { key: "rest", rest: true };
    if (run) return { key: "idle:one", idle: true };
    const s = curScope();
    if (!s) return { key: "idle:none", idle: true };
    const key = "p:" + s.key;
    if (s.kind === "unit" && isExLeaf(s.leaf)) return { key: "idle:ex", idle: true };      // (a chapter's 연습문제: no notes)
    if (s.kind === "unit") return { key, d: boxPage(s).d, cards: petCardsOfLeaf(s.leaf), label: leafFull(s.leaf), group: false };
    const cards = petCardsOfLeaves(s.leaves);
    if (nmkSec(s)) return { key, d: { ch: s.ch, s: s.sec.code }, cards, label: `${s.sec.code} ${s.sec.name}`, group: false };
    const label = s.kind === "ch" ? `${chLab(chById[s.ch])} 전체` : s.kind === "subj" ? `${pageSubjName()} 전체` : `${s.sec.code} ${s.sec.name}`;
    return { key, d: { ch: s.ch, multi: s.leaves.filter(l => !isExLeaf(l)).map(l => l.key), label }, cards, label, group: true };      // the chat is about every box of the page
  }

  /* ---- drawing ---- */
  const petSay = (t, soft, key) => `<div class="pet-say${soft ? " is-soft" : ""}"><span${key ? ` data-tx="${key}"` : ""}>${esc(t)}</span></div>`;
  const petLab = (name, inner) => `<p class="pc-l">${name}</p>${inner}`;
  // data-tx: the card's texts can be marked (pet:<card key>:<part>, 50-marks.js): s one-liner · e x c p · m<i> lecture line · v<i> 수업 속 예시 · h title
  //   · 명령어 표 k<g>h its title, k<g>.<row>.<0|1> a cell (in a <span>: a memo goes under it inside the cell)
  function petBodyHtml(c) {
    const k = p => `pet:${c.key}:${p}`;
    if (c.ip) return petSay(c.ip.s, false, k("s")) + petLab("앞에서 이어서", `<p class="pc-t" data-tx="${k("b")}">${esc(c.ip.back)}</p>`) +
      petLab("큰 그림", `<p class="pc-t" data-tx="${k("g")}">${esc(c.ip.big)}</p>`) +
      (c.ip.flow.length ? petLab(ipFlowLab(c.ip), `<ol class="pc-flow">${c.ip.flow.map((t, i) => `<li data-tx="${k("f" + i)}">${esc(t)}</li>`).join("")}</ol>`) : "") +
      petLab("비유로 보면", `<p class="pc-t" data-tx="${k("x")}">${esc(c.ip.x)}</p>`) + petLab("다음으로", `<p class="pc-t" data-tx="${k("n")}">${esc(c.ip.next)}</p>`);
    // 실습 box: 개념창의 1. 2. … 제목마다 그 그림에 나온 명령어 표 (2026-10-15 사용자: 표는 돋보기에, 제목은 개념창 그대로)
    if (c.cmd) return c.cmd.map((g, gi) => `<p class="pc-l pc-cmd-h"><span data-tx="${k("k" + gi + "h")}">${g.h}</span></p><table class="pc-cmd"><thead><tr><th>명령어</th><th>하는 일</th></tr></thead><tbody>` +
      g.rows.map((r, ri) => `<tr>${[0, 1].map(j => `<td><span data-tx="${k(`k${gi}.${ri}.${j}`)}">${r[j]}</span></td>`).join("")}</tr>`).join("") + `</tbody></table>`).join("");
    return petSay(c.s, false, k("s")) + petLab("쉬운 설명", `<p class="pc-t" data-tx="${k("e")}">${esc(c.e)}</p>`) + petLab("예를 들면", `<p class="pc-t" data-tx="${k("x")}">${esc(c.x)}</p>`) +
      petLab("헷갈리기 쉬운 점", `<p class="pc-t" data-tx="${k("c")}">${esc(c.c)}</p>`) + petLab("시험 포인트", `<p class="pc-t" data-tx="${k("p")}">${esc(c.p)}</p>`) +
      // (연습반 강조 = drill: 강의 말씀과 따로 "연습반에서는" 아래에. 줄 키 m<i> 는 c.em 안의 자리 그대로)
      [["강의에서 교수님은", m => m.k !== "drill"], ["연습반에서는", m => m.k === "drill"]].map(([lab, keep]) => {
        const li = (c.em || []).map((m, i) => keep(m) ? `<li${m.k === "skip" ? ' class="is-skip"' : ""}><span class="pt pt-${m.k}">${PET_TAG[m.k]}</span><span data-tx="${k("m" + i)}">${esc(m.text)}</span></li>` : "").join("");
        return li ? petLab(lab, `<ul class="pc-ls">${li}</ul>`) : "";
      }).join("") +
      (c.ex && c.ex.length ? petLab("수업 속 예시", `<ul class="pc-ex">${c.ex.map((t, i) => `<li data-tx="${k("v" + i)}">${esc(t)}</li>`).join("")}</ul>`) : "");
  }
  // one card beside its box: the title, then the whole card (nothing folds)
  function petSideCard(c) {
    const u = unitById[c.u], kick = c.t && u && hasTopics(u) ? unitLabel(u) : "";
    return `<section class="pc ps-card">${ttsBtn("p:" + c.key, "이 설명")}<h4 class="ps-t">${kick ? `<span class="pc-k">${esc(kick)}</span>` : ""}<span data-tx="pet:${c.key}:h">${esc(petCardTitle(c))}</span></h4><div class="pc-b">${petBodyHtml(c)}</div></section>`;
  }
  // the side column of one box while 펫쌤 is on: its cards (renderUnit, 20-render.js)
  function petSide(l) {
    const cards = petCardsOfLeaf(l);
    return `<aside class="ex-side ps-side${cards.length ? "" : " is-empty"}" aria-label="${esc(petName())} · ${esc(leafName(l))}">` +
      (cards.length ? `<p class="ex-t">${esc(leafName(l))}</p>${cards.map(petSideCard).join("")}` : `<p class="ex-none">${esc(PET_SAY.none)}</p>`) + `</aside>`;
  }
  // classes that follow the state (rest)
  function petApply() {
    $("pet").classList.toggle("is-rest", petResting());
    walkSync();                            // 펫쌤 in the 목차 sleeps in a 도전 (49-petwalk.js)
  }
  // the page changed (renderMain): the 펫쌤 chat, when it is open, follows to the box the page (or in a 도전 the question) is about (49-petchat.js)
  function petSync() {
    petPage = petPageOf();
    petApply();
    pcSync();
  }

