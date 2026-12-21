// Devup24 체험판 (static demo) in the browser; the first script of every saved page.
// - A saved page with a query lives under /__demo/q/: open it, then put the address back.
// - Nothing is sent: saving, test sends and deletes are stopped with a note.
// - No live stream: EventSource opens and stays quiet.
;(function () {
  // Filled in by demo/crawl.mjs: "/path?query" -> its page under /__demo/q/.
  var QUERIES = {} // QUERIES
  var self = window.__DEVUP24_DEMO_SELF__
  if (self) {
    history.replaceState(history.state, '', self + location.hash)
  } else if (location.search) {
    var params = new URLSearchParams(location.search)
    params.delete('_rsc')
    params.sort()
    var query = params.toString()
    var key = location.pathname + (query ? '?' + query : '')
    if (QUERIES[key]) {
      window.stop()
      location.replace(QUERIES[key] + location.hash)
      return
    }
  }

  var NOTE = '체험판에서는 저장하거나 보내지 않습니다'
  var NOTICE_KEY = 'devup24-demo-note'

  function toast(text) {
    var el = document.createElement('div')
    el.setAttribute('role', 'status')
    el.textContent = text
    el.style.cssText =
      'position:fixed;left:50%;bottom:72px;transform:translateX(-50%);z-index:2147483647;' +
      'background:#242328;color:#fff;padding:12px 16px;border-radius:8px;font:600 14px/20px Pretendard,system-ui,sans-serif;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.2);max-width:calc(100vw - 32px)'
    document.documentElement.appendChild(el)
    setTimeout(function () {
      el.remove()
    }, 3200)
  }

  var realFetch = window.fetch.bind(window)
  window.fetch = function (input, init) {
    var method = (
      (init && init.method) ||
      (input && input.method) ||
      'GET'
    ).toUpperCase()
    if (method !== 'GET' && method !== 'HEAD') {
      // A server action or a write: there is no server. Say so and start the page over.
      sessionStorage.setItem(NOTICE_KEY, '1')
      toast(NOTE)
      setTimeout(function () {
        location.reload()
      }, 1200)
      return new Promise(function () {})
    }
    return realFetch(input, init)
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

  window.addEventListener('load', function () {
    // After hydration, outside React's tree.
    var bar = document.createElement('div')
    bar.id = 'devup24-demo-bar'
    bar.innerHTML =
      '체험판입니다. 예시 데이터이며 저장되지 않습니다. ' +
      '<a href="https://github.com/dev-five-git/devup-24#설치-docker" target="_blank" rel="noreferrer" style="color:inherit;text-decoration:underline">설치 방법 ↗</a>'
    bar.style.cssText =
      'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483646;' +
      'background:#5b3fd9;color:#fff;padding:8px 14px;border-radius:999px;' +
      'font:500 13px/18px Pretendard,system-ui,sans-serif;white-space:nowrap;box-shadow:0 4px 16px rgba(0,0,0,.18)'
    document.documentElement.appendChild(bar)
    if (sessionStorage.getItem(NOTICE_KEY)) {
      sessionStorage.removeItem(NOTICE_KEY)
      toast(NOTE)
    }
  })
})()
