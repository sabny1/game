"""Writes the longer sounds as MP3, which every browser reads. Blender brings the encoder.
blender -b --factory-startup -P scripts/blender/mp3.py -- <folder with .npy> public/sounds"""
import os, sys
import aud
import numpy as np

src, out = sys.argv[-2:]
for name, source in {"talk-few": "talk-few", "talk-many": "talk-many", "adhan": "azan"}.items():
    a = np.load(f"{src}/{source}.npy").astype("float32")
    sound = aud.Sound.buffer(a[:, None].copy(order="C"), 44100)
    sound.write(f"{out}/{name}.mp3", 32000, 1, aud.FORMAT_S16, aud.CONTAINER_MP3, aud.CODEC_MP3, 64000)
    print(name, round(len(a) / 44100, 1), "s")
sys.stdout.flush()
os._exit(0)
