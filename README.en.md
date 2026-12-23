# Devup24

[한국어](README.md)

Self-hosted service health checks and uptime monitoring by [DevFive](https://devfive.kr).

- Checks websites, JSON APIs, ports, ping, DNS and batch jobs on a schedule you set.
- Sends an alert to Slack, JANDI, e-mail or your own webhook (as JSON) when something goes down and when it recovers.
- Gives your users a public status page with incident notices. You can protect it with a password or open it on [your customer's own domain](docs/custom-domain.md) (guide in Korean).
- Has an [API](#api) for managing monitors, alert channels, status pages and maintenance from other programs.
- Holds alerts during planned maintenance and announces it on the status page. Maintenance can repeat every week.
- Exports one customer's monitors, alert channels, status pages and maintenance to a YAML or JSON file, and imports it into another server or customer. Tokens, passwords and webhook URLs are included only if you choose to. Tokens written directly in a monitor's URL or request body are always included.

[Live demo](https://dev-five-git.github.io/devup-24/) · [Download](https://github.com/dev-five-git/devup-24/releases/latest) · License: [Apache-2.0](LICENSE)

The screens are in Korean for now.

## Install with Docker

One container runs both the screens and the API. Your data lives in the `/data` volume.

```bash
git clone --branch v0.5.0 https://github.com/dev-five-git/devup-24.git && cd devup-24
docker build -t devup24 .
docker run -d --name devup24 --restart always -p 3000:3000 -v devup24-data:/data devup24
docker logs devup24   # prints the first setup code
```

Open `http://<server>:3000` and enter the code to create the administrator.

## Install without Docker

Download the file for your platform from the [latest release](https://github.com/dev-five-git/devup-24/releases/latest). Node is included, so there is nothing else to install.

- **Linux (x64, arm64):** unpack it and run `sudo ./install.sh` to install it as a service. The first setup code comes from `sudo devup24 setup-code`.
- **Windows (x64):** run the `-setup.exe` file. It installs a service that starts with Windows. Run `devup24 setup-code` in a command prompt opened as administrator.
- **macOS (Apple Silicon):** unpack it and run `./devup24`. The setup code is printed in the terminal.

The downloads are not code-signed, so Windows or macOS may show a warning the first time you run them.

The screens are at `http://localhost:3000`. Set `PORT` to use another port.

## Behind a reverse proxy

Public status pages accept 60 requests a minute from each visitor. Make sure your proxy sends `X-Forwarded-For`, so visitors can be told apart. With more than one proxy in front (for example a CDN and nginx), set `DEVUP24_PROXY_HOPS` to the number of proxies.

Passwords for private status pages are limited per page. Ten wrong passwords from one address within 10 minutes block that address from the page for 10 minutes. If visitors cannot be told apart, more than 30 wrong passwords in a minute stop the page from accepting passwords for one minute. Visitors who have already entered the password are not affected.

## Back up and restore

Stop the server first, because a copy made while it is running can be damaged. Then copy **both `devup24.db` and `secret.key`** from the data folder (`/data` in Docker, `/var/lib/devup24` for the Linux service). With Postgres, use `pg_dump` and copy `secret.key`. If you set the key with `DEVUP24_SECRET_KEY`, keep that value instead of `secret.key`.

To restore, stop the server, put the two files in the new server's data folder as `devup24.db` and `secret.key`, and start it. With Postgres, restore the dump into an empty database and put `secret.key` in the data folder. Use the same version as the backup or a newer one. If you moved to another server, keep the old one off. If both are running, every alert is sent twice.

For the Linux service, change the owner of the files before you start it.

```bash
sudo chown devup24:devup24 /var/lib/devup24/devup24.db /var/lib/devup24/secret.key
```

With Docker, run this in the folder that holds the backup files. If you use `docker cp` instead, the files may belong to another user and the server may not be able to read them.

```bash
docker stop devup24    # skip this on a new server with no container yet
docker run --rm -u root -v devup24-data:/data -v "$PWD":/backup:ro devup24 sh -c \
  'cp /backup/devup24-backup.db /data/devup24.db && cp /backup/devup24-secret.key /data/secret.key && chown node:node /data/devup24.db /data/secret.key'
docker start devup24   # on a new server, use the docker run command from the install steps
```

The mail password, alert webhook URLs, and the tokens and request headers of your webhooks and monitors are encrypted, and only `secret.key` can open them. If you lose this file, you have to enter those values again. If two-factor authentication is on, you also have to sign in with a recovery code, then turn it off and on again. Anyone who has both files can read the values, so keep backups where only the server's administrators can see them. Versions up to v0.1.1 have no `secret.key`; it is created the first time a newer version starts.

Under 설정 > 데이터 (Settings > Data) you choose how long records are kept. Deleting old records does not shrink the database right away; new records reuse the space.

## Update

[Back up](#back-up-and-restore) first. Then install the new version the same way as before. The database is updated when the server starts. If you run it straight from the folder, move the old folder's `data` into the new one.

With Docker, run this in the `devup-24` folder, with the version you want in place of `v0.5.0`. Your data stays in the `devup24-data` volume.

```bash
git fetch --tags && git checkout v0.5.0
docker stop devup24
docker cp devup24:/data/devup24.db ./devup24-backup.db
docker cp devup24:/data/secret.key ./devup24-secret.key   # not present up to v0.1.1
docker build -t devup24 .
docker rm -f devup24
docker run -d --name devup24 --restart always -p 3000:3000 -v devup24-data:/data devup24
```

To go back to the previous version, stop the server, [restore](#back-up-and-restore) the two files you backed up before the update, and start the previous version. Records and settings changed after that backup are lost. If you only put the old program back, it may misread what the newer version saved.

## Commands

Run these on the server. With Docker, put `docker exec -it devup24` in front.

- `devup24 setup-code`: prints a new first setup code. It works only until an administrator exists.
- `devup24 reset-password <id>`: prints a temporary password, unlocks the account and signs it out everywhere.
- `devup24 disable-2fa <id>`: turns off two-factor authentication for an account that has lost both the app and its recovery codes. This is written to the security log (보안 기록).

## API

To use Devup24 from another program, issue a key on the **API 키** (API keys) screen. The key is shown only once. Each key works for one customer, and a read-only key (읽기 전용) cannot change anything. No key can change customers, API keys, settings, or a status page's password and domain.

The API is at the same address as the screens, under `/api/v1`. Send the key in the `Authorization` header. The API does not open on a status page's own domain.

Every address, with its input, output and examples, is on the **API 문서** (API docs, in Korean) screen, where you can also download the OpenAPI file. Before you install, see the [OpenAPI file](apps/front/public/devup24-openapi.json) in this repository.

```bash
# List monitors
curl https://monitor.example.com/api/v1/monitors \
  -H "Authorization: Bearer $DEVUP24_KEY"

# Create a website monitor (needs an edit key, 편집)
curl https://monitor.example.com/api/v1/monitors \
  -H "Authorization: Bearer $DEVUP24_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: homepage-2026-12-23" \
  -d @- <<'JSON'
{"name":"Homepage","kind":"http","target":"https://example.com","intervalSeconds":60,"timeoutSeconds":10,"failureThreshold":3,"recoveryThreshold":1,"tagNames":["production"],"channelIds":[]}
JSON

# Pause a monitor during a deployment, then resume it
curl -X POST https://monitor.example.com/api/v1/monitors/1/pause -H "Authorization: Bearer $DEVUP24_KEY"
curl -X POST https://monitor.example.com/api/v1/monitors/1/resume -H "Authorization: Bearer $DEVUP24_KEY"
```

- **Rate limit:** 120 requests a minute for each key. Beyond that you get a 429 with the number of seconds to wait in `Retry-After`.
- **Lists:** newest first, up to 100 at a time, as `{"items": [...], "next": "..."}`. If there is a `next`, pass it as `?cursor=` to get the next page. Use `?limit=` to get fewer at a time.
- **Safe retries:** put a unique value in `Idempotency-Key`. If you send the same request again within 24 hours, it is carried out only once and you get the first answer again. Using the same value for a request with different content is refused.
- **Changing something** (`PUT`): get the current values, change what you need, and send them all back. If leaving something out would change its current value, nothing is changed and you get a 422 that names it. To clear a value, send `null` or an empty list. A webhook URL is the exception: leave it out to keep the saved one.
- **Signal address of a batch job** (`heartbeatPath`): returned only when the monitor is created. If you missed it, copy it from the monitor's page in the admin screens.
- **What you can use:** `customers` and `tags` (read only), `monitors` (`/{id}/pause`, `/resume`, `/checks`), `incidents` (read only, except `/{id}/note`), `channels` (`/{id}/test`), `status-pages` (`/{id}/notices`), `notices` (`/{id}/updates`), `maintenances` (`?state=upcoming|running|ended`, `/turns/{id}/extend`, `/end`)

## More

- [Security policy](SECURITY.md): how to report a vulnerability
- [Contributing](CONTRIBUTING.md): how to run the code and open a pull request
- [Changelog](CHANGELOG.md) (Korean)
- [README.md](README.md) (Korean): ping permissions, the demo build and development details
