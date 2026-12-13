import { describe, expect, it } from 'vitest';
import { DEFAULT_SPOT, PANEL_MIN, TAP_MS, TAP_SLOP, clampTop, fitHeight, isTap, lineUnder, panelHeight, spotFromTop, topFromSpot, underPanel, type Box } from './celloFilm';

// 판: 칸 위에서 200px ~ 400px, 가로 100 ~ 700
const PANEL: Box = { top: 200, bottom: 400, left: 100, right: 700 };
const line = (top: number, h = 24, left = 150, right = 260): Box => ({ top, bottom: top + h, left, right });

describe('셀로판지 판 아래 핵심어 숨기기', () => {
  it('판 안에 든 줄만 숨긴다', () => {
    expect(lineUnder(line(250), PANEL, 0)).toBe(true);
    expect(lineUnder(line(100), PANEL, 0)).toBe(false);
    expect(lineUnder(line(500), PANEL, 0)).toBe(false);
  });

  it('스크롤하면 글이 판 밑으로 지나간다 (판은 그 자리)', () => {
    const word = line(600);
    expect(lineUnder(word, PANEL, 0)).toBe(false);
    expect(lineUnder(word, PANEL, 300)).toBe(true); // 보이는 자리 300 → 판 안
    expect(lineUnder(word, PANEL, 600)).toBe(false); // 판 위로 지나감
  });

  it('줄 높이의 1/3 넘게 덮이면 숨기고, 조금 걸치기만 하면 보인다', () => {
    expect(lineUnder(line(200 - 12), PANEL, 0)).toBe(true); // 절반 덮임
    expect(lineUnder(line(200 - 14), PANEL, 0)).toBe(true); // 10/24 덮임
    expect(lineUnder(line(200 - 20), PANEL, 0)).toBe(false); // 4/24만 덮임
    expect(lineUnder(line(400 - 10), PANEL, 0)).toBe(true); // 아래 끝에 10/24
    expect(lineUnder(line(400 - 4), PANEL, 0)).toBe(false);
  });

  it('가로로 판 밖이면 숨기지 않는다', () => {
    expect(lineUnder(line(250, 24, 720, 800), PANEL, 0)).toBe(false);
    expect(lineUnder(line(250, 24, 20, 90), PANEL, 0)).toBe(false);
    expect(lineUnder(line(250, 24, 680, 760), PANEL, 0)).toBe(true);
  });

  it('여러 줄로 흐른 핵심어는 한 줄이라도 판 아래면 통째로 숨긴다', () => {
    const wrapped = [line(170), line(194 + 30)];
    const outside = [line(40), line(64)];
    expect(underPanel([wrapped, outside, []], PANEL, 0)).toEqual([true, false, false]);
  });
});

describe('판 크기 · 자리', () => {
  it('높이는 PC 개념 칸의 1/2, 폰 2/5 (너무 작으면 최소)', () => {
    expect(panelHeight(900, false)).toBe(450);
    expect(panelHeight(800, true)).toBe(320);
    expect(panelHeight(200, true)).toBe(PANEL_MIN);
    expect(panelHeight(60, false)).toBe(60);
  });

  it('판은 칸 밖으로 나가지 않는다', () => {
    expect(clampTop(-40, 200, 900)).toBe(0);
    expect(clampTop(800, 200, 900)).toBe(700);
    expect(clampTop(300, 200, 900)).toBe(300);
  });

  it('기억한 자리는 칸 높이 비율 — 창 크기가 바뀌어도 비슷한 곳', () => {
    expect(topFromSpot(null, 200, 800)).toBe(DEFAULT_SPOT * 800);
    expect(topFromSpot(0.5, 200, 1000)).toBe(500);
    expect(topFromSpot(0.95, 200, 1000)).toBe(800);
    expect(spotFromTop(250, 1000)).toBe(0.25);
  });

  it('판 위쪽 바깥 도구줄 자리만큼 판을 내려 놓는다 — 도구줄까지 칸 안에 든다', () => {
    expect(clampTop(0, 200, 900, 36)).toBe(36);
    expect(clampTop(-40, 200, 900, 36)).toBe(36);
    expect(clampTop(800, 200, 900, 36)).toBe(700);
    expect(topFromSpot(0, 200, 900, 36)).toBe(36);
    // 칸이 낮으면 판 높이를 줄여 도구줄 + 판이 칸 안에
    expect(fitHeight(450, 900, 36)).toBe(450);
    expect(fitHeight(120, 140, 36)).toBe(104);
    expect(fitHeight(120, 20, 36)).toBe(0);
  });
});

describe('판 아래 핵심어 눌러 보기', () => {
  it('거의 움직이지 않고 금방 뗀 누르기만 탭 — 끌기 · 꾹 누르기는 아니다', () => {
    expect(isTap(0, 120)).toBe(true);
    expect(isTap(TAP_SLOP, TAP_MS)).toBe(true);
    expect(isTap(TAP_SLOP + 1, 120)).toBe(false);
    expect(isTap(2, TAP_MS + 1)).toBe(false);
  });
});
