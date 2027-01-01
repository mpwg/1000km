// SPDX-License-Identifier: AGPL-3.0-or-later

declare const __VERSION__: string, __REVISION__: string, __WASM_URL__: string;
export const VERSION = __VERSION__;
export const REVISION = __REVISION__;
export const WASM_URL = __WASM_URL__;

type Status = "ready" | "error" | "updated";

export function registerOffline(
  canReload: () => boolean,
  status: (value: Status) => void,
): () => void {
  if (!("serviceWorker" in navigator)) {
    status("error");
    return () => {};
  }

  const workers = navigator.serviceWorker;
  let registration: ServiceWorkerRegistration | undefined;
  const script = new URL("./sw.js", location.href).href;
  let controlled = workers.controller?.scriptURL === script;
  let reloadPending = false;
  let reloading = false;

  function applyUpdate() {
    if (reloading || !canReload()) return;
    if (reloadPending) {
      reloading = true;
      location.reload();
    } else {
      registration?.waiting?.postMessage("prepare");
    }
  }

  workers.addEventListener("message", (event) => {
    if (event.data === "1000km:prepare" && event.ports[0]) {
      event.ports[0].postMessage(canReload());
    } else if (event.source === registration?.active && !registration?.waiting) {
      if (event.data === "1000km:ready") status("ready");
      if (event.data === "1000km:incomplete") status("error");
    }
  });
  workers.addEventListener("controllerchange", () => {
    if (workers.controller?.scriptURL !== script) return;
    // The initial installation claims the first page without a reload.
    if (controlled) {
      reloadPending = true;
      applyUpdate();
    }
    controlled = true;
  });

  function watchInstall(worker: ServiceWorker | null) {
    if (!worker) return;
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed" && registration?.active) {
        status("updated");
        applyUpdate();
      } else if (worker.state === "redundant" && !registration?.active) {
        status("error");
      }
    });
  }

  let checking = false;
  async function check() {
    if (!registration || checking || document.hidden || !navigator.onLine) return;
    if (registration.waiting) return applyUpdate();
    if (registration.installing) return;
    checking = true;
    try {
      await registration.update();
    } catch {
      // A failed network check does not invalidate an installed build.
    } finally {
      checking = false;
    }
  }

  workers
    .register(script, { scope: "./", updateViaCache: "none" })
    .then((registered) => {
      registration = registered;
      registered.addEventListener("updatefound", () => watchInstall(registered.installing));
      watchInstall(registered.installing);
      void workers.ready.then(() => {
        if (registered.waiting) status("updated");
        else registered.active?.postMessage("1000km:verify");
        applyUpdate();
      });
      window.addEventListener("online", () => {
        registered.active?.postMessage("1000km:verify");
        void check();
      });
      document.addEventListener("visibilitychange", check);
      window.addEventListener("pageshow", check);
      window.setInterval(check, 15 * 60_000);
      void check();
    })
    .catch(() => status("error"));

  return applyUpdate;
}
