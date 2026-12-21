// eclass에서 읽은 것 → 내가 할 일. AI 없이 규칙으로만 가른다.
// 순수 함수라 node로 시험한다(todo.test.mjs). 읽는 쪽은 crawl.js의 'todo' 모드.

import { link } from './site.js';

export const DAY = 24 * 60 * 60 * 1000;
const UNSURE_DAYS = 14; // 제출 여부를 못 읽은 항목은 마감 뒤 2주까지만 보여 준다

// 낸 것으로 보는 제출 상태(Blackboard attempts의 status)
const SUBMITTED = new Set(['NeedsGrading', 'Completed', 'InProgressAgain', 'NeedsGradingAgain']);

// done 채점됨·면제 / submitted 냄 / draft 쓰다 만 것 / missing 안 냄 / unknown 읽지 못함
export function stateOf(col, grade, attempts) {
  const graded = !!(grade && grade.graded);
  if (grade && grade.exempt) return 'done';
  if (Array.isArray(attempts) && attempts.some((a) => SUBMITTED.has(a.status))) return graded ? 'done' : 'submitted';
  // 0점은 안 내서 0점 처리된 것일 수 있다 — 제출 기록을 읽었는데 낸 게 없으면 아래에서 '안 냄'으로 간다
  if (graded && !(grade.zero && col.type === 'Attempts' && Array.isArray(attempts))) return 'done';
  // 제출 기록을 못 읽을 때만 성적 칸의 '채점 대기' 표시를 믿는다(공식 문서가 이 표시는 부정확할 수 있다고 한다)
  const waiting = grade && grade.needsGrading ? 'submitted' : 'unknown';
  // 교수님이 손으로 점수를 넣는 칸(발표·출석 등)은 온라인 제출이 없어 낸 건지 알 수 없다
  if (col.type !== 'Attempts') return waiting;
  if (!Array.isArray(attempts)) return waiting;
  return attempts.some((a) => a.status === 'InProgress') ? 'draft' : 'missing';
}

// raw: { courses: [{ id, name, announcements|null, columns|null, grades|null, attempts: { [칸 id]: []|null } }] }
// acks: { [과목 id:공지 id]: 확인한 때의 수정 시각 } · now: ms
export function buildTodo(raw, acks, now) {
  const out = {
    soon: [], // 안 냈고 마감이 남음 (가까운 순)
    overdue: [], // 안 냈고 마감이 지남 (최근 순)
    unsure: [], // 제출 여부를 읽지 못함
    done: [], // 냈거나 채점됨 — 대조용
    news: [], // 확인 안 한 공지 (새것부터)
    blocked: { announcements: [], columns: [], submit: [] }, // 읽지 못한 과목 이름
    noDue: 0, // 마감일이 없어 뺀 항목 수
  };
  for (const c of (raw && raw.courses) || []) {
    if (!c.announcements) out.blocked.announcements.push(c.name);
    for (const a of c.announcements || []) {
      const stamp = a.modified || a.created || '';
      const key = c.id + ':' + a.id;
      const ack = acks[key];
      // 확인한 뒤에 교수님이 고친 공지는 다시 보여 준다
      if (ack !== undefined && !(stamp > ack)) continue;
      out.news.push({
        key,
        stamp,
        courseId: c.id,
        course: c.name,
        title: a.title || '(제목 없음)',
        snippet: a.snippet || '',
        edited: ack !== undefined,
        link: link.announcements(c.id),
      });
    }

    if (!c.columns) {
      out.blocked.columns.push(c.name);
      continue;
    }
    const gradeBy = {};
    for (const g of c.grades || []) gradeBy[g.columnId] = g;
    const attempts = c.attempts || {};
    let submitBlocked = false;
    for (const col of c.columns) {
      if (col.type === 'Calculated' || col.hidden) continue; // 총점 같은 계산 칸은 할 일이 아니다
      const grade = gradeBy[col.id];
      if (!col.due) {
        if (!(grade && (grade.graded || grade.exempt))) out.noDue++;
        continue;
      }
      if (attempts[col.id] === null) submitBlocked = true;
      const state = stateOf(col, grade, attempts[col.id]);
      const due = Date.parse(col.due);
      const item = {
        key: c.id + ':' + col.id,
        courseId: c.id,
        course: c.name,
        title: col.name || '(이름 없음)',
        due,
        state,
        link: link.assessment(c.id, col.contentId),
      };
      if (state === 'done' || state === 'submitted') out.done.push(item);
      else if (state === 'unknown') {
        if (due >= now - UNSURE_DAYS * DAY) out.unsure.push(item);
      } else if (due >= now) out.soon.push(item);
      else out.overdue.push(item);
    }
    if (submitBlocked) out.blocked.submit.push(c.name);
  }
  out.soon.sort((a, b) => a.due - b.due);
  out.unsure.sort((a, b) => a.due - b.due);
  out.overdue.sort((a, b) => b.due - a.due);
  out.done.sort((a, b) => b.due - a.due);
  out.news.sort((a, b) => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0));
  return out;
}

// 공지에서 '확인'을 눌렀을 때 acks에 더할 것
export function ackPatch(newsItems) {
  const patch = {};
  for (const n of newsItems) patch[n.key] = n.stamp;
  return patch;
}

const pad = (n) => String(n).padStart(2, '0');
const dayStart = (t) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

// "오늘 23:59 마감" · "내일 23:59 마감" · "D-3 · 12/24(목) 23:59" · "3일 지남 · 12/18(금)"
export function when(due, now) {
  const d = new Date(due);
  const days = Math.round((dayStart(due) - dayStart(now)) / DAY);
  const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
  const md = d.getMonth() + 1 + '/' + d.getDate() + '(' + '일월화수목금토'[d.getDay()] + ')';
  if (due < now) return days === 0 ? '오늘 ' + hm + ' 마감 지남' : -days + '일 지남 · ' + md;
  if (days === 0) return '오늘 ' + hm + ' 마감';
  if (days === 1) return '내일 ' + hm + ' 마감';
  return 'D-' + days + ' · ' + md + ' ' + hm;
}

// 마감이 하루 안으로 들어온, 아직 알리지 않은 항목. notified: { [mark]: true }
export function dueAlerts(todo, now, notified) {
  return todo.soon
    .concat(todo.unsure)
    .filter((i) => i.due > now && i.due - now <= DAY && !notified[i.key + '@' + i.due])
    .map((i) => ({
      mark: i.key + '@' + i.due,
      title: '곧 마감: ' + i.title,
      message: i.course + ' · ' + when(i.due, now) + (i.state === 'unknown' ? ' · 제출 여부 확인 필요' : ''),
      link: i.link,
    }));
}

// 마감이 일주일 넘게 지난 알림 기록은 버린다
export function pruneNotified(notified, now) {
  const keep = {};
  for (const mark of Object.keys(notified)) {
    const due = Number(mark.slice(mark.lastIndexOf('@') + 1));
    if (due > now - 7 * DAY) keep[mark] = true;
  }
  return keep;
}
