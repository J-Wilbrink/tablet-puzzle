// Puzzel voor Oma — service worker: makes the app work without internet.
//
// - The page itself (index.html) is fetched fresh when there is internet, and
//   the saved copy is used when there isn't. That is how a new version arrives.
// - The program files (css/js) have a version number in their address
//   (?v=...), so a saved copy is always the right one for its page.
// - The picture list (images/library.json) is fetched fresh when possible.
//   Every picture in it is saved on the iPad, so new pictures become
//   available offline by themselves after one visit with internet.
'use strict';

var SHELL = 'puzzel-shell'; // the page, program files, icons
var PICTURES = 'puzzel-pictures'; // pictures and thumbnails

self.addEventListener('install', function (event) {
  event.waitUntil(
    saveShell()
      .then(function () { return refreshPictures(); })
      .catch(function () { /* try again next time */ })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

// Save the page and every file it links to, and remove older versions of
// those files. 'res' is a fresh copy of the page, if we already have one.
function saveShell(res) {
  var got = res ? Promise.resolve(res) : fetch('./', { cache: 'no-store' });
  return got.then(function (page) {
    if (!page.ok) throw new Error(page.status);
    return page.clone().text().then(function (html) {
      var files = ['./', 'manifest.webmanifest'];
      html.replace(/(?:href|src)="([^"#:]+\.(?:css|js|png|webmanifest)(?:\?[^"]*)?)"/g, function (m, f) {
        files.push(f);
      });
      var keep = {};
      files.forEach(function (f) { keep[new URL(f, self.registration.scope).href] = true; });
      return caches.open(SHELL).then(function (cache) {
        return cache.put('./', page).then(function () {
          return Promise.all(files.slice(1).map(function (f) {
            return cache.match(f).then(function (hit) { return hit || cache.add(f); });
          }));
        }).then(function () {
          return cache.keys();
        }).then(function (keys) {
          keys.forEach(function (k) { if (!keep[k.url]) cache.delete(k); });
        });
      });
    });
  });
}

// Fetch the picture list, save it, and save any pictures not saved yet.
// Pictures that left the library are removed.
function refreshPictures(res) {
  var got = res ? Promise.resolve(res) : fetch('images/library.json', { cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return caches.open(PICTURES).then(function (c) {
        return c.put('images/library.json', r.clone());
      }).then(function () { return r; });
    });
  return got.then(function (r) {
    if (!r.ok) throw new Error(r.status);
    return r.json();
  }).then(function (library) {
    var wanted = {};
    library.images.forEach(function (img) {
      wanted[new URL(img.file, self.registration.scope).href] = true;
      wanted[new URL(img.thumb, self.registration.scope).href] = true;
    });
    return caches.open(PICTURES).then(function (cache) {
      return cache.keys().then(function (keys) {
        keys.forEach(function (req) {
          if (!wanted[req.url] && !/library\.json$/.test(req.url)) cache.delete(req);
        });
        // One at a time, so the iPad isn't flooded.
        return Object.keys(wanted).reduce(function (chain, url) {
          return chain.then(function () {
            return cache.match(url).then(function (hit) {
              return hit || cache.add(url).catch(function () {});
            });
          });
        }, Promise.resolve());
      });
    });
  });
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var scope = new URL(self.registration.scope);
  var rel = url.pathname.slice(scope.pathname.length);

  // The page: fresh when possible, so new versions arrive. A fresh page also
  // saves its program files for offline use.
  if (req.mode === 'navigate' || rel === '' || rel === 'index.html') {
    event.respondWith(fetch(req.url, { cache: 'no-store' }).then(function (res) {
      if (res.ok) event.waitUntil(saveShell(res.clone()).catch(function () {}));
      return res;
    }).catch(function () {
      return caches.open(SHELL).then(function (c) { return c.match('./'); });
    }));
    return;
  }
  // The picture list: fresh when possible, then save any new pictures.
  if (rel === 'images/library.json') {
    event.respondWith(fetch(req.url, { cache: 'no-store' }).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        event.waitUntil(caches.open(PICTURES).then(function (c) {
          return c.put('images/library.json', copy.clone());
        }).then(function () {
          return refreshPictures(copy);
        }).catch(function () {}));
      }
      return res;
    }).catch(function () {
      return caches.match('images/library.json');
    }));
    return;
  }
  // Everything else (program files, pictures, icons): the saved copy if
  // there is one, otherwise fetch it and save it.
  event.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res.ok) {
        var copy = res.clone();
        caches.open(/^images\//.test(rel) ? PICTURES : SHELL).then(function (c) { c.put(req, copy); });
      }
      return res;
    });
  }));
});
