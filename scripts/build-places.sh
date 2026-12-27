#!/bin/sh
# The houses around the Tugu and along Kayutangan, from outlines to the files the game loads.
set -e
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
node scripts/ring-plan.mjs
"$BLENDER" -b --factory-startup -P scripts/blender/ring.py > /dev/null &
RING=$!
"$BLENDER" -b --factory-startup -P scripts/blender/avenue.py > /dev/null &
AVENUE=$!
"$BLENDER" -b --factory-startup -P scripts/blender/row.py > /dev/null
wait $RING $AVENUE
node -e 'const fs = require("fs"); const all = ["row", "ring", "avenue", "kampung"].flatMap((n) => JSON.parse(fs.readFileSync(`assets/build/ring/plants-${n}.json`))); fs.writeFileSync("src/game/plants.json", `[\n${all.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`)'
node scripts/build-row-art.mjs
node scripts/build-city-assets.mjs places
node scripts/lod.mjs places
