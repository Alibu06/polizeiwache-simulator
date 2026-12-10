#!/bin/sh
cd "$(dirname "$0")"
while true; do node server/main.js "$@"; [ $? -eq 3 ] || break; done
