#!/bin/bash
# 실습 명령을 (오픈소스SW입문 실습 장, Work/실습/README.md) 학교 서버에서 한 줄씩(사람이 치듯) 넣고, 터미널 화면 그대로를 글로 남긴다.
# 사용: bash tools/workflow/practice_record.sh <feed 파일> <기록 파일>
# 로그인 셸(-bash)로 연다: 실제 ssh 접속처럼 에러가 "-bash: …"로 나오고 .profile을 읽는다.
# feed 안의 "__EOF__" 줄은 Ctrl-D(입력 끝)로 바뀐다.
feed="$1"; out="$2"
{
  while IFS= read -r l; do
    if [ "$l" = "__EOF__" ]; then printf '\004'; else printf '%s\n' "$l"; fi
    sleep 0.6
    [ -z "$started" ] && { started=1; sleep 3; }  # 로그인 셸은 시작이 느려 첫 프롬프트를 기다린다
  done < "$feed"
  sleep 1
} | ssh -i ~/.ssh/id_ed25519_ajousw -o BatchMode=yes foss054@ssh.ajousw.kr 'TERM=xterm-256color script -qfec "exec -a -bash bash -i" /dev/null' 2>&1 \
  | perl -pe 's/\r+\n/\n/g; s/.*\r//' > "$out"  # 진행 표시(\r로 같은 줄 덮어쓰기)는 화면처럼 마지막 모습만 남긴다
