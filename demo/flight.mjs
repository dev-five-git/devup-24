// Screen data as React sends it: rows '<id>:<value>\n', and long texts '<id>:T<bytes in hex>,<text>'
// that end where their length says, with no line end. Change a long text without its length and
// every row after it is read from the wrong place: the screen stops with React error #412.

const ROW = /^[0-9a-f]*:/

/** The rows of `data`, each { head, text }; throws where a row does not start as one. */
export function readRows(data) {
  const bytes = Buffer.from(data)
  const rows = []
  let at = 0
  while (at < bytes.length) {
    const start = bytes.subarray(at, at + 32).toString('latin1')
    const id = ROW.exec(start)?.[0]
    if (!id) throw new Error(`not a row at ${at}: ${JSON.stringify(start)}`)
    const long = /^T([0-9a-f]+),/.exec(start.slice(id.length))
    if (long) {
      const from = at + id.length + long[0].length
      const to = from + parseInt(long[1], 16)
      if (to > bytes.length) throw new Error(`text ${id} ends after the data`)
      rows.push({
        head: id,
        long: true,
        text: bytes.toString('utf8', from, to),
      })
      at = to
    } else {
      const end = bytes.indexOf(10, at)
      const to = end < 0 ? bytes.length : end + 1
      rows.push({
        head: id,
        long: false,
        text: bytes.toString('utf8', at + id.length, to),
      })
      at = to
    }
  }
  return rows
}

/** `data` with `change` made in every row, long texts with their new length. */
export function changeRows(data, change) {
  return readRows(data)
    .map(({ head, long, text }) => {
      const next = change(text)
      return long
        ? `${head}T${Buffer.byteLength(next).toString(16)},${next}`
        : head + next
    })
    .join('')
}

/** The screen data a saved page carries in its scripts, put together. */
export function pageData(html) {
  return [...html.matchAll(/\.rsc\.push\(("(?:[^"\\]|\\.)*")\)/g)]
    .map((push) => JSON.parse(push[1]))
    .join('')
}
