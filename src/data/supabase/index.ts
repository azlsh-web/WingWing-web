// 소유: D2. DataPort의 Supabase 구현을 여기서 내보낸다. (L0 자리표시자)
import type { DataPort } from '../port';

export function createSupabasePort(): DataPort {
  throw new Error('Supabase 구현은 세션 D2에서 만든다. 지금은 VITE_DATA_SOURCE=mock을 쓴다.');
}
