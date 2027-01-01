# GitPizza

Mendix 11.18.0 app that implements the 111 user stories of https://mxbench.mecowhy.dev/stories.html,
with the looks of the prototype at https://gitpizza.mecowhy.dev. Built with mxcli and MDL.

Where story and prototype disagree, the story decides behaviour and the prototype decides looks.

## Run

    ./mxcli run --local --watch --detach -p GitPizza.mpr
    ./mxcli run wait -p GitPizza.mpr      # http://localhost:8080

## Verify

    ./mxcli verify --help

See `FINDINGS.md` for what was surprising, and `docs/brain/` for the decisions.
