import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authAPIService } from '../../../services/authApi';
import type { AppUser } from '../../../types/auth';

const EDITION = 1;

export function useExplanationUpdate(subjectId: string, prefs: AppUser['prefs'], account: boolean, userId?: string) {
  const client = useQueryClient();
  const key = ['explanation-edition', userId ?? (account ? 'view-as' : 'mock'), subjectId];
  const mockKey = `wingwing:mock:explanation-edition:${subjectId}`;
  const { data: accepted } = useQuery({
    queryKey: key,
    queryFn: () => 0,
    initialData: () => {
      if (!account) {
        try { return Number(localStorage.getItem(mockKey)) || 0; } catch { /* 이 탭의 선택은 캐시에 남는다. */ }
      }
      return 0;
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const update = useMutation({
    mutationFn: async () => {
      if (account) {
        if (!userId) throw new Error('본인 계정에서 업데이트할 수 있어요.');
        await authAPIService.updateProfile({ prefs: { explanationEditions: { [subjectId]: EDITION } } });
      } else {
        try { localStorage.setItem(mockKey, String(EDITION)); } catch { /* 로컬 미리보기 */ }
      }
      client.setQueryData(key, EDITION);
    },
  });
  const revised = prefs?.explanationPreview === true || (prefs?.explanationEditions?.[subjectId] ?? 0) >= EDITION
    || accepted >= EDITION;
  return { revised, update };
}
