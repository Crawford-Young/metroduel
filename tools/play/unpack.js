// The only readable script in the built file: unpacks the app and runs it. Written in old
// JavaScript, so a browser too old for the app can still say so.
;(function () {
  var note = document.getElementById('one-file-note')

  function fail() {
    note.textContent =
      'This browser is too old to run MetroDuel. Open the file in a current Chrome, Edge or Safari.'
  }

  if (typeof DecompressionStream !== 'function') return fail()

  var packed = atob(document.getElementById('one-file-app').textContent)
  var bytes = new Uint8Array(packed.length)
  for (var i = 0; i < packed.length; i++) bytes[i] = packed.charCodeAt(i)

  new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  )
    .text()
    .then(function (code) {
      var script = document.createElement('script')
      script.textContent = code
      document.body.appendChild(script)
      // Left unset by a script this browser couldn't read.
      if (!window.__oneFileRan) fail()
    })
    .catch(fail)
})()
