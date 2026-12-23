const MAX_FORM_COMBINATIONS = 200

// GET forms (장애 이력 조건, 감시 종류 고르기): every combination of their choices, as the browser
// would send them, a switch (실패만 보기) both off and on; text boxes keep what they hold.
export function formUrls(html) {
  const urls = []
  for (const form of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)) {
    const action = /\saction="(\/[^"]*)"/.exec(form[1])?.[1]
    if (!action || /\smethod="post"/i.test(form[1])) continue
    const fields = []
    const body = form[2]
    for (const select of body.matchAll(
      /<select\b[^>]*\sname="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g,
    )) {
      const values = [
        ...select[2].matchAll(/<option\b[^>]*\svalue="([^"]*)"/g),
      ].map((o) => o[1])
      fields.push([select[1], values])
    }
    const radios = new Map()
    for (const input of body.matchAll(/<input\b([^>]*)>/g)) {
      const attrs = input[1]
      const name = /\sname="([^"]+)"/.exec(attrs)?.[1]
      if (!name) continue
      const type = /\stype="([^"]+)"/.exec(attrs)?.[1] ?? 'text'
      const value = /\svalue="([^"]*)"/.exec(attrs)?.[1] ?? ''
      if (type === 'radio')
        radios.set(name, [...(radios.get(name) ?? []), value])
      // Off: the browser sends nothing for it.
      else if (type === 'checkbox') fields.push([name, [null, value || 'on']])
      else if (type !== 'submit' && type !== 'button')
        fields.push([name, [value]])
    }
    for (const [name, values] of radios) fields.push([name, values])
    let combos = [[]]
    for (const [name, values] of fields) {
      combos = combos.flatMap((c) =>
        values.map((v) => (v === null ? c : [...c, [name, v]])),
      )
      if (combos.length > MAX_FORM_COMBINATIONS)
        combos = combos.slice(0, MAX_FORM_COMBINATIONS)
    }
    for (const c of combos) {
      const query = new URLSearchParams(
        c.map(([k, v]) => [k, v.replaceAll('&amp;', '&')]),
      )
      urls.push(action + (c.length ? '?' + query : ''))
    }
  }
  return urls
}
