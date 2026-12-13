// 화면 테마: build.js가 이 표로 CSS 색 토큰과 테마 고르기 창을 만든다. 테마마다 글자 대비를 검사한다(본문·보조 글자 4.5:1 이상).
// light / dark = 기본 두 벌. skins = 고를 수 있는 테마(base 위에 바꿀 색만 적는다). 고르지 않으면(자동) 기기 설정의 밝게/어둡게를 따른다.
// 풀이 상태 색은 테마의 강조색(accent)과 따로 둔다: ok 초록 맞힘 · bad 빨강 틀림 · warn 노랑 다시 풀어 맞힘/컨닝 · try 파랑 고른 보기/다시 푸는 중/안 고른 오답 풀이.
// 색은 역할로만 고른다. 바탕 bg·surface·surface-2 / 글자 ink·ink-2·muted / 선 line·line-strong / 강조 accent(버튼·링크·고른 것) /
// 제목색 stain(번호·D-day·소제목) / 상태 ok·bad·warn·try / 메모 memo-* / 형광펜 hl-*(바탕)·pen-*(밑줄·메모 테두리·색 고르기 점, 밝게·어둡게 같은 색) /
// 그림 전용 cell(세포질·띠)·hist(히스톤·미토콘드리아)·wall(세포벽·그 테두리). 그림의 다른 색은 위 역할 색을 그대로 빌려 쓴다(DNA=accent, 빨강 염색체·종양=bad, 파랑 염색체=try).
// 테마에 따라 색감은 조금 달라도 되지만, 빌드가 네 색끼리, 연한 바탕끼리, 연한 바탕과 카드·보기 바탕이 서로 충분히 다른지 검사한다(겹치면 빌드 멈춤).
const light = {
  bg: "#F3F5F8", surface: "#FFFFFF", "surface-2": "#F6F8FA",
  ink: "#121821", "ink-2": "#2E3947", muted: "#535F6E",
  line: "#DCE2E9", "line-strong": "#B2BCC9",
  accent: "#2A57C0", "accent-ink": "#FFFFFF", "accent-soft": "#E5ECFA",
  stain: "#A0386A", "stain-soft": "#F6E5EE",
  ok: "#1D7543", "ok-soft": "#D5F5DE", bad: "#B3302A", "bad-soft": "#FFDFDC", warn: "#855600", "warn-soft": "#FFEDC3", try: "#2A57C0", "try-soft": "#DAE7FE",
  cell: "#EAF0F6",
  "memo-bg": "#FFF7DC", "memo-line": "#E6D49A", "memo-ink": "#6E5000",
  "hl-y": "#FFEA94", "hl-g": "#C6EDCD", "hl-p": "#FBCFDF", "hl-b": "#C7E2F6",
  "pen-y": "#D9A400", "pen-g": "#2E9E5B", "pen-p": "#D6477F", "pen-b": "#2F86C9",
  hist: "#EDB98A", wall: "#B88A3E"
};
const dark = {
  bg: "#0F1217", surface: "#171B22", "surface-2": "#1D222B",
  ink: "#EEF1F5", "ink-2": "#CAD1DB", muted: "#A0A9B7",
  line: "#2A313C", "line-strong": "#3F4958",
  accent: "#8CB0FF", "accent-ink": "#0B1220", "accent-soft": "#1F2B45",
  stain: "#F294BE", "stain-soft": "#3A2030",
  ok: "#68D197", "ok-soft": "#11331F", bad: "#FF8E7E", "bad-soft": "#451E1A", warn: "#F0C064", "warn-soft": "#3A2C01", try: "#8CB0FF", "try-soft": "#1F2D4C",
  cell: "#1B2531",
  "memo-bg": "#2A2410", "memo-line": "#51452A", "memo-ink": "#EDCB74",
  "hl-y": "rgba(240,200,80,.36)", "hl-g": "rgba(92,198,140,.32)", "hl-p": "rgba(229,128,164,.34)", "hl-b": "rgba(99,160,230,.36)",
  hist: "#B9845A", wall: "#C9A060"
};

