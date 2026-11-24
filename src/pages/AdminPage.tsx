import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { queryKeys, useData, useSubjects } from '../data/DataProvider';
import { accessRequestAPI, adminAPI } from '../services/api';
import { authAPIService } from '../services/authApi';
import type { AccessRequestStatus, AppUser } from '../types/auth';
import { Button, Chip, useToast } from '../ui';
import { navigate } from '../utils/hashRoute';
import { MagicSection, type RenderMagic } from './MagicAdmin';
import '../components/auth.css';

const TABS: { key: AccessRequestStatus; label: string }[] = [
  { key: 'pending', label: '대기' },
  { key: 'approved', label: '승인됨' },
  { key: 'rejected', label: '거절됨' },
];
const msg = (e: unknown, fallback: string) => (e as { userMessage?: string }).userMessage ?? fallback;

/** #/admin — 🪄 마술봉 · 열람 신청(실습의 제보 관리) · 사용자 역할(실습의 관리자 화면) · 과목 공개 */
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

export default function AdminPage({ onViewAs, renderMagic }: { onViewAs?: (who: { id: string; name: string }) => void; renderMagic: RenderMagic }) {
  const { user } = useAuth();
  const toast = useToast();
  const client = useQueryClient();
  const [tab, setTab] = useState<AccessRequestStatus>('pending');
  const [busy, setBusy] = useState<string>('');

  const requests = useQuery({
    queryKey: ['access-requests', tab],
    queryFn: () => accessRequestAPI.listAccessRequests(tab),
  });
  const users = useQuery({ queryKey: ['users'], queryFn: async () => (await authAPIService.getAllUsers()).data.users });
  const port = useData();
  const quizReports = useQuery({ queryKey: ['quiz-reports'], queryFn: () => port.listQuizReports() });
  const invites = useQuery({ queryKey: ['invites'], queryFn: async () => (await authAPIService.getInvites()).data.invites });
  const [inviteText, setInviteText] = useState('');
  const { data: subjects = [] } = useSubjects();
  // 누가 어떤 과목을 갖고 있나 — 비공개 과목까지 (useSubjects는 내가 볼 수 있는 것만)
  const allSubjects = useQuery({ queryKey: ['all-subjects'], queryFn: () => adminAPI.listAllSubjects() });
  const subjectsOf = (id: string) => (allSubjects.data ?? []).filter((s) => s.ownerId === id);
  // 내 과목은 공개·펜을 고르고, 친구 과목은 공개 내리기(잠금)·잠금 풀기만 (서버가 그것만 받는다)
  const mySubjects = subjects.filter((s) => s.ownerId === user?.id);
  const friendSubjects = subjects.filter((s) => s.ownerId !== user?.id);

  async function act(key: string, f: () => Promise<unknown>, done: string) {
    setBusy(key);
    try {
      await f();
      toast(done);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['access-requests'] }),
        client.invalidateQueries({ queryKey: ['users'] }),
        client.invalidateQueries({ queryKey: ['invites'] }),
        client.invalidateQueries({ queryKey: ['quiz-reports'] }),
        client.invalidateQueries({ queryKey: queryKeys.subjects }),
        client.invalidateQueries({ queryKey: ['all-subjects'] }),
      ]);
    } catch (e) {
      toast(msg(e, '처리하지 못했어요'), 'error');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <h1>개발자 화면</h1>
        <Button onClick={() => navigate('/')}>← 과목으로</Button>
      </div>

      <MagicSection renderMagic={renderMagic} userId={user?.id} />

      <section className="admin-section" aria-labelledby="admin-requests">
        <h3 id="admin-requests">🪄 만들기 신청</h3>
        <div className="admin-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`admin-tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {requests.isPending ? (
          <p className="muted">불러오는 중…</p>
        ) : requests.error ? (
          <p className="auth-error" role="alert">{msg(requests.error, '불러오지 못했어요')}</p>
        ) : !requests.data?.length ? (
          <p className="muted">{tab === 'pending' ? '기다리는 신청이 없어요.' : '없어요.'}</p>
        ) : (
          <ul className="admin-list">
            {requests.data.map((r) => (
              <li key={r.id} className="admin-item">
                <div className="admin-who">
                  <strong>{r.requesterName}</strong>
                  {r.requesterEmail ? <span className="muted">{r.requesterEmail}</span> : <span className="auth-error">⚠ 이메일 없는 옛 익명 계정 — 누구인지 알 수 없어요. 승인하지 마세요</span>}
                  {r.message && <span>“{r.message}”</span>}
                  <span className="muted admin-when">{new Date(r.createdAt).toLocaleString('ko-KR')} 신청</span>
                </div>
                {r.status === 'pending' ? (
                  <div className="auth-row">
                    <Button size="small" variant="primary" disabled={!!busy} onClick={() => void act(`a${r.id}`, () => accessRequestAPI.approveAccessRequest(r.id), `${r.requesterName}: 승인했어요`)}>승인</Button>
                    <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`r${r.id}`, () => accessRequestAPI.rejectAccessRequest(r.id), `${r.requesterName}: 거절했어요`)}>거절</Button>
                  </div>
                ) : (
                  <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`d${r.id}`, () => accessRequestAPI.deleteAccessRequest(r.id), '기록을 지웠어요')}>기록 지우기</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-section" aria-labelledby="admin-quiz-reports">
        <h3 id="admin-quiz-reports">🚩 신고된 문제</h3>
        <p className="muted">친구가 만든 문제는 바로 모두에게 보여요. 이상하다고 신고된 문제가 여기 모여요. 내리면 모두에게서 사라지고(풀이 기록은 남아요), 그대로 두면 신고만 닫혀요.</p>
        {quizReports.isPending ? <p className="muted">불러오는 중…</p>
          : quizReports.error ? <p className="auth-error" role="alert">{msg(quizReports.error, '불러오지 못했어요')}</p>
          : !quizReports.data?.length ? <p className="muted">처리할 신고가 없어요.</p>
          : (
            <ul className="admin-list">
              {quizReports.data.map((r) => (
                <li key={r.id} className="admin-item admin-quiz">
                  <div className="admin-who">
                    <span className="auth-error">🚩 “{r.message}” — {r.reporter?.nickname ?? r.reporter?.name ?? '?'}</span>
                    <span className="muted">{r.quiz.subjectName} · {r.quiz.format.toUpperCase()} · {r.author ? `✍️ ${r.author.nickname ?? r.author.name} (${r.author.email})` : '공식 문제'}{r.quiz.retired ? ' · 이미 내림' : ''}</span>
                    <strong>{r.quiz.question}</strong>
                    <ol className="admin-choices">{r.quiz.choices.map((c, i) => <li key={i} className={i === r.quiz.answerIndex ? 'ok' : ''}>{c.text} <span className="muted">— {c.explanation}</span></li>)}</ol>
                  </div>
                  <div className="auth-row">
                    <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`rr${r.id}`, () => port.resolveQuizReport(r.id, 'retire'), '문제를 내렸어요')}>문제 내리기</Button>
                    <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`rd${r.id}`, () => port.resolveQuizReport(r.id, 'dismiss'), '신고를 닫았어요')}>그대로 두기</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className="admin-section" aria-labelledby="admin-subjects">
        <h3 id="admin-subjects">과목 공개</h3>
        <p className="muted">켠 과목만 열람 승인된 사람이 볼 수 있어요. 보기와 자기 풀이만 되고 내용은 못 고쳐요.</p>
        <p className="muted">펜은 내용이 굳었을 때 켜요. 장을 다시 반영하면 그 장의 펜 표시가 사라져요. 펫쌤 설명에는 켜도 펜을 못 써요.</p>
        {!mySubjects.length ? (
          <p className="muted">과목이 없어요.</p>
        ) : (
          <ul className="admin-list">
            {mySubjects.map((s) => {
              const on = s.published === true;
              return (
                <li key={s.id} className="admin-item">
                  <div className="admin-who"><strong>{s.name}</strong></div>
                  {/* 두 스위치를 한 덩어리로 묶어 폰에서도 과목명 아래 한 줄에 같이 둔다 */}
                  <div className="admin-switches">
                  <label className="admin-switch">
                    <input type="checkbox" checked={on} disabled={!!busy}
                      onChange={(e) => void act(`s${s.id}`, () => adminAPI.updateSubject(s.id, { published: e.target.checked }), e.target.checked ? `${s.name}: 공개했어요` : `${s.name}: 비공개로 바꿨어요`)} />
                    <span>과목 공개</span>
                  </label>
                  <label className="admin-switch">
                    <input type="checkbox" checked={s.penEnabled === true} disabled={!!busy}
                      onChange={(e) => void act(`p${s.id}`, () => adminAPI.updateSubject(s.id, { pen_enabled: e.target.checked }), e.target.checked ? `${s.name}: 친구도 펜을 써요` : `${s.name}: 펜을 막았어요`)} />
                    <span>펜툴 허용</span>
                  </label>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {friendSubjects.length > 0 && <>
          <h4>친구가 공개한 과목</h4>
          <p className="muted">내리면 잠겨서 만든 사람이 다시 켜지 못해요. 잠금을 풀면 만든 사람이 다시 켤 수 있어요(공개는 만든 사람이 켜요).</p>
          <ul className="admin-list">
            {friendSubjects.map((s) => (
              <li key={s.id} className="admin-item">
                <div className="admin-who"><strong>{s.name}</strong><span className="muted">{(users.data ?? []).find((u: AppUser) => u.id === s.ownerId)?.name ?? ''}</span></div>
                {s.publishLocked
                  ? <Button size="small" variant="ghost" disabled={!!busy} onClick={() => void act(`u${s.id}`, () => adminAPI.updateSubject(s.id, { publish_locked: false }), `${s.name}: 잠금을 풀었어요`)}>잠금 풀기</Button>
                  : <Button size="small" variant="danger" disabled={!!busy} onClick={() => void act(`d${s.id}`, () => adminAPI.updateSubject(s.id, { published: false }), `${s.name}: 공개를 내렸어요`)}>공개 내리기</Button>}
              </li>
            ))}
          </ul>
        </>}
      </section>

      <section className="admin-section" aria-labelledby="admin-users">
        <h3 id="admin-users">사용자</h3>
        <div className="admin-invite">
          <strong>미리 승인 명단</strong>
          <p className="muted">아주대 계정은 누구나 공개 과목을 봐요. 여기 넣은 이메일은 처음 로그인할 때 신청·승인 없이 🪄 만들기도 쓸 수 있어요.</p>
          <div className="auth-row">
            <textarea className="ui-input admin-invite-input" rows={2} value={inviteText} placeholder={'한 줄에 한 명: 이메일 이름\n예) tkddn2887@ajou.ac.kr 심상우'}
              aria-label="미리 승인할 이메일" onChange={(e) => setInviteText(e.target.value)} />
            <Button variant="primary" disabled={!!busy || !inviteText.trim()}
              onClick={() => {
                // 한 줄에 한 명: "이메일 이름"(이름은 선택, 처음 들어올 때 닉네임이 된다)
                const emails = inviteText.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
                void act('invite', () => authAPIService.addInvites(emails), `${emails.length}명을 명단에 넣었어요`).then(() => setInviteText(''));
              }}>명단에 넣기</Button>
          </div>
          {invites.error ? (
            <p className="auth-error" role="alert">{msg(invites.error, '명단을 불러오지 못했어요')}</p>
          ) : !!invites.data?.length && (
            <ul className="admin-list">
              {invites.data.map((i) => {
                const u = (users.data ?? []).find((x: AppUser) => x.email?.toLowerCase() === i.email);
                return (
                  <li key={i.email} className="admin-item">
                    <div className="admin-who"><strong>{i.email}</strong>{i.note && <span className="muted">{i.note}</span>}</div>
                    <Chip tone={u?.canMake ? 'ok' : 'default'}>{!u ? '가입 전' : u.canMake ? '🪄 만들기' : '다음 로그인 때 🪄'}</Chip>
                    <Button size="small" variant="ghost" disabled={!!busy} aria-label={`${i.email} 명단에서 빼기`}
                      onClick={() => void act(`i${i.email}`, () => authAPIService.removeInvite(i.email), '명단에서 뺐어요 (이미 생긴 만들기 권한은 그대로)')}>빼기</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {users.isPending ? (
          <p className="muted">불러오는 중…</p>
        ) : users.error ? (
          <p className="auth-error" role="alert">{msg(users.error, '불러오지 못했어요')}</p>
        ) : (
          <ul className="admin-list">
            {/* 이메일 없는 옛 익명 계정은 숨기되, 열람 권한이 있거나 과목을 가졌으면 보여 준다 */}
            {(users.data ?? []).filter((u: AppUser) => u.email || u.canView || subjectsOf(u.id).length > 0).map((u: AppUser) => (
              <li key={u.id} className="admin-item">
                <div className="admin-who">
                  <strong>{u.name}{u.nickname ? <span className="muted"> · ✍️ {u.nickname}</span> : ''}</strong>
                  {u.email ? <span className="muted">{u.email} · {u.provider}</span> : <span className="auth-error">⚠ 이메일 없는 옛 익명 계정</span>}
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
                {(() => {
                  const x = u as AppUser & { lastSeenAt?: string | null; lastWhere?: Where };
                  const seen = seenLabel(x.lastSeenAt);
                  const w = whereText(x.lastWhere ?? null);
                  return <span className={`admin-seen ${seen.online ? 'on' : ''}`} title={x.lastSeenAt ? new Date(x.lastSeenAt).toLocaleString('ko-KR') : undefined}>
                    {seen.online ? '🟢' : '⚪'} {seen.text}{w ? ` · ${seen.online ? '' : '마지막: '}${w}` : ''}
                  </span>;
                })()}
                {u.id !== user?.id && u.canView && onViewAs && (
                  <Button size="small" variant="ghost" onClick={() => onViewAs({ id: u.id, name: u.name })} title="이 사람이 보는 화면(풀이·펜·포스트잇)을 읽기 전용으로 보기">👁 이 사람으로 보기</Button>
                )}
                <Chip tone={u.userType === 'admin' ? 'accent' : u.canMake ? 'ok' : 'default'}>
                  {u.userType === 'admin' ? '관리자' : u.canMake ? '🪄 만들기' : u.canView ? '열람' : '아주대 아님'}
                </Chip>
                {u.id !== user?.id && (
                  <Button size="small" disabled={!!busy}
                    onClick={() => void act(`u${u.id}`, () => authAPIService.changeUserType(u.id, u.userType === 'admin' ? 'user' : 'admin'), '역할을 바꿨어요')}>
                    {u.userType === 'admin' ? '관리자 해제' : '관리자로'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
