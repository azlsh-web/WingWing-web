#!/bin/bash
# 실습 명령을 (오픈소스SW입문 실습 장, Work/실습/README.md) 내 PC의 Git Bash(MSYS2 UCRT64)에서 한 줄씩 넣고, 화면 그대로를 글로 남긴다.
# practice_record.sh(학교 서버)의 PC판. Windows엔 script가 없어 bash -i에 파이프로 넣는다 — readline이 친 줄을 그대로 보여 줘서 화면과 같다.
# 사용: bash tools/workflow/practice_record_local.sh <feed 파일> <기록 파일>
# 파이프라 ls·git이 색을 끄므로, 가려진 첫 줄에서 색을 켜고 서버용 ssh 키를 정한다(기록에서는 지운다).
feed="$1"; out="$2"
setup="alias ls='ls --color=always'; export GIT_CONFIG_PARAMETERS=\"'color.ui'='always'\" GIT_SSH_COMMAND='ssh -i ~/.ssh/id_ed25519_ajousw -o BatchMode=yes'"
{
  printf '%s\n' "$setup"; sleep 1
  while IFS= read -r l; do
    if [ "$l" = "__EOF__" ]; then printf '\004'; else printf '%s\n' "$l"; fi
    sleep 0.6
  done < "$feed"
  sleep 1
} | (cd ~ && MSYSTEM=UCRT64 TERM=xterm-256color bash -l -i) 2>&1 \
  | perl -pe 's/\r+\n/\n/g; s/.*\r//' \
  | awk -v s="\$ $setup" 'go { print; next } $0 == s { go = 1 }' > "$out"
