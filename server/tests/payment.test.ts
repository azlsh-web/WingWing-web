/**
 * 테스트 결제 (POST /api/billing/orders · /confirm · /webhook) — 앱 전체를 거쳐 본다: 로그인 → 입력 → 주문 → 토스(fetch 대역) → 이용권.
 * 진짜 토스페이먼츠는 부르지 않는다. fetch를 바꿔 끼워 "무엇을 보냈는지"와 "토스가 이렇게 답하면 우리는 어떻게 하는지"를 본다.
 * 이용권을 켜는 DB 함수의 진짜 SQL(동시에 와도 한 줄인가)은 tests/migrations.postgres.ts가 PGlite에서 본다.
 */
jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { createHmac } from "node:crypto";
import request from "supertest";
import createApp from "../src/app";
import { getSupabase } from "../src/config/supabase";
import { clearAuthCache } from "../src/middleware/auth-cache";
import { payState, verifyWebhook } from "../src/utils/toss";

type Row = Record<string, unknown>;
const ME = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const GMAIL = "99999999-9999-4999-8999-999999999999";
const KEY = "test_sk_do_not_log_0123456789";
const PAYMENT_KEY = "tviva20261211pay_key_do_not_log";
const DAY = 86_400_000;

let tables: Record<string, Row[]>;
let tokens: Record<string, string>;

/** eq · order · limit · maybeSingle · insert와 두 DB 함수(grant_pass · revoke_pass)만 아는 작은 대역 */
function fakeDb() {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let max = 1000;
    const run = () => (tables[table] ??= []).filter((r) => filters.every((f) => f(r))).slice(0, max);
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      order: () => q,
      limit: (n: number) => ((max = n), q),
      insert: async (row: Row) => { (tables[table] ??= []).push({ status: "ready", payment_key: null, ...row }); return { error: null }; },
      maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
      then: (resolve: (v: { data: Row[]; error: null }) => void) => resolve({ data: run(), error: null }),
    };
    return q;
  };
  return {
    from,
    auth: { getUser: async (token: string) => (tokens[token] ? { data: { user: { id: tokens[token] } }, error: null } : { data: { user: null }, error: { status: 401 } }) },
    rpc: async (fn: string, args: Row) => {
      const order = (tables.payment_orders ??= []).find((o) => o.order_id === args.p_order_id);
      const passes = (tables.subscriptions ??= []);
      if (fn === "grant_pass") {
        if (!order) return { data: null, error: { code: "P0002", message: "order not found" } };
        if (order.status === "paid") return { data: [{ granted: false }], error: null };
        const now = Date.now();
        passes.push({ user_id: order.user_id, plan: order.plan, starts_at: new Date(now).toISOString(), ends_at: new Date(now + Number(args.p_days) * DAY).toISOString(), order_id: order.order_id });
        Object.assign(order, { status: "paid", payment_key: args.p_payment_key });
        return { data: [{ granted: true }], error: null };
      }
      if (fn === "revoke_pass") {
        if (!order || order.status !== "paid") return { data: false, error: null };
        for (const p of passes) if (p.order_id === order.order_id) p.ends_at = new Date().toISOString();
        order.status = "canceled";
        return { data: true, error: null };
      }
      return { data: null, error: null };
    },
  };
}

const orders = () => tables.payment_orders ?? [];
const passes = () => tables.subscriptions ?? [];

/** 토스가 돌려주는 결제 정보 */
const payment = (over: Row = {}) => ({ paymentKey: PAYMENT_KEY, orderId: String(orders()[0]?.order_id ?? "ww_unknown"), status: "DONE", totalAmount: Number(orders()[0]?.amount ?? 0), method: "카드", ...over });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: jest.SpiedFunction<typeof fetch>;
/** 토스로 나간 요청 */
const sent = (call = 0) => {
  const [url, init] = fetchMock.mock.calls[call]! as [string, RequestInit];
  return { url: String(url), method: init.method, headers: init.headers as Record<string, string>, body: init.body ? (JSON.parse(String(init.body)) as Row) : undefined };
};

