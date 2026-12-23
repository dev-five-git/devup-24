# 상태 페이지에 자체 도메인 연결하기

고객의 도메인(예: `status.example.com`)으로 상태 페이지를 엽니다. 아래 예시의 `status.example.com`은 연결할 도메인, `monitor.example.com`은 Devup24의 외부 접속 주소입니다. 실제 값으로 바꿔 쓰세요.

할 일은 세 가지입니다.

1. **관리 화면:** 상태 페이지 편집 > 공개 설정에 도메인을 넣고 저장합니다.
2. **도메인을 관리하는 사람(고객):** 화면에 나온 DNS 값을 넣습니다.
3. **서버를 관리하는 사람:** 리버스 프록시에 도메인과 보안 인증서를 더합니다.

자체 도메인에서는 그 상태 페이지만 열립니다. 관리 화면과 다른 상태 페이지는 열리지 않습니다.

## DNS 값 넣기

| 종류 | 이름 | 값 |
|---|---|---|
| CNAME | `status.example.com` | `monitor.example.com` |

외부 접속 주소가 IP면 화면에 CNAME 대신 A(IPv6는 AAAA) 레코드가 나옵니다. 나온 값을 그대로 넣으세요.

## 리버스 프록시와 보안 인증서

Devup24는 보안 인증서를 직접 발급하지 않습니다. 앞에 둔 리버스 프록시가 맡습니다. 80번과 443번 포트가 바깥에서 열려 있어야 합니다.

### Caddy

`Caddyfile`에 더하고 다시 읽게 합니다. 인증서를 저절로 발급하고 갱신하며, 도메인 이름도 그대로 넘깁니다.

```
status.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

### nginx와 certbot

nginx는 따로 적지 않으면 도메인 이름(Host)을 바꿔서 넘깁니다. 그러면 Devup24가 어느 도메인으로 온 요청인지 몰라 **이 도메인에서 로그인 화면과 다른 상태 페이지까지 열립니다.** `proxy_set_header` 네 줄을 꼭 넣으세요.

```nginx
server {
    listen 80;
    server_name status.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

DNS가 이 서버를 가리킨 뒤에 인증서를 받습니다. certbot이 위 설정에 HTTPS를 더해 줍니다. Debian·Ubuntu에서는 먼저 `sudo apt install certbot python3-certbot-nginx`로 설치합니다.

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d status.example.com
```

### Cloudflare 같은 서비스를 거칠 때

- Cloudflare와 이 서버 사이도 HTTPS로 연결되게 SSL/TLS 방식을 'Full (strict)'로 둡니다.
- 프록시가 두 겹(Cloudflare, nginx)이면 Devup24의 환경 변수 `DEVUP24_PROXY_HOPS`를 `2`로 둡니다.
- DNS 값이 위 표와 다르게 보여도, 도메인으로 접속해 이 서버가 답하면 '연결됨'이 됩니다.

## 확인하기

공개 설정에서 [지금 다시 확인]을 누릅니다. '연결됨'이 나오면 끝입니다.

| 화면에 나온 글 | 할 일 |
|---|---|
| 도메인이 이 서버를 가리키지 않습니다 | DNS 값을 다시 확인합니다. 바꾼 값이 퍼지는 데 시간이 걸릴 수 있습니다. |
| DNS는 맞지만 https로 열리지 않습니다 | 리버스 프록시에 이 도메인의 인증서를 넣습니다. 기간이 끝났으면 갱신합니다(certbot은 `sudo certbot renew`). |
| DNS는 맞지만 이 서버에서 연결할 수 없습니다 | 443번 포트가 열려 있는지 봅니다. 바깥에서는 열릴 수도 있으니 휴대폰 데이터처럼 다른 인터넷으로 직접 열어 봅니다. |
| 프록시가 도메인 이름을 넘기지 않습니다 | nginx 설정에 `proxy_set_header Host $host;`가 있는지 봅니다. |
| 다른 서버가 응답합니다 | 리버스 프록시에 이 도메인을 더해 Devup24로 보냅니다. |
| DNS를 확인하지 못했습니다 | 이 서버의 네트워크와 DNS 설정을 봅니다. |
