<p align="center">
  <a href="https://dev-five-git.github.io/devup-24/"><img alt="Devup24, 서비스 상태 확인과 장애 알림" src="apps/front/public/brand/devup24-og-1200x630.png" width="720"></a>
</p>

# Devup24

직접 설치해서 쓰는 서비스 감시 도구입니다. Self-hosted service health-check and uptime monitoring by DevFive.

[English](README.en.md) · [체험판](https://dev-five-git.github.io/devup-24/) · [내려받기](https://github.com/dev-five-git/devup-24/releases/latest) · 설치: [Docker](#설치-docker), [Linux·Windows·macOS](#설치-내려받기) · [업데이트](#업데이트) · [변경 이력](CHANGELOG.md) · [보안 정책](SECURITY.md) · [기여 안내](CONTRIBUTING.md) · 라이선스: [Apache-2.0](LICENSE)

## 할 수 있는 일

- **감시:** 웹 사이트(응답 코드, 글자, 인증서 만료), JSON API, 포트, Ping, DNS, 배치 작업 신호를 정한 주기로 확인합니다.
- **알림:** 장애가 나거나 회복하면 Slack, 잔디, 메일, 웹훅으로 알립니다. 웹훅은 정한 주소로 JSON을 보냅니다. 보내지 못한 알림은 1분 뒤와 그 5분 뒤에 다시 보냅니다.
- **기록:** 장애 이력, 가용률, 응답 시간을 기간별로 봅니다. 확인 기록은 기본 90일(7~730일) 동안 남기고, 15분마다 요약한 값은 기본 2년(1~5년) 동안 남깁니다.
- **공개 상태 페이지:** 이용자에게 지금 상태, 지난 90일, 장애 공지를 보여 줍니다. 비밀번호로 막거나, 게시를 끄거나, [고객의 도메인](docs/custom-domain.md)으로 열 수 있습니다.
- **점검 일정:** 점검하는 동안 장애 알림을 멈추고 상태 페이지에 미리 알립니다. 요일마다 반복할 수 있습니다.
- **API:** 다른 프로그램에서 감시 대상, 알림 채널, 상태 페이지, 점검 일정을 다룹니다. [쓰는 방법](#api)
- **설정 파일:** 고객 하나의 감시, 알림 채널, 상태 페이지, 점검 일정을 YAML이나 JSON 파일로 내보내고, 다른 서버나 고객으로 가져옵니다. 토큰, 비밀번호, 웹훅 주소는 고를 때만 넣습니다. 감시 주소나 요청 본문에 직접 적은 토큰은 그대로 들어갑니다.
- **설치가 간단합니다:** 데이터는 SQLite 파일 하나에 있고, 원하면 Postgres를 씁니다.

![대시보드: 감시 대상 10개의 상태와 최근 30회 확인](docs/images/dashboard.jpg)

| 감시 상세 | 공개 상태 페이지 |
|---|---|
| ![감시 상세: 응답 시간 그래프, 가용률, 인증서 만료](docs/images/monitor.jpg) | ![공개 상태 페이지: 진행 중인 장애와 서비스별 90일 막대](docs/images/status-page.jpg) |

## 설치 (Docker)

컨테이너 하나에 화면과 API가 함께 뜹니다. 정식 버전을 받아 루트 `Dockerfile`로 만듭니다. 데이터는 `/data`에 있으니 볼륨을 붙입니다.

```bash
git clone --branch v0.5.0 https://github.com/dev-five-git/devup-24.git && cd devup-24
docker build -t devup24 .
docker run -d --name devup24 --restart always -p 3000:3000 -v devup24-data:/data devup24
docker logs devup24   # 처음 설정 코드가 찍힙니다
```

브라우저에서 `http://<서버>:3000`을 열고 코드를 넣으면 관리자를 만듭니다. 컨테이너 이름을 `devup24`로 두면 화면에 나오는 `docker exec devup24 ...` 명령을 그대로 쓸 수 있습니다. API(8000)는 컨테이너 안에서만 쓰고 밖으로 열지 않습니다. 둘 중 하나가 멈추면 컨테이너가 끝나고 `--restart always`가 다시 띄웁니다.

이미지 동작 확인: `sh docker/smoke.sh devup24` (첫 화면, `setup-code`, 다시 시작 뒤 데이터 유지, API가 멈추면 컨테이너도 멈춤).

## 설치 (내려받기)

컨테이너를 쓰지 않는 서버에는 [릴리스](https://github.com/dev-five-git/devup-24/releases/latest)에서 플랫폼별 폴더를 받습니다(linux-x64, linux-arm64, darwin-arm64, win-x64). 폴더 안에 Node가 들어 있어 따로 설치할 것이 없습니다. 파일에 코드 서명이 없어서 처음 실행할 때 Windows나 macOS가 경고를 띄울 수 있습니다.

```bash
tar -xzf devup24-0.5.0-linux-x64.tar.gz && cd devup24-0.5.0-linux-x64
./devup24             # 화면 http://localhost:3000, 첫 설정 코드가 찍힙니다
./devup24 setup-code  # 다른 창에서도 같은 data/를 씁니다
```

- `devup24`가 API와 화면(`web/`)을 함께 띄우고, 둘 중 하나가 멈추면 함께 끝납니다. 서비스 관리자(systemd 등)로 다시 띄우세요.
- 데이터는 폴더 안 `data/devup24.db`, 비밀값을 여는 열쇠는 `data/secret.key`입니다. `DEVUP24_DATA_DIR`로 옮길 수 있습니다.
- Linux 서비스: 폴더에서 `sudo ./install.sh` (프로그램 `/opt/devup24`, 데이터 `/var/lib/devup24`, 설정 `/etc/devup24.env`). 관리 명령은 `sudo devup24 setup-code`처럼 sudo를 붙입니다. `--uninstall`은 데이터를 남기고, `--purge`는 데이터까지 지웁니다.
- Windows: `devup24-0.5.0-win-x64-setup.exe`를 실행하면 `Program Files\Devup24`에 설치하고 `devup24` 서비스(자동 시작, 멈추면 다시 시작)로 등록합니다. 관리 명령은 관리자 권한 명령 프롬프트에서 `devup24 setup-code`. 제거해도 `data` 폴더는 묻고 남깁니다. 설치 파일 없이 폴더만 쓸 때는 관리자 권한으로 `devup24 service install` / `devup24 service uninstall`.

## 환경 변수

모두 선택 사항입니다. Docker는 `docker run`에 `-e 이름=값`으로, Linux 서비스는 `/etc/devup24.env`에 적고 `sudo systemctl restart devup24`로 적용합니다.

| 이름 | 기본값 | 뜻 |
|---|---|---|
| `PORT` | `3000` | 화면 포트. Docker에서는 대신 `-p 8080:3000`처럼 바깥 포트를 바꿉니다. |
| `DEVUP24_API_PORT` | `8000` | API 포트. 같은 서버(127.0.0.1)에서만 받습니다. Docker에서는 쓰지 않습니다. |
| `DEVUP24_DATA_DIR` | `data` 폴더 | `devup24.db`와 `secret.key`를 두는 곳. Docker는 `/data`, Linux 서비스는 `/var/lib/devup24` |
| `DATABASE_URL` | 없음 | Postgres를 쓸 때의 주소: `postgres://사용자:비밀번호@서버:5432/devup24` |
| `DEVUP24_SECRET_KEY` | 없음 | 비밀값을 여는 열쇠를 파일 대신 직접 줄 때: 32바이트를 base64로 적은 값(`openssl rand -base64 32`). 넣으면 `secret.key`를 쓰지 않습니다. |
| `DEVUP24_SECURE_COOKIES` | 꺼짐 | `1`이면 로그인 쿠키를 HTTPS로만 보냅니다. |
| `DEVUP24_PROXY_HOPS` | `1` | 앞에 있는 리버스 프록시 수 ([요청 제한](#요청-제한)) |

인터넷에 열어 둘 때는 HTTPS를 쓰는 리버스 프록시(nginx 등) 뒤에 두고 `DEVUP24_SECURE_COOKIES=1`을 켜세요. 켜면 `http://` 주소로는 로그인할 수 없으니 관리 화면도 `https://` 주소로 엽니다. 프록시는 `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto`를 넘겨야 합니다. 앞의 것으로 접속자를 구분하고, 뒤의 둘로 신호 주소와 상태 페이지 주소를 만듭니다.

## 요청 제한

상태 페이지와 배치 작업 신호 주소는 1분에 60번까지 받고, 넘으면 429와 다시 요청할 수 있을 때까지의 초(`Retry-After`)로 답합니다.

- 상태 페이지: 접속자 IP마다 셉니다. 로고, 글꼴, 스타일 파일은 세지 않습니다. 열어 둔 화면이 새로 고치다 제한에 걸리면 마지막 내용을 그대로 보여 주고 1분 뒤 다시 시도합니다.
- 배치 작업 신호: 신호 주소마다 셉니다. 한 서버에서 여러 작업이 신호를 보내도 서로 영향이 없습니다. 없는 신호 주소로 온 요청만 IP마다 셉니다.
- 리버스 프록시(nginx 등) 뒤에 둘 때는 프록시가 `X-Forwarded-For`를 넘겨야 접속자를 구분합니다. 이 헤더는 사설 IP에서 온 연결일 때만 믿습니다.
- 사설 IP에서 왔는데 이 헤더가 없으면 여러 사람이 한 주소로 보일 수 있어, 상태 페이지를 그 주소에서 1분에 600번까지 받습니다. Docker가 접속자 IP를 내부 주소 하나로 바꿔 넘기는 환경도 여기에 들어갑니다.
- 프록시가 여러 겹이면(예: CDN 뒤 nginx) `DEVUP24_PROXY_HOPS`에 겹 수를 적습니다. 기본값은 1입니다.

로그인은 따로 셉니다. 같은 IP에서 10분 안에 20번 틀리면 그 IP의 로그인을 10분 동안 막습니다. 비밀번호, 2단계 인증 번호, 복구 코드를 틀린 것을 모두 세고, 막힌 동안에는 맞는 비밀번호도 받지 않습니다. 접속자를 구분할 수 없는 환경(사설 IP에서 왔는데 `X-Forwarded-For`가 없음)에서는 이 제한을 끄고, 아이디 잠금(5번 연속 틀리면 15분)만 남습니다.

비공개 상태 페이지의 비밀번호는 페이지마다 셉니다. 같은 IP에서 10분 안에 10번 틀리면 그 IP에서 그 페이지를 10분 동안 막습니다. 접속자를 구분할 수 없는 환경에서는 그 페이지에서 1분에 30번 넘게 틀렸을 때 1분 동안 모두 막습니다. 이미 비밀번호를 넣고 들어온 사람은 막히지 않습니다.

## Ping 권한

Ping 감시는 서버가 ICMP 소켓을 열 수 있어야 합니다. 열 수 없으면 감시 대상 추가 화면에서 Ping이 흐리게 '이 서버에서는 쓸 수 없음'으로 나오고, 이미 있는 Ping 감시는 실패 이유가 'Ping 권한 없음'으로 나옵니다.

- Linux 서비스(`install.sh`): 서비스에 `CAP_NET_RAW`를 주므로 따로 할 일이 없습니다.
- Linux에서 폴더를 직접 실행: `sudo setcap cap_net_raw+ep ./devup24` 또는 `sudo sysctl -w net.ipv4.ping_group_range="0 2147483647"`(다시 시작해도 유지하려면 `/etc/sysctl.d/`에 적습니다).
- Docker: 기본 권한에 `NET_RAW`가 들어 있습니다. `--cap-drop ALL`처럼 권한을 줄였다면 `--cap-add NET_RAW`를 붙입니다.
- Kubernetes: 컨테이너 `securityContext.capabilities.add`에 `NET_RAW`를 넣습니다.
- Windows, macOS: 따로 할 일이 없습니다.

설정한 뒤 devup24를 다시 시작하면 Ping을 고를 수 있습니다.

## 백업과 복구

데이터 폴더(`DEVUP24_DATA_DIR`, 기본 `./data`)의 **`devup24.db`와 `secret.key` 두 파일을 함께** 백업합니다. 켜 둔 채로 복사하면 백업이 깨질 수 있으니 서버를 먼저 멈추세요. Postgres를 쓰면 `pg_dump`와 `secret.key`입니다. 열쇠를 `DEVUP24_SECRET_KEY`로 넣었다면 `secret.key` 대신 그 값을 보관합니다.

되살릴 때는 서버를 멈추고 두 파일을 새 서버의 데이터 폴더에 `devup24.db`와 `secret.key`라는 이름으로 넣은 뒤 시작합니다. Postgres는 빈 데이터베이스에 덤프를 되살리고 `secret.key`를 데이터 폴더에 넣습니다. 백업할 때와 같거나 더 새로운 버전으로 시작하세요. 다른 서버로 옮겼다면 예전 서버는 꺼 두세요. 둘 다 켜 두면 알림이 두 번 갑니다.

Linux 서비스로 설치했다면 시작하기 전에 파일의 주인을 바꿉니다.

```bash
sudo chown devup24:devup24 /var/lib/devup24/devup24.db /var/lib/devup24/secret.key
```

Docker는 백업 파일이 있는 폴더에서 아래처럼 합니다. `docker cp`로 넣으면 파일의 주인이 달라 서버가 읽지 못할 수 있습니다.

```bash
docker stop devup24    # 새 서버라 컨테이너가 없으면 건너뜁니다
docker run --rm -u root -v devup24-data:/data -v "$PWD":/backup:ro devup24 sh -c \
  'cp /backup/devup24-backup.db /data/devup24.db && cp /backup/devup24-secret.key /data/secret.key && chown node:node /data/devup24.db /data/secret.key'
docker start devup24   # 새 서버면 설치할 때의 docker run을 씁니다
```

메일 비밀번호, 알림 웹훅 주소, 웹훅과 감시에 넣은 토큰과 요청 머리글은 암호화해서 저장하고, `secret.key`로만 열 수 있습니다. 이 파일을 잃어버리면 그 값들을 되살릴 수 없어 하나씩 다시 넣어야 합니다. 2단계 인증을 켰다면 인증 앱의 번호도 확인할 수 없어, 복구 코드로 로그인한 뒤 껐다가 다시 켜야 합니다. 두 파일을 같이 가진 사람은 값을 볼 수 있으니 백업은 서버 관리자만 볼 수 있는 곳에 두세요. v0.1.1까지는 `secret.key`가 없고, 새 버전을 처음 켤 때 만들어지면서 이미 저장된 값도 암호화됩니다.

설정 > 데이터에서 기록을 얼마나 오래 남길지 정합니다. 오래된 기록을 지워도 데이터 용량은 바로 줄지 않고, 그 자리를 새 기록이 다시 씁니다.

## 업데이트

업데이트하기 전에 [백업](#백업과-복구)하세요.

1. 서버를 멈추고 두 파일을 다른 곳에 복사합니다.
2. 설치할 때와 같은 방법으로 새 버전을 설치합니다. 폴더를 직접 실행했다면 예전 폴더의 `data`를 새 폴더로 옮깁니다.
3. 다시 시작합니다. 시작할 때 DB 구조가 새 버전에 맞게 저절로 바뀝니다.

Docker는 `devup-24` 폴더에서 아래처럼 합니다. `v0.5.0` 자리에 받을 버전을 넣습니다. 데이터는 `devup24-data` 볼륨에 그대로 남습니다.

```bash
git fetch --tags && git checkout v0.5.0
docker stop devup24
docker cp devup24:/data/devup24.db ./devup24-backup.db
docker cp devup24:/data/secret.key ./devup24-secret.key   # v0.1.1까지는 없는 파일입니다
docker build -t devup24 .
docker rm -f devup24
docker run -d --name devup24 --restart always -p 3000:3000 -v devup24-data:/data devup24
```

이전 버전으로 되돌리려면 서버를 멈추고, 업데이트하기 전에 백업한 두 파일을 [되살린 뒤](#백업과-복구) 이전 버전을 시작합니다. 백업한 뒤에 쌓인 기록과 바꾼 설정은 사라집니다. 실행 파일만 되돌리면 새 버전에서 만든 자료를 이전 버전이 다르게 읽을 수 있습니다.

관리 화면은 하루에 한 번 새 정식 버전이 있는지 확인하고, 있으면 모든 화면 위쪽에 안내 띠를 띄웁니다. 보안 수정이 들어간 버전(릴리스 이름이나 내용에 `[security]` 또는 '보안 수정')은 띠를 닫아도 다음 로그인 때 다시 나옵니다.

## 관리 명령

서버가 도는 곳에서 실행합니다. Docker 이미지로 설치했다면 앞에 `docker exec -it devup24`를 붙입니다.

### 첫 설정 코드 다시 받기

```bash
devup24 setup-code
```

관리자를 아직 만들지 않았을 때만 동작합니다. 새 8자리 코드를 출력하고, 코드를 5번 틀려 잠긴 입력도 바로 풉니다.

### 비밀번호 다시 정하기

```bash
devup24 reset-password <아이디>
```

16자리 임시 비밀번호를 출력합니다. 그 계정의 로그인 잠금을 풀고, 이미 로그인한 곳은 모두 로그아웃됩니다. 임시 비밀번호로 로그인한 뒤 오른쪽 위 계정 메뉴의 [비밀번호 바꾸기]에서 새 비밀번호로 바꿉니다.

### 2단계 인증 끄기

```bash
devup24 disable-2fa <아이디>
```

인증 앱과 복구 코드를 모두 잃었을 때 씁니다. 그 계정은 비밀번호만으로 로그인하게 되고, 보안 기록에 남습니다. 로그인한 뒤 설정 > 보안에서 다시 켭니다.

## API

다른 프로그램에서 Devup24를 쓰려면 관리 화면의 **API 키**에서 키를 발급합니다. 키는 발급할 때 한 번만 보입니다. 키 하나로는 고객 한 곳의 자료만 다루고, 읽기 전용 키로는 바꿀 수 없습니다. 고객, API 키, 설정, 비공개, 자체 도메인은 어떤 키로도 바꿀 수 없습니다.

주소는 관리 화면과 같고 `/api/v1`로 시작합니다. 키는 `Authorization` 머리글에 넣습니다. 상태 페이지의 자체 도메인에서는 열리지 않습니다.

모든 주소의 입력과 응답, 예시는 관리 화면의 **API 문서**에 있고, 거기서 OpenAPI 파일도 내려받을 수 있습니다. 설치하기 전이라면 저장소의 [OpenAPI 파일](apps/front/public/devup24-openapi.json)을 보세요.

```bash
# 감시 목록 보기
curl https://monitor.example.com/api/v1/monitors \
  -H "Authorization: Bearer $DEVUP24_KEY"

# 웹 감시 만들기 (편집 키)
curl https://monitor.example.com/api/v1/monitors \
  -H "Authorization: Bearer $DEVUP24_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: homepage-2026-12-23" \
  -d @- <<'JSON'
{"name":"홈페이지","kind":"http","target":"https://example.com","intervalSeconds":60,"timeoutSeconds":10,"failureThreshold":3,"recoveryThreshold":1,"tagNames":["운영"],"channelIds":[]}
JSON

# 배포하는 동안 감시 멈추기, 다시 시작하기
curl -X POST https://monitor.example.com/api/v1/monitors/1/pause -H "Authorization: Bearer $DEVUP24_KEY"
curl -X POST https://monitor.example.com/api/v1/monitors/1/resume -H "Authorization: Bearer $DEVUP24_KEY"
```

- **요청 제한:** 키마다 1분에 120번입니다. 넘으면 429와 다시 요청할 수 있을 때까지의 초(`Retry-After`)로 답합니다.
- **목록:** 최근 것부터 한 번에 100개까지 `{"items": [...], "next": "..."}`로 나옵니다. `next`가 있으면 그 값을 `?cursor=`에 넣어 다음 쪽을 부릅니다. `?limit=`으로 한 번에 받을 수를 줄일 수 있습니다.
- **같은 요청 두 번 막기:** `Idempotency-Key`에 겹치지 않는 값을 넣으면, 24시간 안에 같은 요청을 다시 보내도 한 번만 처리하고 처음과 같은 답을 줍니다. 같은 값을 내용이 다른 요청에 쓰면 거부합니다.
- **고치기**(`PUT`): 조회한 값에서 바꿀 것만 고쳐 모두 함께 보냅니다. 빼고 보내서 지금 값이 바뀌게 되는 항목이 있으면, 아무것도 바꾸지 않고 422로 그 이름을 알려 줍니다. 지우려면 `null`이나 빈 목록을 보냅니다. 웹훅 주소만은 빼면 저장된 값을 그대로 씁니다.
- **배치 작업의 신호 주소**(`heartbeatPath`)는 감시를 만들 때의 답에만 나옵니다. 놓쳤으면 관리 화면의 감시 상세에서 복사합니다.
- **다룰 수 있는 것:** `customers`, `tags`(보기), `monitors`(`/{id}/pause`, `/resume`, `/checks`), `incidents`(보기, `/{id}/note`), `channels`(`/{id}/test`), `status-pages`(`/{id}/notices`), `notices`(`/{id}/updates`), `maintenances`(`?state=upcoming|running|ended`, `/turns/{id}/extend`, `/end`)

## 개발

프론트 앱 두 개(`apps/front`, `apps/admin`)와 Rust API(`apis/api`)가 한 저장소에 있습니다. 설치판에 들어가는 것은 `apps/front`와 `apis/api`입니다.

| 영역 | 스택 |
|---|---|
| `apps/front`, `apps/admin` | Next.js App Router를 Vite에서 실행하는 [vinext](https://github.com/cloudflare/vinext), React 19 + React Compiler |
| 스타일 | [devup-ui](https://github.com/dev-five-git/devup-ui) (`devup.json` 테마 토큰) |
| API 클라이언트 | [devup-api](https://github.com/dev-five-git/devup-api) (`openapi.json`에서 생성) |
| `apis/api` | Rust / Axum ([vespera](https://github.com/dev-five-git/vespera)), DB 스키마는 [vespertide](https://github.com/dev-five-git/vespertide) |
| 도구 | bun workspaces, oxlint + eslint-plugin-devup, TypeScript 7 |

코드를 쓰기 전에 [AGENTS.md](AGENTS.md)를 읽으세요. 실제로 자주 틀리는 규칙을 모아 두었습니다.

### 실행

```bash
bun install
bun run api                # Rust API → http://localhost:8000 (DATABASE_URL이 없으면 SQLite test.db)
cargo run --features demo  # 대신 예시 데이터를 넣은 API ('예시 데이터 API 서버' 참고)
cd apps/front && bun dev   # → http://localhost:3000
cd apps/admin && bun dev   # → http://localhost:3001
```

서버는 각각 다른 터미널에서 띄웁니다. dev 서버는 앱 폴더 안에서 실행하세요. `bun -F front dev`는 좀비 프로세스를 남깁니다.

설치 파일 만들기: `cargo build --release && node scripts/package.mjs darwin-arm64`, 확인: `bash scripts/bundle-smoke.sh release/devup24-<버전>-darwin-arm64`

### 검증

```bash
bun run lint     # cargo clippy / fmt / check + oxlint (경고 0 유지)
bun test
cargo test --all-targets
bun run build    # 두 앱 standalone 빌드
```

`bun run test`는 뒤이어 `cargo tarpaulin`까지 실행하는데, Windows에서는 동작하지 않습니다. Windows에서는 위처럼 `bun test`와 `cargo test`를 따로 실행하세요.

### devup-mcp로 개발하기

이 저장소는 [devup-mcp](https://github.com/dev-five-git/devup-mcp)로 개발하는 것을 전제로 합니다. devup-mcp는 프로젝트의 실제 `devup.json`, `openapi.json`, vespertide 모델과 Figma 파일을 읽어 주는 MCP 서버입니다. 그래서 토큰 이름이나 API 모양을 에이전트가 추측하지 않아도 됩니다.

1. [Releases](https://github.com/dev-five-git/devup-mcp/releases)에서 받습니다. `.mcpb`를 지원하는 앱(예: Claude 데스크톱)은 `devup-mcp-<version>.mcpb`를 열면 설치되고, 그 밖에는 OS별 바이너리를 받습니다.
2. 사용하는 에이전트에 stdio MCP 서버로 등록합니다. 아래는 `mcpServers` 형식의 예이고, 설정 형식은 에이전트마다 다릅니다. devup-mcp는 `--allow-write-root`로 지정한 폴더 안에만 파일을 씁니다.

   ```json
   {
     "mcpServers": {
       "devup-mcp": {
         "command": "devup-mcp",
         "args": ["--allow-write-root", "/absolute/path/to/this/repo"]
       }
     }
   }
   ```

3. 에이전트에서 `devup_skills`의 `status`를 실행하고, 빠진 스킬은 `install`로 설치합니다(devfive-frontend, devup-ui, vespera, vespertide, changepacks).

주로 쓰는 도구는 다음과 같습니다. 전체 규칙은 [AGENTS.md](AGENTS.md)의 7절에 있습니다.

| 작업 | 도구 |
|---|---|
| UI 작성 전 테마 토큰·재사용할 컴포넌트 확인 | `devup_project_context` (`theme`, `ui`) |
| API·DB 스키마 확인 | `devup_project_context` (`api`, `db`) |
| Figma 화면 구현 | `devup_figma_auth` → `devup_figma_export` |
| 작성한 devup-ui 코드 검증 | `devup_ui_validate` |
| 모델·라우트·openapi 불일치 확인 | `devup_stack_diff` |

### 체험판 (정적)

설치하지 않고 둘러볼 수 있는 체험판입니다: <https://dev-five-git.github.io/devup-24/>. `.github/workflows/demo.yml`이 매일 아침 예시 데이터를 오늘 기준으로 넣은 서버의 모든 화면을 정적 파일로 떠서 GitHub Pages에 올립니다. 저장소 변수 `DEMO_PAGES=on`일 때만 올립니다. Pages가 저장소 이름 아래(`/devup-24/`)에서 열리므로 화면은 `DEVUP24_BASE_PATH=/devup-24`로 빌드하고, 화면의 서버 주소(신호 주소, 공개 주소)는 `DEMO_ORIGIN`으로 나옵니다. 설치판은 `/` 그대로입니다.

- 화면 이동과 필터는 설치판처럼 문서를 다시 열지 않습니다. 화면마다 HTML과 화면 데이터(`__demo/data/`)를 함께 저장해 두고, 누른 화면의 데이터를 받아 바꿉니다.
- 막대 풍선, 표 펼치기, 공개 상태 페이지는 그대로 동작합니다. 처음 설정과 로그인 화면도 볼 수 있습니다.
- 버튼은 그대로 눌립니다. 저장·삭제·일시 정지·시험 보내기·지금 시험·로그인·로그아웃은 보내지 않고 '체험판에서는 저장하거나 보내지 않습니다.'를 띄우며, 입력값과 화면은 그대로 둡니다. 확인 창이 있는 동작은 창까지 열리고 창의 실행 버튼에서 멈춥니다.
- 예시 데이터: 감시 대상 10개(정상 7, 장애 1, 확인 중 1, 일시 정지 1), 90일 동안 확인 주기마다 빠짐없는 확인 기록, 지난 장애 5건과 진행 중인 장애 1건, 알림 발송 기록. 주소는 모두 예시 도메인(`example.com`)이고, 화면의 시계는 데이터를 넣은 때에 멈춰 있습니다.
- 로컬에서 만들기: `export DEVUP24_BASE_PATH=/devup-24 && (cd apps/front && bun run build) && bash demo/build.sh /tmp/devup24-demo` (약 3분, 결과 약 70MB)
- 로컬에서 보기: `node demo/serve.mjs /tmp/devup24-demo 4173 /devup-24` → <http://localhost:4173/devup-24/> (GitHub Pages처럼 폴더 주소는 `/`를 붙여 다시 엽니다)
- 구성: `apis/api/src/demo.rs`(예시 데이터를 넣은 API 서버, 아래), `demo/crawl.mjs`(모든 링크·조건 조합을 따라가 HTML과 화면 데이터를 저장), `demo/shim.js`(브라우저에서 화면 데이터로 이동·저장 막기·주소 되돌리기·체험판 띠·시계 고정)

#### 예시 데이터 API 서버

```bash
cargo run --features demo   # http://localhost:8000, 로그인 admin / devup24-demo!
```

설치판과 같은 API 코드에 예시 데이터를 넣어 띄웁니다. 체험판 빌드가 이 서버를 쓰고, 처음 설정이나 감시 대상 없이 화면을 개발할 때도 쓸 수 있습니다.

- 데이터는 메모리에만 있어 끌 때 사라지고, 켤 때마다 지금 시각 기준으로 다시 만듭니다. `DATABASE_URL`과 `DEVUP24_DATA_DIR`은 무시하므로 실제 데이터를 건드리지 않습니다.
- 저장·수정·삭제·일시 정지는 실제처럼 동작합니다. 감시, 알림 보내기, 새 버전 확인은 밖으로 나가지 않고 정해진 결과를 돌려줍니다.
- 예시 데이터는 API의 저장 함수와 모델로 만들어, 입력 형식이나 모델이 바뀌면 빌드에서 바로 드러납니다. 확인: `cargo test --features demo demo::`
- `DEVUP24_DEMO_NOW=<ms>`는 데이터의 기준 시각, `DEVUP24_DEMO_SETUP=1`은 처음 설정 전 상태로 시작합니다.

### 배포

- `.github/workflows/deploy.yml`(CI): PR과 `main` push마다 lint, test, build를 실행하고 Docker 이미지를 만들어 확인합니다.
- `.github/workflows/release.yml`: `v*` 태그를 올리면 플랫폼별 설치 파일을 만들고 확인해 릴리스 초안에 붙입니다.
- `.github/workflows/demo.yml`: 매일 아침 체험판을 다시 만들어 올립니다.

### 버전 관리

사용자가 알아야 할 변경에는 changepack 로그를 함께 넣습니다.

```bash
bunx @changepacks/cli --yes --update-type patch --message "변경 이유"
```

플래그 없이 실행하면 대화형 선택 화면이 열립니다. 버전을 올릴 때는 루트 `package.json`, `apps/*/package.json`, `apis/api/Cargo.toml`을 같은 번호로 올립니다. 앱은 `Cargo.toml`의 번호를 새 정식 버전과 비교하므로, `package.json`만 올리면 새로 설치해도 '새 버전 있음'이 계속 뜹니다. `version.test.ts`가 번호가 서로 다르면 실패합니다.
