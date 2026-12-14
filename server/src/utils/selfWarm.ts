/**
 * Render 무료 서버가 잠들지 않게, 서버가 10분마다 자기 공개 주소의 /health를 부른다 (2026-12-14).
 * 왜: Render 무료는 15분 동안 들어오는 요청이 없으면 잠들고, 깨는 데 30초 넘게 걸린다.
 *   GitHub 예약 실행(.github/workflows/keep-warm.yml)은 10분마다로 적어 두었지만 실제로는 하루 2~3번만 돌았다(12-01~12-14에 28번).
 *   공개 주소로 부르면 Render 입구를 거쳐 들어오는 요청이 된다. GitHub 예약 실행은 서버를 다시 켤 때를 위해 그대로 둔다.
 * RENDER_EXTERNAL_URL은 Render가 넣어 주는 환경변수 — 로컬 · 테스트에는 없으니 아무것도 하지 않는다.
 * 무료 750시간/달: 서비스 하나를 24시간 켜도 744시간이라 남는다(서비스를 더 만들면 모자란다).
 */
export function startSelfWarm(
  baseUrl: string | undefined = process.env.RENDER_EXTERNAL_URL,
  everyMs = 10 * 60_000,
  call: (url: string) => Promise<unknown> = (url) => fetch(url, { signal: AbortSignal.timeout(30_000) }),
): () => void {
  if (!baseUrl) return () => {};
  const url = `${baseUrl.replace(/\/+$/, "")}/health`;
  const timer = setInterval(() => {
    call(url).catch(() => {}); // 실패해도 다음 차례에 다시 부른다
  }, everyMs);
  timer.unref(); // 이 타이머 때문에 프로세스가 끝나지 못하는 일이 없게
  return () => clearInterval(timer);
}
