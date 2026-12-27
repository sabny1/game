#!/bin/sh
# The lanes behind Kayutangan, from the map to the files the game loads.
# After scripts/build-map.mjs changed them, run scripts/kampung-plan.mjs first.
set -e
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
"$BLENDER" -b --factory-startup -P scripts/blender/kampung.py > /dev/null
node -e 'const fs = require("fs"); const all = ["row", "ring", "avenue", "kampung"].flatMap((n) => JSON.parse(fs.readFileSync(`assets/build/ring/plants-${n}.json`))); fs.writeFileSync("src/game/plants.json", `[\n${all.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`)'
node scripts/build-row-art.mjs kampung
node scripts/build-city-assets.mjs kampung
node scripts/lod.mjs kampung
