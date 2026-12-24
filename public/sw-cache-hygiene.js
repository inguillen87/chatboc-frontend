(function clearLegacySensitiveRuntimeCaches() {
  var privacyContractCache = 'chatboc-pwa-contract-api-network-only-v1';
  var legacySensitiveCaches = {
    'app-api': true,
    'public-api': true,
    'public-demo-api': true,
  };

  function removeLegacySensitiveCaches() {
    return self.caches.keys().then(function removeSensitiveCaches(cacheNames) {
      return Promise.all(
        cacheNames
          .filter(function isSensitiveLegacyCache(cacheName) {
            return legacySensitiveCaches[cacheName] === true;
          })
          .map(function removeCache(cacheName) {
            return self.caches.delete(cacheName).catch(function ignoreDeleteFailure() {
              return false;
            });
          }),
      );
    });
  }

  self.addEventListener('install', function installPrivacyContract(event) {
    // Only the upgrade from the legacy URL-keyed API cache contract may bypass
    // the normal prompt. Fresh installs have no active worker; subsequent
    // updates find this versioned marker and keep waiting for user consent.
    if (!self.registration.active) return;

    event.waitUntil(
      Promise.resolve()
        .then(function checkPrivacyContract() {
          return self.caches.has(privacyContractCache);
        })
        .then(function forceLegacyPrivacyUpgrade(contractAlreadyActive) {
          if (contractAlreadyActive) return undefined;
          return removeLegacySensitiveCaches()
            .catch(function ignoreInstallCleanupFailure() {
              return undefined;
            })
            .then(function activateNetworkOnlyWorker() {
              return self.skipWaiting();
            });
        })
        // Cache Storage failure must not leave the privacy update waiting
        // indefinitely behind the legacy worker.
        .catch(function forceUpgradeWithoutCacheStorage() {
          return self.skipWaiting();
        }),
    );
  });

  self.addEventListener('activate', function activateCacheHygiene(event) {
    event.waitUntil(
      Promise.resolve()
        .then(removeLegacySensitiveCaches)
        .then(function markPrivacyContractWhenCleanupCompleted() {
          return self.caches.keys().then(function verifySensitiveCachesRemoved(cacheNames) {
            var hasLegacySensitiveCache = cacheNames.some(function isSensitiveLegacyCache(cacheName) {
              return legacySensitiveCaches[cacheName] === true;
            });

            if (hasLegacySensitiveCache) {
              return undefined;
            }

            return self.caches.open(privacyContractCache);
          });
        })
        // Cache Storage may be unavailable in strict browser modes. Hygiene
        // must never hold the worker in `activating`.
        .catch(function ignoreCacheStorageFailure() {
          return undefined;
        }),
    );
  });
})();

/* Notices to a device. One without text is the platform team's «someone asked to be called»; one with text was sealed
   by the server for this browser, and may only open a page of this same site. */
(function deviceNotices() {
  var panel = '/superadmin?section=demos';
  var icon = '/favicon/favicon-192x192.png';

  function sealedNotice(event) {
    try {
      var notice = event.data ? event.data.json() : null;
      if (notice && typeof notice.t === 'string' && typeof notice.b === 'string' && typeof notice.u === 'string'
        && /^\/[A-Za-z0-9_\-/?=&.]{0,200}$/.test(notice.u) && notice.u.charAt(1) !== '/') return notice;
    } catch (error) { /* unreadable: fall back to the fixed sentence */ }
    return null;
  }

  self.addEventListener('push', function showNotice(event) {
    var notice = sealedNotice(event);
    event.waitUntil(
      self.registration.showNotification(notice ? notice.t.slice(0, 120) : 'Chatboc: pidieron que los llamen', {
        body: notice ? notice.b.slice(0, 300) : 'Alguien dejó su número en una demo. Tocá para ver quién es.',
        icon: icon,
        badge: icon,
        tag: notice && typeof notice.g === 'string' ? notice.g.slice(0, 60) : 'chatboc-demo-contacto',
        renotify: true,
        data: { url: notice ? notice.u : panel },
      }),
    );
  });

  self.addEventListener('notificationclick', function openPanel(event) {
    var target = (event.notification.data && event.notification.data.url) || panel;
    var area = target.split('?')[0];
    event.notification.close();
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function focusOrOpen(windows) {
        for (var i = 0; i < windows.length; i += 1) {
          if (new URL(windows[i].url).pathname.indexOf(area) === 0 && 'focus' in windows[i]) {
            return windows[i].navigate ? windows[i].navigate(target).then(function focus(w) { return (w || windows[i]).focus(); }) : windows[i].focus();
          }
        }
        return self.clients.openWindow(target);
      }),
    );
  });
})();
