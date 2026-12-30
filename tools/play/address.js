// Runs in the one-file build, ahead of the app. The router takes the screen to show from the page's
// address, which on disk is the file's own path and can't be changed. So the app is given an address
// of its own, starting at the menu, and a history that moves through it without touching the real URL.
;(function () {
  const ORIGIN = 'http://localhost'
  const HOME = { path: '/', state: null }
  const real = window.history
  let current = HOME

  function browserEntries() {
    return {
      push: function (entry) {
        real.pushState(entry, '')
      },
      replace: function (entry) {
        real.replaceState(entry, '')
      },
      go: function (delta) {
        real.go(delta)
      },
      length: function () {
        return real.length
      },
    }
  }

  function memoryEntries() {
    let list = [HOME]
    let index = 0
    return {
      push: function (entry) {
        list = list.slice(0, index + 1).concat(entry)
        index += 1
      },
      replace: function (entry) {
        list[index] = entry
      },
      go: function (delta) {
        const to = index + delta
        if (!delta || to < 0 || to >= list.length) return
        index = to
        setTimeout(function () {
          window.dispatchEvent(
            new PopStateEvent('popstate', { state: list[index] }),
          )
        })
      },
      length: function () {
        return list.length
      },
    }
  }

  // Inside another page (a file viewer's frame) the real history is the host's to keep.
  let entries = memoryEntries()
  if (window.parent === window) {
    try {
      real.replaceState(HOME, '')
      entries = browserEntries()
    } catch {
      // The browser refuses: memory does.
    }
  }

  // Added before the app's own listeners, so they read the address already moved.
  window.addEventListener('popstate', function (event) {
    current = event.state && event.state.path ? event.state : HOME
  })

  function address() {
    return new URL(current.path, ORIGIN)
  }

  function write(how, state, url) {
    const to = url == null ? address() : new URL(url, address())
    current = { path: to.pathname + to.search + to.hash, state: state }
    try {
      entries[how](current)
    } catch {
      // A refused write (too many at once) only costs a step of the Back button.
    }
  }

  Object.defineProperty(window, 'history', {
    configurable: true,
    value: {
      get state() {
        return current.state
      },
      get length() {
        return entries.length()
      },
      pushState: function (state, title, url) {
        write('push', state, url)
      },
      replaceState: function (state, title, url) {
        write('replace', state, url)
      },
      go: function (delta) {
        entries.go(delta)
      },
      back: function () {
        entries.go(-1)
      },
      forward: function () {
        entries.go(1)
      },
    },
  })

  let location = {
    reload: function () {
      window.location.reload()
    },
    toString: function () {
      return address().href
    },
  }
  ;[
    'href',
    'origin',
    'protocol',
    'host',
    'hostname',
    'port',
    'pathname',
    'search',
    'hash',
  ].forEach(function (part) {
    Object.defineProperty(location, part, {
      get: function () {
        return address()[part]
      },
    })
  })
  window.__appLocation = location
})()
