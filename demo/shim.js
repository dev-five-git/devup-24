// Devup24 체험판 (static demo) in the browser; the first script of every saved page.
// - Clock: it stays at the moment the example data stands (demo/build.sh), so 'N분 전' and
//   'N시간째' agree with the numbers saved in the page whenever it is opened.
// - A saved page with a query lives under /__demo/q/: open it, then put the address back.
// - Moving between screens stays in the document, as in an install: the app's requests for screen
//   data (navigation, and prefetch of the links in view) are answered from /__demo/data/.
// - 체험판 안내 띠 (Figma 32:24071, 명세 32:25986): full width at the very top of every screen,
//   scrolls away with the page, no ✕. Tab order: 본문으로 건너뛰기 (where the screen has one),
//   then [설치 방법 ↗].
// - Nothing is saved or sent. Buttons stay as they are; pressing one that would save, delete,
//   pause, send or sign in shows '체험판에서는 저장하거나 보내지 않습니다.' (the app's toast with
//   Icon/info-fill) and leaves the inputs and the screen alone. One that makes a file to keep says
//   '체험판에서는 파일을 내려받을 수 없습니다.' instead. A confirm window still opens; its
//   run button is the one stopped.
// - Long lists (확인 기록) are saved for their first pages: a page number or 더 보기 past them shows
//   '체험판에서는 최근 기록만 볼 수 있습니다.' and stays where it is.
// - Reads made through a server action (연결된 감시 대상) answer from what demo/crawl.mjs saved. What
//   a form asks as it is filled in (점검 일정's 앞으로 5번) has no saved answer: the form goes on
//   without it, as when the server cannot be asked.
// - No live stream: EventSource opens and stays quiet.
;(function () {
  // Filled in by demo/crawl.mjs: "/path?query" -> its page under /__demo/q/.
  var QUERIES = {} // QUERIES
  // Filled in by demo/crawl.mjs: "/path?query" -> its screen data, /__demo/data/<id>.txt.
  var SCREENS = {} // SCREENS
  // Filled in by demo/crawl.mjs: action name -> arguments sent -> the saved answer.
  var READS = {} // READS
  // Filled in by demo/crawl.mjs: when the example data stands (ms).
  var NOW = 0 // NOW
  // Filled in by demo/crawl.mjs: the path the 체험판 is served under ('/devup-24' on GitHub Pages).
  var BASE = '' // BASE

  // '?period=90d' and the form's '?monitor=&period=90d&state=' ask for the same screen: empty
  // conditions are left out on both sides.
  function keyOf(path, search) {
    var params = new URLSearchParams(search)
    params.delete('_rsc')
    Array.from(params.entries()).forEach(function (pair) {
      if (pair[1] === '') params.delete(pair[0], '')
    })
    params.sort()
    var query = params.toString()
    return path + (query ? '?' + query : '')
  }
  function byKey(saved) {
    var keys = {}
    for (var address in saved) {
      var at = address.indexOf('?')
      var key =
        at < 0 ? address : keyOf(address.slice(0, at), address.slice(at))
      // An address saved as it is keeps its own screen; one with empty conditions fills in only
      // where there is none.
      if (key === address || !(key in saved)) keys[key] = saved[address]
    }
    return keys
  }
  QUERIES = byKey(QUERIES)
  SCREENS = byKey(SCREENS)

  // GitHub Pages answers /devup-24/monitors/2 with a redirect to /devup-24/monitors/2/ (the
  // folder's index.html); the app's address has no slash at the end.
  if (location.pathname.length > 1 && location.pathname.endsWith('/'))
    history.replaceState(
      history.state,
      '',
      location.pathname.replace(/\/+$/, '') + location.search + location.hash,
    )

  var self = window.__DEVUP24_DEMO_SELF__
  if (self) {
    history.replaceState(history.state, '', self + location.hash)
  } else if (location.search) {
    var key = keyOf(location.pathname, location.search)
    if (QUERIES[key]) {
      window.stop()
      location.replace(QUERIES[key] + location.hash)
      return
    }
  }

  if (NOW > 0) {
    var RealDate = window.Date
    var skew = NOW - RealDate.now()
    class DemoDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(RealDate.now() + skew)
        else super(...args)
      }
      static now() {
        return RealDate.now() + skew
      }
    }
    window.Date = DemoDate
  }

  var NOTE = '체험판에서는 저장하거나 보내지 않습니다.'
  var END = '체험판에서는 최근 기록만 볼 수 있습니다.'
  var NO_FILE = '체험판에서는 파일을 내려받을 수 없습니다.'
  var INSTALL = 'https://github.com/dev-five-git/devup-24#설치-docker'
  var STYLE =
    'devup24-demo{display:flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box;' +
    'width:100%;height:40px;padding:0 16px;background:var(--inverse,#242328);color:var(--textInverse,#fff);' +
    'font:500 14px/20px Pretendard,system-ui,sans-serif;letter-spacing:0;white-space:nowrap;overflow:hidden;' +
    'align-self:stretch;flex-shrink:0}' +
    'devup24-demo .d24-icon,devup24-demo .d24-out,.d24-toast .d24-info{display:block;flex-shrink:0;' +
    'mask-position:center;mask-repeat:no-repeat;mask-size:contain;-webkit-mask-position:center;' +
    '-webkit-mask-repeat:no-repeat;-webkit-mask-size:contain}' +
    'devup24-demo .d24-icon{width:16px;height:16px;background:currentColor;' +
    'mask-image:url(' +
    BASE +
    '/icons/flask.svg);-webkit-mask-image:url(' +
    BASE +
    '/icons/flask.svg)}' +
    'devup24-demo .d24-short{display:none}' +
    // Figma 32:24072 / 32:24749 (검수 01:24): 16 before the link on PC, link Medium, arrow 2 after.
    'devup24-demo a{display:inline-flex;align-items:center;gap:2px;margin-left:8px;color:inherit;font-weight:500;' +
    'text-decoration:underline;text-underline-offset:3px;border-radius:4px;outline:none}' +
    'devup24-demo a:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
    'devup24-demo .d24-out{width:14px;height:14px;background:currentColor;' +
    'mask-image:url(' +
    BASE +
    '/icons/arrow-up-right.svg);-webkit-mask-image:url(' +
    BASE +
    '/icons/arrow-up-right.svg)}' +
    '@media (max-width:767px){devup24-demo{height:34px;gap:6px;padding:9px 16px;font-size:12px;line-height:16px}' +
    'devup24-demo a{margin-left:0}devup24-demo .d24-out{width:12px;height:12px}devup24-demo .d24-long{display:none}' +
    'devup24-demo .d24-short{display:inline}}' +
    '.d24-toast{position:fixed;inset:auto auto 32px 50%;margin:0;transform:translateX(-50%);z-index:2147483647;' +
    'display:flex;align-items:center;gap:8px;box-sizing:border-box;max-width:calc(100vw - 32px);' +
    'padding:12px 16px;background:var(--surface,#fff);color:var(--title,#242328);' +
    'border:1px solid var(--borderDefault,#e2e2e8);border-radius:8px;box-shadow:0 8px 24px 0 #12121A29;' +
    'font:600 14px/20px Pretendard,system-ui,sans-serif;white-space:pre;overflow:visible;pointer-events:none;' +
    'animation:d24-toast 4000ms ease-out forwards}' +
    '.d24-toast .d24-info{width:20px;height:20px;background:var(--primary,#552aff);' +
    'mask-image:url(' +
    BASE +
    '/icons/info-fill.svg);-webkit-mask-image:url(' +
    BASE +
    '/icons/info-fill.svg)}' +
    '@keyframes d24-toast{0%{opacity:0;transform:translate(-50%,8px)}6%{opacity:1;transform:translate(-50%,0)}' +
    '90%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,0);visibility:hidden}}'

  // A custom element: React skips a tag it does not expect among <body>'s children, so the bar can
  // be there before the page hydrates.
  var bar = document.createElement('devup24-demo')
  bar.setAttribute('role', 'region')
  bar.setAttribute('aria-label', '체험판 안내')
  bar.innerHTML =
    '<style>' +
    STYLE +
    '</style><span class="d24-icon" aria-hidden="true"></span>' +
    '<span class="d24-long">체험판입니다. 예시 데이터를 보여 주며, 바꾼 내용은 저장되지 않습니다.</span>' +
    '<span class="d24-short">체험판 · 바꾼 내용은 저장되지 않습니다</span>' +
    '<a href="' +
    INSTALL +
    '" target="_blank" rel="noopener noreferrer">설치 방법<span class="d24-out" aria-hidden="true"></span></a>'

  function skipLink() {
    var links = document.querySelectorAll('a[href^="#"]')
    for (var i = 0; i < links.length; i++)
      if (links[i].textContent.trim() === '본문으로 건너뛰기') return links[i]
    return null
  }
  function mount() {
    var body = document.body
    if (!body) return
    if (!bar.isConnected) body.insertBefore(bar, body.firstChild)
  }
  // After hydration the bar may move into React's tree: right after 본문으로 건너뛰기, so Tab
  // reaches that first and [설치 방법 ↗] second. Same place on screen: the top of the page.
  function settle() {
    mount()
    var skip = skipLink()
    if (skip && skip.nextSibling !== bar)
      skip.parentNode.insertBefore(bar, skip.nextSibling)
    // A page column of 100dvh after the bar would end below the screen by the bar's height (로그인's
    // footer and its 한국어 box, 검수 01:24): it gets the room under the bar. The sticky sidebar keeps
    // its full height for when the bar has scrolled away.
    var full = window.innerHeight + 'px'
    for (var el = bar.nextElementSibling; el; el = el.nextElementSibling) {
      if (el.hasAttribute('data-d24-under-bar')) continue
      var style = getComputedStyle(el)
      if (style.minHeight !== full || style.position === 'sticky') continue
      el.setAttribute('data-d24-under-bar', '')
      el.style.minHeight = 'calc(100dvh - ' + bar.offsetHeight + 'px)'
    }
  }
  if (document.body) mount()
  else {
    var watch = new MutationObserver(function () {
      if (document.body) {
        watch.disconnect()
        mount()
      }
    })
    watch.observe(document.documentElement, { childList: true })
  }
  // The state below says that hydration has begun; a part that streams in is still to come. React
  // marks an element once all that is in it was matched: the bar must not be among it before that.
  function matched() {
    var skip = skipLink()
    return (
      !skip ||
      Object.keys(skip.parentNode).some(function (key) {
        return key.indexOf('__reactFiber$') === 0
      })
    )
  }
  var waited = 0
  var hydrated = setInterval(function () {
    waited += 50
    if (
      (window.__VINEXT_RSC_BOOTSTRAP_STATE__ === 'hydrated' && matched()) ||
      waited > 10000
    ) {
      clearInterval(hydrated)
      settle()
      noteSavedDays()
      // Opened at a query that was not saved (?q=예약): the page is the path's own, and its router
      // knows no query. Moving to the same address tells it, and the list follows.
      var here = screenOf(location)
      if (here.id && !here.exact && window.next && window.next.router)
        window.next.router.replace(here.address + location.hash, {
          scroll: false,
        })
      // Screens change without a new document: put the bar back before the next one is painted.
      var due = false
      new MutationObserver(function () {
        if (due) return
        due = true
        requestAnimationFrame(function () {
          due = false
          settle()
          noteSavedDays()
        })
      }).observe(document.body, { childList: true, subtree: true })
    }
  }, 50)

  var current = null
  function toast(text) {
    if (current) current.remove()
    var el = document.createElement('div')
    el.className = 'd24-toast'
    el.setAttribute('role', 'status')
    el.setAttribute('popover', 'manual')
    el.innerHTML =
      '<span class="d24-info" aria-hidden="true"></span><span></span>'
    // Inside the open window when there is one: outside it the page is inert and not read out.
    var dialogs = document.querySelectorAll('dialog[open]')
    var host = dialogs.length ? dialogs[dialogs.length - 1] : document.body
    host.appendChild(el)
    if (el.showPopover) el.showPopover()
    setTimeout(function () {
      el.lastChild.textContent = text
    }, 50)
    current = el
    setTimeout(function () {
      if (current === el) current = null
      el.remove()
    }, 4000)
  }
  // Buttons that make a file: 상태 페이지's 정적 내보내기, and 설정 파일.
  var FILES = ['지금 만들어 내려받기', '내보내기']
  function noteFor(button) {
    var label = button ? button.textContent.replace(/\s+/g, ' ').trim() : ''
    return FILES.indexOf(label) >= 0 ? NO_FILE : NOTE
  }
  function stop(event, text) {
    event.preventDefault()
    event.stopImmediatePropagation()
    toast(text || NOTE)
  }

  // Forms that send something; GET forms (조건, 검색, 종류 고르기) and <form method="dialog"> go on.
  function sends(form, submitter) {
    if ((form.getAttribute('method') || '').toLowerCase() === 'dialog')
      return false
    var action =
      (submitter && submitter.getAttribute('formaction')) ||
      form.getAttribute('action')
    if (!action || /^javascript:/i.test(action)) return true
    return (form.getAttribute('method') || 'get').toLowerCase() !== 'get'
  }
  window.addEventListener(
    'submit',
    function (event) {
      if (sends(event.target, event.submitter))
        stop(event, noteFor(event.submitter))
    },
    true,
  )

  // Buttons that save or send without a form (명세 32:25986): their label says what they do.
  var SENDS = [
    '저장',
    '게시',
    '시험 보내기',
    '연결 확인',
    '새 버전 확인',
    '지금 만들어 내려받기',
  ]
  // Run buttons of a confirm window.
  var CONFIRMS = ['삭제', '줄이기', '다시 만들기']
  // '90일' or '90'.
  function daysIn(text) {
    var typed = /^(\d+)\s*일?$/.exec(String(text).trim())
    return typed ? Number(typed[1]) : NaN
  }
  var savedDays = null
  var savedSummary = null
  var savedField = null
  function noteSavedDays() {
    var field = document.getElementById('retention-days')
    var summary = document.getElementById('summary-days')
    if (field && summary && field !== savedField) {
      savedField = field
      // Nothing is ever saved here, so the page's values are the saved ones.
      if (savedDays === null) {
        savedDays = daysIn(field.getAttribute('value'))
        savedSummary = Number(summary.value)
      }
    }
  }
  // 보관 기간's [저장] (no form): goes on when the card handles it without the server.
  function retentionGoesOn(button) {
    var field = document.getElementById('retention-days')
    var summary = document.getElementById('summary-days')
    if (!field || !summary || button.form) return false
    noteSavedDays()
    var days = daysIn(field.value)
    var summaryDays = Number(summary.value)
    // Not days in range, or summaries kept shorter than them: the card says so, nothing is sent.
    if (!(days >= 7 && days <= 730) || summaryDays < days) return true
    // Shorter: the card asks first (확인 창); its [줄이기] is stopped.
    return days < savedDays || summaryDays < savedSummary
  }
  function isWrite(button) {
    var label = button.textContent.replace(/\s+/g, ' ').trim()
    // Row buttons name their row: 'Slack #장애알림 시험 보내기'.
    var named = (button.getAttribute('aria-label') || '').trim()
    function says(words) {
      for (var i = 0; i < words.length; i++)
        if (
          label === words[i] ||
          named === words[i] ||
          named.endsWith(' ' + words[i])
        )
          return true
      return false
    }
    // 고객 관리's [열기] chooses a customer; '메뉴 열기' only opens the menu.
    if (label === '열기') return true
    if (says(SENDS)) return !(label === '저장' && retentionGoesOn(button))
    // A phone's ⋯ sheet is a dialog too, but its [삭제] only opens the 확인 창.
    if (says(CONFIRMS) && button.closest('dialog:not([data-motion="sheet"])')) {
      // 상태 페이지 편집의 묶음 삭제 only changes the draft; [저장] is what is stopped there.
      return !/^\/status-pages\/\d+\/?$/.test(
        location.pathname.slice(BASE.length),
      )
    }
    return false
  }
  window.addEventListener(
    'click',
    function (event) {
      var link = event.target.closest && event.target.closest('a[href]')
      if (link && pastSaved(new URL(link.href, location.href)))
        return stop(event, END)
      var button =
        event.target.closest &&
        event.target.closest(
          'button, [role="menuitem"], [aria-label="새 버전 확인"]',
        )
      if (!button || button.disabled) return
      if (isWrite(button)) stop(event, noteFor(button))
    },
    true,
  )
  document.addEventListener('DOMContentLoaded', noteSavedDays)

  var realFetch = window.fetch.bind(window)
  // Screen data once asked for stays: a prefetched screen opens at once.
  var loaded = {}
  function load(id) {
    if (!loaded[id])
      loaded[id] = realFetch(BASE + '/__demo/data/' + id + '.txt')
        .then(function (res) {
          if (!res.ok) throw new Error('screen data ' + res.status)
          return res.text()
        })
        .catch(function (error) {
          delete loaded[id]
          throw error
        })
    return loaded[id]
  }
  // The screen a router request is for: its id, and its address in the app as the server names it.
  // A query that was not saved (a word typed into 찾기) gets the path's own screen, which is what
  // opening the address gives here too; the list then follows the address (DashboardList). No
  // id: the path was not saved, and the router opens the page itself.
  function screenOf(url) {
    var params = new URLSearchParams(url.search)
    params.delete('_rsc')
    params.sort()
    var query = params.toString()
    var path = url.pathname.replace(/\/+$/, '') || '/'
    var search = query ? '?' + query : ''
    return {
      exact: !!SCREENS[keyOf(path, search)],
      id: SCREENS[keyOf(path, search)] || SCREENS[path],
      address: (path.slice(BASE.length) || '/') + search,
    }
  }
  // A page of a list the 체험판 did not save; its path's own screen would be the first page again.
  function pastSaved(url) {
    if (url.origin !== location.origin) return false
    if (!url.searchParams.has('page') && !url.searchParams.has('more'))
      return false
    var screen = screenOf(url)
    return !!screen.id && !screen.exact
  }
  function answer(url, screen, headers, signal) {
    return load(screen.id).then(function (text) {
      if (signal && signal.aborted)
        throw new DOMException('The user aborted a request.', 'AbortError')
      // Asked for a loading shell only (prefetch): the whole screen is in memory now, which
      // serves the click better than a shell.
      if (headers.has('x-vinext-rsc-render-mode'))
        return new Response(null, { status: 404 })
      var end = text.indexOf('\n')
      var saved = JSON.parse(text.slice(0, end))
      saved['x-vinext-rendered-path-and-search'] = encodeURIComponent(
        screen.address,
      )
      var res = new Response(text.slice(end + 1), {
        status: 200,
        headers: saved,
      })
      Object.defineProperty(res, 'url', { value: url.href })
      return res
    })
  }
  // Server actions that only read, asked with what is typed at the time.
  var ASKED = ['planTurns']
  window.fetch = function (input, init) {
    var method = (
      (init && init.method) ||
      (input && input.method) ||
      'GET'
    ).toUpperCase()
    var headers = new Headers(
      (init && init.headers) || (input && input.headers) || {},
    )
    if (method === 'GET' || method === 'HEAD') {
      if (headers.get('rsc') === '1') {
        var url = new URL((input && input.url) || String(input), location.href)
        var screen = url.origin === location.origin ? screenOf(url) : {}
        if (screen.id) return answer(url, screen, headers, init && init.signal)
      }
      return realFetch(input, init)
    }
    var action = headers.get('x-rsc-action') || headers.get('next-action') || ''
    var name = action.split('#')[1] || ''
    var body = init && typeof init.body === 'string' ? init.body : null
    var saved = READS[name] && READS[name][body]
    if (saved)
      return Promise.resolve(
        new Response(saved.body, { status: 200, headers: saved.headers }),
      )
    if (ASKED.indexOf(name) >= 0)
      return Promise.reject(new TypeError('체험판: no answer to ' + name))
    // A write that got past the buttons above: say so, and leave it unanswered.
    console.warn('[devup24 체험판] 막지 못한 요청: ' + (name || method))
    toast(NOTE)
    return new Promise(function () {})
  }

  // 로고 올리기: the upload is stopped as if cancelled.
  var open = XMLHttpRequest.prototype.open
  var send = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.open = function (method) {
    this.__devup24Write = !/^(GET|HEAD)$/i.test(method)
    return open.apply(this, arguments)
  }
  XMLHttpRequest.prototype.send = function () {
    if (!this.__devup24Write) return send.apply(this, arguments)
    var xhr = this
    toast(NOTE)
    setTimeout(function () {
      xhr.dispatchEvent(new ProgressEvent('abort'))
    }, 0)
  }

  window.EventSource = function () {
    var source = {
      readyState: 1,
      close: function () {},
      addEventListener: function () {},
      removeEventListener: function () {},
    }
    setTimeout(function () {
      if (source.onopen) source.onopen()
    }, 0)
    return source
  }
})()
