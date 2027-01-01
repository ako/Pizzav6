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

- **Chromium draws letter edges in one of two ways, chosen per renderer process (about 6 % of them).** Measured on the unchanged
  prototype: 90 browsers, 12 with an odd process; redrawing or reloading never changes it. Two processes therefore differ up to 0.15 %
  at random. The pixel tests now load the prototype through the address of the app, in the same context, so both share a process:
  0 mismatches in 184 pairs, 7 of them both odd. The limit stays 0.05 %.
- **`mxcli verify` passes the journeys address with a trailing slash** (`http://localhost:8080/`); a joined path then has `//`.
- **Optional boolean attributes** of HTML Element (`disabled`, `checked`) take `''` as false, so one element can serve both states and keeps focus.
- **A list item of Mendix sits in a wrapper of its own**, so `:last-child` in a stylesheet matches every row. Style the wrapper instead.
- **Quick clicks arrive at the server in any order.** The configurator queues them in the browser (`TakeTurn`/`EndTurn`).
