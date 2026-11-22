#!/usr/bin/env bash
# 원고에서 자주 틀리는 동작을 개인 파일·전역 Git 설정·원격 서버 없이 확인한다.
set -euo pipefail
lab_dir=$(mktemp -d -t wingwing-code.XXXXXX)
cd "$lab_dir"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
check() { if [[ "$1" != "$2" ]]; then printf '실패: %s (기대: %s, 실제: %s)\n' "$3" "$2" "$1" >&2; exit 1; fi; printf '통과: %s\n' "$3"; }

fadd() { if (( $# != 2 )); then return 2; fi; printf '%s\n' "$(($1 + $2))"; }
check "$(fadd 100 200)" 300 '함수 인자·산술 확장·표준 출력'
if fadd 100; then exit 1; else check "$?" 2 '출력값과 종료 상태 분리'; fi
if [[ 5 = 3 ]]; then exit 1; else check "$?" 1 '조건 비교의 공백과 거짓 상태'; fi
return_status() { return 256; }
return_status; check "$?" 0 '종료 상태의 8비트 범위'

items=(alpha 'two words' gamma)
unset 'items[1]'
check "${#items[@]}:${items[2]}" '2:gamma' '배열 길이와 희소 인덱스'
items=("${items[@]}")
check "${items[1]}" gamma '따옴표를 유지한 배열 재인덱싱'
both() { printf 'out\n'; printf 'err\n' >&2; }
both > combined.txt 2>&1
check "$(cat combined.txt)" $'out\nerr' '표준 출력·표준 오류 리디렉션 순서'

git -c init.defaultBranch=main init -q repo
cd repo
git config user.name '학습 검증'
git config user.email learner@example.invalid
git config commit.gpgsign false
printf 'base\n' > sample.txt
git add sample.txt
git commit -qm initial
printf 'staged\n' >> sample.txt
git add sample.txt
printf 'unstaged\n' >> sample.txt
git restore sample.txt
check "$(cat sample.txt)" $'base\nstaged' 'git restore는 기본적으로 인덱스에서 작업 파일을 복원'
git restore --staged sample.txt
check "$(git diff --cached --name-only)" '' 'git restore --staged는 스테이징만 취소'
check "$(cat sample.txt)" $'base\nstaged' '스테이징 취소 뒤 작업 파일 내용 보존'
git add sample.txt
git commit -qm staged-change
printf 'new\n' > new.txt
git commit -am nothing >/dev/null 2>&1 && exit 1
check "$(git ls-files new.txt)" '' 'git commit -a는 새 파일을 자동 추적하지 않음'
git switch -qc feature
printf 'branch\n' >> sample.txt
git commit -am branch-change -q
git switch -q main
check "$(git branch --show-current)" main '브랜치 전환 확인'
check "$(cat sample.txt)" $'base\nstaged' '브랜치 전환에 따라 작업 파일 내용 변경'
printf '검증 작업대: %s\n' "$lab_dir"
