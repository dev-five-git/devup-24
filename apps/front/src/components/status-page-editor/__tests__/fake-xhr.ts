/** happy-dom's XMLHttpRequest goes to the network; tests drive this one instead. */
export class FakeXhr {
  static last: FakeXhr | null = null
  status = 0
  responseText = ''
  method = ''
  url = ''
  headers: Record<string, string> = {}
  body: string | null = null
  aborted = false
  upload: {
    onprogress:
      | ((e: {
          lengthComputable: boolean
          loaded: number
          total: number
        }) => void)
      | null
  } = {
    onprogress: null,
  }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  constructor() {
    FakeXhr.last = this
  }
  open(method: string, url: string) {
    this.method = method
    this.url = url
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value
  }
  send(body: string) {
    this.body = body
  }
  abort() {
    this.aborted = true
    this.onabort?.()
  }
  progress(loaded: number, total: number, computable = true) {
    this.upload.onprogress?.({ lengthComputable: computable, loaded, total })
  }
  answer(status: number, body: string) {
    this.status = status
    this.responseText = body
    this.onload?.()
  }
}
