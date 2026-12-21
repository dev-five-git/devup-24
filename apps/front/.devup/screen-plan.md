# Screen plan sp-8d05e635601fe928

Status: **confirmed**. Source: https://www.figma.com/design/cK9QRYSdAGpgumJd9j22u8?node-id=4-4663.

## Screens

| Figma screen | nodeId | widths | proposed route | evidence | existing file | shared parts | open decisions |
|---|---|---|---|---|---|---|---|
| SCR-03 대시보드 · PC 1440 | 4:1983 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-M2 메뉴 열림 · Mobile 360 | 11:8604 | 360 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-2 감시 대상이 없을 때 (처음 쓸 때) · PC 1440 | 11:1358 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-3 상태·태그로 걸러 본 모습 · PC 1440 | 11:2175 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440 | 11:2970 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-9 여러 대상을 골라 일시 정지 · PC 1440 | 11:3782 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-9-2 일시 정지한 뒤 · PC 1440 | 11:4626 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440 | 11:5521 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-8 감시 서버 연결 확인 필요 · 알림 발송 실패 · PC 1440 | 11:6306 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |
| SCR-03-10 새 버전 안내 (보안 수정 포함) · PC 1440 | 11:7173 | 1440 | - | UNVERIFIED | - | - | no-route-evidence |

## Frame inventory

| Frame | nodeId | disposition | route |
|---|---|---|---|
| SCR-03 대시보드 · PC 1440 | 4:1983 | page | / |
| SCR-03-M2 메뉴 열림 · Mobile 360 | 11:8604 | state | - |
| 명세 · / 대시보드 | 11:11591 | excluded | - |
| SCR-03-2 감시 대상이 없을 때 (처음 쓸 때) · PC 1440 | 11:1358 | state | - |
| SCR-03-3 상태·태그로 걸러 본 모습 · PC 1440 | 11:2175 | state | - |
| SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440 | 11:2970 | state | - |
| SCR-03-9 여러 대상을 골라 일시 정지 · PC 1440 | 11:3782 | state | - |
| SCR-03-9-2 일시 정지한 뒤 · PC 1440 | 11:4626 | state | - |
| SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440 | 11:5521 | state | - |
| SCR-03-8 감시 서버 연결 확인 필요 · 알림 발송 실패 · PC 1440 | 11:6306 | state | - |
| SCR-03-10 새 버전 안내 (보안 수정 포함) · PC 1440 | 11:7173 | state | - |

Say a screen does not exist only after searching frameInventory and running devup_figma_search for its name. A name missing from this list was not seen, which is not the same as absent: report it as unverified. outOfScope frames exist in the file but sit outside the linked node.

## Link labels

| On frame | Label | state | resolved |
|---|---|---|---|

## Open questions

Ask known decisions together before implementing. Show the `proposal` table and use the runtime question tool, never numbered chat questions. Keep table approval and individual decisions as separate entries in the same call: headers up to 30 characters, two to four options, recommended first and labelled "(Recommended)". Ask in the user's language; translate for display only, keeping question ids and original answer labels (or custom routes) for confirm. After approval, confirm with `acceptRecommended: true` and only changed rows in `answers`. After confirm never ask numbered chat questions; new user-owned decisions still require the question tool. Record the chosen answer, id, affected model/endpoint/file and rationale with existing defer/assume actions; do not invent an ask action. Update source models and re-confirm ERD changes before dependent work. Without a question tool, report the limitation and leave the decision unresolved. Workers escalate to the supervisor; continue independent work while answers are pending. Ordinary implementation choices use assume.


- **Excluded areas** (`exclusions`): These 1 frames were excluded as trash, archive, draft, copy or hidden, and will not be built: "명세 · / 대시보드" (11:11591): frame "명세 · / 대시보드" contains "명세". Accept the exclusions?
  - Accept the exclusions (Recommended): None of them is built; they stay listed in the plan.
  - Review individually: Ask about each one in the next round.
