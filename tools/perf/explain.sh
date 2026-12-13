#!/usr/bin/env bash
# get_snapshot 안의 조각 질의를 하나씩 EXPLAIN ANALYZE 한다 — DB 안에서 쓰는 시간만 (전송 제외). 읽기 전용.
# (읽기 전용 역할은 get_snapshot 실행 권한이 없어 함수 통째로는 못 잰다. 조각의 글은 20261203090000 정의 그대로)
# bash tools/perf/explain.sh "생명과학 NEW"
set -u
NAME="${1:?과목 이름}"
ROOT="${WW_SERVER_ROOT:-C:/Dev/Web/WingWing-web}"
S="(select id from public.subjects where name = '${NAME//\'/\'\'}' limit 1)"
run() {
  local label="$1" sql="$2" out ms
  out=$(npx --no-install supabase db query --remote --read-only --workdir "$ROOT" "explain (analyze, buffers, serialize) $sql" 2>&1)
  ms=$(printf '%s' "$out" | grep -oE 'Execution Time: [0-9.]+ ms' | head -1)
  ser=$(printf '%s' "$out" | grep -oE 'Serialization: time=[0-9.]+ ms +output=[0-9]+kB' | head -1)
  buf=$(printf '%s' "$out" | grep -oE 'shared hit=[0-9]+( read=[0-9]+)?' | head -1)
  if [ -z "$ms" ]; then ms="실패: $(printf '%s' "$out" | tr '\n' ' ' | cut -c1-300)"; fi
  printf '%-24s %s | %s | %s\n' "$label" "$ms" "$ser" "$buf"
}
run quizzes "select jsonb_agg(to_jsonb(q) || jsonb_build_object('covered_node_ids', coalesce((select jsonb_agg(qn.node_id order by qn.ord) from public.quiz_nodes qn where qn.quiz_id = q.id), '[]'::jsonb)) order by q.created_at, q.id) from public.quizzes q where q.subject_id = $S and (q.author_id is null or q.share = 'shared')"
run quizzes_no_covered "select jsonb_agg(to_jsonb(q) order by q.created_at, q.id) from public.quizzes q where q.subject_id = $S and (q.author_id is null or q.share = 'shared')"
run revisions "select jsonb_agg(to_jsonb(r)) from public.content_blocks b join public.nodes n on n.id = b.node_id join public.block_revisions r on r.id = b.current_revision_id where n.subject_id = $S"
run blocks "select jsonb_agg(to_jsonb(b) order by b.node_id, b.position, b.id) from public.content_blocks b join public.nodes n on n.id = b.node_id where n.subject_id = $S"
run assets "select jsonb_agg(to_jsonb(a) order by a.created_at, a.id) from public.assets a where a.subject_id = $S"
run lectures "select jsonb_agg(to_jsonb(l) order by l.date, l.created_at) from public.lecture_sessions l where l.subject_id = $S"
run materials_minus_pages "select jsonb_agg(to_jsonb(m) - 'pages' order by m.created_at, m.id) from public.materials m where m.subject_id = $S"
run nodes "select jsonb_agg(to_jsonb(n) order by n.position, n.id) from public.nodes n where n.subject_id = $S"
