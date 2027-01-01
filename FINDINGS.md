# Findings

Built with mxcli `nightly-20261231-1dcace77d (2026-12-31T09:58:16Z)`, Mendix 11.18.0.

Each item was seen in this project and is worked around in the files named.

- **A text like `pizzas.json` is read as an attribute path.** mxcli turns a `Content` that looks like `a.b` into a
  parameter. `h2m.py` writes such texts as a literal parameter. (build error CE0402)
- **`PLACEHOLDER` cannot sit in an `HTMLELEMENT`.** The layout uses a `CONTAINER` with render mode Main. (CE0848)
- **Optional page parameters cannot be in a URL.** The menu has one required parameter, `/p/menu/{Show}`, that is a
  category code or a search text. (CE5149)
- **`Order` is a reserved word in OQL.** Java actions write `Ordering."Order"`.
- **The runtime offers no JSON library to Java actions**, so `org.json` is in `userlib`.
- **Every page title starts with the application title.** `MarkCurrentPage` removes that part, because the stories
  prescribe the whole title.
- **The trial licence allows only a handful of sessions at a time** (`Maximum number of sessions exceeded`). Every browser
  test ends its session, otherwise later tests get an error dialog instead of the app.
- **Mendix focuses the first link of a page**, which made the skip link visible on every load.
- **Escape closes a pop-up page only after it has the focus**, a moment after it is drawn; the tests wait for that.
- **`SHOW PAGE` takes objects only for its parameters** (CE1571). A page with a text in its URL is opened by a nanoflow.
- **The dynamic classes of a repeated HTML element are evaluated outside the repeat.** An element inside a plain wrapper
  sees the item.
- **The HTML element widget rejects an empty HTML value** (CE0463), so those elements hold a placeholder.
- **The watch loop does not pick up a changed `theme/web/index.html`**; only a full build does.
- **Mendix wraps each text in a `span`**, so rules of the prototype such as `h1 span` colour too much.
- **The pixel tests replace or hide**: see the comments in `tests/browser/*-pixels.spec.js`. Everywhere: the control panel
  of the prototype and the text cursor.
- **A request that is still running when a session logs out writes the session back to the database.** Under the trial
  licence such leftovers block the next visitors, so the tests leave the page, wait a moment and only then log out.

## EP-03 Configurator

- **Chromium draws the edges of some letters in one of two ways, at random for every font it loads (about 6 %).** Measured on
  the unchanged prototype: 12 of 90 browsers had an odd page, and drawing again never changes it. Photos have the same problem: it
  scales them from the file or from a size it happens to have. The pixel tests therefore load the prototype from the address of the
  app, in a page that the app opens, with the same font and image files, and load every image again before the shot.
  Then 152 of 152 comparisons gave 0.0000 %. The limit stays 0.05 %.
- **`mxcli verify` passes the journeys address with a trailing slash** (`http://localhost:8080/`); a joined path then has `//`.
- **Optional boolean attributes** of HTML Element (`disabled`, `checked`) take `''` as false, so one element can serve both states and keeps focus.
- **A list item of Mendix sits in a wrapper of its own**, so `:last-child` in a stylesheet matches every row. Style the wrapper instead.
- **Quick clicks arrive at the server in any order.** The configurator queues them in the browser (`TakeTurn`/`EndTurn`).

## EP-04 Cart

- **Opening a page from a pop-up leaves the pop-up open.** The drawer closes itself first (`SUB_LeaveDrawer`).
- **Mendix signs the data it sends**: a changed answer is refused on the next request ("Object hash is invalid"). Good for
  safety; a test that fakes an answer has to put the original value back in every request (US-071).
- **`mxcli exec` refuses to change where a flow ends** when the flow was not laid out by the same release; `mxcli layout flows`
  on that flow solves it.
- **Products cannot sell out while the app runs** (BR-DEMO-03a), so US-071 is proven in two halves: unit tests for the rule, a
  browser test with a changed server answer for the screen.

## EP-05 Checkout

- **A button with `aria-disabled` is still clickable** and that is wanted here: a blocked order says why. Playwright waits for such a
  button for ever, so the tests click it with `force`.
- **An HTML input keeps its own text**: `defaultValue` fills it once, later changes of the object do not reach it. The stored form of
  phone and state is written back by `ShowStored`, only when the visitor is not in the field and typed nothing newer.
- **The checkout form posts all its fields as one text** with a fixed list of names on the server; nothing else can be set that way.
- **Order of changes in one `change`**: a member that reads another member of the same object sees the value that was set just before it.

- **A screen's own mark comes too late to ask "am I on this screen?"** After committing an edited line the cart drawer
  sometimes opened on top of the cart page: the check read a mark that the page sets when it has loaded. Seen as a test
  that failed about once in 20 runs with three browsers at a time; the recorded answers showed a correct cart drawn twice. The check
  now looks at the address. Verified with 60 runs in a row.

## EP-06 Payment

- **`close page` closes the page the action started on.** A confirm dialog cannot close the sheet below it: a second `close page`
  does nothing, also after a wait. The sheet now opens the question, waits for the answer (`WaitForAnswer`) and closes itself.
- **A busy flag on a form that stays open must be cleared on success too**: after a rolled-back order the checkout below the payment
  sheet still said "Executing" and would not take a new order. Found by the US-107 test.
- **The simulation runs on a clock of its own** (`StartClock`, one step per second). Mendix scheduled events go no faster than
  once a minute for this purpose, and a gateway answers after 3 seconds.