- **Excluded: 명세 · / 대시보드** (`exclusion:11:11591`): "명세 · / 대시보드" (11:11591) was excluded: frame "명세 · / 대시보드" contains "명세". Keep it out of the build?
  - Keep it excluded (Recommended): Not built; listed as excluded.
  - Build it: Build it; its URL is asked next.
- **Route: 명세 · / 대시보드** (`exclusion-route:11:11591`): Which URL should "명세 · / 대시보드" (11:11591) be served at?
  - Skip this screen (Recommended): Leave it out after all.
  - Not a page (part of another screen): It is a section or state of another screen; it gets no URL.
- **Mobile menu** (`mobile-menu`): The measured header navigation exceeds the narrow viewport and no mobile menu frame was supplied. Which mobile navigation should be built?
  - Drawer behind a menu button (Recommended) (Recommended): Below the navigation content-fit breakpoint, show a menu button opening an accessible drawer.
  - Request a mobile menu design: Leave mobile navigation pending a Figma menu frame.
- **Favicon / app icon** (`site:favicon`): Which file should be the site's favicon and app icon? The options come from the project's files and the linked Figma scope.
  - Use src/app/favicon.ico (Recommended): Already in the project.
  - I will provide a file: Answer with its path, e.g. public/favicon.ico. Nothing is generated or drawn.
  - Leave it for later: Not added now; status reports it missing.
  - Answer: Leave it for later
- **Share (OG) image** (`site:og`): Which file should be the site's share image (Open Graph)? Nothing in the project or the linked Figma scope looks like one.
  - Use the top of "SCR-03 대시보드 · PC 1440" (4:1983) (Recommended): Export the first screen as PNG and crop it to 1200x630 for src/app/opengraph-image.png.
  - I will provide a file: Answer with its path, e.g. public/favicon.ico. Nothing is generated or drawn.
  - Leave it for later: Not added now; status reports it missing.
  - Answer: Leave it for later
- **Site name** (`site:name`): What is the site's name, for the title template ("Page | Name")? It is not in the project's metadata or environment. A custom answer is the name itself.
  - front (Recommended): The package.json name; it may not be the name people see.
  - Use the main page's heading: Taken from the first page's heading text in Figma while building.
  - Leave it for later: Titles go without a site suffix until it is known.
  - Answer: Devup24
- **Production URL** (`site:url`): What is the production URL, for metadataBase and absolute share links? It is not in the project's metadata or .env files. A custom answer is the URL itself.
  - No production URL yet (Recommended): metadataBase is left out; share images use relative URLs until it is set.
  - Read it from NEXT_PUBLIC_SITE_URL: metadataBase comes from that environment variable, set per deployment.
- **Motion beyond hover** (`site:motion`): Beyond hover, focus and page transitions, how should the screens move? The recommended answer reads the motion the design implies.
  - Predict from the design (Recommended): Read each frame's prototype reactions and layout (hero, card grids, lists, counters, logo rows, tabs) and apply the motion they imply - entrance reveals, count-up, marquee, eased hover/focus/field states - from behaviorPlan motion candidates, as Devup UI static keyframes and transitions (no animation library), off under prefers-reduced-motion; the runtime audit motion check proves each one.
  - None: Only hover, focus and field-state transitions; nothing reveals or loops.
  - Subtle reveal on scroll: Sections fade and slide in once as they enter, as Devup UI static keyframes on a view timeline (CSS only, no animation library); off under prefers-reduced-motion.
