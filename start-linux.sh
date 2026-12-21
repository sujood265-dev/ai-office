#!/bin/bash
# يفتح المكتب الذكي بالمتصفح (لينكس)
cd "$(dirname "$0")"
xdg-open "index.html" >/dev/null 2>&1 &