const app = createApp();
// 주문 만들기 제한(limits.pay)은 로그인 증표마다 센다 — 테스트끼리 섞이지 않게 테스트마다 다른 증표를 쓴다
let testNo = 0;
const me = () => `me-${testNo}`;
const post = (path: string, body: unknown, token: string | null = me()) => {
  const req = request(app).post(`/api/billing/${path}`);
  return (token ? req.set("Authorization", `Bearer ${token}`) : req).send(body as object);
};
/** 주문을 만들고, 결제창에서 돌아온 값(성공 주소의 쿼리)처럼 돌려준다 */
async function ordered(plan = "pro") {
  const res = await post("orders", { plan });
  expect(res.status).toBe(201);
  const order = res.body.data as { orderId: string; orderName: string; amount: number; customerKey: string };
  return { order, back: { paymentKey: PAYMENT_KEY, orderId: order.orderId, amount: order.amount } };
}

let logs: jest.SpiedFunction<typeof console.error>[];
beforeEach(() => {
  process.env.TOSS_SECRET_KEY = KEY;
  delete process.env.TOSS_WEBHOOK_SECRET;
  clearAuthCache();
  testNo += 1;
  tokens = { [me()]: ME, [`other-${testNo}`]: OTHER, [`gmail-${testNo}`]: GMAIL };
  const profile = (id: string, email: string) => ({ id, email, name: "이름", nickname: "닉네임", avatar: "", provider: "google", user_type: "user", is_active: true, created_at: "", updated_at: "" });
  tables = { profiles: [profile(ME, "me@ajou.ac.kr"), profile(OTHER, "other@ajou.ac.kr"), profile(GMAIL, "someone@gmail.com")], payment_orders: [], subscriptions: [], ai_usage: [] };
  jest.mocked(getSupabase).mockReturnValue(fakeDb() as unknown as ReturnType<typeof getSupabase>);
  fetchMock = jest.spyOn(globalThis, "fetch").mockImplementation(async () => json(200, payment()));
  logs = [jest.spyOn(console, "error").mockImplementation(() => undefined), jest.spyOn(console, "log").mockImplementation(() => undefined)];
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => { delete process.env.TOSS_SECRET_KEY; delete process.env.TOSS_WEBHOOK_SECRET; });

describe("결제를 열기 전에 거절한다", () => {
  test("로그인 없이는 401, 아주대 계정이 아니면 403", async () => {
    expect((await post("orders", { plan: "pro" }, null)).status).toBe(401);
    expect((await post("confirm", { paymentKey: "a", orderId: "ww_123456", amount: 1 }, null)).status).toBe(401);
    expect((await post("orders", { plan: "pro" }, `gmail-${testNo}`)).status).toBe(403);
    expect(orders()).toEqual([]);
  });

  test("키가 없으면 503 '준비 중' — 주문도 만들지 않는다", async () => {
    delete process.env.TOSS_SECRET_KEY;
    const res = await post("orders", { plan: "pro" });
    expect([res.status, res.body.message]).toEqual([503, "결제는 준비 중이에요."]);
    expect((await post("confirm", { paymentKey: "a", orderId: "ww_123456", amount: 1 })).status).toBe(503);
    expect(orders()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await request(app).get("/api/billing").set("Authorization", `Bearer ${me()}`)).body.data.pay).toEqual({ ready: false });
  });

  test("라이브 키(live_sk_)나 다른 연동 방식의 키가 들어 있으면 결제를 받지 않는다 — 실제 돈이 움직이면 안 된다", async () => {
    for (const key of ["live_sk_real_money_0123456789", "test_gsk_widget_key_0123456789", "sk_whatever"]) {
      process.env.TOSS_SECRET_KEY = key;
      expect(payState()).toBe("refused");
      const res = await post("orders", { plan: "pro" });
      expect([key, res.status, res.body.message]).toEqual([key, 503, "지금은 테스트 결제만 받아요."]);
      expect((await post("confirm", { paymentKey: "a", orderId: "ww_123456", amount: 12900 })).status).toBe(503);
      expect((await request(app).get("/api/billing").set("Authorization", `Bearer ${me()}`)).body.data.pay).toEqual({ ready: false });
    }
    expect(orders()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    // 로그에는 "무엇이 잘못됐는지"만 — 키 값은 없다
    expect(logs.flatMap((l) => l.mock.calls).join(" ")).not.toMatch(/real_money|widget_key/);
  });

  test("입력: 살 수 없는 요금제 · 금액을 끼워 보낸 요청은 400", async () => {
    for (const body of [{}, { plan: "free" }, { plan: "vip" }, { plan: 3 }, { plan: "pro", amount: 100 }, { plan: "pro", price: 1 }, [], "글자"]) {
      expect([body, (await post("orders", body)).status]).toEqual([body, 400]);
    }
    expect(orders()).toEqual([]);
  });
});

describe("① 주문 만들기 — 금액은 서버가 정한다", () => {
  test("금액은 서버의 요금제 표에서 나온다 · 주문 번호는 추측할 수 없는 값 · 구매자 키에 사용자 id가 드러나지 않는다", async () => {
    const pro = (await ordered("pro")).order;
    const plus = (await ordered("plus")).order;
    expect([pro.amount, plus.amount]).toEqual([12900, 11900]);
    expect(pro.orderName).toBe("WingWing 프로 30일 이용권");
    expect(pro.orderId).toMatch(/^ww_[0-9a-f]{32}$/);
    expect(pro.orderId).not.toBe(plus.orderId);
    // 토스 문서: customerKey는 22자 이상, 추측할 수 없는 값
    expect(pro.customerKey).toMatch(/^[A-Za-z0-9_-]{22,255}$/);
    expect(pro.customerKey).not.toContain(ME);
    expect(pro.customerKey).toBe(plus.customerKey);
    expect(orders()).toEqual([
      { order_id: pro.orderId, user_id: ME, plan: "pro", amount: 12900, status: "ready", payment_key: null },
      { order_id: plus.orderId, user_id: ME, plan: "plus", amount: 11900, status: "ready", payment_key: null },
    ]);
    // 주문만으로는 이용권이 켜지지 않는다
    expect(passes()).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("주문 만들기는 10분에 10번까지 (자동 반복을 막는다)", async () => {
    for (let i = 0; i < 10; i += 1) expect((await post("orders", { plan: "plus" })).status).toBe(201);
    expect((await post("orders", { plan: "plus" })).status).toBe(429);
    expect(orders()).toHaveLength(10);
  });
});

describe("③ 승인", () => {
  test("토스에 승인을 청하고(시크릿 키는 Basic 인증 · 주문 번호가 멱등 키) 성공하면 이용권 30일", async () => {
    const { order, back } = await ordered("pro");
    const res = await post("confirm", back);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ plan: "pro", already: false });
    expect(Date.parse(res.body.data.endsAt) - Date.now()).toBeGreaterThan(29.9 * DAY);
    expect(Date.parse(res.body.data.endsAt) - Date.now()).toBeLessThan(30.1 * DAY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = sent();
    expect([call.method, call.url]).toEqual(["POST", "https://api.tosspayments.com/v1/payments/confirm"]);
    expect(call.headers.Authorization).toBe(`Basic ${Buffer.from(`${KEY}:`).toString("base64")}`);
    expect(call.headers["Idempotency-Key"]).toBe(order.orderId);
    expect(call.body).toEqual({ paymentKey: PAYMENT_KEY, orderId: order.orderId, amount: 12900 });
    expect(orders()[0]).toMatchObject({ status: "paid", payment_key: PAYMENT_KEY });
    expect(passes()).toHaveLength(1);
    // 답에 키가 실려 나가지 않는다
    expect(JSON.stringify(res.body)).not.toContain(KEY);
  });

  test("돌아온 금액이 주문과 다르면 거절한다 — 토스에 승인을 청하지 않고 이용권도 켜지 않는다", async () => {
    // 결제창에서 돌아오는 주소의 amount는 브라우저가 고칠 수 있다: 5,900원짜리 주문을 100원으로 바꿔 보낸다
    const { back } = await ordered("pro");
    for (const amount of [100, 11900, 12901]) {
      const res = await post("confirm", { ...back, amount });
      expect([amount, res.status, res.body.message]).toEqual([amount, 400, "결제 금액이 주문과 달라요. 결제를 승인하지 않았어요."]);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(passes()).toEqual([]);
    expect(orders()[0]).toMatchObject({ status: "ready", payment_key: null });
    // 맞는 금액으로 다시 오면 된다 (주문이 죽지 않는다)
    expect((await post("confirm", back)).status).toBe(200);
  });

  test("입력: 결제 키 · 주문 번호 · 금액의 모양이 틀리면 400", async () => {
    const { back } = await ordered();
    for (const body of [{}, { ...back, paymentKey: "" }, { ...back, paymentKey: "a b" }, { ...back, paymentKey: "x".repeat(201) }, { ...back, orderId: "짧" }, { ...back, orderId: "a/../b" }, { ...back, amount: "12900원" }, { ...back, amount: -1 }, { ...back, amount: 1.5 }]) {
      expect([body, (await post("confirm", body)).status]).toEqual([body, 400]);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("같은 승인이 두 번 와도(새로 고침 · 두 번 누름) 토스는 한 번만 부르고 이용권은 한 줄", async () => {
    const { back } = await ordered();
    expect((await post("confirm", back)).body.data.already).toBe(false);
    const again = await post("confirm", back);
    expect([again.status, again.body.data.plan, again.body.data.already]).toEqual([200, "pro", true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(passes()).toHaveLength(1);
  });

  test("남의 주문 · 없는 주문은 404 — 토스를 부르지 않는다", async () => {
    const { back } = await ordered();
    expect((await post("confirm", back, `other-${testNo}`)).status).toBe(404);
    expect((await post("confirm", { ...back, orderId: "ww_does_not_exist" })).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(passes()).toEqual([]);
  });

  test("토스가 거절하면(카드 거절 · 시간 지남) 400과 쉬운 안내 — 토스의 원문은 숨기고 이용권은 켜지 않는다", async () => {
    const { back } = await ordered();
    fetchMock.mockImplementation(async () => json(400, { code: "REJECT_CARD_PAYMENT", message: "한도초과 혹은 잔액부족으로 결제에 실패했습니다. secret-detail" }));
    const res = await post("confirm", back);
    expect([res.status, res.body.message]).toEqual([400, "결제를 승인하지 못했어요. 처음부터 다시 결제해 주세요."]);
    expect(JSON.stringify(res.body)).not.toMatch(/secret-detail|REJECT_CARD/);
    expect(passes()).toEqual([]);
    expect(orders()[0]).toMatchObject({ status: "ready" });
  });

  test("토스가 죽었거나(5xx) 연결이 안 되면 502 '잠시 뒤 다시', 키가 틀리면(401) 503 '준비 중'", async () => {
    const { back } = await ordered();
    fetchMock.mockImplementation(async () => json(500, { code: "FAILED_INTERNAL_SYSTEM_PROCESSING", message: "내부 오류" }));
    expect((await post("confirm", back)).status).toBe(502);
    fetchMock.mockImplementation(async () => { throw new TypeError("fetch failed"); });
    expect((await post("confirm", back)).status).toBe(502);
    fetchMock.mockImplementation(async () => json(401, { code: "UNAUTHORIZED_KEY", message: "인증되지 않은 시크릿 키" }));
    const res = await post("confirm", back);
    expect([res.status, res.body.message]).toEqual([503, "결제는 준비 중이에요."]);
    expect(passes()).toEqual([]);
    // 다시 시도하면 된다 (같은 멱등 키로 간다)
    fetchMock.mockImplementation(async () => json(200, payment()));
    expect((await post("confirm", back)).status).toBe(200);
    expect(passes()).toHaveLength(1);
  });

  test("토스가 '이미 처리된 결제'라고 하면 조회로 확인해 이어 간다 (앞 요청이 승인까지 갔는데 기록만 못 한 경우)", async () => {
    const { back } = await ordered();
    fetchMock.mockImplementation(async (_url, init) => ((init as RequestInit).method === "POST" ? json(400, { code: "ALREADY_PROCESSED_PAYMENT", message: "이미 처리된 결제 입니다." }) : json(200, payment())));
    const res = await post("confirm", back);
    expect([res.status, res.body.data.plan]).toEqual([200, "pro"]);
    expect(sent(1)).toMatchObject({ method: "GET", url: `https://api.tosspayments.com/v1/payments/${PAYMENT_KEY}` });
    expect(passes()).toHaveLength(1);
  });

  test("토스가 승인했다는 결제가 이 주문과 다르면(금액 · 주문 번호 · 상태) 이용권을 켜지 않는다", async () => {
    const { back } = await ordered();
    for (const over of [{ totalAmount: 100 }, { orderId: "ww_someone_elses_order" }, { status: "WAITING_FOR_DEPOSIT" }, { status: "CANCELED" }]) {
      fetchMock.mockImplementation(async () => json(200, payment(over)));
      expect([over, (await post("confirm", back)).status]).toEqual([over, 502]);
    }
    fetchMock.mockImplementation(async () => json(200, { 이상한: "답" }));
    expect((await post("confirm", back)).status).toBe(502);
    expect(passes()).toEqual([]);
  });

  test("로그에는 상태와 오류 코드만 — 시크릿 키 · 결제 키는 없다", async () => {
    const { back } = await ordered();
    fetchMock.mockImplementation(async () => json(400, { code: "REJECT_CARD_PAYMENT", message: "거절" }));
    await post("confirm", back);
    const printed = logs.flatMap((l) => l.mock.calls).join(" ");
    expect(printed).toContain("REJECT_CARD_PAYMENT");
    expect(printed).not.toContain(KEY);
    expect(printed).not.toContain(PAYMENT_KEY);
  });
});

describe("④ 웹훅 — 내용을 믿지 않고 토스에 다시 묻는다", () => {
  const hook = (body: unknown, headers: Record<string, string> = {}) => request(app).post("/api/billing/webhook").set(headers).send(body as object);
  const event = (data: Row) => ({ eventType: "PAYMENT_STATUS_CHANGED", createdAt: "2026-12-11T10:00:00.000000", data });

  test("지어낸 웹훅(승인됐다고 주장)으로는 이용권이 켜지지 않는다 — 토스에 물으니 승인된 적이 없다", async () => {
    await ordered();
    fetchMock.mockImplementation(async () => json(200, payment({ status: "EXPIRED" })));
    const res = await hook(event({ paymentKey: PAYMENT_KEY, orderId: String(orders()[0]!.order_id), status: "DONE", totalAmount: 12900 }));
    expect(res.status).toBe(200);
    expect(sent()).toMatchObject({ method: "GET", url: `https://api.tosspayments.com/v1/payments/${PAYMENT_KEY}` });
    expect(passes()).toEqual([]);
    // 토스에 없는 결제 키면(404) 조용히 버린다
    fetchMock.mockImplementation(async () => json(404, { code: "NOT_FOUND_PAYMENT", message: "없음" }));
    expect((await hook(event({ paymentKey: "made_up_key", status: "DONE" }))).status).toBe(200);
    expect(passes()).toEqual([]);
  });

  test("토스가 정말 승인됨(DONE · 금액 일치)이라고 답하면 이용권을 켠다 — 승인 직후 서버가 죽어 기록을 못 한 경우를 메운다. 두 번 와도 한 줄", async () => {
    await ordered();
    expect((await hook(event({ paymentKey: PAYMENT_KEY }))).status).toBe(200);
    expect((await hook(event({ paymentKey: PAYMENT_KEY }))).status).toBe(200);
    expect(passes()).toHaveLength(1);
    expect(orders()[0]).toMatchObject({ status: "paid", payment_key: PAYMENT_KEY });
    // 금액이 다른 결제는 켜지 않는다
    tables.payment_orders = []; tables.subscriptions = [];
    await ordered();
    fetchMock.mockImplementation(async () => json(200, payment({ totalAmount: 100 })));
    await hook(event({ paymentKey: PAYMENT_KEY }));
    expect(passes()).toEqual([]);
  });

  test("취소: 토스가 취소됨이라고 답할 때만 그 주문의 이용권을 끝낸다 (지어낸 취소 웹훅으로 남의 이용권을 끌 수 없다)", async () => {
    const { back } = await ordered();
    await post("confirm", back);
    // 본문은 취소라고 주장하지만 토스는 여전히 DONE
    await hook(event({ paymentKey: PAYMENT_KEY, status: "CANCELED" }));
    expect(orders()[0]).toMatchObject({ status: "paid" });
    expect(Date.parse(String(passes()[0]!.ends_at))).toBeGreaterThan(Date.now() + 29 * DAY);
    // 토스가 취소됨이라고 답한다
    fetchMock.mockImplementation(async () => json(200, payment({ status: "CANCELED" })));
    expect((await hook(event({ paymentKey: PAYMENT_KEY }))).status).toBe(200);
    expect(orders()[0]).toMatchObject({ status: "canceled" });
    expect(Date.parse(String(passes()[0]!.ends_at))).toBeLessThanOrEqual(Date.now());
    expect((await request(app).get("/api/billing").set("Authorization", `Bearer ${me()}`)).body.data.current).toEqual({ plan: "free", endsAt: null });
  });

  test("볼 것이 없는 본문은 조용히 200 (토스를 부르지 않는다), 토스가 잠깐 안 되면 502로 답해 다시 보내게 한다", async () => {
    for (const body of [{}, [], { eventType: "DEPOSIT_CALLBACK", data: { paymentKey: PAYMENT_KEY } }, event({}), event({ paymentKey: 3 }), event({ paymentKey: "../v1/other" })]) {
      expect([body, (await hook(body)).status]).toEqual([body, 200]);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    fetchMock.mockImplementation(async () => json(500, { code: "FAILED_INTERNAL_SYSTEM_PROCESSING", message: "내부 오류" }));
    expect((await hook(event({ paymentKey: PAYMENT_KEY }))).status).toBe(502);
    // 키가 없으면 아무것도 하지 않는다
    delete process.env.TOSS_SECRET_KEY;
    fetchMock.mockClear();
    expect((await hook(event({ paymentKey: PAYMENT_KEY }))).status).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("보안 키(TOSS_WEBHOOK_SECRET)가 있으면 서명이 맞는 웹훅만 받는다", async () => {
    process.env.TOSS_WEBHOOK_SECRET = "whsec_test_do_not_log";
    await ordered();
    const body = event({ paymentKey: PAYMENT_KEY });
    const raw = JSON.stringify(body);
    const sentAt = new Date().toISOString();
    const sign = (text: string, at: string, secret = "whsec_test_do_not_log") => `v1:${createHmac("sha256", secret).update(`${text}:${at}`).digest("base64")}`;
    const headers = (signature: string, at = sentAt) => ({ "tosspayments-webhook-signature": signature, "tosspayments-webhook-transmission-time": at, "Content-Type": "application/json" });
    // 서명 없음 · 다른 키로 한 서명 · 본문을 바꾼 서명
    expect((await hook(body)).status).toBe(401);
    expect((await request(app).post("/api/billing/webhook").set(headers(sign(raw, sentAt, "wrong"))).send(raw)).status).toBe(401);
    expect((await request(app).post("/api/billing/webhook").set(headers(sign(`${raw} `, sentAt))).send(raw)).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(passes()).toEqual([]);
    // 맞는 서명 (여러 값 가운데 하나만 맞아도 된다)
    const ok = await request(app).post("/api/billing/webhook").set(headers(`v1:AAAA, ${sign(raw, sentAt)}`)).send(raw);
    expect(ok.status).toBe(200);
    expect(passes()).toHaveLength(1);
  });

  test("서명 검사(verifyWebhook): 전송 시각이 5분 넘게 어긋나면 받지 않는다 (잡아 둔 웹훅을 나중에 다시 보내기)", () => {
    const secret = "s";
    const now = Date.parse("2026-12-11T10:00:00Z");
    const at = (ms: number) => new Date(now + ms).toISOString();
    const sign = (text: string, when: string) => `v1:${createHmac("sha256", secret).update(`${text}:${when}`).digest("base64")}`;
    expect(verifyWebhook("{}", sign("{}", at(0)), at(0), secret, now)).toBe(true);
    expect(verifyWebhook("{}", sign("{}", at(-4 * 60_000)), at(-4 * 60_000), secret, now)).toBe(true);
    expect(verifyWebhook("{}", sign("{}", at(-6 * 60_000)), at(-6 * 60_000), secret, now)).toBe(false);
    expect(verifyWebhook("{}", undefined, at(0), secret, now)).toBe(false);
    expect(verifyWebhook("{}", sign("{}", at(0)), undefined, secret, now)).toBe(false);
    expect(verifyWebhook("{}", "v2:abcd", at(0), secret, now)).toBe(false);
  });
});
