// 목차의 한 줄 (과목, 장, 절, 소절, 항목이 모두 같은 모양)
export type TreeNode = { id: string; kind: string; label: string; children: TreeNode[] };

// 과목 하나: 이름과 챕터 목록. 챕터가 없는 과목은 아직 들어갈 수 없다.
export type Subject = { id: string; name: string; order: number; chapters: TreeNode[] };
