// node --test tools/eclass-saver/todo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTodo, stateOf, when, dueAlerts, pruneNotified, ackPatch, DAY } from './todo.js';
import { HOST, TAB_MATCH } from './site.js';

// 컴퓨터 시간대와 상관없이 같게 나오도록 시각은 모두 "이 컴퓨터 시간"으로 만든다
const at = (mo, d, h = 0, mi = 0) => new Date(2026, mo - 1, d, h, mi).getTime();
const iso = (mo, d, h = 0, mi = 0) => new Date(at(mo, d, h, mi)).toISOString();
const NOW = at(12, 21, 10, 0);

const col = (id, due, over) => ({ id, name: '과제 ' + id, contentId: 'c' + id, due, type: 'Attempts', ...over });
const course = (over) => ({ id: '_1_1', name: '컴퓨터비젼', announcements: [], columns: [], grades: [], attempts: {}, ...over });

test('제출 상태: 낸 것 · 채점된 것 · 쓰다 만 것 · 안 낸 것 · 모르는 것', () => {
  const c = { type: 'Attempts' };
  assert.equal(stateOf(c, undefined, [{ status: 'NeedsGrading' }]), 'submitted');
  assert.equal(stateOf(c, undefined, [{ status: 'Completed' }]), 'submitted');
  assert.equal(stateOf(c, { graded: true }, [{ status: 'Completed' }]), 'done');
  // 0점: 낸 기록이 없으면 안 낸 것, 낸 기록이 있으면 채점된 것, 기록을 못 읽으면 채점된 것으로 둔다
  assert.equal(stateOf(c, { graded: true, zero: true }, []), 'missing');
  assert.equal(stateOf(c, { graded: true, zero: true }, [{ status: 'Completed' }]), 'done');
  assert.equal(stateOf(c, { graded: true, zero: true }, null), 'done');
  assert.equal(stateOf({ type: 'Manual' }, { graded: true, zero: true }, []), 'done');
  assert.equal(stateOf(c, { graded: true }, undefined), 'done');
  assert.equal(stateOf(c, { exempt: true }, []), 'done');
  assert.equal(stateOf(c, { needsGrading: true }, undefined), 'submitted');
  assert.equal(stateOf(c, undefined, [{ status: 'InProgress' }]), 'draft');
  assert.equal(stateOf(c, undefined, []), 'missing');
  assert.equal(stateOf(c, undefined, null), 'unknown'); // 제출 기록 주소가 막힘
  assert.equal(stateOf({ type: 'Manual' }, undefined, []), 'unknown'); // 온라인 제출이 없는 칸
});

test('안 낸 과제는 마감 가까운 순, 마감 지난 것은 따로 최근 순', () => {
  const t = buildTodo(
    {
      courses: [
        course({
          columns: [col('a', iso(12, 25, 23, 59)), col('b', iso(12, 22, 23, 59)), col('c', iso(12, 10)), col('d', iso(12, 18))],
          attempts: { a: [], b: [{ status: 'InProgress' }], c: [], d: [] },
        }),
      ],
    },
    {},
    NOW,
  );
  assert.deepEqual(t.soon.map((i) => i.title), ['과제 b', '과제 a']);
  assert.equal(t.soon[0].state, 'draft');
  assert.deepEqual(t.overdue.map((i) => i.title), ['과제 d', '과제 c']);
  assert.equal(t.soon[0].link, HOST + '/ultra/courses/_1_1/assessment/cb/overview?courseId=_1_1');
});

test('냈거나 채점된 것은 할 일에서 빠지고 done으로 간다', () => {
  const t = buildTodo(
    {
      courses: [
        course({
          columns: [col('a', iso(12, 25)), col('b', iso(12, 26)), col('c', iso(12, 27))],
          grades: [{ columnId: 'b', graded: true }],
          attempts: { a: [{ status: 'NeedsGrading' }], c: [] },
        }),
      ],
    },
    {},
    NOW,
  );
  assert.deepEqual(t.soon.map((i) => i.title), ['과제 c']);
  assert.deepEqual(t.done.map((i) => i.title).sort(), ['과제 a', '과제 b']);
});

test('제출 여부를 못 읽은 것은 안 냈다고 하지 않고 확인 필요로 둔다 (마감 뒤 2주까지만)', () => {
  const t = buildTodo(
    {
      courses: [
        course({
          columns: [col('a', iso(12, 25)), col('b', iso(12, 15)), col('c', iso(11, 1)), col('m', iso(12, 24), { type: 'Manual' })],
          attempts: { a: null, b: null, c: null },
        }),
      ],
    },
    {},
    NOW,
  );
  assert.deepEqual(t.unsure.map((i) => i.title), ['과제 b', '과제 m', '과제 a']);
  assert.equal(t.soon.length + t.overdue.length, 0);
  assert.deepEqual(t.blocked.submit, ['컴퓨터비젼']);
});

