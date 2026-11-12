/** 환경변수. 없으면 서버를 띄우지 않는다 (잘못된 설정으로 조용히 열리는 것보다 낫다) */
export type Env = {
  supabaseUrl: string;
  publishableKey: string;
  secretKey: string;
  clientUrls: string[];
  port: number;
};

export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const missing = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'CLIENT_URL'].filter((k) => !source[k]);
  if (missing.length) throw new Error(`환경변수가 없습니다: ${missing.join(', ')} (server/.env.example 참고)`);
  return {
    supabaseUrl: source.SUPABASE_URL!,
    publishableKey: source.SUPABASE_PUBLISHABLE_KEY!,
    secretKey: source.SUPABASE_SECRET_KEY!,
    clientUrls: source.CLIENT_URL!.split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    port: Number(source.PORT) || 4000,
  };
}
