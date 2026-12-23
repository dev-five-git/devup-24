# 보안 정책 (Security Policy)

[English](#english)

## 지원하는 버전

가장 최근 정식 버전에만 보안 수정을 냅니다. 예전 버전을 쓰고 있다면 먼저 [최신 버전](https://github.com/dev-five-git/devup-24/releases/latest)으로 올려 주세요.

## 취약점 신고

취약점은 공개 이슈에 쓰지 말고 비공개로 알려 주세요.

1. [비공개 신고 화면](https://github.com/dev-five-git/devup-24/security/advisories/new)을 엽니다(GitHub 로그인이 필요합니다).
2. 아래 내용을 적습니다.
   - Devup24 버전과 설치 방법(Docker, Linux, Windows, macOS)
   - 다시 일으키는 순서
   - 공격자가 할 수 있는 일
3. 확인한 내용과 고치는 상황은 그 신고 글에서 알려 드립니다.

수정한 버전이 나오기 전에는 내용을 공개하지 말아 주세요. 수정한 버전의 릴리스에는 '보안 수정'이라고 적습니다. 인터넷이 되는 설치판에는 관리 화면 위쪽에 안내가 뜹니다.

## 안전하게 쓰기

- 인터넷에 열어 둘 때는 HTTPS를 쓰는 리버스 프록시 뒤에 두고, 환경 변수 `DEVUP24_SECURE_COOKIES=1`을 켜세요. 로그인 쿠키가 HTTPS로만 오갑니다. 켜면 `http://서버:3000` 같은 http 주소로는 로그인할 수 없으니, 관리 화면도 https 주소로 여세요.
- API 포트(기본 8000)는 밖으로 열지 마세요. 화면 포트(기본 3000)만 있으면 됩니다.
- 메일 비밀번호, 알림 웹훅 주소, 감시에 넣은 인증 토큰과 요청 머리글은 암호화해서 저장하고, 데이터 폴더의 `secret.key`로 엽니다. 데이터베이스와 `secret.key`를 함께 가진 사람은 값을 볼 수 있으니, 두 파일과 백업은 서버 관리자만 볼 수 있는 곳에 두세요. v0.1.1까지는 암호화하지 않고 저장했으니 그때 만든 백업도 똑같이 지켜 주세요.
- 설정 > 보안에서 2단계 인증을 켜세요.

---

## English

### Supported versions

Only the latest release gets security fixes. Please update to the [latest release](https://github.com/dev-five-git/devup-24/releases/latest) first.

### Reporting a vulnerability

Please do not open a public issue.

1. Open the [private report form](https://github.com/dev-five-git/devup-24/security/advisories/new) (a GitHub account is required).
2. Tell us the Devup24 version, how you installed it, the steps to reproduce the problem, and what an attacker could do.
3. We will reply and share progress in that report.

Please keep the details private until a fixed release is out. Releases with a security fix are marked `[security]` or '보안 수정', and installs that can reach the internet show a notice in the admin screens.

### Running it safely

- If it is reachable from the internet, put it behind a reverse proxy with HTTPS and set `DEVUP24_SECURE_COOKIES=1`, so the login cookie is sent over HTTPS only. With this on you cannot sign in at an http address such as `http://server:3000`, so open the admin screens at the https address too.
- Do not expose the API port (8000 by default). Only the web port (3000 by default) is needed.
- The mail password, alert webhook URLs, and the tokens and request headers of your monitors are stored encrypted and opened with `secret.key` in the data folder. Anyone who has both the database and `secret.key` can read them, so keep both files and their backups readable by the server's administrator only. Versions up to v0.1.1 stored them unencrypted, so protect backups made with those versions too.
- Turn on two-factor authentication in the security tab of the settings (설정 > 보안).
