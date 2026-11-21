#!/bin/sh
# 1118 기록용 vi 대역 (서버 ~/practice/.fake1118/vi). 기록 도구는 vi·nano 같은 전체 화면 창을 담지 못해서,
# 수업에서 창을 열어 한 수정을 똑같이 하고 바로 닫는다. 기록에는 수업처럼 `vi README.md`·`git commit`이 보이고
# 창에서 한 일은 다음 줄 "# (vi) …" 주석으로 적는다. 직접 따라 할 때는 진짜 vi가 열린다.
f="$1"; c="$HOME/practice/.fake1118/count"
case "$f" in
  *MERGE_MSG) exit 0 ;;                                   # 병합 메시지는 그대로 저장
  *COMMIT_EDITMSG) printf 'FOSS add\n' > "$f"; exit 0 ;;  # 커밋 메시지 FOSS add
esac
n=$(( $(cat "$c" 2>/dev/null || echo 0) + 1 )); echo "$n" > "$c"
case "$n" in
  1) sed -i -e 's/^\* Line 3$/* Line 3 DESKTOP PC/' -e '$a\' "$f" ;;  # vi로 저장하면 끝 줄바꿈도 생김
  2) sed -i 's/^\* Line 4$/* Line 4 FOSS/' "$f" ;;
  3) sed -i '1i # SSH_A\n\n' "$f" ;;
esac
