import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { queryKeys, useData, useSubjects } from '../data/DataProvider';
import { accessRequestAPI, adminAPI } from '../services/api';
import { authAPIService } from '../services/authApi';
import type { AppUser } from '../types/auth';
import { Button, Loading, SkelRows, useToast } from '../ui';
import { navigate, useHashRoute } from '../utils/hashRoute';
import { MagicSection, type RenderMagic } from './MagicAdmin';
import { ADMIN_PARTS, type AdminPart } from './adminParts';
import '../components/auth.css';

const msg = (e: unknown, fallback: string) => (e as { userMessage?: string }).userMessage ?? fallback;

/** #/admin — 🪄 마술봉 · (있을 때만) 만들기 신청 · 신고된 문제 · 과목 공개 · 사용자.
 *  설명 글은 빼고 제목에 마우스를 올리면 보이게, 처리할 게 없는 칸은 숨긴다 (2026-11-25)
 *  #/admin?part=<칸>이면 그 칸 하나만 넓게 — ⚙️ 개발자 모드의 칸 버튼이 연다 (2026-11-25) */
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
    : u.canMake ? { cls: 'make', label: '🪄 만들기' }
      : u.canView ? { cls: '', label: '열람' }
        : { cls: 'off', label: '아주대 아님' };

// 버튼마다 바뀌는 목록만 다시 불러온다 — 예전엔 무엇을 하든 6개를 모두 다시 불렀다
const K: Record<'requests' | 'users' | 'reports' | 'all', QueryKey> = {
  requests: ['access-requests'],
  users: ['users'],
  reports: ['quiz-reports'],
  all: ['all-subjects'],
};

