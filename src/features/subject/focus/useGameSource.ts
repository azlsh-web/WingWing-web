import { useQuery } from '@tanstack/react-query';
import { useAssetUrls, useData, useSubjectSnapshot, useSubjects } from '../../../data/DataProvider';
import type { SubjectSnapshot } from '../../../types/schema';
import { GAME_SOURCE } from './game';

/**
 * 게임 글을 읽을 과목. 생명과학 NEW면 그대로, 생명과학이면 내 과목 · 공개 과목에서 생명과학 NEW를 찾아 읽는다.
 * 못 찾거나 못 읽으면 지금 과목 글로 논다. null = 아직 찾는 중
 */
export function useGameSource(snap: SubjectSnapshot): { source: SubjectSnapshot | null; urls: Map<string, string> } {
  const port = useData();
  const own = snap.subject.name.trim() === GAME_SOURCE;
  const mine = useSubjects();
  const inMine = mine.data?.find((s) => s.name.trim() === GAME_SOURCE)?.id;
  const pub = useQuery({ queryKey: ['public-subjects'], queryFn: () => port.listPublicSubjects(), enabled: !own && mine.isSuccess && !inMine });
  const sourceId = own ? snap.subject.id : inMine ?? pub.data?.find((s) => s.name.trim() === GAME_SOURCE)?.id ?? null;
  const other = useSubjectSnapshot(own || !sourceId ? null : sourceId);
  const searched = mine.isError || (mine.isSuccess && (!!inMine || pub.isSuccess || pub.isError));
  const source = own ? snap : sourceId ? other.data ?? (other.isError ? snap : null) : searched ? snap : null;
  const urls = useAssetUrls(source?.subject.id ?? null, source?.assets);
  return { source, urls };
}
