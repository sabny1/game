"""
Builds Cutscenes 2 (Spare Parts Brief), 3 (Before Test Drive), 4 (Choosing Workshop Direction),
and 6a/6b (Kayutangan Express & Malang Lens 4s intros) using missions-anim-rig.py.
Exports armature + shot/aim camera empty GLBs to public/missions/anim/ (<= 300 KB each)
and verifies toesR/toesL foot slide <= 3.0 cm with zero floor penetration.

Run headless:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup -P scripts/blender/missions-anim-scene2-6.py
"""
from __future__ import annotations

import importlib.util
import json
import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_ANIM = os.path.join(ROOT, "public", "missions", "anim")
OUT_BUILD = os.path.join(ROOT, "assets", "build", "missions")
METRICS_PATH = os.path.join(OUT_BUILD, "anim-metrics.json")

_spec = importlib.util.spec_from_file_location("missions_anim_rig", os.path.join(SCRIPT_DIR, "missions-anim-rig.py"))
rig = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rig)

FPS = rig.FPS
HIP_X = rig.HIP_X
BALL = rig.BALL_OFFSET


def smoothstep(u: float) -> float:
    c = max(0.0, min(1.0, u))
    return c * c * (3.0 - 2.0 * c)


def pulse(t: float, t0: float, t1: float) -> float:
    if t <= t0 or t >= t1:
        return 0.0
    return math.sin(((t - t0) / (t1 - t0)) * math.pi)


def save_metrics(scene_key: str, data: dict) -> None:
    os.makedirs(OUT_BUILD, exist_ok=True)
    existing = {}
    if os.path.exists(METRICS_PATH):
        try:
            with open(METRICS_PATH, "r", encoding="utf-8") as fh:
                existing = json.load(fh)
        except Exception:
            existing = {}
    existing[scene_key] = data
    with open(METRICS_PATH, "w", encoding="utf-8") as fh:
        json.dump(existing, fh, indent=2)


def verify_and_export(scene_key: str, glb_name: str, end_frame: int, actors_planted: list[tuple[str, object, dict]]) -> dict:
    actor_metrics = {}
    for role, arm, planted in actors_planted:
        m = rig.measure_foot_slide(arm, 0, end_frame, planted)
        actor_metrics[role] = m
        assert m["max_slide_cm"] <= 3.0, f"{scene_key} {role} slide > 3cm: {m}"
        assert m["min_toe_z_cm"] >= -0.5, f"{scene_key} {role} floor penetration: {m}"

    out_glb = os.path.join(OUT_ANIM, glb_name)
    out_blend = os.path.join(OUT_BUILD, glb_name.replace(".glb", ".blend"))
    size_b = rig.export_scene_glb(out_glb, end_frame, blend_out=out_blend)

    info = {
        "duration_s": round(end_frame / FPS, 2),
        "size_kb": round(size_b / 1024.0, 1),
        "actors": actor_metrics,
    }
    print(f"{scene_key.upper()}_OK", json.dumps(info))
    save_metrics(scene_key, info)
    return info