test('계산 칸 · 숨긴 칸은 빼고, 마감일 없는 것은 수만 센다', () => {
  const t = buildTodo(
    {
      courses: [
        course({
          columns: [col('t', iso(12, 25), { type: 'Calculated' }), col('h', iso(12, 25), { hidden: true }), col('n', ''), col('g', '')],
          grades: [{ columnId: 'g', graded: true }],
        }),
      ],
    },
    {},
    NOW,
  );
  assert.equal(t.soon.length + t.overdue.length + t.unsure.length + t.done.length, 0);
  assert.equal(t.noDue, 1);
});

test('새 공지는 새것부터, 확인하면 사라지고, 확인 뒤에 고쳐지면 다시 나온다', () => {
  const raw = {
    courses: [
      course({
        announcements: [
          { id: 'x', title: '기말 안내', created: iso(12, 1), modified: iso(12, 1) },
          { id: 'y', title: '성적 공지', created: iso(12, 20), modified: iso(12, 20) },
        ],
      }),
    ],
  };
  const first = buildTodo(raw, {}, NOW);
  assert.deepEqual(first.news.map((n) => n.title), ['성적 공지', '기말 안내']);
  assert.equal(first.news[0].link, HOST + '/ultra/courses/_1_1/announcements');

  const acks = ackPatch(first.news);
  assert.equal(buildTodo(raw, acks, NOW).news.length, 0);

  raw.courses[0].announcements[0].modified = iso(12, 21, 9);
  const again = buildTodo(raw, acks, NOW);
  assert.deepEqual(again.news.map((n) => n.title), ['기말 안내']);
  assert.equal(again.news[0].edited, true);
});

test('읽지 못한 과목은 없다고 하지 않고 이름을 알려 준다', () => {
  const t = buildTodo({ courses: [course({ name: '생명과학', announcements: null, columns: null })] }, {}, NOW);
  assert.deepEqual(t.blocked.announcements, ['생명과학']);
  assert.deepEqual(t.blocked.columns, ['생명과학']);
});

test('일정에서만 읽은 항목(콘텐츠 id 없음)은 그 과목 성적 화면으로 간다', () => {
  const t = buildTodo({ courses: [course({ columns: [col('a', iso(12, 25), { contentId: undefined })], attempts: { a: [] } })] }, {}, NOW);
  assert.equal(t.soon[0].link, HOST + '/ultra/courses/_1_1/grades');
});

test('마감 글: 오늘 · 내일 · D-n · 지남', () => {
  assert.equal(when(at(12, 21, 23, 59), NOW), '오늘 23:59 마감');
  assert.equal(when(at(12, 22, 9, 0), NOW), '내일 09:00 마감');
  assert.equal(when(at(12, 24, 23, 59), NOW), 'D-3 · 12/24(목) 23:59');
  assert.equal(when(at(12, 18, 23, 59), NOW), '3일 지남 · 12/18(금)');
  assert.equal(when(at(12, 21, 9, 0), NOW), '오늘 09:00 마감 지남');
});

test('마감 하루 전 알림: 하루 안에 들어온 것만, 한 번만', () => {
  const raw = {
    courses: [course({ columns: [col('a', iso(12, 22, 9, 0)), col('b', iso(12, 23, 9, 0)), col('u', iso(12, 21, 23, 0))], attempts: { a: [], b: [], u: null } })],
  };
  const todo = buildTodo(raw, {}, NOW);
  const alerts = dueAlerts(todo, NOW, {});
  assert.deepEqual(alerts.map((a) => a.title), ['곧 마감: 과제 a', '곧 마감: 과제 u']);
  assert.equal(alerts[0].message, '컴퓨터비젼 · 내일 09:00 마감');
  assert.match(alerts[1].message, /제출 여부 확인 필요/);

  const notified = Object.fromEntries(alerts.map((a) => [a.mark, true]));
  assert.equal(dueAlerts(todo, NOW, notified).length, 0);
  // 마감이 바뀌면 새 마감으로 다시 알린다
  raw.courses[0].columns[0].due = iso(12, 22, 8, 0);
  assert.deepEqual(dueAlerts(buildTodo(raw, {}, NOW), NOW, notified).map((a) => a.title), ['곧 마감: 과제 a']);
});

test('오래된 알림 기록은 지운다', () => {
  const old = '_1_1:a@' + (NOW - 8 * DAY);
  const fresh = '_1_1:b@' + (NOW + DAY);
  assert.deepEqual(pruneNotified({ [old]: true, [fresh]: true }, NOW), { [fresh]: true });
});

test('학교 주소는 site.js 한곳 — manifest와 같고, 다른 파일에는 적지 않는다', () => {
  const dir = new URL('.', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8'));
  assert.deepEqual(manifest.host_permissions, [TAB_MATCH]);
  const domain = new URL(HOST).hostname;
  for (const f of ['background.js', 'crawl.js', 'probe.js', 'todo.js', 'plan.js', 'popup.js', 'popup.html']) {
    assert.equal(readFileSync(new URL(f, dir), 'utf8').includes(domain), false, f + '에 학교 주소가 적혀 있다');
  }
});
