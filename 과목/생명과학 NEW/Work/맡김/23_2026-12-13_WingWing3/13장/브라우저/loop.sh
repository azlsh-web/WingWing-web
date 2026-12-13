# 사용: bash loop.sh <유형> <범위>...   "계속" 보내고 꺼내 덧붙인다. done 아니면 멈춤.
B="과목/생명과학 NEW/Work/맡김/23_2026-12-13_WingWing3"; G="$B/13장/브라우저/g.sh"; t=$1; shift
for r in "$@"; do
  printf '계속. 이번 답은 개념 %s만.' "$r" > "$B/13장/브라우저/계속.txt"
  bash "$G" send "$B/13장/브라우저/계속.txt" || { echo "STOPPED send $r rc=$?"; exit 1; }
  w=$(bash "$G" wait 1800); echo "$r $(echo "$w" | grep -o '"state": "[a-z]*"') $(echo "$w" | grep -o '이번 답[^"]*')"
  case "$w" in *'"done"'*) bash "$G" grab "$B/13장/결과/$t.md" --append;; *) echo "STOPPED $w"; exit 1;; esac
done
