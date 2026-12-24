/**
 * The visitor's address, set on every request by lib/request-guard.ts from the connection.
 * A value the visitor sends under this name is overwritten.
 *
 * The names are apart from lib/visitor.ts, which needs node:net: lib/api.ts reads them, and
 * client code brings lib/api.ts along with the helpers beside the loaders.
 */
export const VISITOR_HEADER = 'x-devup24-visitor'

/** The names it was asked by, X-Forwarded-Host and Host: the API reads them (page_domain.rs). */
export const NAMES_HEADER = 'x-devup24-names'

/** '1' at a 자체 도메인 whose page has its 아래쪽 표시 off: a notice there leaves it out too. */
export const PLAIN_HEADER = 'x-devup24-plain'

/** Set with it when a page is past the limit: seconds to show, and the address asked for. */
export const WAIT_SECONDS_HEADER = 'x-devup24-wait'
export const WAIT_FOR_HEADER = 'x-devup24-wait-for'

/** Which held page app/static-copy draws (lib/static-copies.ts). */
export const COPY_HEADER = 'x-devup24-copy'

/** '1' next to it when many people may be behind that address (Visitor.shared). */
export const SHARED_HEADER = 'x-devup24-visitor-shared'
