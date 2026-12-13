  /* ---------------- 펫쌤 간식: one little snack per 펫쌤, drawn on a 24×24 board ----------------
     petSnackSvg(petId, size) → an inline <svg> of the snack the 펫쌤 (a PET_SKINS id: cat dog owl cell turtle fox bear dolphin) likes best:
     고양이=생선 · 강아지=뼈다귀 · 부엉이=생쥐 · 세포=포도당 · 거북이=상추 · 여우=베리 · 곰=꿀단지 · 돌고래=새우.
     The fills are the snack's own colours; the outline is currentColor (the text colour of the place it sits in), so it shows in every theme, the dark ones too.
     Used by the chat's send button (49-petchat.js) and by the 도전 진행도 (the snack on the next question's dot). */
  function petSnackBody() {
    return {
    // a fish swimming left: body, tail, fin, eye
    cat: `<path d="M2.6 12c2.6-4.6 8.2-6 12.4-3.2L21.4 5.6v12.8l-6.4-3.2C10.8 18 5.2 16.6 2.6 12z" fill="#7fb4dd"/><path d="M9.5 7.6c1.6 2.6 1.6 6.2 0 8.8" fill="none"/><path d="M12 8.2l2.4-3.2 1 3.6z" fill="#5f98c4"/><circle cx="6.4" cy="11.2" r="1" fill="currentColor" stroke="none"/>`,
    // a bone slanted across the board
    dog: `<g transform="rotate(-38 12 12)"><circle cx="4.9" cy="9.2" r="2.5" fill="#f6ecd2"/><circle cx="4.9" cy="14.8" r="2.5" fill="#f6ecd2"/><circle cx="19.1" cy="9.2" r="2.5" fill="#f6ecd2"/><circle cx="19.1" cy="14.8" r="2.5" fill="#f6ecd2"/><rect x="5" y="10.2" width="14" height="3.6" fill="#f6ecd2" stroke="none"/><path d="M6.6 10.2h10.8M6.6 13.8h10.8" fill="none"/></g>`,
    // a mouse: round body, two ears, a tail
    owl: `<path d="M18.6 16.4c2.2.2 3.2-1.6 2.6-3.2" fill="none"/><ellipse cx="11.6" cy="14.2" rx="7.6" ry="5.4" fill="#c9c3be"/><circle cx="6.8" cy="8.6" r="3" fill="#f2a9b4"/><circle cx="12.6" cy="8" r="3" fill="#f2a9b4"/><circle cx="5.6" cy="13.6" r="1" fill="currentColor" stroke="none"/><circle cx="3.6" cy="15.2" r="1.1" fill="#e5788b" stroke="none"/>`,
    // glucose: a six-sided ring with its oxygen and two side groups
    cell: `<path d="M12 4.4l6.6 3.8v7.6L12 19.6l-6.6-3.8V8.2z" fill="#ffe08a"/><circle cx="12" cy="4.4" r="1.9" fill="#fff2c4"/><path d="M18.6 8.2l3-1.7M5.4 15.8l-3 1.7M12 19.6v2.2" fill="none"/>`,
    // a lettuce leaf with veins
    turtle: `<path d="M3.2 19.6C2.6 11 8.2 4.4 20.6 3.6c.6 12.2-5.6 17.6-14 16.4z" fill="#8fd18a"/><path d="M3.2 19.6C8.6 14 13 10 17.8 6.4M10.4 13.2l.2-4.2M13.2 10.8l3.6.4M7.4 16.4l-.2-3.2" fill="none"/>`,
    // three berries on a stem
    fox: `<path d="M12 3.4c.8 2 .6 4.2-.4 5.8M12 5c2.2-1 4.2-.8 5.4.2" fill="none"/><circle cx="7.6" cy="14.2" r="4.4" fill="#d94b5a"/><circle cx="16.4" cy="14.2" r="4.4" fill="#d94b5a"/><circle cx="12" cy="9.8" r="4.2" fill="#e8667a"/><path d="M6 12.8l.6-.6M15 12.8l.6-.6M10.6 8.4l.6-.6" fill="none"/>`,
    // a honey pot with a drip
    bear: `<path d="M5.6 8.4h12.8l1.2 8.4c.2 2.4-1.6 4-4 4H8.4c-2.4 0-4.2-1.6-4-4z" fill="#f2b84a"/><rect x="5" y="4.6" width="14" height="3.8" rx="1.4" fill="#b98055"/><path d="M8.4 11.6c1.6.8 3.2.8 4.8 0v3.2a2.4 2.4 0 0 1-4.8 0z" fill="#fff3d6" stroke="none"/>`,
    // a shrimp: curled body, tail fan, feelers
    dolphin: `<path d="M17.6 4.4c-4-1.4-9 .4-9.6 5.2-.4 3.4 2 5.2 4.4 5.4 1.4 0 2.2-.8 2-1.8-.2-1.2-1.8-1.2-2.4-2.4-.6-1.6 1.4-3 3.6-2.6z" fill="#f59a62"/><path d="M12.4 15l-1 4.2 3.2-1.4 3.6 2-.8-4.2z" fill="#f2845a"/><path d="M17.6 4.4c1.2-1.4 2.6-1.6 3.8-1M17.2 5.6c1.2-.2 2.8.6 3.6 1.8" fill="none"/><circle cx="15.4" cy="6.8" r=".9" fill="currentColor" stroke="none"/>`
    };
  }
  // (a function, not a const: 49-petchat.js draws the send button while the page script is still being read, before this file's own constants exist)
  function petSnackSvg(petId, size) {
    const B = petSnackBody(), n = Number(size) > 0 ? Number(size) : 24, k = B[petId] ? petId : "cat";
    return `<svg class="snack snack-${k}" viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${B[k]}</svg>`;
  }
