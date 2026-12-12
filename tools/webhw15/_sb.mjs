// 공용 폴더 server의 supabase-js와 .env(node --env-file로)를 빌려 쓴다 — 이 worktree엔 node_modules·.env가 없다
import { createRequire } from "node:module";
const req = createRequire("C:/Dev/Web/WingWing-web/server/package.json");
const { createClient } = req("@supabase/supabase-js");
export const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
export const SUBJECTS = ["생명과학 NEW", "생명과학"];