const skins = [
  { id: "clear", name: "맑음", desc: "밝은 회청색 바탕, 또렷한 파랑", base: "light", t: {} },
  { id: "night", name: "다크모드", desc: "짙은 회색 바탕, 눈부심이 적은 어두운 화면", base: "dark", t: {
    bg: "#121212", surface: "#1E1E1E", "surface-2": "#252525", ink: "#E8E8E8", "ink-2": "#CFCFCF", muted: "#B0B0B0",
    line: "#2E2E2E", "line-strong": "#484848", accent: "#BB86FC", "accent-ink": "#1A0B2E", "accent-soft": "#2D2340",
    cell: "#262626" } },
  { id: "paper", name: "종이", desc: "미색 종이 바탕, 오래 읽기 편함", base: "light", t: {
    bg: "#EFE9DD", surface: "#FBF8F1", "surface-2": "#F5F0E6", ink: "#231E19", "ink-2": "#443B32", muted: "#665A4D",
    line: "#E0D6C4", "line-strong": "#C2B39B", accent: "#1E6A60", "accent-soft": "#DCECE8", stain: "#8E3A2A", "stain-soft": "#F3E2DA",
    cell: "#EFE7D9", "memo-bg": "#FFF3D2",
    "ok-soft": "#CDF1D8", "bad-soft": "#FFD6D2", "warn-soft": "#FFE6BA" } },
  { id: "forest", name: "숲", desc: "연한 초록 바탕, 차분한 녹색", base: "light", t: {
    bg: "#EBF1EC", surface: "#FBFDFB", "surface-2": "#F2F7F3", ink: "#13201A", "ink-2": "#2F4238", muted: "#4F6256",
    line: "#D3E0D7", "line-strong": "#A9C0B1", accent: "#22694F", "accent-soft": "#DCEEE4", stain: "#7A5A0E", "stain-soft": "#F3EBD4",
    cell: "#E4EEE7" } },
  { id: "blossom", name: "벚꽃", desc: "옅은 분홍 바탕, 산딸기색 강조", base: "light", t: {
    bg: "#FAEFF2", surface: "#FFFFFF", "surface-2": "#FDF5F7", ink: "#291A20", "ink-2": "#4A323E", muted: "#735A67",
    line: "#F0DAE1", "line-strong": "#DBB5C3", accent: "#B2375F", "accent-soft": "#FBE2EB", stain: "#6B47A3", "stain-soft": "#EEE6F7",
    cell: "#F7E8ED" } },
  { id: "lavender", name: "라벤더", desc: "연보라 바탕, 보라색 강조", base: "light", t: {
    bg: "#F1EFF9", surface: "#FFFFFF", "surface-2": "#F7F6FC", ink: "#1D192C", "ink-2": "#3A3452", muted: "#5F587A",
    line: "#E0DCEF", "line-strong": "#BFB7DA", accent: "#5741BE", "accent-soft": "#EAE6FA", stain: "#9E3572", "stain-soft": "#F6E3EE",
    cell: "#EBE9F6" } },
  { id: "sea", name: "깊은 바다", desc: "남색 어두운 화면, 청록 강조", base: "dark", t: {
    bg: "#0A1424", surface: "#111E33", "surface-2": "#16253D", ink: "#E8EFF8", "ink-2": "#C3D0E2", muted: "#97A8C0",
    line: "#22324D", "line-strong": "#36496A", accent: "#5ED2C3", "accent-ink": "#05201C", "accent-soft": "#123A3D", stain: "#F5A9C6", "stain-soft": "#3A1E31",
    cell: "#16263E", "try-soft": "#2E3A64" } },
  { id: "contrast", name: "고대비", desc: "검은 글자와 진한 테두리, 가장 또렷함", base: "light", t: {
    bg: "#FFFFFF", surface: "#FFFFFF", "surface-2": "#F1F1F1", ink: "#000000", "ink-2": "#111111", muted: "#2E2E2E",
    line: "#767676", "line-strong": "#000000", accent: "#0034C8", "accent-soft": "#E1E8FF", stain: "#8A0047", "stain-soft": "#FBE3EE",
    ok: "#00652A", bad: "#AE001C", warn: "#614000", try: "#0034C8", "memo-ink": "#4D3800", cell: "#EEF2F7",
    "ok-soft": "#C8ECD3", "bad-soft": "#FED2CD", "warn-soft": "#FFE6BA", "try-soft": "#CDDFFF",
    "hl-y": "#FFE45C", "hl-g": "#A6E8B2", "hl-p": "#F9B4CF", "hl-b": "#A9D5F5" } }
];

module.exports = { light, dark, skins };
