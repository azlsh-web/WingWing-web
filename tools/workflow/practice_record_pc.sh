#!/bin/bash
# 실습 명령을 (오픈소스SW입문 실습 장, Work/실습/README.md) 이 PC의 Git Bash에서 한 줄씩 넣고, 화면 그대로를 글로 남긴다.
# 서버용 practice_record.sh의 PC판. Windows Git Bash에는 script(가짜 터미널)가 없어서,
# 프롬프트는 Git Bash 기본 PS1을 그대로 펼쳐 찍고, git 색은 color.ui=always로 켠다.
# 사용: bash tools/workflow/practice_record_pc.sh <feed 파일> <기록 파일> [global gitconfig 파일]
#   세 번째 인자를 주면 그 파일을 ~/.gitconfig 대신 쓴다 — 실제 설정을 건드리지 않고
#   "처음 쓰는 PC"(Author identity unknown)를 다시 만들 때 쓴다.
# feed: 한 줄 = 사람이 치는 한 줄. "# (…)"로 시작하는 줄은 화면 편집(메모장·vi)을 대신한 명령의 설명으로 그대로 찍힌다.
feed="$(realpath "$1")"; out="$(realpath -m "$2")"  # 기록 중 cd로 폴더가 바뀌어도 같은 파일
[ -n "$3" ] && export GIT_CONFIG_GLOBAL="$3"
export GIT_CONFIG_PARAMETERS="'color.ui'='always' 'log.decorate'='short'"  # 터미널이 아니어도 색·(HEAD -> main) 표시는 실제 화면처럼
export GIT_PAGER=cat GIT_EDITOR=true
. /etc/profile.d/git-prompt.sh 2>/dev/null
{
  while IFS= read -r line <&3; do
    p="${PS1@P}"
    printf '%s' "${p//[$'\001\002']/}"
    printf '%s\n' "$line"
    eval "$line" 2>&1
  done 3< "$feed"
} > "$out" 2>&1
# feed 첫 줄은 준비용 cd: 그 줄(창 제목·프롬프트·명령 3줄)은 지운다
sed -i 's/\r//g; 1,3d' "$out"
