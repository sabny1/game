#!/bin/sh
# Twigs, bushes and trees, from drawings of single leaves to the files the game loads.
set -e
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
for sheet in leaves boughs; do
  "$BLENDER" -b --factory-startup -P scripts/blender/twigs.py -- $sheet > /dev/null
  node scripts/build-foliage.mjs $sheet
done
node scripts/build-foliage.mjs bark
"$BLENDER" -b --factory-startup -P scripts/blender/foliage.py > /dev/null
"$BLENDER" -b --factory-startup -P scripts/blender/trees.py > /dev/null
node scripts/build-foliage.mjs models
