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
