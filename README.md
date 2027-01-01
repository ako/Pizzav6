# GitPizza

Mendix 11.18.0 app that implements the 111 user stories of https://mxbench.mecowhy.dev/stories.html,
with the looks of the prototype at https://gitpizza.mecowhy.dev. Built with mxcli and MDL.

Where story and prototype disagree, the story decides behaviour and the prototype decides looks.

## Run

    ./mxcli run --local --watch --detach -p GitPizza.mpr
    ./mxcli run wait -p GitPizza.mpr      # http://localhost:8080

The app is for guests only. Payments, kitchen and delivery are simulated; the seed is loaded on the first start.

## Verify

    ./mxcli verify -p GitPizza.mpr --through report

runs everything: lint, Mendix's check, the unit tests in `tests/*.test.mdl`, the build, the browser tests in
`tests/browser` (Playwright) and the quality report, and compares them with `verify-baseline/`. The browser tests expect fresh demo data
and a simulation that runs twice as fast: add `--journeys-constant Simulation.ResetOnStartup=true --journeys-constant Simulation.SpeedFactor=2`.

## Where things are

| Folder | Content |
|---|---|
| `mdlsource/` | the model as scripts, in the order of their number; pages are written as templates in `mdlsource/templates` |
| `theme/web/` | the look: the stylesheet of the prototype plus what Mendix needs |
| `widgetsource/livetimer` | source of the one widget of this project: a timer that calls an action |
| `resources/seed/` | the demo data |
| `tests/` | unit tests and browser tests |
| `docs/brain/` | decisions |
| `FINDINGS.md` | what was surprising |

## Third-party material

- `tests/browser/prototype/` is an unchanged copy of the prototype, for the pixel tests.
- Stylesheet, images, fonts, texts, demo data and prototype: [RealMecowhy/git-pizza-mxdev-benchmark](https://github.com/RealMecowhy/git-pizza-mxdev-benchmark),
  CC BY 4.0. The stylesheet was split into files and limited per screen; the demo data is unchanged.
- `userlib/org.json.json-20250517.jar`: [JSON-java](https://github.com/stleary/JSON-java), public domain.