- **Route: SCR-03 대시보드 · PC 1440** (`route:4:1983`): Which URL should the Figma screen "SCR-03 대시보드 · PC 1440" (4:1983, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03 (Recommended): Named after the layer. New page at src/app/scr-03/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - Skip this screen: Leave it out of this build.
  - Answer: /
- **Route: SCR-03-M2 메뉴 열림 · Mobi…** (`route:11:8604`): Which URL should the Figma screen "SCR-03-M2 메뉴 열림 · Mobile 360" (11:8604, drawn at 360) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-m2 (Recommended): Named after the layer. New page at src/app/scr-03-m2/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03 대시보드 · PC 1440: A different state of the page built from SCR-03 대시보드 · PC 1440 (4:1983); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03 대시보드 · PC 1440
- **Route: SCR-03-2 감시 대상이 없을 때 (…** (`route:11:1358`): Which URL should the Figma screen "SCR-03-2 감시 대상이 없을 때 (처음 쓸 때) · PC 1440" (11:1358, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-2 (Recommended): Named after the layer. New page at src/app/scr-03-2/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440: A different state of the page built from SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440 (11:2970); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440
- **Route: SCR-03-3 상태·태그로 걸러 본 모…** (`route:11:2175`): Which URL should the Figma screen "SCR-03-3 상태·태그로 걸러 본 모습 · PC 1440" (11:2175, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-3 (Recommended): Named after the layer. New page at src/app/scr-03-3/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-9-2 일시 정지한 뒤 · PC 1440: A different state of the page built from SCR-03-9-2 일시 정지한 뒤 · PC 1440 (11:4626); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-9-2 일시 정지한 뒤 · PC 1440
- **Route: SCR-03-4 찾는 감시 대상이 없을 …** (`route:11:2970`): Which URL should the Figma screen "SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440" (11:2970, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-4 (Recommended): Named after the layer. New page at src/app/scr-03-4/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-9-2 일시 정지한 뒤 · PC 1440: A different state of the page built from SCR-03-9-2 일시 정지한 뒤 · PC 1440 (11:4626); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-9-2 일시 정지한 뒤 · PC 1440
- **Route: SCR-03-9 여러 대상을 골라 일시 …** (`route:11:3782`): Which URL should the Figma screen "SCR-03-9 여러 대상을 골라 일시 정지 · PC 1440" (11:3782, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-9 (Recommended): Named after the layer. New page at src/app/scr-03-9/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-9-2 일시 정지한 뒤 · PC 1440: A different state of the page built from SCR-03-9-2 일시 정지한 뒤 · PC 1440 (11:4626); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-9-2 일시 정지한 뒤 · PC 1440
- **Route: SCR-03-9-2 일시 정지한 뒤 · …** (`route:11:4626`): Which URL should the Figma screen "SCR-03-9-2 일시 정지한 뒤 · PC 1440" (11:4626, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-9-2 (Recommended): Named after the layer. New page at src/app/scr-03-9-2/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-M2 메뉴 열림 · Mobile 360: A different state of the page built from SCR-03-M2 메뉴 열림 · Mobile 360 (11:8604); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-M2 메뉴 열림 · Mobile 360
- **Route: SCR-03-7 화면과 서버 연결이 끊겼…** (`route:11:5521`): Which URL should the Figma screen "SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440" (11:5521, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-7 (Recommended): Named after the layer. New page at src/app/scr-03-7/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440: A different state of the page built from SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440 (11:2970); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440
- **Route: SCR-03-8 감시 서버 연결 확인 필…** (`route:11:6306`): Which URL should the Figma screen "SCR-03-8 감시 서버 연결 확인 필요 · 알림 발송 실패 · PC 1440" (11:6306, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-8 (Recommended): Named after the layer. New page at src/app/scr-03-8/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440: A different state of the page built from SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440 (11:5521); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440
- **Route: SCR-03-10 새 버전 안내 (보안 …** (`route:11:7173`): Which URL should the Figma screen "SCR-03-10 새 버전 안내 (보안 수정 포함) · PC 1440" (11:7173, drawn at 1440) be served at? No existing page, nav link, navigationTargets entry or routeAliases entry names it.
  - /scr-03-10 (Recommended): Named after the layer. New page at src/app/scr-03-10/page.tsx.
  - /: Existing route not claimed by another screen. Exists at src/app/page.tsx; the screen is merged into it.
  - State on SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440: A different state of the page built from SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440 (11:5521); no URL of its own.
  - Skip this screen: Leave it out of this build.
  - Answer: State on SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440

## Confirmed routes

| URL | Figma screen | Figma page | nodeIds | widths | file | implementation | app |
|---|---|---|---|---|---|---|---|
| / | SCR-03 대시보드 · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 4:1983 | 1440 | src/app/page.tsx | page | - |
| (state on /) | SCR-03-M2 메뉴 열림 · Mobile 360 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:8604 | 360 | - | state | - |
| (state on -) | SCR-03-2 감시 대상이 없을 때 (처음 쓸 때) · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:1358 | 1440 | - | state | - |
| (state on -) | SCR-03-3 상태·태그로 걸러 본 모습 · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:2175 | 1440 | - | state | - |
| (state on -) | SCR-03-4 찾는 감시 대상이 없을 때 · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:2970 | 1440 | - | state | - |
| (state on -) | SCR-03-9 여러 대상을 골라 일시 정지 · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:3782 | 1440 | - | state | - |
| (state on -) | SCR-03-9-2 일시 정지한 뒤 · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:4626 | 1440 | - | state | - |
| (state on -) | SCR-03-7 화면과 서버 연결이 끊겼을 때 · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:5521 | 1440 | - | state | - |
| (state on -) | SCR-03-8 감시 서버 연결 확인 필요 · 알림 발송 실패 · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:6306 | 1440 | - | state | - |
| (state on -) | SCR-03-10 새 버전 안내 (보안 수정 포함) · PC 1440 | {"id":null,"name":"D3 화면 시안 v1 (1차 범위)"} | 11:7173 | 1440 | - | state | - |

## Not built, and why

Filled in by default (no question):
- framework: . runs vinext
- dependencies: Before implementing, at the repository root: bunx @dependency-check-updates/cli -d -u --rm, which updates every manifest in the repository - every bun workspace and every Cargo.toml - to the latest versions (-d finds them all, -u applies the updates as one recoverable batch, --rm removes each lockfile and installed directory, Cargo.lock and target/ included, so everything resolves fresh); then bun install, build, lint and typecheck. Fix code to new APIs; pin back only when no fix exists, and record the pin as an assumption. Record the outcome with devup_screen_plan assume (dependencyUpdate).
- interaction-recipes: Each interactive element gets its role's recipe; status counts every role against it.
- transition: One shared transition, 150-250ms, ease or ease-out, on the properties that change (at most two per state), defined once as a token or shared constant and not per element.
- reduced-motion: _motionReduce removes transforms and transitions (or one globalCss rule does), so prefers-reduced-motion gets no movement.
- metadata: Root layout metadata with a title template, description and metadataBase when the site URL is known; every page exports title, description and openGraph taken from its Figma heading and lead text.
- lang: <html lang="ko">
- alt-text: alt text from the Figma layer name or its text content on every image.
- image-dimensions: width and height on every image, so nothing shifts as it loads.
- view-transitions: import { ViewTransition } from 'react', wrapping each page's content in its page.tsx (not the layout, which persists): a short cross-fade of about 250ms, no big slides; shared elements (page title, hero image, a card image on its detail page) named only where the same element is on both pages - a static name as the devup-ui viewTransitionName prop, a per-record name on <ViewTransition name>; `::view-transition { pointer-events: none }`; animation-duration 0s under prefers-reduced-motion. Verify it with a runtime-audit view-transition check (follow a link between two routes; it fails when no transition ran) - a failure is a bug to fix. experimental.viewTransition is added to the next config only if that check fails without it (vinext's own example sets it).
- not-found: Add src/app/not-found.tsx in the site's own style.

Excluded (never built):
- "명세 · / 대시보드" (11:11591): frame "명세 · / 대시보드" contains "명세"
