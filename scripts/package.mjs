// Release folder for one platform: the devup24 binary, web/ (Node + the vinext standalone
// screens) and a short README. The binary starts both (apis/api/src/web.rs).
//
//   node scripts/package.mjs <target> [--api <built api binary>] [--skip-front-build]
//   targets: darwin-arm64, darwin-x64, linux-x64, linux-arm64, win-x64
//
// Writes release/devup24-<version>-<target>/ and its .tar.gz (.zip for Windows).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const [target, ...rest] = process.argv.slice(2)
const flag = (name) => rest.includes(name)
const option = (name) => {
  const i = rest.indexOf(name)
  return i === -1 ? undefined : rest[i + 1]
}

const node = JSON.parse(
  readFileSync(join(import.meta.dirname, 'node.json'), 'utf8'),
)
if (!node.sha256[target]) {
  console.error(
    `usage: node scripts/package.mjs <${Object.keys(node.sha256).join('|')}> [--api <path>] [--skip-front-build]`,
  )
  process.exit(2)
}
const windows = target.startsWith('win')
const exe = windows ? '.exe' : ''
const version = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
).version
const name = `devup24-${version}-${target}`
const out = join(root, 'release', name)
// Windows: System32's bsdtar reads and writes zip; Git Bash's GNU tar, first on PATH in CI,
// takes "D:\\..." for a remote host.
const tar =
  process.platform === 'win32'
    ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar'
const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { stdio: 'inherit', ...opts })

rmSync(out, { force: true, recursive: true })
mkdirSync(join(out, 'web'), { recursive: true })

// 1. The screens: vinext standalone output, without sharp (native, per platform; nothing
// here uses next/image or next/og, it is only on vinext's external-package list).
if (!flag('--skip-front-build'))
  run('bun', ['run', 'build'], { cwd: join(root, 'apps/front') })
cpSync(join(root, 'apps/front/dist/standalone'), join(out, 'web'), {
  recursive: true,
})
for (const unused of ['sharp', '@img'])
  rmSync(join(out, 'web/node_modules', unused), {
    force: true,
    recursive: true,
  })

// 2. Node for the target, checked against the pinned hash.
const archive = `node-v${node.version}-${target}${windows ? '.zip' : '.tar.gz'}`
const cache = join(root, 'release/.cache')
mkdirSync(cache, { recursive: true })
const file = join(cache, archive)
if (!existsSync(file)) {
  const url = `https://nodejs.org/dist/v${node.version}/${archive}`
  process.stdout.write(`downloading ${url}\n`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  writeFileSync(file, Buffer.from(await res.arrayBuffer()))
}
const sum = createHash('sha256').update(readFileSync(file)).digest('hex')
if (sum !== node.sha256[target]) {
  rmSync(file)
  throw new Error(`${archive}: sha256 ${sum}, expected ${node.sha256[target]}`)
}
const unpacked = join(cache, `node-v${node.version}-${target}`)
if (!existsSync(unpacked)) {
  if (windows && process.platform !== 'win32')
    run('unzip', ['-q', file, '-d', cache])
  else run(tar, ['-xf', file, '-C', cache])
}
cpSync(
  join(unpacked, windows ? 'node.exe' : 'bin/node'),
  join(out, 'web', `node${exe}`),
)
cpSync(join(unpacked, 'LICENSE'), join(out, 'web/NODE-LICENSE'))

cpSync(join(root, 'LICENSE'), join(out, 'LICENSE'))

// 3. The API binary as devup24.
const api = option('--api') ?? join(root, 'target/release', `api${exe}`)
if (!existsSync(api))
  throw new Error(`${api} not found: build it with cargo build --release`)
cpSync(api, join(out, `devup24${exe}`))
if (!windows) {
  chmodSync(join(out, 'devup24'), 0o755)
  chmodSync(join(out, 'web/node'), 0o755)
}
// Linux: install as a systemd service (packaging/linux/install.sh).
const linux = target.startsWith('linux')
if (linux) {
  cpSync(join(root, 'packaging/linux/install.sh'), join(out, 'install.sh'))
  chmodSync(join(out, 'install.sh'), 0o755)
}

const command = windows ? 'devup24.exe' : './devup24'
writeFileSync(
  join(out, 'README.txt'),
  `Devup24 ${version}

실행:              ${command}
관리 화면:          http://localhost:3000 (첫 실행 때 터미널에 찍히는 설정 코드를 넣으세요)
첫 설정 코드 다시:   ${command} setup-code
비밀번호 다시 정하기: ${command} reset-password <아이디>

데이터는 이 폴더의 data/devup24.db와 data/secret.key입니다. 업데이트 전에 두 파일을 함께 복사해 두세요.
포트를 바꾸려면 PORT(화면, 기본 3000), DEVUP24_API_PORT(내부 API, 기본 8000)를 정하세요.
데이터 위치를 바꾸려면 DEVUP24_DATA_DIR을 정하세요.
${linux ? '\n서비스로 설치(systemd): sudo ./install.sh  (지우기: sudo ./install.sh --uninstall)\n설치한 뒤 명령은 sudo devup24 setup-code 처럼 sudo를 붙입니다.\n' : ''}`.replaceAll(
    '\n',
    windows ? '\r\n' : '\n',
  ),
)

// 4. One file to hand out.
const packed = join(root, 'release', name + (windows ? '.zip' : '.tar.gz'))
rmSync(packed, { force: true })
if (!windows) run(tar, ['-czf', packed, '-C', join(root, 'release'), name])
else if (process.platform === 'win32')
  run(tar, ['-a', '-cf', packed, '-C', join(root, 'release'), name])
else run('zip', ['-qr', packed, name], { cwd: join(root, 'release') })
process.stdout.write(`${packed}\n`)
