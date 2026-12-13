# 사용: replace.py <결과.md> <답.md> <Q줄번호>...  그 번호에서 시작하는 문제 블록을 답의 문제 블록(순서대로)으로 통째 교체
import sys, re
from pathlib import Path
res, ans, nums = Path(sys.argv[1]), Path(sys.argv[2]), [int(x) for x in sys.argv[3:]]
L = res.read_text(encoding="utf-8").split("\n")
new = [b.rstrip() for b in re.split(r"(?m)^(?=Q )", ans.read_text(encoding="utf-8")) if b.startswith("Q ")]
assert len(new) >= len(nums), "답의 문제 수가 모자라요"
for n, b in sorted(zip(nums, new), reverse=True):
    assert L[n - 1].startswith("Q "), n
    end = next((i for i in range(n, len(L)) if L[i].startswith("Q ")), len(L))
    L[n - 1:end] = b.split("\n") + [""]
extra = new[len(nums):]  # 남는 문제는 빠짐용 새 문제 → 끝에 덧붙인다
res.write_text("\n".join(L).rstrip() + "".join("\n\n" + b for b in extra) + "\n", encoding="utf-8")
print("교체", len(nums), "덧붙임", len(extra))
