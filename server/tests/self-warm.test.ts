// 서버가 스스로 깨우기 (2026-12-14) — Render 공개 주소가 있을 때만 10분마다 /health를 부른다
import { startSelfWarm } from "../src/utils/selfWarm";

describe("startSelfWarm", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("공개 주소가 없으면(로컬 · 테스트) 아무것도 부르지 않는다", () => {
    const call = jest.fn(() => Promise.resolve());
    const stop = startSelfWarm(undefined, 1000, call);
    jest.advanceTimersByTime(5000);
    expect(call).not.toHaveBeenCalled();
    stop();
  });

  it("정해진 간격마다 /health를 부르고, 실패해도 다음 차례에 다시 부른다", async () => {
    const call = jest.fn(() => Promise.reject(new Error("down")));
    const stop = startSelfWarm("https://wingwing-api.onrender.com/", 1000, call);
    jest.advanceTimersByTime(999);
    expect(call).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(call).toHaveBeenLastCalledWith("https://wingwing-api.onrender.com/health");
    await Promise.resolve();
    jest.advanceTimersByTime(1000);
    expect(call).toHaveBeenCalledTimes(2);
    stop();
    jest.advanceTimersByTime(5000);
    expect(call).toHaveBeenCalledTimes(2);
  });
});
