/**
 * 펜 표시 쓰기(칠하기·바꾸기·지우기). 누르는 순간 캐시(화면)를 먼저 고치고 서버는 뒤에서 따라온다.
 * 아직 서버에 없는 표시는 임시 id(`tmp-`)로 보이다가 서버가 돌려준 진짜 표시로 바뀐다. 과목 전체(snapshot)는 다시 받지 않는다.
 * React 밖 함수라 useMarks가 쓰고, 테스트는 QueryClient만으로 한다.
 */
import type { QueryClient, QueryKey } from '@tanstack/react-query';
import type { Id, TextMark } from '../types/schema';
import type { DataPort } from './port';

export const TEMP = 'tmp-';
export type MarkInput = Omit<TextMark, 'id' | 'userId' | 'createdAt'>;

/** 사용자가 지우거나 바꾼, 아직 저장 중인 임시 표시. useMarks가 그릴 때마다 markOps를 새로 만들어서 밖에 둔다 */
const dropped = new Set<Id>();

export function markOps(client: QueryClient, key: QueryKey, port: Pick<DataPort, 'addMark' | 'deleteMarks'>) {
  const edit = (fn: (list: TextMark[]) => TextMark[]) => client.setQueryData<TextMark[]>(key, (list) => fn(list ?? []));
  const tempOf = (input: MarkInput): TextMark => ({ ...input, id: `${TEMP}${crypto.randomUUID()}`, userId: '', createdAt: new Date().toISOString() });
  const realIds = (ids: Id[]) => ids.filter((id) => !id.startsWith(TEMP)); // 아직 서버에 없는 임시 표시는 화면에서만 지운다
  // 임시 표시를 진짜로 바꾼다. 사용자가 그사이 지웠거나 바꾼 임시 표시(dropped)만 서버에 생긴 것도 지운다 — 새로고침해도 유령이 남지 않게.
  // 캐시에 임시 표시가 없다는 것만으로 지우면 안 된다: 창으로 돌아올 때 펜 목록을 서버에서 다시 받으면 임시 표시가 빠지는데,
  // 그걸 "지웠다"로 보고 방금 저장한 표시를 서버에서 지워 새로고침하면 사라졌다 (2026-12-07, 폰에서 자주)
  const settle = (tempId: Id, made: TextMark) => {
    if (dropped.delete(tempId)) {
      void port.deleteMarks([made.id]).catch(() => client.invalidateQueries({ queryKey: key }));
      return;
    }
    edit((list) => {
      const rest = list.filter((m) => m.id !== made.id); // 다시 받은 목록에 이미 들어 있으면 하나만
      return rest.some((m) => m.id === tempId) ? rest.map((m) => (m.id === tempId ? made : m)) : [...rest, made];
    });
  };
  const drop = (ids: Id[]) => ids.forEach((id) => { if (id.startsWith(TEMP)) dropped.add(id); });
  const undrop = (ids: Id[]) => ids.forEach((id) => dropped.delete(id));
  return {
    add: async (input: MarkInput) => {
      const temp = tempOf(input);
      edit((list) => [...list, temp]);
      try { settle(temp.id, await port.addMark(input)); }
      catch (e) { edit((list) => list.filter((m) => m.id !== temp.id)); throw e; }
    },
    /** 표시 바꾸기(색·형광펜/밑줄, 덧칠): ids를 지우고 inputs를 새로 칠한다. 화면에는 한 번에 바뀐다 */
    replace: async (ids: Id[], inputs: MarkInput[]) => {
      const before = client.getQueryData<TextMark[]>(key);
      const temps = inputs.map(tempOf);
      drop(ids);
      edit((list) => [...list.filter((m) => !ids.includes(m.id)), ...temps]);
      try {
        const real = realIds(ids);
        if (real.length) await port.deleteMarks(real);
        const made = await Promise.all(inputs.map((i) => port.addMark(i)));
        made.forEach((m, i) => settle(temps[i]!.id, m));
      } catch (e) {
        // 지우기만 되고 칠하기가 안 됐을 수 있다 — 되돌린 뒤 서버 것으로 맞춘다 (펜 목록만)
        undrop(ids);
        client.setQueryData(key, before);
        void client.invalidateQueries({ queryKey: key });
        throw e;
      }
    },
    remove: async (ids: Id[]) => {
      const before = client.getQueryData<TextMark[]>(key);
      drop(ids);
      edit((list) => list.filter((m) => !ids.includes(m.id)));
      const real = realIds(ids);
      try { if (real.length) await port.deleteMarks(real); } catch (e) { undrop(ids); client.setQueryData(key, before); throw e; }
    },
  };
}
