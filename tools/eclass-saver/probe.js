// 진단: 할 일에 쓰려는 주소가 이 학교에서 학생에게 열려 있는지 알아본다.
// eclass 탭 안에서 실행된다. 함수 하나로 닫혀 있어야 한다 — 바깥 변수·import를 쓰지 않는다.
// 모두 GET이고, 돌려주는 것은 응답 코드 · 항목 수 · 칸 이름뿐이다(내용은 돌려주지 않는다).
export async function probe(termId, HOST) {
  const PUB = HOST + '/learn/api/public';
  const PRIV = HOST + '/learn/api/v1';

  const keysOf = (o) => {
    const out = [];
    if (!o || typeof o !== 'object') return out;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) for (const k2 of Object.keys(v)) out.push(k + '.' + k2);
      else out.push(k);
    }
    return out;
  };
  // { status, list(여러 개일 때), one(하나일 때) }
  const hit = async (url) => {
    try {
      const r = await fetch(url, { credentials: 'include' });
      let j = null;
      try {
        j = await r.json();
      } catch (e) {
        /* JSON이 아니면 코드만 본다 */
      }
      if (!r.ok) return { status: r.status };
      if (j && Array.isArray(j.results)) return { status: r.status, list: j.results, more: !!(j.paging && j.paging.nextPage) };
      return { status: r.status, one: j };
    } catch (e) {
      return { status: 0 };
    }
  };

  const rows = [];
  const row = (name, path) => {
    const r = { name, path, tried: 0, open: 0, count: 0, more: false, codes: {}, keys: [] };
    rows.push(r);
    return r;
  };
  const add = (r, res) => {
    r.tried++;
    r.codes[res.status] = (r.codes[res.status] || 0) + 1;
    if (res.status < 200 || res.status >= 300) return;
    r.open++;
    const first = res.list ? res.list[0] : res.one;
    if (res.list) r.count += res.list.length;
    else if (res.one) r.count++;
    if (res.more) r.more = true;
    for (const k of keysOf(first)) if (!r.keys.includes(k)) r.keys.push(k);
  };

  const meRes = await hit(PRIV + '/users/me');
  add(row('내 정보(내부)', '/learn/api/v1/users/me'), meRes);
  if (!meRes.one || !meRes.one.id) return { needLogin: meRes.status === 401 || meRes.status === 0, rows };
  const me = meRes.one.id;

  const memRes = await hit(PRIV + '/users/' + me + '/memberships?expand=course&limit=500');
  add(row('내 과목(내부)', '/learn/api/v1/users/{나}/memberships?expand=course'), memRes);
  add(row('내 정보(공개)', '/learn/api/public/v1/users/{나}'), await hit(PUB + '/v1/users/' + me));
  add(row('내 과목(공개)', '/learn/api/public/v1/users/{나}/courses?expand=course'), await hit(PUB + '/v1/users/' + me + '/courses?expand=course'));
  add(row('학기(공개)', '/learn/api/public/v1/terms'), await hit(PUB + '/v1/terms'));

  const courseIds = (memRes.list || [])
    .map((m) => m.course)
    .filter((c) => c && (c.termId || 'none') === termId)
    .map((c) => c.id);

  const ann = row('공지', '/learn/api/public/v1/courses/{과목}/announcements');
  const cols = row('성적 칸(마감일)', '/learn/api/public/v2/courses/{과목}/gradebook/columns');
  const withDue = row('  └ 마감일이 적힌 칸', '(위 주소의 grading.due)');
  const grades = row('내 성적', '/learn/api/public/v2/courses/{과목}/gradebook/users/{나}');
  const att = row('내 제출 기록', '/learn/api/public/v2/courses/{과목}/gradebook/columns/{칸}/attempts?userId={나}');
  const annP = row('공지(내부)', '/learn/api/v1/courses/{과목}/announcements');
  const colsP = row('성적 칸(내부)', '/learn/api/v1/courses/{과목}/gradebook/columns');
  for (const c of courseIds) {
    add(ann, await hit(PUB + '/v1/courses/' + c + '/announcements'));
    const colRes = await hit(PUB + '/v2/courses/' + c + '/gradebook/columns');
    add(cols, colRes);
    const due = (colRes.list || []).filter((k) => k.grading && k.grading.due);
    if (colRes.list) {
      withDue.tried++;
      withDue.open++;
      withDue.count += due.length;
    }
    add(grades, await hit(PUB + '/v2/courses/' + c + '/gradebook/users/' + me));
    // 제출 기록은 과목마다 칸 하나만 물어본다
    const pick = due[0] || (colRes.list || []).find((k) => k.grading && k.grading.type === 'Attempts');
    if (pick) {
      const a = await hit(PUB + '/v2/courses/' + c + '/gradebook/columns/' + pick.id + '/attempts?userId=' + me);
      // 한 번도 시작하지 않은 과제는 404가 온다 — 막힌 게 아니라 제출 기록이 없는 것이라 열림(0개)으로 센다
      add(att, a.status === 404 ? { status: 200, list: [] } : a);
    }
    add(annP, await hit(PRIV + '/courses/' + c + '/announcements'));
    add(colsP, await hit(PRIV + '/courses/' + c + '/gradebook/columns'));
  }

  const span = 55 * 24 * 60 * 60 * 1000;
  const q = 'since=' + encodeURIComponent(new Date(Date.now() - span).toISOString()) + '&until=' + encodeURIComponent(new Date(Date.now() + span).toISOString());
  add(row('일정(앞뒤 55일)', '/learn/api/public/v1/calendars/items?since&until'), await hit(PUB + '/v1/calendars/items?' + q));
  add(row('일정 중 과제 마감', '/learn/api/public/v1/calendars/items?type=GradebookColumn'), await hit(PUB + '/v1/calendars/items?type=GradebookColumn&' + q));

  return { courses: courseIds.length, rows };
}
