/** What the page's HTML points to on the server, to be put in the copy or beside it. */
export interface CopyParts {
  /** The one stylesheet. */
  css: string
  /** "/icons/check.svg" and the wordmark → the SVG itself. */
  svgs: Record<string, string>
  /** "/api/public/files/1" → "logo.png", the file beside index.html. */
  files: Record<string, string>
  /** 'Powered by Devup24' is hidden: its name is not left in the file either (FR-071 1). */
  plain: boolean
}

const ICON = /url\((\/[^)]*\/icons\/|\/icons\/)([\w-]+)\.svg\)/g

/** The addresses a copy needs the contents of. */
export function partsOf(html: string) {
  const page = withoutScripts(html)
  const found = (pattern: RegExp) => [
    ...new Set([...page.matchAll(pattern)].map((m) => m[1])),
  ]
  return {
    css: found(/<link rel="stylesheet" href="([^"]+)"/g),
    images: found(/<img[^>]*? src="([^"]+)"/g),
    icons: found(/url\((\/[^)]*\.svg)\)/g),
  }
}

function withoutScripts(html: string): string {
  return html.replace(/<script\b[\s\S]*?<\/script>/g, '')
}

function dataUri(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

/** Names of our own in styles and classes. What the customer wrote on the page is not touched. */
function rename(text: string): string {
  return text.replace(/devup24/gi, 'page').replace(/\bd24-/g, 'page-')
}

/**
 * The public page as the server drew it → one HTML file that asks the server for nothing (FR-071 1):
 * no scripts, the stylesheet and icons inside, the font and the logo beside it by relative
 * addresses, so it opens under any path and from a folder.
 */
export function toCopy(html: string, parts: CopyParts): string {
  const names = new Map<string, string>()
  let page = withoutScripts(html)
    // React's marks between texts, for a script that is not there.
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<link\b[^>]*>/g, '')
    .replace(ICON, (url, _, name: string) => {
      names.set(name, url.slice(4, -1))
      return `var(--icon-${name})`
    })
    .replace(
      /(<img[^>]*? src=")([^"]+)"/g,
      (_, before: string, src: string) => {
        const svg = parts.svgs[src]
        return `${before}${svg ? dataUri(svg) : parts.files[src]}"`
      },
    )
  // Once each: an icon is on the page many times.
  const icons = [...names]
    .map(([name, path]) => `--icon-${name}:url(${dataUri(parts.svgs[path])})`)
    .join(';')
  const css = parts.css.replace(
    /url\((['"]?)\/(?:[^)'"]*\/)?fonts\//g,
    'url($1fonts/',
  )
  page = page
    .replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (_, open, text, close) =>
      [open, text.replace(/\/\*[\s\S]*?\*\//g, ''), close].join(''),
    )
    .replace(
      '</head>',
      () =>
        // Without an icon named, a browser asks for /favicon.ico.
        `<link rel="icon" href="data:,"/><style>${css}:root{${icons}}</style></head>`,
    )
  if (!parts.plain) return page
  return page
    .replace(/<style[^>]*>[\s\S]*?<\/style>/g, rename)
    .replace(/ class="[^"]*"/g, rename)
}
