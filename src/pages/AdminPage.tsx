import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { FEATURES } from '../app/features';
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { queryKeys, useData } from '../data/DataProvider';
import { adminAPI } from '../services/api';
import { authAPIService } from '../services/authApi';
import type { AppUser } from '../types/auth';
import { Button, Loading, Markdown, Modal, SkelRows, useToast } from '../ui';
import { navigate, useHashRoute } from '../utils/hashRoute';
import { ADMIN_PARTS, adminPublishLabel, type AdminPart } from './adminParts';
import '../components/auth.css';

const msg = (e: unknown, fallback: string) => (e as { userMessage?: string }).userMessage ?? fallback;

/** #/admin — 관리자 화면: (있을 때만) 공개 신청 · 공개 과목 · 신고된 문제 · 사용자.
 *  관리자는 사이트 전체만 본다 — 과목 내용 · 🪄 · 펜툴은 과목 주인 판에서 (2026-12-08 역할 정리)
 *  설명 글은 빼고 제목에 마우스를 올리면 보이게, 처리할 게 없는 칸은 숨긴다 (2026-11-25)
 *  #/admin?part=<칸>이면 그 칸 하나만 넓게 */
/** "지금 접속 중" = 2분 안에 알림이 온 사람 */
const ONLINE_MS = 2 * 60_000;
function seenLabel(at?: string | null): { online: boolean; text: string } {
  if (!at) return { online: false, text: '접속 기록 없음' };
  const ms = Date.now() - Date.parse(at);
  if (ms < ONLINE_MS) return { online: true, text: '지금 접속 중' };
  const m = Math.round(ms / 60_000);
  return { online: false, text: m < 60 ? `${m}분 전` : m < 60 * 24 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전` };
}
type Where = { subjectName?: string; nodeLabel?: string; view?: string } | null;
const whereText = (w: Where) => (w ? [w.subjectName, w.nodeLabel, w.view].filter(Boolean).join(' · ') : '');
/** 역할은 글자 칩 대신 이름 앞 색 점 (마우스를 올리면 이름) */
const roleOf = (u: AppUser) =>
  u.userType === 'admin' ? { cls: 'admin', label: '관리자' }
    : u.canView ? { cls: 'make', label: FEATURES.magic ? '학생: 공부 · 과목 만들기' : '학생: 공부' }
      : { cls: 'off', label: '아주대 아님' };

// 버튼마다 바뀌는 목록만 다시 불러온다 — 예전엔 무엇을 하든 6개를 모두 다시 불렀다
const K: Record<'requests' | 'users' | 'reports' | 'all', QueryKey> = {
  requests: ['publish-requests'],
  users: ['users'],
  reports: ['quiz-reports'],
  all: ['all-subjects'],
};

const MB = 1024 * 1024;

export default function AdminPage({ onViewAs }: { onViewAs?: (who: { id: string; name: string }) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const client = useQueryClient();
  const [busy, setBusy] = useState<string>('');
  /** 역할을 바꾸려고 고른 사람 — 확인 창(바깥을 누르면 닫힘)을 띄운다 */
  const [roleFor, setRoleFor] = useState<AppUser | null>(null);
  const part = useHashRoute().params.get('part');
  const shows = (k: AdminPart) => !part || part === k;

  // 기다리는 공개 신청 — ⚙️ 계정 칸 배지와 같은 키라 한 번만 불러온다
  const requests = useQuery({ queryKey: K.requests, queryFn: () => adminAPI.listPublishRequests() });
  const users = useQuery({ queryKey: K.users, queryFn: async () => (await authAPIService.getAllUsers()).data.users });
  const port = useData();
  const quizReports = useQuery({ queryKey: K.reports, queryFn: () => port.listQuizReports() });
  // 누가 어떤 과목을 갖고 있나 — 비공개 과목까지 (useSubjects는 내가 볼 수 있는 것만)
  const allSubjects = useQuery({ queryKey: K.all, queryFn: () => adminAPI.listAllSubjects() });
  const subjectsOf = (id: string) => (allSubjects.data ?? []).filter((s) => s.ownerId === id);
  const nameOf = (id: string) => (users.data ?? []).find((u: AppUser) => u.id === id)?.name ?? '';
  // 과목 주인으로 고를 수 있는 사람 — 서버(setSubjectOwner)와 같은 규칙: 아주대 · 관리자 활성 계정
  const makers = (users.data ?? []).filter((u: AppUser) => u.canMake && u.isActive);
  const subjectKeys = [queryKeys.subjects, K.all];

  async function act(key: string, f: () => Promise<unknown>, done: string, refresh: QueryKey[]) {
    setBusy(key);
    try {
      await f();
      toast(done);
      await Promise.all(refresh.map((queryKey) => client.invalidateQueries({ queryKey })));
    } catch (e) {
      toast(msg(e, '처리하지 못했어요'), 'error');
    } finally {
      setBusy('');
    }
  }

  return (
    <main className="admin-page">
      <div className="admin-page-head">
        <h1>{ADMIN_PARTS.find((x) => x.key === part)?.label ?? '관리자 화면'}</h1>
        <Button onClick={() => navigate('/')}>← 과목으로</Button>
      </div>

      {/* 그 탭만 볼 때는 기다리는 동안 빈 화면 대신 목록 모양 (전체 보기에선 있을 때만 생기는 칸이라 두지 않는다) */}
      {part === 'requests' && requests.isPending && <Loading what="공개 신청"><SkelRows n={3} /></Loading>}
      {part === 'requests' && requests.data?.length === 0 && <p className="muted">기다리는 공개 신청이 없어요.</p>}
      {shows('requests') && requests.error && <p className="auth-error" role="alert">{msg(requests.error, '공개 신청을 불러오지 못했어요')}</p>}
      {shows('requests') && !!requests.data?.length && (
        <section className="admin-section" aria-labelledby="admin-requests">
          <h3 id="admin-requests" title="승인하면 아주대 모두가 🔍 공개 과목 담기에서 찾아 담을 수 있어요. 거절하면 주인만 보는 과목으로 남고, 주인은 다시 신청할 수 있어요">공개 신청</h3>
          <ul className="admin-list">
            {requests.data.map((r) => (
              <li key={r.id} className="admin-item">
                <div className="admin-who">
                  <strong><i className="admin-dot wait" aria-hidden />{r.name}</strong>
                  <span className="muted">{[r.code, r.professor].filter(Boolean).join(' · ')}{r.code || r.professor ? ' · ' : ''}{r.ownerName ?? '?'}{r.ownerNickname ? ` · ✍️ ${r.ownerNickname}` : ''}</span>
                  <span className="muted admin-when">{new Date(r.requestedAt).toLocaleString('ko-KR')}</span>
                </div>
                <div className="auth-row">
                  <Button size="small" variant="primary" disabled={!!busy} onClick={() => void act(`a${r.id}`, () => adminAPI.approvePublish(r.id), `${r.name}: 공개했어요`, [K.requests, ...subjectKeys])}>승인</Button>
                  <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`r${r.id}`, () => adminAPI.rejectPublish(r.id), `${r.name}: 거절했어요`, [K.requests, ...subjectKeys])}>거절</Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {part === 'reports' && quizReports.isPending && <Loading what="신고"><SkelRows n={3} /></Loading>}
      {part === 'reports' && quizReports.data?.length === 0 && <p className="muted">신고된 문제가 없어요.</p>}
      {shows('reports') && quizReports.error && <p className="auth-error" role="alert">{msg(quizReports.error, '신고를 불러오지 못했어요')}</p>}
      {shows('reports') && !!quizReports.data?.length && (
        <section className="admin-section" aria-labelledby="admin-quiz-reports">
          <h3 id="admin-quiz-reports" title="내리면 모두에게서 사라지고(풀이 기록은 남아요), 그대로 두면 신고만 닫혀요">🚩 신고된 문제</h3>
          <ul className="admin-list">
            {quizReports.data.map((r) => (
              <li key={r.id} className="admin-item admin-quiz">
                <div className="admin-who">
                  <span className="auth-error">🚩 “{r.message}” · {r.reporter?.nickname ?? r.reporter?.name ?? '?'}</span>
                  <span className="muted">{r.quiz.subjectName} · {r.quiz.format.toUpperCase()} · {r.author ? `✍️ ${r.author.nickname ?? r.author.name}` : 'WingWing'}</span>
                  {/* 문제 · 선지는 수식($…$) · 굵게(**…**)가 든 마크다운 — 날글자로 보이지 않게 풀이 화면과 같이 그린다 (2026-12-13) */}
                  <strong><Markdown inline markdown={r.quiz.question} /></strong>
                  <ol className="admin-choices">{r.quiz.choices.map((c, i) => <li key={i} className={i === r.quiz.answerIndex ? 'ok' : ''}><Markdown inline markdown={c.text} /> <span className="muted">· <Markdown inline markdown={c.explanation} /></span></li>)}</ol>
                </div>
                <div className="auth-row">
                  {/* 이미 내린 문제면 내리기 버튼 대신 닫기만 */}
                  {!r.quiz.retired && <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`rr${r.id}`, () => port.resolveQuizReport(r.id, 'retire'), '문제를 내렸어요', [K.reports])}>문제 내리기</Button>}
                  <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`rd${r.id}`, () => port.resolveQuizReport(r.id, 'dismiss'), '신고를 닫았어요', [K.reports])}>그대로 두기</Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 모든 과목: 비공개까지 전부 — 과목마다 공개 상태(글) · 내리기(잠금) · 잠금 풀기 · 용량 · 주인 바꾸기. 공개는 주인의 신청 → 위 '공개 신청'에서 승인 (2026-12-08)
          예전 이름 '공개 과목'은 비공개 과목도 나와 내용과 맞지 않았다 — 주인 바꾸기 · 용량은 비공개 과목에도 필요해 거르지 않고 이름을 바꿨다 (2026-12-13) */}
      {shows('subjects') && <section className="admin-section" aria-labelledby="admin-subjects">
        <h3 id="admin-subjects" title={`비공개 과목까지 모두 보여요. 주인을 바꾸면 그 사람이 ${FEATURES.magic ? '🪄 · ' : ''}공개 신청 · 펜툴을 맡아요`}>모든 과목</h3>
        {allSubjects.isPending ? <Loading what="과목"><SkelRows n={3} /></Loading> : allSubjects.error ? (
          <div className="auth-row" role="alert">
            <p className="auth-error">{msg(allSubjects.error, '과목을 불러오지 못했어요')}</p>
            <Button size="small" onClick={() => void allSubjects.refetch()} disabled={allSubjects.isFetching}>다시 시도</Button>
          </div>
        ) : !allSubjects.data?.length ? <p className="muted">아직 과목이 없어요.</p> : (
          <ul className="admin-list">
            {allSubjects.data.map((s) => {
              // 지금 주인이 만들기 권한을 잃었어도 칸에는 보이게 (고르는 목록에서 사라지지 않게)
              const owners = makers.some((u) => u.id === s.ownerId) ? makers : [...makers, ...(users.data ?? []).filter((u: AppUser) => u.id === s.ownerId)];
              const dot = adminPublishLabel(s);
              return (
                <li key={s.id} className="admin-item">
                  <div className="admin-who"><strong><i className={`admin-dot ${dot.cls}`} aria-hidden />{s.name}</strong><span className={`admin-state ${dot.cls}`}>{dot.label}</span></div>
                  <div className="auth-row">
                    {s.publishLocked
                      ? <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`u${s.id}`, () => adminAPI.updateSubject(s.id, { publish_locked: false }), `${s.name}: 잠금을 풀었어요`, subjectKeys)}>잠금 풀기</Button>
                      : s.published && <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`d${s.id}`, () => adminAPI.updateSubject(s.id, { published: false }), `${s.name}: 공개를 내렸어요`, subjectKeys)}>공개 내리기</Button>}
                    {/* 저장 공간: 쓴 양 / 한도 — 한도는 과목마다 늘려 준다 (2026-12-08, 기본 250MB) */}
                    <span className="admin-storage" title="이 과목 저장 공간 (자료 원본 · 그림 · 포스트잇 그림)">
                      <small className={s.usedBytes >= s.storageLimitMb * 0.9 * MB ? 'near' : 'muted'}>{Math.round(s.usedBytes / MB)} /</small>
                      <select className="admin-owner" aria-label={`${s.name} 용량 한도`} value={s.storageLimitMb} disabled={!!busy}
                        onChange={(e) => { const to = Number(e.target.value); void act(`l${s.id}`, () => adminAPI.setStorageLimit(s.id, to), `${s.name}: 한도를 ${to}MB로 바꿨어요`, subjectKeys); }}>
                        {[...new Set([250, 500, 1000, s.storageLimitMb])].sort((x, y) => x - y).map((n) => <option key={n} value={n}>{n}MB</option>)}
                      </select>
                    </span>
                    <select className="admin-owner" aria-label={`${s.name} 주인`} value={s.ownerId} disabled={!!busy || users.isPending}
                      onChange={(e) => {
                        const to = e.target.value;
                        const name = nameOf(to);
                        if (!window.confirm(`'${s.name}' 주인을 ${name}(으)로 바꿀까요? 이제 ${name}만 ${FEATURES.magic ? '🪄 · ' : ''}공개 신청 · 펜툴을 할 수 있어요.`)) return;
                        void act(`o${s.id}`, () => adminAPI.setSubjectOwner(s.id, to), `${s.name}: 주인을 ${name}(으)로 바꿨어요`, subjectKeys);
                      }}>
                      {owners.map((u: AppUser) => <option key={u.id} value={u.id}>{u.name}{u.nickname ? ` · ${u.nickname}` : ''}</option>)}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>}

      {shows('users') && <section className="admin-section" aria-labelledby="admin-users">
        <h3 id="admin-users" title={`이름 앞 점: 진한 색 = 관리자, 초록 = 학생(아주대: 공부${FEATURES.magic ? ' · 과목 만들기' : ''}), 테두리만 = 아주대 아님`}>사용자</h3>
        {users.isPending ? (
          <Loading what="사용자 목록"><SkelRows /></Loading>
        ) : users.error ? (
          <p className="auth-error" role="alert">{msg(users.error, '불러오지 못했어요')}</p>
        ) : (
          <ul className="admin-list">
            {/* 이메일 없는 옛 익명 계정은 숨기되, 열람 권한이 있거나 과목을 가졌으면 보여 준다 */}
            {(users.data ?? []).filter((u: AppUser) => u.email || u.canView || subjectsOf(u.id).length > 0).map((u: AppUser) => {
              const role = roleOf(u);
              const x = u as AppUser & { lastSeenAt?: string | null; lastWhere?: Where };
              const seen = seenLabel(x.lastSeenAt);
              const w = whereText(x.lastWhere ?? null);
              return (
                <li key={u.id} className="admin-item">
                  <div className="admin-who">
                    <strong><i className={`admin-role ${role.cls}`} title={role.label} aria-label={role.label} />{u.name}{u.nickname ? <span className="muted"> · ✍️ {u.nickname}</span> : ''}</strong>
                    {u.email ? <span className="muted">{u.email}</span> : <span className="auth-error">⚠ 이메일 없는 옛 익명 계정</span>}
                    {subjectsOf(u.id).length > 0 && (
                      <ul className="admin-owned" aria-label={`${u.name}의 과목`}>
                        {subjectsOf(u.id).map((s) => (
                          <li key={s.id} title={`${s.published ? '공개' : '비공개'}${s.publishLocked ? ' · 잠김' : ''} · 문제 ${s.quizCount} · ${new Date(s.createdAt).toLocaleDateString('ko-KR')} 만듦`}>
                            <i className={`admin-dot ${s.published ? 'on' : ''}`} aria-label={s.published ? '공개' : '비공개'} />{s.name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <span className={`admin-seen ${seen.online ? 'on' : ''}`} title={x.lastSeenAt ? new Date(x.lastSeenAt).toLocaleString('ko-KR') : undefined}>
                    {seen.online ? '🟢' : '⚪'} {seen.text}{w ? ` · ${seen.online ? '' : '마지막: '}${w}` : ''}
                  </span>
                  {u.id !== user?.id && u.canView && onViewAs && (
                    <Button size="small" variant="ghost" onClick={() => onViewAs({ id: u.id, name: u.name })} title="이 사람이 보는 화면(풀이·펜·포스트잇)을 읽기 전용으로 보기">👁 이 사람으로 보기</Button>
                  )}
                  {/* 역할 바꾸기: 예전엔 서버 명령으로만 했다. 나 자신(실수로 내 권한을 잃지 않게) · 비활성 · 이메일 없는 계정은 뺀다 — 서버도 비활성 · 마지막 관리자는 막는다 */}
                  {u.id !== user?.id && u.isActive && u.email && (
                    <Button size="small" variant="ghost" disabled={!!busy} onClick={() => setRoleFor(u)}>{u.userType === 'admin' ? '관리자 해제' : '관리자로 지정'}</Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>}

      <Modal open={!!roleFor} title={roleFor?.userType === 'admin' ? '관리자 해제' : '관리자로 지정'} onClose={() => setRoleFor(null)}
        actions={<>
          <Button variant="ghost" onClick={() => setRoleFor(null)}>그만두기</Button>
          <Button variant={roleFor?.userType === 'admin' ? 'danger' : 'primary'} disabled={!!busy} onClick={() => {
            if (!roleFor) return;
            const { id, name, userType } = roleFor;
            const to = userType === 'admin' ? 'user' : 'admin';
            setRoleFor(null);
            void act(`t${id}`, () => authAPIService.changeUserType(id, to), to === 'admin' ? `${name}: 관리자로 지정했어요` : `${name}: 관리자에서 해제했어요`, [K.users]);
          }}>{roleFor?.userType === 'admin' ? '해제하기' : '지정하기'}</Button>
        </>}>
        {roleFor?.userType === 'admin'
          ? <p><b>{roleFor.name}</b> <span className="muted">({roleFor.email})</span>을 관리자에서 해제할까요? 다시 학생이 돼요. 이 사람의 과목과 기록은 그대로예요.</p>
          : <p><b>{roleFor?.name}</b> <span className="muted">({roleFor?.email})</span>을 관리자로 지정할까요? 관리자는 공개 신청 승인 · 거절, 공개 과목 내리기, 과목 주인 바꾸기, 👁 이 사람으로 보기, 다른 사람의 역할 바꾸기를 할 수 있어요.</p>}
      </Modal>
    </main>
  );
}