export default function AdminPage({ onViewAs, renderMagic }: { onViewAs?: (who: { id: string; name: string }) => void; renderMagic: RenderMagic }) {
  const { user } = useAuth();
  const toast = useToast();
  const client = useQueryClient();
  const [busy, setBusy] = useState<string>('');
  const part = useHashRoute().params.get('part');
  const shows = (k: AdminPart) => !part || part === k;

  // 대기 중인 것만 — ⚙️ 계정 칸 배지와 같은 키라 한 번만 불러온다
  const requests = useQuery({ queryKey: ['access-requests', 'pending'], queryFn: () => accessRequestAPI.listAccessRequests('pending') });
  const users = useQuery({ queryKey: K.users, queryFn: async () => (await authAPIService.getAllUsers()).data.users });
  const port = useData();
  const quizReports = useQuery({ queryKey: K.reports, queryFn: () => port.listQuizReports() });
  const { data: subjects = [] } = useSubjects();
  // 누가 어떤 과목을 갖고 있나 — 비공개 과목까지 (useSubjects는 내가 볼 수 있는 것만)
  const allSubjects = useQuery({ queryKey: K.all, queryFn: () => adminAPI.listAllSubjects() });
  const subjectsOf = (id: string) => (allSubjects.data ?? []).filter((s) => s.ownerId === id);
  // 내 과목은 공개·펜을 고르고, 친구 과목은 공개 내리기(잠금)·잠금 풀기만 (서버가 그것만 받는다)
  const mySubjects = subjects.filter((s) => s.ownerId === user?.id);
  const friendSubjects = subjects.filter((s) => s.ownerId !== user?.id);
  const nameOf = (id: string) => (users.data ?? []).find((u: AppUser) => u.id === id)?.name ?? '';
  // 과목 주인으로 고를 수 있는 사람 — 서버(setSubjectOwner)와 같은 규칙: 🪄 만들기 권한 + 활성 계정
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
    <div className="admin-page">
      <div className="admin-page-head">
        <h1>{ADMIN_PARTS.find((x) => x.key === part)?.label ?? '개발자 화면'}</h1>
        <Button onClick={() => navigate('/')}>← 과목으로</Button>
      </div>

      {shows('magic') && <MagicSection renderMagic={renderMagic} userId={user?.id} />}

      {/* 그 탭만 볼 때는 기다리는 동안 빈 화면 대신 목록 모양 (전체 보기에선 있을 때만 생기는 칸이라 두지 않는다) */}
      {part === 'requests' && requests.isPending && <Loading what="만들기 신청"><SkelRows n={3} /></Loading>}
      {part === 'requests' && requests.data?.length === 0 && <p className="muted">기다리는 신청이 없어요.</p>}
      {shows('requests') && requests.error && <p className="auth-error" role="alert">{msg(requests.error, '만들기 신청을 불러오지 못했어요')}</p>}
      {shows('requests') && !!requests.data?.length && (
        <section className="admin-section" aria-labelledby="admin-requests">
          <h3 id="admin-requests">🪄 만들기 신청</h3>
          <ul className="admin-list">
            {requests.data.map((r) => (
              <li key={r.id} className="admin-item">
                <div className="admin-who">
                  <strong>{r.requesterName}</strong>
                  {r.requesterEmail ? <span className="muted">{r.requesterEmail}</span> : <span className="auth-error">⚠ 이메일 없는 옛 익명 계정 — 승인하지 마세요</span>}
                  {r.message && <span>“{r.message}”</span>}
                  <span className="muted admin-when">{new Date(r.createdAt).toLocaleString('ko-KR')}</span>
                </div>
                <div className="auth-row">
                  <Button size="small" variant="primary" disabled={!!busy} onClick={() => void act(`a${r.id}`, () => accessRequestAPI.approveAccessRequest(r.id), `${r.requesterName}: 승인했어요`, [K.requests, K.users])}>승인</Button>
                  <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`r${r.id}`, () => accessRequestAPI.rejectAccessRequest(r.id), `${r.requesterName}: 거절했어요`, [K.requests])}>거절</Button>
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
                  <span className="auth-error">🚩 “{r.message}” — {r.reporter?.nickname ?? r.reporter?.name ?? '?'}</span>
                  <span className="muted">{r.quiz.subjectName} · {r.quiz.format.toUpperCase()} · {r.author ? `✍️ ${r.author.nickname ?? r.author.name}` : 'WingWing'}</span>
                  <strong>{r.quiz.question}</strong>
                  <ol className="admin-choices">{r.quiz.choices.map((c, i) => <li key={i} className={i === r.quiz.answerIndex ? 'ok' : ''}>{c.text} <span className="muted">— {c.explanation}</span></li>)}</ol>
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

      {shows('subjects') && <section className="admin-section" aria-labelledby="admin-subjects">
        <h3 id="admin-subjects" title="공개: 친구들이 보고 풀 수만 있어요. 펜툴: 내용이 굳었을 때 켜요(장을 다시 반영하면 그 장 펜 표시가 사라져요)">과목 공개</h3>
        {mySubjects.length > 0 && (
          <ul className="admin-list">
            {mySubjects.map((s) => (
              <li key={s.id} className="admin-item">
                <div className="admin-who"><strong>{s.name}</strong></div>
                {/* 두 스위치를 한 덩어리로 묶어 폰에서도 과목명 아래 한 줄에 같이 둔다 */}
                <div className="admin-switches">
                  <label className="admin-switch">
                    <input type="checkbox" checked={s.published === true} disabled={!!busy}
                      onChange={(e) => void act(`s${s.id}`, () => adminAPI.updateSubject(s.id, { published: e.target.checked }), e.target.checked ? `${s.name}: 공개했어요` : `${s.name}: 비공개로 바꿨어요`, subjectKeys)} />
                    <span>과목 공개</span>
                  </label>
                  <label className="admin-switch">
                    <input type="checkbox" checked={s.penEnabled === true} disabled={!!busy}
                      onChange={(e) => void act(`p${s.id}`, () => adminAPI.updateSubject(s.id, { pen_enabled: e.target.checked }), e.target.checked ? `${s.name}: 친구도 펜을 써요` : `${s.name}: 펜을 막았어요`, subjectKeys)} />
                    <span>펜툴 허용</span>
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}
        {friendSubjects.length > 0 && <>
          <h4 title="내리면 잠겨서 만든 사람이 다시 켜지 못해요. 잠금을 풀면 다시 켤 수 있어요">친구가 공개한 과목</h4>
          <ul className="admin-list">
            {friendSubjects.map((s) => (
              <li key={s.id} className="admin-item">
                <div className="admin-who"><strong>{s.name}</strong><span className="muted">{nameOf(s.ownerId)}</span></div>
                {s.publishLocked
                  ? <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`u${s.id}`, () => adminAPI.updateSubject(s.id, { publish_locked: false }), `${s.name}: 잠금을 풀었어요`, subjectKeys)}>잠금 풀기</Button>
                  : <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`d${s.id}`, () => adminAPI.updateSubject(s.id, { published: false }), `${s.name}: 공개를 내렸어요`, subjectKeys)}>공개 내리기</Button>}
              </li>
            ))}
          </ul>
        </>}
        {/* 과목마다 주인 한 명 (2026-12-07) — 주인이 🪄 반영·공개·펜·수업 기록을 맡는다. 고를 수 있는 사람은 🪄 만들기 권한이 있는 사람만 */}
        {!!allSubjects.data?.length && <>
          <h4 title="주인을 바꾸면 그 사람이 🪄 반영·공개·펜 설정을 맡아요. 🪄 만들기 권한이 있는 사람만 고를 수 있어요">과목 주인</h4>
          <ul className="admin-list">
            {allSubjects.data.map((s) => {
              // 지금 주인이 만들기 권한을 잃었어도 칸에는 보이게 (고르는 목록에서 사라지지 않게)
              const owners = makers.some((u) => u.id === s.ownerId) ? makers : [...makers, ...(users.data ?? []).filter((u: AppUser) => u.id === s.ownerId)];
              return (
                <li key={s.id} className="admin-item">
                  <div className="admin-who"><strong>{s.name}</strong></div>
                  <select className="admin-owner" aria-label={`${s.name} 주인`} value={s.ownerId} disabled={!!busy || users.isPending}
                    onChange={(e) => {
                      const to = e.target.value;
                      const name = nameOf(to);
                      if (!window.confirm(`'${s.name}' 주인을 ${name}(으)로 바꿀까요? 이제 ${name}만 🪄 반영·공개·펜 설정을 할 수 있어요.`)) return;
                      void act(`o${s.id}`, () => adminAPI.setSubjectOwner(s.id, to), `${s.name}: 주인을 ${name}(으)로 바꿨어요`, subjectKeys);
                    }}>
                    {owners.map((u: AppUser) => <option key={u.id} value={u.id}>{u.name}{u.nickname ? ` · ${u.nickname}` : ''}</option>)}
                  </select>
                </li>
              );
            })}
          </ul>
        </>}
      </section>}

      {shows('users') && <section className="admin-section" aria-labelledby="admin-users">
        <h3 id="admin-users" title="이름 앞 점: 진한 색 = 관리자, 초록 = 🪄 만들기, 회색 = 열람">사용자</h3>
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
                </li>
              );
            })}
          </ul>
        )}
      </section>}
    </div>
  );
}
