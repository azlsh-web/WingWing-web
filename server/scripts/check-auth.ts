import "dotenv/config";

// 읽기 전용입니다. OAuth 앱·공급자를 생성하거나 비밀키를 출력하지 않습니다.
// 실습과 다른 점: 네이버는 이번엔 쓰지 않으므로 확인 항목에서 뺐다(나중에 붙이면 실습의 네이버 항목을 더한다)
async function main() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key)
    throw new Error("서버의 Supabase URL과 Secret key를 설정하세요.");
  const settingsResponse = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
  if (!settingsResponse.ok)
    throw new Error(`Supabase Auth 설정 조회 실패 (${settingsResponse.status})`);
  const settings = (await settingsResponse.json()) as { external?: Record<string, boolean> };
  const checks = {
    // 이메일·비밀번호 로그인은 꺼져 있어야 한다 (구글만, docs/SECURITY.md)
    emailPasswordDisabled: settings.external?.email !== true,
    googleEnabled: settings.external?.google === true,
  };
  console.log(
    JSON.stringify(
      {
        checks,
        providerCallback: `${url}/auth/v1/callback`,
        note: "공급자 설정의 준비 상태입니다. 실제 계정 로그인·동의·콜백·세션·API 권한 검증은 별도로 수행하세요.",
      },
      null,
      2,
    ),
  );
  if (Object.values(checks).some((value) => !value)) process.exitCode = 1;
}
main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
