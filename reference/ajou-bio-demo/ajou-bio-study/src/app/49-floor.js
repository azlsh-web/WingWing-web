  /* ---------------- 펫쌤 바닥: what each 펫쌤 sits on, a low strip on a 60×18 board (2026-10-11 사용자: "부엉이면 둥지, 돌고래면 물") ----------------
     petFloorSvg(petId) → an inline <svg> of the 펫쌤's (a PET_SKINS id) own floor:
     고양이=방석 · 강아지=잔디밭 · 부엉이=둥지 · 세포=배양 접시 · 거북이=모래밭 · 여우=낙엽 더미 · 곰=그루터기 · 돌고래=물결.
     Coloured with the theme's tokens only (like the faces, 49-pet.js .pv-*), so every theme, the dark ones too, recolours it.
     Used under 펫쌤 on the 도전 진행도 (44-runprog.js .rp-floor: behind the dots, so the question's dot shows on it) and in the 설정 window's
     펫쌤 tiles (70-events.js: 펫쌤 + its floor + its snack, one little scene). */
  const PET_FLOOR_NAME = { cat: "방석", dog: "잔디밭", owl: "둥지", cell: "배양 접시", turtle: "모래밭", fox: "낙엽 더미", bear: "그루터기", dolphin: "물결" };
  function petFloorBody() {
    const C = (f, s) => `style="fill:${f === "none" ? "none" : `var(--${f})`};stroke:${s === "none" ? "none" : `var(--${s})`}"`;
    // a leaf lying flat (its midrib along it), for the fox's pile
    const leaf = (x, y, a, f, s) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M-6.4 0C-3.4-3.3 3.4-3.3 6.4 0C3.4 3.3-3.4 3.3-6.4 0z" ${C(f, s)}/><path d="M-6.4 0H5" ${C("none", s)}/></g>`;
    return {
      // a cushion: soft, its seam round the side, a tassel at each end
      cat: `<path d="M5 9.5C5 5.8 16 4.2 30 4.2S55 5.8 55 9.5v2.2c0 3.4-11 5.4-25 5.4S5 15.1 5 11.7z" ${C("stain-soft", "stain")}/>` +
        `<path d="M5.6 9.8C9 12.4 19 13.4 30 13.4S51 12.4 54.4 9.8" ${C("none", "stain")} opacity=".55"/><path d="M14 7.6l3.2.5M42.8 8.1l3.2-.5" ${C("none", "stain")}/>` +
        `<circle cx="4" cy="10.6" r="1.6" ${C("stain", "none")}/><circle cx="56" cy="10.6" r="1.6" ${C("stain", "none")}/>`,
      // a mound of grass, blades at both sides, two little flowers
      dog: `<path d="M3 15.5C6 9.5 18 7.6 30 7.6S54 9.5 57 15.5c-6 1.6-16 2.2-27 2.2S9 17.1 3 15.5z" ${C("ok-soft", "ok")}/>` +
        `<path d="M8 13.4l-1.4-5.2M10.4 12.6l.9-4.8M16.6 10.6l-1.4-5.4M19.2 10l.8-4.6M40.8 10l-.8-4.6M43.4 10.6l1.4-5.4M49.6 12.6l-.9-4.8M52 13.4l1.4-5.2" ${C("none", "ok")}/>` +
        `<circle cx="13.2" cy="9.4" r="1.5" ${C("warn", "none")}/><circle cx="46.8" cy="9.2" r="1.5" ${C("stain", "none")}/>`,
      // a nest: a woven bowl, twigs across it and a few sticking out
      owl: `<path d="M2.5 6.5C9 4 51 4 57.5 6.5C56.5 14 45 17.5 30 17.5S3.5 14 2.5 6.5z" ${C("hist", "wall")}/><path d="M2.5 6.5C10 9.6 50 9.6 57.5 6.5" ${C("none", "wall")}/>` +
        `<path d="M6 10.4l12 3.8M14 9.6l14 5.6M24 15.8l12-6.2M34 15.6l14-5.8M44 14.2l11-4.6M10 14.4l8-4.6M40 9.8l10 4.4M1 5l4.4 2.4M54.6 7.6L59 5M49 4.6l3.8 1.4" ${C("none", "wall")}/>`,
      // a petri dish: the glass rim, the agar in it, a few colonies
      cell: `<ellipse cx="30" cy="11.6" rx="26.5" ry="5.6" ${C("accent-soft", "accent")}/><ellipse cx="30" cy="11.2" rx="22.4" ry="3.9" ${C("warn-soft", "none")}/>` +
        `<path d="M9 8.4C15 6.7 23 6.1 30 6.1" ${C("none", "accent")} opacity=".5"/>` +
        `<circle cx="14.6" cy="11.4" r="1.4" ${C("pen-g", "none")}/><circle cx="19.4" cy="9.8" r=".9" ${C("pen-p", "none")}/><circle cx="44.6" cy="10.4" r="1.2" ${C("pen-p", "none")}/><circle cx="40.4" cy="12.8" r="1" ${C("pen-g", "none")}/>`,
      // a bank of sand, grains, a pebble and a starfish
      turtle: `<path d="M2 16C7 10 18 8.4 30 8.4S53 10 58 16c-7 1.4-17 1.9-28 1.9S9 17.4 2 16z" ${C("warn-soft", "wall")}/>` +
        `<g ${C("wall", "none")}><circle cx="13" cy="13" r=".6"/><circle cx="21" cy="11" r=".5"/><circle cx="39.6" cy="11.4" r=".5"/><circle cx="46" cy="14.2" r=".6"/><circle cx="25" cy="15.4" r=".5"/><circle cx="36" cy="15.6" r=".5"/></g>` +
        `<ellipse cx="51.6" cy="12.8" rx="2.6" ry="1.6" ${C("line-strong", "none")}/>` +
        `<path d="M8.6 9.6l.8 1.8 1.9.2-1.4 1.2.4 1.9-1.7-1-1.7 1 .4-1.9-1.4-1.2 1.9-.2z" ${C("hl-p", "pen-p")}/>`,
      // a heap of fallen leaves, three colours
      fox: `<ellipse cx="30" cy="15.2" rx="26" ry="2.6" ${C("line", "none")}/>` +
        leaf(16, 10.6, 25, "warn-soft", "warn") + leaf(44, 10.8, -25, "warn-soft", "warn") + leaf(9.6, 13.2, -15, "hist", "wall") + leaf(50.4, 13.2, 160, "bad-soft", "bad") +
        leaf(20.4, 14.6, 8, "bad-soft", "bad") + leaf(39.6, 14.8, 172, "hist", "wall") + leaf(30, 12.4, -6, "hist", "wall") + leaf(30, 15.6, 4, "warn-soft", "warn"),
      // a tree stump: its top with the rings, the bark side, two roots
      bear: `<path d="M1 16c1.4-.2 3-1.2 5-2.6M59 16c-1.4-.2-3-1.2-5-2.6" ${C("none", "wall")}/>` +
        `<path d="M6 8v5.4C6 16 17 17.6 30 17.6S54 16 54 13.4V8" ${C("wall", "wall")}/><path d="M12 11.8v3.4M21.4 12.6v4.2M38.6 12.6v4.2M48 11.8v3.4" ${C("none", "hist")} opacity=".7"/>` +
        `<ellipse cx="30" cy="8" rx="24" ry="4.4" ${C("hist", "wall")}/><ellipse cx="30" cy="8" rx="15" ry="2.7" ${C("none", "wall")}/><ellipse cx="30" cy="8" rx="7" ry="1.3" ${C("none", "wall")}/>`,
      // water: waves on top, a second ripple in it, drops flying off
      dolphin: `<path d="M1 9.5q3.6-3 7.25 0t7.25 0t7.25 0t7.25 0t7.25 0t7.25 0t7.25 0t7.25 0C59 14 47 17.6 30 17.6S1 14 1 9.5z" ${C("try-soft", "try")}/>` +
        `<path d="M8 13.4q2.6-2 5.2 0t5.2 0M41.6 13.6q2.6-2 5.2 0t5.2 0" ${C("none", "try")} opacity=".7"/>` +
        `<circle cx="4.6" cy="4.6" r=".9" ${C("try", "none")}/><circle cx="56" cy="4.2" r="1.1" ${C("try", "none")}/><circle cx="52.8" cy="2.2" r=".6" ${C("try", "none")}/>`
    };
  }
  function petFloorSvg(petId) {
    const B = petFloorBody(), k = B[petId] ? petId : "cat";
    return `<svg class="floor floor-${k}" viewBox="0 0 60 18" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${B[k]}</svg>`;
  }
  const petFloorName = petId => PET_FLOOR_NAME[petId] || PET_FLOOR_NAME.cat;
