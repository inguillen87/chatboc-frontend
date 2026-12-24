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

/* Notices for the platform team. A notice carries no text: the sentence is fixed here, and tapping it opens the panel. */
(function platformNotices() {
  var panel = '/superadmin?section=demos';

  self.addEventListener('push', function showPlatformNotice(event) {
    event.waitUntil(
      self.registration.showNotification('Chatboc: pidieron que los llamen', {
        body: 'Alguien dejó su número en una demo. Tocá para ver quién es.',
        icon: '/favicon/favicon-192x192.png',
        badge: '/favicon/favicon-192x192.png',
        tag: 'chatboc-demo-contacto',
        renotify: true,
        data: { url: panel },
      }),
    );
  });

  self.addEventListener('notificationclick', function openPanel(event) {
    event.notification.close();
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function focusOrOpen(windows) {
        for (var i = 0; i < windows.length; i += 1) {
          if (windows[i].url.indexOf('/superadmin') !== -1 && 'focus' in windows[i]) {
            return windows[i].navigate ? windows[i].navigate(panel).then(function focus(w) { return (w || windows[i]).focus(); }) : windows[i].focus();
          }
        }
        return self.clients.openWindow(panel);
      }),
    );
  });
})();
