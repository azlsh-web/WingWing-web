# 사용(맡김 폴더에서): bash 13장/브라우저/run.sh <유형> <범위>...   새 채팅 → 첫 글+파일 8개 → 범위마다 보내고 꺼낸다. done 아니면 멈춤.
export PYTHONIOENCODING=utf-8
P=aa577689-df1d-4a88-a237-3b6b0341a8fa
g() { c=$1; shift; /c/Users/azlsh/AppData/Local/Programs/Python/Python313/python.exe -I 도구/gemq.py "$c" $P "$@"; }
t=$1; shift; out="13장/결과/$t.md"; first=1
for r in "$@"; do
  if [ $first = 1 ]; then
    g new || { echo "STOPPED new rc=$?"; exit 1; }
    g send "13장/브라우저/첫_$t.txt" 지시서_브라우저.md 지시서_공통.md "지시서_$t.md" 공통/출제경향.md 13장/개념표.md 13장/뼈대.md 13장/그림목록.md 13장/웹과제.md || { echo "STOPPED send $r rc=$?"; exit 1; }
    a=""
  else
    printf '계속. 이번 답은 개념 %s만.' "$r" > 13장/브라우저/계속.txt
    g send 13장/브라우저/계속.txt || { echo "STOPPED send $r rc=$?"; exit 1; }
    a="--append"
  fi
  w=$(g wait 1800); echo "$r $(echo "$w" | grep -o '"state": "[a-z_]*"') $(echo "$w" | grep -o '이번 답[^"]*')"
  case "$w" in
    *'"done"'*) g grab "$out" $a ;;
    *'"done_then_limit"'*) g grab "$out" $a; g where; echo "STOPPED $w"; exit 1 ;;
    *) echo "STOPPED $w"; exit 1 ;;
  esac
  [ $first = 1 ] && g where
  first=0
done
echo ALL_DONE
