# Devup24

[한국어](README.md)

Self-hosted service health checks and uptime monitoring by [DevFive](https://devfive.kr).

- Checks websites, JSON APIs, ports, ping, DNS and batch jobs on a schedule you set.
- Sends an alert to Slack, JANDI or e-mail when something goes down and when it recovers.
- Gives your users a public status page with incident notices. You can protect it with a password or open it on [your customer's own domain](docs/custom-domain.md) (guide in Korean).
- Holds alerts during planned maintenance and announces it on the status page. Maintenance can repeat every week.
- Exports one customer's monitors, alert channels, status pages and maintenance to a YAML or JSON file, and imports it into another server or customer. Tokens, passwords and webhook URLs are included only if you choose to. Tokens written directly in a monitor's URL or request body are always included.

[Live demo](https://dev-five-git.github.io/devup-24/) · [Download](https://github.com/dev-five-git/devup-24/releases/latest) · License: [Apache-2.0](LICENSE)

The screens are in Korean for now.

## Install with Docker

One container runs both the screens and the API. Your data lives in the `/data` volume.

```bash
git clone --branch v0.2.0 https://github.com/dev-five-git/devup-24.git && cd devup-24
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

## Back up and update

Stop the server and copy **both `devup24.db` and `secret.key`** from the data folder (`/data` in Docker, `/var/lib/devup24` for the Linux service). With Postgres, use `pg_dump` and copy `secret.key`. Then install the new version the same way as before. The database is updated when the server starts. If you run it straight from the folder, move the old folder's `data` into the new one.

The mail password, alert webhook URLs, and the tokens and request headers of your monitors are encrypted, and only `secret.key` can open them. If you lose this file, you have to enter those values again. If two-factor authentication is on, you also have to sign in with a recovery code, then turn it off and on again. Anyone who has both files can read the values, so keep backups where only the server's administrators can see them. Versions up to v0.1.1 have no `secret.key`; it is created the first time a newer version starts.

With Docker, run this in the `devup-24` folder, with the version you want in place of `v0.2.0`. Your data stays in the `devup24-data` volume.

```bash
git fetch --tags && git checkout v0.2.0
docker stop devup24
docker cp devup24:/data/devup24.db ./devup24-backup.db
docker cp devup24:/data/secret.key ./devup24-secret.key   # not present up to v0.1.1
docker build -t devup24 .
docker rm -f devup24
docker run -d --name devup24 --restart always -p 3000:3000 -v devup24-data:/data devup24
```

## Commands

Run these on the server. With Docker, put `docker exec -it devup24` in front.

- `devup24 setup-code`: prints a new first setup code. It works only until an administrator exists.
- `devup24 reset-password <id>`: prints a temporary password, unlocks the account and signs it out everywhere.
- `devup24 disable-2fa <id>`: turns off two-factor authentication for an account that has lost both the app and its recovery codes.

## More

- [Security policy](SECURITY.md): how to report a vulnerability
- [Contributing](CONTRIBUTING.md): how to run the code and open a pull request
- [Changelog](CHANGELOG.md) (Korean)
- [README.md](README.md) (Korean): ping permissions, the demo build and development details
