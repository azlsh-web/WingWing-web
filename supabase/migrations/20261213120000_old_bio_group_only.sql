-- 옛 '생명과학'은 세 사람(이상혁 · 곽다경 · 심상우)만 본다 (사용자 2026-12-13: "옛 생명과학은 나랑 곽다경 심상우 3명만 볼 수 있으면 돼(티 안 나게). 남들은 NEW랑 오픈소스만")
--
-- 왜: 같은 날 공개 과목이 아주대 계정 홈에 저절로 뜨게 바꿨다(subjects.service listSubjects). 옛 생명과학이 공개로 남으면 모두에게 뜬다.
-- 방법: 공개를 끄고(신청 칸도 비움) 이미 있는 '생명과학' 그룹(담당 이상혁, 사람 곽다경 · 심상우)에 넣는다.
--       그룹 사람은 공개 승인 없이 읽는다(20261212090000_roles_groups.sql의 can_read_subject · 서버 roleIn). 그룹 화면은 숨겨져 있어 티가 나지 않는다.
-- 데이터만 바꾼다. 그 과목이나 그룹이 없는 DB(로컬 SQL 검사 등)에서는 아무 일도 하지 않는다.
update public.subjects
   set published = false,
       publish_requested_at = null,
       group_id = 'bae2d43c-32f3-4ad4-a734-924a4760ed2e'
 where id = '25ebc6d7-5180-4da8-8700-b418bb2d202d'
   and exists (select 1 from public.study_groups where id = 'bae2d43c-32f3-4ad4-a734-924a4760ed2e');