def build_scene_2() -> dict:
    """Scene 2: Spare parts list briefing (10.5s = 315 frames, 3 cuts)."""
    rig.clear_scene()
    end_frame = 315
    owner = rig.create_armature("owner")
    mechanic = rig.create_armature("mechanic")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    r0, l0 = (HIP_X, BALL, 0.0), (-HIP_X, BALL, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        b = math.sin(t * 2.0)
        unroll = pulse(t, 0.4, 3.4)
        tap = math.sin(t * 6.0) * pulse(t, 1.0, 3.2)
        wave_off = pulse(t, 7.2, 10.2)
        rig.apply_pose(
            owner, f,
            hips_offset=(0.015 * math.sin(t * 0.7), 0.02 * unroll, 0.004 * b),
            hips_rot=(5.0 * unroll, -1.5 * math.sin(t * 0.7), -3.0 * unroll),
            spine_rot=(6.0 * unroll, 1.0 * math.sin(t * 0.7), 2.0 * wave_off),
            chest_rot=(2.0 * b + 5.0 * unroll, 0.0, 4.0 * wave_off),
            head_rot=(10.0 * unroll - 2.0 * b, 2.0 * wave_off, 8.0 * wave_off),
            arm_r=(36.0 * unroll + 40.0 * wave_off + 6.0 * tap, -8.0, -6.0 * wave_off),
            fore_r=(44.0 * unroll + 28.0 * wave_off + 14.0, 0.0, 8.0 * unroll),
            arm_l=(32.0 * unroll + 8.0, 6.0, 0.0),
            fore_l=(40.0 * unroll + 14.0, 0.0, -6.0 * unroll),
            foot_r=r0, foot_l=l0,
        )

        # Raka points inside toward the incomplete engine bay during Cut 2 (3.5..7.0s)
        point = pulse(t, 3.6, 6.9)
        rig.apply_pose(
            mechanic, f,
            hips_offset=(0.015 * math.sin(t * 0.9 + 1.0), 0.0, 0.004 * math.sin(t * 2.2)),
            hips_rot=(0.0, -1.5 * point, -10.0 * point),
            spine_rot=(2.0 * point, 1.0 * point, -8.0 * point),
            chest_rot=(1.6 * b, 0.0, -10.0 * point),
            head_rot=(-2.0 * b, 3.0 * point, 14.0 * point),
            arm_r=(54.0 * point + 8.0, -14.0 * point - 4.0, -18.0 * point),
            fore_r=(18.0 + 16.0 * point, 0.0, 6.0 * point),
            arm_l=(6.0, 4.0, 0.0), fore_l=(16.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

        # Player looks down at list, glances toward Raka's point, nods in Cut 3
        look_list = pulse(t, 0.5, 3.4)
        look_raka = pulse(t, 3.6, 7.0)
        nod = pulse(t, 8.0, 9.8)
        rig.apply_pose(
            player, f,
            hips_offset=(0.012 * math.sin(t * 0.6 + 2.0), 0.0, 0.004 * math.sin(t * 1.9)),
            hips_rot=(2.0 * look_list, -1.0 * math.sin(t * 0.6), -4.0 * look_raka),
            spine_rot=(2.0 * look_list, 0.0, -3.0 * look_raka),
            chest_rot=(1.5 * b, 0.0, -5.0 * look_raka),
            head_rot=(8.0 * look_list + 9.0 * nod - 1.5 * b, 0.0, -14.0 * look_raka + 6.0 * look_list),
            arm_r=(6.0, -3.0, 0.0), fore_r=(14.0, 0.0, 0.0),
            arm_l=(6.0, 3.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

    rig.smooth_action_curves(owner, "owner")
    rig.smooth_action_curves(mechanic, "mechanic")
    rig.smooth_action_curves(player, "player")

    rig.keyframe_camera_cuts(shot, aim, [
        (0, 105,   (0.8, 1.46, 3.6),   (0.4, 1.44, 3.2),   (-2.7, 1.32, 2.0),  (-2.8, 1.30, 2.0)),
        (106, 210, (-0.2, 1.54, 4.5),  (0.1, 1.52, 4.2),   (0.6, 1.45, 1.7),   (-0.2, 1.45, 1.3)),
        (211, 315, (1.4, 1.48, 4.5),   (1.6, 1.50, 4.9),   (-1.5, 1.40, 2.4),  (-1.4, 1.42, 2.5)),
    ])

    planted = {"R": [(0, end_frame)], "L": [(0, end_frame)]}
    return verify_and_export("scene-2-parts", "scene-2-parts.glb", end_frame, [("owner", owner, planted), ("mechanic", mechanic, planted), ("player", player, planted)])


def build_scene_3() -> dict:
    """Scene 3: Before test drive — Raka closes hood, pats roof, steps back to clear lane (10.0s = 300 frames, 3 cuts)."""
    rig.clear_scene()
    end_frame = 300
    mechanic = rig.create_armature("mechanic")
    owner = rig.create_armature("owner")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    r0, l0 = (HIP_X, BALL, 0.0), (-HIP_X, BALL, 0.0)
    r_back = (HIP_X + 0.04, BALL - 0.34, 0.0)

    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        b = math.sin(t * 2.1)
        # 0..1.4s lowers hood firmly, 1.5..3.0s double pat, 6.8..7.8s steps back with right foot & sweeps arm
        hood_up = pulse(t, 0.0, 1.1)
        hood_shut = pulse(t, 0.9, 1.8)
        pat = (pulse(t, 1.8, 2.3) + pulse(t, 2.4, 2.9)) * 0.9
        step_u = smoothstep((t - 6.8) / 0.85)
        step_arc = math.sin(max(0.0, min(1.0, (t - 6.8) / 0.85)) * math.pi) if 6.8 <= t <= 7.65 else 0.0
        sweep = pulse(t, 7.2, 9.8)

        fr = (r0[0] + (r_back[0] - r0[0]) * step_u, r0[1] + (r_back[1] - r0[1]) * step_u, 0.075 * step_arc)
        rig.apply_pose(
            mechanic, f,
            hips_offset=(0.02 * step_u, -0.16 * step_u + 0.04 * hood_shut, -0.05 * hood_shut - 0.015 * step_arc + 0.004 * b),
            hips_rot=(8.0 * hood_shut, 2.0 * step_arc, 8.0 * sweep),
            spine_rot=(10.0 * hood_shut, 0.0, 6.0 * sweep),
            chest_rot=(6.0 * hood_shut + 1.8 * b, 0.0, 8.0 * sweep),
            head_rot=(6.0 * hood_shut - 2.0 * b, 3.0 * sweep, -8.0 * sweep),
            arm_r=(82.0 * hood_up + 34.0 * hood_shut + 42.0 * pat + 48.0 * sweep, -8.0 - 16.0 * sweep, -14.0 * sweep),
            fore_r=(20.0 + 38.0 * hood_shut + 28.0 * pat + 18.0 * sweep, 0.0, 8.0 * sweep),
            arm_l=(78.0 * hood_up + 32.0 * hood_shut + 8.0, 6.0, 0.0),
            fore_l=(20.0 + 34.0 * hood_shut, 0.0, 0.0),
            foot_r=fr, foot_l=l0,
            heel_r=0.02 * step_arc,
        )

        # Pak Darmo raises steady hand during Cut 2 (3.4..6.8s)
        steady = pulse(t, 3.5, 6.7)
        rig.apply_pose(
            owner, f,
            hips_offset=(0.012 * math.sin(t * 0.7), 0.0, 0.004 * math.sin(t * 1.8)),
            hips_rot=(0.0, -1.5 * math.sin(t * 0.7), 2.0 * steady),
            spine_rot=(2.0 * steady, 1.0 * math.sin(t * 0.7), 2.0 * steady),
            chest_rot=(1.6 * b, 0.0, 4.0 * steady),
            head_rot=(-1.8 * b + 5.0 * steady, 2.0 * steady, 6.0 * steady),
            arm_r=(44.0 * steady + 6.0, -6.0, -6.0 * steady),
            fore_r=(48.0 * steady + 16.0, 0.0, 10.0 * steady),
            arm_l=(6.0, 4.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

        # Player nods ready & glances toward street
        look_owner = pulse(t, 3.4, 6.8)
        nod = pulse(t, 7.6, 9.4)
        rig.apply_pose(
            player, f,
            hips_offset=(0.012 * math.sin(t * 0.65), 0.0, 0.004 * b),
            hips_rot=(0.0, 0.0, 4.0 * look_owner),
            spine_rot=(1.0, 0.0, 3.0 * look_owner),
            chest_rot=(1.5 * b, 0.0, 5.0 * look_owner),
            head_rot=(8.0 * nod - 1.5 * b, 0.0, 14.0 * look_owner - 10.0 * nod),
            arm_r=(8.0, -3.0, 0.0), fore_r=(16.0, 0.0, 0.0),
            arm_l=(6.0, 3.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

    rig.smooth_action_curves(mechanic, "mechanic")
    rig.smooth_action_curves(owner, "owner")
    rig.smooth_action_curves(player, "player")

    rig.keyframe_camera_cuts(shot, aim, [
        (0, 102,   (2.6, 1.44, 3.4),   (2.2, 1.46, 3.1),   (0.7, 1.36, 1.8),   (0.7, 1.42, 1.8)),
        (103, 204, (-0.1, 1.54, 4.5),  (-0.3, 1.52, 4.2),  (-2.8, 1.44, 2.0),  (-2.8, 1.46, 2.0)),
        (205, 300, (1.8, 1.55, 5.1),   (2.3, 1.62, 5.7),   (-0.2, 1.42, 2.3),  (0.1, 1.44, 2.4)),
    ])

    return verify_and_export(
        "scene-3-testdrive", "scene-3-testdrive.glb", end_frame,
        [
            ("mechanic", mechanic, {"R": [(0, 201), (231, end_frame)], "L": [(0, end_frame)]}),
            ("owner", owner, {"R": [(0, end_frame)], "L": [(0, end_frame)]}),
            ("player", player, {"R": [(0, end_frame)], "L": [(0, end_frame)]}),
        ],
    )


def build_scene_4() -> dict:
    """
    Scene 4: Interactive 3-angle workshop direction picker (12.0s = 360 frames).
    Three mechanics stand in three distinct yard spots:
      - 0..4s (center t=2.0s): Raka (Track / Red Neon) at (-3.0, 2.0)
      - 4..8s (center t=6.0s): Pak Darmo (Restoration / Warm Amber) at (0.4, 1.9)
      - 8..12s (center t=10.0s): Mbak Sari (Community Street / Teal-Cyan) at (3.4, 2.0)
    Actors loop smoothly; camera glides smoothly between angles as player highlights each option.
    """
    rig.clear_scene()
    end_frame = 360
    mechanic = rig.create_armature("mechanic")
    owner = rig.create_armature("owner")
    partner = rig.create_armature("partner")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    r0, l0 = (HIP_X, BALL, 0.0), (-HIP_X, BALL, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        cyc = (t / 12.0) * 2.0 * math.pi  # seamless loop at t=0 and t=12!
        b1 = math.sin(cyc * 3.0)
        b2 = math.sin(cyc * 3.0 + 2.1)
        b3 = math.sin(cyc * 3.0 + 4.2)

        # Raka (Track): energetic fist/pitch gesture
        p1 = 0.5 + 0.5 * math.sin(cyc * 2.0)
        rig.apply_pose(
            mechanic, f,
            hips_offset=(0.018 * math.sin(cyc), 0.0, 0.004 * b1),
            hips_rot=(0.0, -2.0 * math.sin(cyc), 4.0 * math.sin(cyc)),
            spine_rot=(2.0 * p1, 1.5 * math.sin(cyc), -3.0 * math.sin(cyc)),
            chest_rot=(1.8 * b1 + 3.0 * p1, 0.0, 4.0 * p1),
            head_rot=(-2.0 * b1, 3.0 * math.sin(cyc), 5.0 * math.sin(cyc)),
            arm_r=(24.0 + 28.0 * p1, -6.0 - 8.0 * p1, -6.0 * p1),
            fore_r=(34.0 + 30.0 * p1, 0.0, 10.0 * p1),
            arm_l=(12.0 + 12.0 * p1, 5.0, 4.0), fore_l=(24.0 + 12.0 * p1, 0.0, -6.0),
            foot_r=r0, foot_l=l0,
        )

        # Pak Darmo (Restore): calm open-hand craftsman stance
        p2 = 0.5 + 0.5 * math.sin(cyc * 2.0 + 2.0)
        rig.apply_pose(
            owner, f,
            hips_offset=(0.014 * math.sin(cyc + 1.0), 0.0, 0.004 * b2),
            hips_rot=(0.0, -1.5 * math.sin(cyc + 1.0), 2.0 * math.sin(cyc + 1.0)),
            spine_rot=(1.5 * p2, 1.0 * math.sin(cyc + 1.0), -1.5 * math.sin(cyc + 1.0)),
            chest_rot=(1.6 * b2, 0.0, 3.0 * p2),
            head_rot=(-1.5 * b2 + 4.0 * p2, 2.0 * p2, -4.0 * math.sin(cyc)),
            arm_r=(18.0 + 20.0 * p2, -8.0 * p2, -6.0 * p2),
            fore_r=(28.0 + 24.0 * p2, 0.0, 8.0 * p2),
            arm_l=(16.0 + 16.0 * p2, 8.0 * p2, 6.0 * p2),
            fore_l=(26.0 + 20.0 * p2, 0.0, -8.0 * p2),
            foot_r=r0, foot_l=l0,
        )

        # Mbak Sari (Community Street): friendly inviting wave & open posture
        p3 = 0.5 + 0.5 * math.sin(cyc * 2.0 + 4.0)
        rig.apply_pose(
            partner, f,
            hips_offset=(0.016 * math.sin(cyc + 2.0), 0.0, 0.004 * b3),
            hips_rot=(0.0, -1.8 * math.sin(cyc + 2.0), -3.0 * math.sin(cyc)),
            spine_rot=(1.5, 1.2 * math.sin(cyc + 2.0), 2.0 * math.sin(cyc)),
            chest_rot=(1.6 * b3, 0.0, -4.0 * p3),
            head_rot=(-1.5 * b3, 3.0 * p3, -5.0 * math.sin(cyc)),
            arm_r=(16.0 + 32.0 * p3, -8.0 - 10.0 * p3, -8.0 * p3),
            fore_r=(24.0 + 34.0 * p3, 0.0, 12.0 * p3),
            arm_l=(10.0, 5.0, 4.0), fore_l=(18.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

        # Player stands attentively looking slightly across the 3 mechanics
        rig.apply_pose(
            player, f,
            hips_offset=(0.012 * math.sin(cyc), 0.0, 0.004 * b1),
            hips_rot=(0.0, 0.0, 4.0 * math.sin(cyc)),
            spine_rot=(0.0, 0.0, 3.0 * math.sin(cyc)),
            chest_rot=(1.4 * b1, 0.0, 4.0 * math.sin(cyc)),
            head_rot=(-1.4 * b1, 0.0, 12.0 * math.sin(cyc)),
            arm_r=(6.0, -3.0, 0.0), fore_r=(14.0, 0.0, 0.0),
            arm_l=(6.0, 3.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

    rig.smooth_action_curves(mechanic, "mechanic")
    rig.smooth_action_curves(owner, "owner")
    rig.smooth_action_curves(partner, "partner")
    rig.smooth_action_curves(player, "player")

    # Smooth continuous camera path across the 3 mechanics (no abrupt wall clips when gliding!)
    rig.keyframe_camera_cuts(shot, aim, [
        (0, 120,   (-2.2, 1.48, 4.4), (-2.2, 1.48, 4.4), (-3.0, 1.44, 2.0), (-3.0, 1.44, 2.0)),
        (120, 240, (0.4, 1.50, 4.4),  (0.4, 1.50, 4.4),  (0.4, 1.45, 1.9),  (0.4, 1.45, 1.9)),
        (240, 360, (2.6, 1.48, 4.4),  (2.6, 1.48, 4.4),  (3.4, 1.44, 2.0),  (3.4, 1.44, 2.0)),
    ])
    # Re-smooth shot/aim without constant cuts so interactive camera glides smoothly between choices!
    rig.smooth_action_curves(shot, "shot", constant_frames=set())
    rig.smooth_action_curves(aim, "aim", constant_frames=set())

    planted = {"R": [(0, end_frame)], "L": [(0, end_frame)]}
    return verify_and_export(
        "scene-4-choose", "scene-4-choose.glb", end_frame,
        [("mechanic", mechanic, planted), ("owner", owner, planted), ("partner", partner, planted), ("player", player, planted)],
    )


def build_scene_6a() -> dict:
    """Scene 6a: Kayutangan Express 4.2s intro (126 frames, 2 cuts)."""
    rig.clear_scene()
    end_frame = 126
    courier = rig.create_armature("courier")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    r0, l0 = (HIP_X, BALL, 0.0), (-HIP_X, BALL, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        b = math.sin(t * 2.4)
        hand_bag = pulse(t, 0.3, 2.4)
        point_road = pulse(t, 2.2, 4.1)
        rig.apply_pose(
            courier, f,
            hips_offset=(0.014 * math.sin(t * 1.2), 0.02 * hand_bag, 0.004 * b),
            hips_rot=(2.0 * hand_bag, -1.5 * math.sin(t * 1.2), -6.0 * point_road),
            spine_rot=(2.0 * hand_bag, 1.0 * math.sin(t * 1.2), -5.0 * point_road),
            chest_rot=(1.8 * b, 0.0, -6.0 * point_road),
            head_rot=(-1.5 * b, 3.0 * hand_bag, 8.0 * point_road),
            arm_r=(44.0 * hand_bag + 52.0 * point_road + 8.0, -6.0 - 14.0 * point_road, -12.0 * point_road),
            fore_r=(42.0 * hand_bag + 16.0 * point_road + 14.0, 0.0, 8.0 * hand_bag),
            arm_l=(24.0 * hand_bag + 6.0, 4.0, 0.0), fore_l=(32.0 * hand_bag + 14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )
        nod = pulse(t, 2.4, 3.9)
        rig.apply_pose(
            player, f,
            hips_offset=(0.01 * math.sin(t), 0.0, 0.004 * b),
            hips_rot=(0.0, 0.0, 0.0), spine_rot=(1.0, 0.0, 0.0),
            chest_rot=(1.5 * b, 0.0, 0.0), head_rot=(8.0 * nod - 1.5 * b, 0.0, 0.0),
            arm_r=(18.0 * hand_bag + 6.0, -3.0, 0.0), fore_r=(24.0 * hand_bag + 14.0, 0.0, 0.0),
            arm_l=(6.0, 3.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

    rig.smooth_action_curves(courier, "courier")
    rig.smooth_action_curves(player, "player")
    rig.keyframe_camera_cuts(shot, aim, [
        (0, 66,   (1.5, 1.48, 2.6),  (1.2, 1.48, 2.4),  (0.0, 1.42, 0.1),  (0.0, 1.44, 0.1)),
        (67, 126, (-1.6, 1.52, 3.4), (-1.9, 1.54, 3.7), (0.0, 1.42, 0.7),  (0.1, 1.44, 0.8)),
    ])
    planted = {"R": [(0, end_frame)], "L": [(0, end_frame)]}
    return verify_and_export("scene-6a-delivery", "scene-6a-delivery.glb", end_frame, [("courier", courier, planted), ("player", player, planted)])


def build_scene_6b() -> dict:
    """Scene 6b: Malang Lens 4.2s intro — Mbak Sekar frames street with both hands (126 frames, 2 cuts)."""
    rig.clear_scene()
    end_frame = 126
    guide = rig.create_armature("guide")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    r0, l0 = (HIP_X, BALL, 0.0), (-HIP_X, BALL, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        b = math.sin(t * 2.2)
        frame_lens = pulse(t, 1.8, 3.9)
        greet = pulse(t, 0.2, 1.9)
        rig.apply_pose(
            guide, f,
            hips_offset=(0.014 * math.sin(t * 1.1), 0.0, 0.004 * b),
            hips_rot=(0.0, -1.5 * math.sin(t * 1.1), 4.0 * frame_lens),
            spine_rot=(2.0 * frame_lens, 1.0 * math.sin(t * 1.1), 4.0 * frame_lens),
            chest_rot=(1.6 * b - 3.0 * frame_lens, 0.0, 6.0 * frame_lens),
            head_rot=(-4.0 * frame_lens - 1.5 * b, 4.0 * frame_lens, 10.0 * frame_lens),
            arm_r=(42.0 * greet + 68.0 * frame_lens + 8.0, -8.0 - 12.0 * frame_lens, -10.0 * frame_lens),
            fore_r=(36.0 * greet + 74.0 * frame_lens + 14.0, 0.0, 22.0 * frame_lens),
            arm_l=(68.0 * frame_lens + 8.0, 8.0 + 12.0 * frame_lens, 10.0 * frame_lens),
            fore_l=(74.0 * frame_lens + 14.0, 0.0, -22.0 * frame_lens),
            foot_r=r0, foot_l=l0,
        )
        nod = pulse(t, 2.5, 4.0)
        rig.apply_pose(
            player, f,
            hips_offset=(0.01 * math.sin(t + 1.0), 0.0, 0.004 * b),
            hips_rot=(0.0, 0.0, 0.0), spine_rot=(1.0, 0.0, 0.0),
            chest_rot=(1.5 * b, 0.0, 0.0), head_rot=(7.0 * nod - 1.5 * b, 0.0, -6.0 * frame_lens),
            arm_r=(6.0, -3.0, 0.0), fore_r=(14.0, 0.0, 0.0),
            arm_l=(6.0, 3.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

    rig.smooth_action_curves(guide, "guide")
    rig.smooth_action_curves(player, "player")
    rig.keyframe_camera_cuts(shot, aim, [
        (0, 66,   (-1.5, 1.48, 2.6), (-1.2, 1.48, 2.4), (0.0, 1.42, 0.1),  (0.0, 1.44, 0.1)),
        (67, 126, (1.6, 1.52, 3.4),  (1.9, 1.54, 3.7),  (0.0, 1.44, 0.7),  (-0.1, 1.46, 0.8)),
    ])
    planted = {"R": [(0, end_frame)], "L": [(0, end_frame)]}
    return verify_and_export("scene-6b-photo", "scene-6b-photo.glb", end_frame, [("guide", guide, planted), ("player", player, planted)])


if __name__ == "__main__":
    build_scene_2()
    build_scene_3()
    build_scene_4()
    build_scene_6a()
    build_scene_6b()
