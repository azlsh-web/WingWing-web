@AGENTS.md

## Claude 전용

- 세션 ID가 `L`로 시작하면 Lead다. Lead만 공용 문서(`PROJECT_SPEC.md`, `HANDOFF_LOG.md`, `docs/**`, `schema.ts`, `package.json`, `src/app/**`, `src/data/port.ts`)를 고치고, 세션 브랜치를 병합한다.
- 세션 ID가 `D`로 시작하면 Dev다. 위 공용 규칙을 그대로 따른다.
- 끝낼 때 자기가 켠 개발 서버는 `preview_stop`으로 끈다. 폴더당 5개까지라, 남겨 두면 다른 채팅이 화면 확인을 못 한다.
- 공용 폴더(`C:\Dev\Web\WingWing-web`)에서는 브랜치를 바꾸지 않는다. 여러 채팅이 같은 폴더를 쓰기 때문에 바꾸면 남의 커밋이 엉뚱한 브랜치에 들어간다. 브랜치가 필요하면 worktree에서 일한다.
