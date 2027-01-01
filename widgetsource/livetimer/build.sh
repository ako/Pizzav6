#!/bin/sh
# Packs the widget: the same source as an ES module (React client) and as AMD (classic client).
set -e
cd "$(dirname "$0")"
D=com/gitpizza/widgets/livetimer
{ echo 'import { createElement, useEffect, useRef, useState } from "react";'; cat src.js; echo 'export { LiveTimer };'; } > $D/LiveTimer.mjs
{ echo 'define(["exports", "react"], function (exports, react) { const { createElement, useEffect, useRef, useState } = react;'; cat src.js; echo 'exports.LiveTimer = LiveTimer; });'; } > $D/LiveTimer.js
rm -f ../../widgets/com.gitpizza.widget.LiveTimer.mpk
zip -q -X -r ../../widgets/com.gitpizza.widget.LiveTimer.mpk package.xml LiveTimer.xml com
