# 기여 안내 (Contributing)

[English](#english)

Devup24에 관심을 가져 주셔서 고맙습니다. 이슈와 PR은 한국어와 영어 모두 좋습니다.

## 이슈

- **오류:** 버전, 설치 방법(Docker, Linux, Windows, macOS), 다시 일으키는 순서, 기대한 결과와 실제 결과를 적어 주세요. 로그를 붙일 때는 웹훅 주소, 토큰, 고객 이름을 지워 주세요.
- **새 기능:** 코드를 쓰기 전에 이슈로 먼저 이야기해 주세요. 어떤 불편을 풀려는지 적어 주시면 됩니다.
- **보안 문제:** 이슈에 쓰지 말고 [보안 정책](SECURITY.md)을 따라 주세요.

## 개발 준비

[Bun](https://bun.sh)과 [Rust](https://rustup.rs)가 필요합니다. 서버는 각각 다른 터미널에서 띄웁니다.

```bash
bun install
cargo run --features demo   # 예시 데이터를 넣은 API, http://localhost:8000
cd apps/front && bun dev    # 화면, http://localhost:3000
```

예시 데이터 API는 알림을 실제로 보내지 않고 데이터도 메모리에만 둡니다. 로그인 정보는 [README](README.md#예시-데이터-api-서버)에 있습니다. 코드를 쓰기 전에 [AGENTS.md](AGENTS.md)를 읽어 주세요. 파일을 두는 곳과 스타일 규칙이 있습니다.

## PR을 올리기 전에

```bash
bun run lint               # 경고 0
bun test
cargo test --all-targets
```

- PR 하나에는 한 가지 변경만 담아 주세요.
- 고친 동작에는 테스트를 함께 넣어 주세요.
- 화면이 바뀌면 바꾸기 전과 후의 캡처를 PC와 휴대폰 폭으로 붙여 주세요. 키보드만으로 쓸 수 있는지도 봐 주세요.
- 사용자가 알아야 할 변경이면 changepack 로그를 추가해 주세요: `bunx @changepacks/cli`

## 라이선스

보내 주신 코드는 이 저장소와 같은 [Apache License 2.0](LICENSE)으로 배포됩니다.

---

## English

Thank you for your interest in Devup24. Issues and pull requests are welcome in Korean or English.

- **Bugs:** include the version, how you installed it, steps to reproduce, and what you expected. Remove webhook URLs, tokens and customer names from logs.
- **Features:** please open an issue before writing code, and describe the problem you want to solve.
- **Security problems:** do not open an issue. Follow the [security policy](SECURITY.md).

You need [Bun](https://bun.sh) and [Rust](https://rustup.rs). Run each server in its own terminal.

```bash
bun install
cargo run --features demo   # API with example data, http://localhost:8000
cd apps/front && bun dev    # screens, http://localhost:3000
```

Read [AGENTS.md](AGENTS.md) before writing code. Before opening a pull request, run `bun run lint` (no warnings), `bun test` and `cargo test --all-targets`. Keep one change per pull request, add tests for changed behaviour, attach before and after screenshots (desktop and mobile) when a screen changes, and add a changepack with `bunx @changepacks/cli` when users should know about it.

Contributions are released under the [Apache License 2.0](LICENSE), the same license as this repository.
