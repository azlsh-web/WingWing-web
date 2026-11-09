/**
 * 홈: 과목 목록과 생성.
 * [L0 임시 구현] 이름만으로 과목을 만든다. C1이 카드 그리드·생성 모달(시험·시간표)을 완성한다.
 */
import { useState } from 'react';
import type { HomePageProps } from '../../app/contracts';
import { queryKeys, useData, useSubjects } from '../../data/DataProvider';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '../../ui';
import './home.css';

export function HomePage({ onOpenSubject }: HomePageProps) {
  const port = useData();
  const client = useQueryClient();
  const { data: subjects = [] } = useSubjects();
  const [name, setName] = useState('');

  async function create() {
    if (!name.trim()) return;
    const s = await port.createSubject({ name: name.trim(), schedule: [] });
    await client.invalidateQueries({ queryKey: queryKeys.subjects });
    setName('');
    onOpenSubject(s.id);
  }

  return (
    <main className="home">
      <h1>WingWing</h1>
      <div className="home-grid">
        {subjects.map((s) => (
          <button key={s.id} className="home-card" onClick={() => onOpenSubject(s.id)}>
            {s.name}
          </button>
        ))}
        <form
          className="home-card home-new"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="새 과목 이름" aria-label="새 과목 이름" />
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            과목 추가
          </Button>
        </form>
      </div>
    </main>
  );
}
