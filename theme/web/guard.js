// Runs before the Mendix client. What goes wrong between the browser and the server ends here: a themed page, banner or
// toast takes the place of the dialogs of Mendix (EP-15). It changes no request and repeats none.
(() => {
    const app = (window.gitPizza = {});
    
    const keep = (store, key, value) => { try { return value === undefined ? store.getItem(key) : store.setItem(key, value); } catch { return null; } };

    // ---- The address before the last one, for the error pages. While the app starts that is the address it was opened with.
    let isReady = false, opened = Date.now();
    // The server sends /p/menu to /#/menu, which the client turns into /p/menu again.
    const here = () => location.hash.startsWith("#/") ? "/p" + location.hash.slice(1) : location.pathname;
    app.cameFrom = here();
    for (const name of ["pushState", "replaceState"]) {
        const change = history[name];
        history[name] = function (...args) {
            const from = here();
            const result = change.apply(this, args);
            if (here() !== from) opened = Date.now();
            if (isReady && here() !== from) app.cameFrom = from;
            return result;
        };
    }

    // ---- Mendix focuses the first link of a new page. Start at the top instead, so that the skip link shows only after Tab.
    let tab = 0;
    addEventListener("keydown", e => { if (e.key === "Tab") tab = Date.now(); }, true);
    addEventListener("focusin", () => {
        if (Date.now() - tab < 500 || !document.activeElement?.matches(".skip-link, .err-logo")) return;
        document.body.tabIndex = -1;
        document.body.focus({ preventScroll: true });
    });

    // ---- Mendix puts the application title before every page title; the pages carry their full title themselves.
    const title = document.querySelector("title");
    new MutationObserver(() => {
        const full = document.title.replace(/^Git Pizza MxDev - /, "");
        if (full !== document.title) document.title = full;
    }).observe(title, { childList: true });

    // ---- Toasts: success and info stay 4 s, warnings 6 s, errors until closed, toasts that wait for the visitor 6 s; at most 3 at a time.
    const make = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    };
    const icon = (name, size) => {
        const i = make("span", "ms " + size, name);
        i.setAttribute("aria-hidden", "true");
        return i;
    };
    /** Resolves to true when the visitor uses the link; without a link, or with a selector of what the link clicks, at once. */
    const NO_ANSWER = "Could not reach the server. Check your connection and try again.";
    let ownMessage = 0;
    app.toast = (message, kind, linkText, linkSelector) => {
        const box = document.querySelector(".toasts");
        if (!box || !message) return Promise.resolve(false);
        return new Promise(done => {
            const waits = linkText && !linkSelector;
            if (!waits) done(false);
            const toast = make("div", "toast " + (kind === "ok" ? "" : kind));
            toast.setAttribute("role", kind === "error" ? "alert" : "status");
            toast.append(icon({ error: "error", warn: "warning", info: "info" }[kind] || "check_circle", "md"), make("span", "", message));
            const close = used => {
                toast.remove();
                if (used && linkSelector) document.querySelector(linkSelector)?.click();
                done(used);
            };
            if (linkText) {
                const link = make("a", "", linkText);
                link.href = "#";
                link.onclick = e => { e.preventDefault(); close(true); };
                toast.append(link);
            }
            const x = make("button", "toast-x");
            x.type = "button";
            x.setAttribute("aria-label", "Close notification");
            x.append(icon("close", "sm"));
            x.onclick = () => close(false);
            toast.append(x);
            toast.closeToast = close;
            // One failure, one message: what the action itself says takes the place of the general text.
            if (kind === "error") for (const other of box.querySelectorAll(".toast.error")) if (other.textContent.includes(NO_ANSWER)) other.closeToast(false);
            if (kind === "error" && message !== NO_ANSWER) ownMessage = Date.now();
            box.append(toast);
            while (box.children.length > 3) box.firstElementChild.closeToast(false);
            if (kind !== "error") setTimeout(() => toast.isConnected && close(false), kind === "warn" || waits ? 6000 : 4000);
        });
    };

    // ---- Requests: who asked, are they slow, do they arrive.
    let input = 0, firstFailure = 0, isLost = false, waiting = 0;
    let failure = null; // the last request that failed: when, whether the connection was the reason, whether the visitor or a page waits for it
    for (const type of ["pointerdown", "click", "keydown", "submit"]) addEventListener(type, () => { input = Date.now(); }, true);

    /** Two refreshes in a row that fail, about five seconds apart, are a lost connection (BR-ERR-12). */
    const arrived = ok => {
        if (ok) {
            firstFailure = 0;
            if (!isLost) return;
            isLost = false;
            showBanner();
            app.toast("Connection restored. Live updates resumed.", "ok");
        } else if (!firstFailure) firstFailure = Date.now();
        else if (!isLost && Date.now() - firstFailure > 3000) {
            isLost = true;
            showBanner();
        }
    };
    const showBanner = () => {
        for (const box of document.querySelectorAll(".connection")) {
            if (isLost === !!box.firstChild) continue;
            box.replaceChildren();
            if (isLost) {
                const text = make("span", "txt");
                text.append(make("strong", "", "CONNECTION_LOST //"), " Live updates paused. Reconnecting…");
                box.append(icon("cloud_off", "sm"), text);
            }
        }
    };

    const busy = make("div", "net-busy");
    busy.setAttribute("role", "status");
    const showBusy = text => {
        if (!document.body) return;
        busy.replaceChildren(make("span", "spin"), make("span", "", text));
        if (!busy.isConnected) document.body.append(busy);
    };
    /** After a second of waiting an indicator shows it, after 15 seconds it says that this takes long (BR-ERR-15). Returns what ends the waiting. */
    const wait = () => {
        waiting++;
        const timers = [setTimeout(showBusy, 1000, "> fetching…"), setTimeout(showBusy, 15000, "This is taking longer than usual…")];
        let isOver = false;
        return () => {
            if (isOver) return;
            isOver = true;
            timers.forEach(clearTimeout);
            if (--waiting === 0) busy.remove();
        };
    };
    const firstPage = wait();

    const send = window.fetch;
    window.fetch = async function (request, options) {
        if (!new URL(request?.url ?? request, location.href).pathname.startsWith("/xas/")) return send.call(this, request, options);
        const isAwaited = !isReady || Date.now() - input < 1500;
        const end = isAwaited ? wait() : () => {};
        try {
            const response = await send.call(this, request, options);
            const isDown = [502, 503, 504].includes(response.status);
            if (isDown || response.status === 500 || response.status === 560) {
                failure = { at: Date.now(), isConnection: isDown, isAwaited };
                if (isDown || !isAwaited) arrived(false);
            } else arrived(true);
            return response;
        } catch (error) {
            if (error?.name !== "AbortError") {
                failure = { at: Date.now(), isConnection: true, isAwaited };
                arrived(false);
            }
            throw error;
        } finally {
            end();
        }
    };

    // ---- What the visitor sees when an action or a page failed.
    const isErrorPage = () => /^\/p\/(404|500)$/.test(here());
    app.failed = () => {
        let last = failure && Date.now() - failure.at < 3000 ? failure : null;
        // Without a connection also what is no request of the client fails, such as loading the files of a screen.
        if (isLost || firstFailure || !navigator.onLine) last = { isConnection: true, isAwaited: !isReady || Date.now() - input < 3000 };
        if (last && !last.isAwaited) return; // a refresh on its own: the banner tells
        if (last?.isConnection) {
            const text = NO_ANSWER;
            if (Date.now() - ownMessage < 3000 || [...document.querySelectorAll(".toast.error")].some(t => t.textContent.includes(text))) return;
            // A screen that did not load can be tried again here; an action is pressed again by the visitor.
            if (isReady && Date.now() - opened > 5000) app.toast(text, "error");
            else app.toast(text, "error", "Retry").then(async isUsed => {
                if (!isUsed) return;
                const isBack = await send("/guard.js", { method: "HEAD", cache: "no-store" }).then(r => r.ok, () => false);
                if (isBack) location.reload();
                else app.failed();
            });
            return;
        }
        if (isErrorPage()) {
            if (!isReady) location.replace("/login.html"); // not even the error page can start, so the one that needs nothing of the server
            return;
        }
        keep(sessionStorage, "gitPizzaFailed", here());
        location.replace("/p/500");
    };
    /** The screen that failed last; the error page repeats it and the log names it. */
    app.failedPath = () => keep(sessionStorage, "gitPizzaFailed") || "";

    // ---- A cart that was lost with its session (US-286): the browser remembers a random key and the number of items, no more.
    let known = "";
    const remember = () => {
        const shown = document.querySelector("[data-session]");
        if (!shown?.dataset.session) return;
        const now = shown.dataset.session + "|" + (shown.dataset.count || 0);
        if (now === known || !document.querySelector(".toasts")) return;
        const [key, count] = (keep(localStorage, "gitPizzaCart") || "|0").split("|");
        if (!known && key && key !== shown.dataset.session && Number(count) > 0) app.toast("Your session expired. Your manifest was cleared.", "info");
        known = now;
        keep(localStorage, "gitPizzaCart", now);
    };

    const look = () => {
        for (const dialog of document.querySelectorAll(".mx-dialog-error:not([data-seen]), .mx-dialog-info:not([data-seen])")) {
            dialog.dataset.seen = "";
            dialog.querySelector(".modal-footer button, button")?.click();
            if (dialog.classList.contains("mx-dialog-error")) app.failed();
        }
        showBanner();
        remember();
        if (!isReady && document.querySelector(".mx-page")) {
            firstPage();
            setTimeout(() => { isReady = true; }, 1500);
        }
    };
    new MutationObserver(look).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-session", "data-count"] });
})();
