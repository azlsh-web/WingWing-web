# 오픈소스SW입문 실습 다시 하기 — 날짜별 체크리스트

10/28부터 11/20까지 수업 실습을 **지금 날짜에 직접** 처음부터 다시 따라 한다. 서버 명령과 기대 출력은 사이트의 **실습** 장(날짜별 항목)을 그대로 보며 맞춘다. 이 문서는 사이트에 없는 **git.ajou 웹·로컬 Git Bash·로그인** 부분만 적는다. 암호는 이 문서·대화·코드 어디에도 쓰지 않는다.

- 저장소: 새로 만든 `azlsh/foss-2026-2-redo`(주소 `https://git.ajou.ac.kr/azlsh/foss-2026-2-redo.git`)를 쓴다. 수업 때 쓴 `foss-2026-2`는 건드리지 않는다(백업 번들도 있다). 담당 교수님이 Developer로 추가돼 있다.
- 환경: Chrome에 git.ajou 로그인 · Git Bash 창 2개(서버 ssh용 / 로컬용).
- 주의 1: 강제 푸시(`--force`)는 하지 않는다. 11/18 브랜치 이름은 **`bugfix-A`**(오타 `budfix-A` 아님)로 만든다.
- 주의 2: 기록은 지금 날짜로 남는다. 시각을 바꾸지 않는다.

## 10/28 수 — 서버만
- [ ] 서버 ssh → `~/foss-2026-2-redo`에서 `lab1028` 폴더로 실습 장 10/28 항목 순서대로
- [ ] 출력이 실습 장과 같은지 대조(따옴표·공백, 종료코드, `>`·`>>`·`>&`·`2>&1`)

## 10/30 금 — 서버만
- [ ] `~/foss-2026-2-redo/lab1030`에서 실습 장 10/30 항목 순서대로

## 11/4 수 — 서버 + Git Bash 창 하나 더
- [ ] 창 A·B 두 접속으로 실습 장 11/4 항목(로그인 셸, 동시 접속)

## 11/6 금 — 서버만
- [ ] 로그인 셸·접속 끊김까지 실습 장 11/6 항목

## 11/11 수 — 서버 + 로컬 + git.ajou
- [ ] git.ajou `foss-2026-2-redo` 프로젝트 → **Code → Clone with HTTPS** 주소 복사
- [ ] 서버에서 `git clone <주소>` (아이디·암호는 직접 입력)
- [ ] 로컬 Git Bash에서도 `git clone <주소>` (이미 있으면 `git pull`로 최신화)
- [ ] 실습 장 11/11 항목 나머지(`status`·`add`·`commit`)

## 11/13 금 — 서버 + 로컬 + git.ajou 웹
- [ ] git.ajou에서 `README.md` → **Edit → Edit single file**로 한 줄 고치고 **Commit changes**
- [ ] 서버에서 `git pull`
- [ ] 로컬에서 `git pull` → 고쳐서 `git push` (충돌이 나면 pull 후 해결해서 push)
- [ ] 실습 장 11/13 항목 나머지

## 11/18 수 — 서버 + git.ajou 웹 5단계
- [ ] (1) 웹에서 README 끝에 `Line 1`~`Line 4`를 쓰고 커밋
- [ ] (2) `Line 1` 뒤에 `WEB`을 쓰고 커밋
- [ ] (3) **Code → Branches → New branch**로 **`bugfix-A`** 만들기 (`budfix-A` 아님)
- [ ] (4) `bugfix-A`에서 README 맨 위에 `BUGFIX A`를 쓰고 커밋
- [ ] (5) **Merge requests → New merge request**(`bugfix-A` → `main`) → Approve → Merge
- [ ] 서버에서 `git pull`(충돌 연습) · 브랜치 `SSH_A` 만들기 · 실습 장 11/18 항목 나머지

## 11/20 금 — 서버(+ git.ajou 확인)
- [ ] 서버에서 `SSH_A` 브랜치로 `sid.txt` 실습, merge 충돌 해결
- [ ] `git push --set-upstream origin SSH_A` (출석 확인 = 새 브랜치 하나 올리기)
- [ ] git.ajou **Code → Branches**에서 `SSH_A`가 보이는지 확인
- [ ] 실습 장 11/20 항목 나머지(`diff`·`reset`·`restore`·`stash`·`.gitignore`·LFS·`init`/`clone`)

## 끝낸 뒤
- [ ] git.ajou **Activity**에서 날짜별로 푸시·브랜치·Merge request가 보이는지 확인
- [ ] 막힌 단계는 사이트 실습 장의 같은 항목 출력과 비교