- **The prototype's failure text differs from US-104**; the story's text is used and both are replaced in the pixel comparison.
- **Browser tests run at speed 2** (`Simulation.SpeedFactor=2`), where a full delivery takes about two minutes; times at speed 1 are unit tests.

## EP-10 Kitchen

- **A pixel test passes over one wrong character.** The pickup card showed `}};` for `};`: 0.002 % of the picture, under the limit of 0.05 %. A `{`
  in a text template must be doubled, a `}` must not. The US-093 test now reads the text as well.
- **A microflow that locks an order works on its own copy of the object**: a test has to retrieve the order again before it compares.
- **The stages run in the order quality check, oven, queue** within one tick, so no order takes two steps in one second.

## EP-13 Couriers

The courier group (EP-13) is commit eeb5a11: it was pushed without a title by mistake.

- **HTML that is replaced has no CSS transition.** A new `html` value makes new elements, so a marker drawn that way jumps. The
  marker carries its route in `data-route` and a small script (`RunMap`) moves it between two refreshes.
- **A whole delivery takes almost six minutes at speed 2**, so its browser test lives in a file of its own that starts first.
- **`mxcli test` takes port 8081** for its own app; a second copy of the app must use another port.

## EP-07 Tracking

- `substring(text, 0, n)` stops the microflow when the text is shorter than `n`. Every cut of text that a visitor typed or that comes from the log first checks the length. Found with an order number of three characters on the lookup form; covered by the browser test of US-134.
- The trial licence allows six sessions at a time. A test that ends without logging out keeps its session until the runtime cleans it up, and later tests then fail with "The current license does not allow more users". The test fixture logs out every browser context it opened; the table `system$session` is empty after a run.
- `mxcli test --local` and the test stage of `mxcli verify` use port 8081: another app on that port makes the whole stage fail before the first test.
- Each tracking state of the prototype is compared with a real order in that state. A model update makes open pages reload, so nothing may be deployed while those tests hold their pages.
- A story and the prototype differ on the rollback question ("$26.58 will be refunded to …" against "You'll get a full refund of …"). The story decides.

## EP-09 Receipt

- The print style of the prototype hides the navigation but not the "Skip to main content" link, which would print on top of the receipt. The app hides it in print.
- `window.print()` stops the page until the dialog closes. Called directly from a nanoflow it also holds the click that started it, so it opens 50 ms later.
- A browser page that is closed before its first answer arrives leaves a session behind that nobody can end, for ten minutes. On a busy machine that filled the six sessions of the trial licence and made 24 tests fail. The tests now wait for a quiet page and end every session they were given.
- Now and then the runtime keeps a session although the logout succeeded. It writes the last activity of its sessions every 20 seconds (`SessionManagement.SessionKeepAliveUpdate.Interval`), and that can bring back a session that was just ended. The trial licence has six sessions and keeps one that was left for ten minutes. Every 7 seconds instead of 20 made about 40 tests fail; the browser tests run with every four minutes.

## EP-14 Simulation

- `mxcli test` runs every test in one transaction at a time but the simulation clock keeps running in the test app. Two writers on the same order end in "serialization failure", so a test that needs a fixed order number takes the next one instead.
- The housekeeping removes simulated orders 24 hours after they ended, and checks every 5 minutes (the story allows 15).
- No screen and no address starts a reset. The browser tests that need one use the database, or the restart of the app.

## EP-15 Errors

- The runtime answers `/p/menu` with a redirect to `/#/menu`, and the client turns that into `/p/menu` again. While the app starts, `location.pathname` is therefore `/`.
- An address under `/p/` that no page has shows the "not found" page of the navigation profile. An address outside `/p/`, such as `/foo`, is answered by the web server of the runtime with an empty 404; the model has no place to change that.
- Mendix shows its own dialog for every failed request, also for a timer that refreshes in the background. `theme/web/guard.js` runs before the client, replaces the dialog by a toast, a banner or the error page, and tells from the last click whether somebody waits for the answer.
- When the client cannot start a session it goes to `login.html`. Without care for that, an error page that redirects there would load for ever.
- A nanoflow that stops on a failed request does not run what follows it. The cart and the configurator kept their queue closed after a lost connection; both now release it in the error handler.
- `replaceAll` in a microflow expression does not know groups: `$1` is written as such.

## Decisions

Captured with `mxcli brain capture` but not promoted: that step is for a person, and the queue is not in git. Hence the same list here.

- The app has guests only: no accounts, no staff screens. Everything a visitor owns hangs on the anonymous Mendix user of the browser session; another browser reaches an order only with its tracking link or with number plus email.
- Domain logic lives in Ordering, Catalog and Simulation; Storefront holds only screens and what a screen needs. Prices and status steps are never calculated in Storefront.
- Payments, kitchen, couriers, pickups and simulated customers are driven by one Java clock that ticks every second, not by scheduled events (those start at most once a minute) and not by workflows (no step is done by a person).
- Screens refresh by asking the server every few seconds: the shell for cart and session, tracking for the order. No websockets.
- An order keeps a copy of names and prices. A change of the menu never changes an order.
- Pages are written as templates in mdlsource/templates with the HTML classes of the prototype, and turned into the .mdl next to them, because every screen has to match the prototype to the pixel.
- theme/web/guard.js replaces every error dialog of Mendix: toast, banner or error page. Do not add another way to show failures.
