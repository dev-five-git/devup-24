/** Runs once in the screens' server, before the first request is answered (vinext). */
export async function register() {
  const { Server } = await import('node:http')
  const { guardServer } = await import('./lib/request-guard')
  guardServer(Server.prototype)
}
