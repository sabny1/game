"""The player's open helmet by itself, around the middle of the head.

Run from the project root:
  blender -b --factory-startup -P scripts/blender/helmet.py
"""

import os
import sys
from types import SimpleNamespace

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from riders import V, helmet  # noqa: E402
from shapes import export  # noqa: E402

made = helmet(SimpleNamespace(head=V(0, 0, 0), look=0.0, neck=V(0, 0, -0.2)), kind="open", paint="gloss", stripe="gold")[0]
made.name = made.data.name = "helmet"
export([made], "assets/build/own-car/helmet.glb")
