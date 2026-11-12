import "dotenv/config";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

// 서버 키로 계정·신청·과목 표에 닿는지 확인합니다 (읽기만, 1행)
async function main() {
  const tables = [
    ["profiles", "id"],
    ["access_requests", "id"],
    ["access_grants", "user_id"],
    ["subjects", "id"],
  ] as const;
  for (const [table, column] of tables) {
    const { error } = await getSupabase().from(table).select(column).limit(1);
    if (error) throwDatabaseError(error);
    console.log(`[Supabase] ${table} 연결 확인 성공`);
  }
}
main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
