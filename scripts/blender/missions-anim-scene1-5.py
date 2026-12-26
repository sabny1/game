"""
Builds Cutscenes 1 (First Arrival at Bengkel Roda Teduh) and 5 (Bengkel Hidup Lagi)
using the exact 16-bone armature from missions-anim-rig.py.
Exports armature + shot/aim camera empty GLBs to public/missions/anim/ (<= 300 KB each),
measures toesR/toesL foot slide on every actor, and saves metrics to assets/build/missions/.

Run headless:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup -P scripts/blender/missions-anim-scene1-5.py
"""
from __future__ import annotations

import json
import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bpy
import importlib.util

ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_ANIM = os.path.join(ROOT, "public", "missions", "anim")
OUT_BUILD = os.path.join(ROOT, "assets", "build", "missions")
METRICS_PATH = os.path.join(OUT_BUILD, "anim-metrics.json")

import importlib.util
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
    u = (t - t0) / (t1 - t0)
    return math.sin(u * math.pi)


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


def build_scene_1() -> dict:
    """
    Scene 1: First arrival at Bengkel Roda Teduh (14.0s = 420 frames, 4 cuts).
    Actors:
      - owner (Pak Darmo): starts crouched/sitting low under Bay A canopy, notices player,
        shifts weight forward, rises smoothly, reaches up to tug jammed shutter, then gestures out to Malang.
      - mechanic (Raka): leans watching by Bay B, steps forward energetically in Cut 3 to encourage player.
      - player: walks 2 clean steps into the yard in Cut 1-2, settles into attentive stance, nods in Cut 4.
    Camera cuts (workshop-local GAME coords, 180-deg line preserved, clear of trees (-1.8, 7.1) & posts):
      - Cut 1 (0..108, 26mm): low street-side approach looking at shuttered workshop & lone Pak Darmo
      - Cut 2 (109..216, 42mm): side-medium from yard right watching Pak Darmo rise
      - Cut 3 (217..318, 50mm): over-shoulder behind player toward Pak Darmo & Raka
      - Cut 4 (319..420, 38mm): clean two-shot from yard front-right, Pak Darmo left, player right
    """
    rig.clear_scene()
    end_frame = 420  # 14.0s

    owner = rig.create_armature("owner")
    mechanic = rig.create_armature("mechanic")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    # ---- Pak Darmo (owner): crouched/sitting -> stands smoothly -> tugs shutter -> gestures ----
    o_r = (HIP_X + 0.03, BALL + 0.02, 0.0)
    o_l = (-HIP_X - 0.03, BALL - 0.02, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 1.9)
        # 0..3.8s seated/crouched low (-0.36m hips drop, leaning elbows on knees), 3.8..6.2s stands up
        stand = smoothstep((t - 3.8) / 2.2)
        crouch = 1.0 - stand
        lean_prep = pulse(t, 3.6, 5.1)  # forward lean before pushing off knees!
        tug = pulse(t, 6.8, 9.6)        # reaches up to tug jammed Bay A shutter
        gesture = pulse(t, 10.6, 13.4)  # sweeps hand out toward Jl. Kawi
        head_notice = smoothstep((t - 3.1) / 0.9)  # head turns FIRST before rising!

        hips_z = -0.34 * crouch - 0.04 * lean_prep + 0.005 * breath
        hips_y = -0.08 * crouch + 0.06 * lean_prep + 0.04 * tug
        hips_x = 0.02 * math.sin(t * 0.7) * stand

        rig.apply_pose(
            owner, f,
            hips_offset=(hips_x, hips_y, hips_z),
            hips_rot=(14.0 * crouch + 12.0 * lean_prep, -2.0 * math.sin(t * 0.7) * stand, -4.0 * stand),
            spine_rot=(16.0 * crouch + 8.0 * lean_prep - 4.0 * tug, 1.5 * math.sin(t * 0.7), 2.0 * stand),
            chest_rot=(10.0 * crouch + 1.8 * breath - 6.0 * tug + 3.0 * gesture, 0.0, 4.0 * head_notice),
            head_rot=(-14.0 * crouch - 2.0 * breath + 10.0 * tug, 2.0 * gesture, 14.0 * head_notice - 6.0 * gesture),
            arm_r=(28.0 * crouch + 115.0 * tug + 38.0 * gesture, -6.0 - 12.0 * gesture, -8.0 * tug),
            fore_r=(42.0 * crouch + 32.0 * tug + 34.0 * gesture + 12.0 * stand, 0.0, 8.0 * gesture),
            arm_l=(26.0 * crouch + 108.0 * tug + 10.0 * gesture, 6.0, 8.0 * tug),
            fore_l=(38.0 * crouch + 30.0 * tug + 16.0 * stand, 0.0, 0.0),
            foot_r=o_r, foot_l=o_l,
            foot_r_yaw=-0.12, foot_l_yaw=0.10,
            heel_r=0.015 * crouch, heel_l=0.015 * crouch,
        )

    # ---- Raka (mechanic): relaxed lean -> steps forward in Cut 3 -> enthusiastic gesture ----
    m_r0 = (HIP_X, BALL, 0.0)
    m_l0 = (-HIP_X, BALL, 0.0)
    m_l1 = (-HIP_X - 0.02, BALL + 0.34, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.2 + 0.9)
        step_u = smoothstep((t - 6.9) / 0.85)
        step_arc = math.sin(max(0.0, min(1.0, (t - 6.9) / 0.85)) * math.pi) if 6.9 <= t <= 7.75 else 0.0
        talk = pulse(t, 7.4, 10.5)
        nod = pulse(t, 11.4, 13.0)

        fl = (
            m_l0[0] + (m_l1[0] - m_l0[0]) * step_u,
            m_l0[1] + (m_l1[1] - m_l0[1]) * step_u,
            0.075 * step_arc,
        )
        weight_prep = pulse(t, 6.4, 7.1)
        rig.apply_pose(
            mechanic, f,
            hips_offset=(0.035 * weight_prep - 0.01 * step_u, 0.16 * step_u, -0.015 * step_arc + 0.004 * breath),
            hips_rot=(2.0 * step_arc, -2.5 * weight_prep + 1.5 * talk, -6.0 * (1.0 - step_u) + 4.0 * step_u),
            spine_rot=(2.0 * talk, 1.5 * weight_prep, 4.0 * (1.0 - step_u) - 3.0 * step_u),
            chest_rot=(1.6 * breath + 4.0 * talk, 0.0, -5.0 * talk),
            head_rot=(-1.5 * breath + 6.0 * nod, 3.0 * talk, -8.0 * (1.0 - step_u) - 4.0 * talk),
            arm_r=(8.0 + 42.0 * talk, -5.0 - 10.0 * talk, -6.0 * talk),
            fore_r=(20.0 + 46.0 * talk, 0.0, 12.0 * talk),
            arm_l=(4.0 + 26.0 * talk, 5.0 + 8.0 * talk, 6.0 * talk),
            fore_l=(16.0 + 34.0 * talk, 0.0, -10.0 * talk),
            foot_r=m_r0, foot_l=fl,
            foot_r_yaw=-0.08, foot_l_yaw=0.06,
            heel_l=0.02 * step_arc,
        )

    # ---- Player: walks 2 clean steps into yard (0..3.6s), settles attentive, nods in Cut 4 ----
    p_r0 = (HIP_X, BALL - 0.56, 0.0)
    p_l0 = (-HIP_X, BALL - 0.56, 0.0)
    p_l1 = (-HIP_X, BALL - 0.24, 0.0)
    p_r1 = (HIP_X, BALL, 0.0)
    p_l2 = (-HIP_X, BALL, 0.0)

    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.0 + 1.7)
        s1 = smoothstep((t - 0.4) / 0.85)
        a1 = math.sin(max(0.0, min(1.0, (t - 0.4) / 0.85)) * math.pi) if 0.4 <= t <= 1.25 else 0.0
        s2 = smoothstep((t - 1.35) / 0.90)
        a2 = math.sin(max(0.0, min(1.0, (t - 1.35) / 0.90)) * math.pi) if 1.35 <= t <= 2.25 else 0.0
        s3 = smoothstep((t - 2.35) / 0.80)
        a3 = math.sin(max(0.0, min(1.0, (t - 2.35) / 0.80)) * math.pi) if 2.35 <= t <= 3.15 else 0.0

        fr = (
            p_r0[0],
            p_r0[1] + (p_r1[1] - p_r0[1]) * s2,
            0.075 * a2,
        )
        if t < 2.35:
            fl = (p_l0[0], p_l0[1] + (p_l1[1] - p_l0[1]) * s1, 0.075 * a1)
        else:
            fl = (p_l1[0], p_l1[1] + (p_l2[1] - p_l1[1]) * s3, 0.07 * a3)

        walk_y = -0.56 + 0.16 * s1 + 0.28 * s2 + 0.12 * s3
        step_bob = -0.018 * (a1 + a2 + a3)
        look_raka = pulse(t, 7.2, 10.6)
        nod = pulse(t, 12.0, 13.4)
        arm_swing = 14.0 * (a1 - a2 + 0.6 * a3)

        rig.apply_pose(
            player, f,
            hips_offset=(0.025 * (a1 - a2) + 0.012 * math.sin(t * 0.6), walk_y, step_bob + 0.004 * breath),
            hips_rot=(3.0 * (a1 + a2 + a3), -2.0 * (a1 - a2), -4.0 * (a1 - a2)),
            spine_rot=(1.0, 1.5 * (a1 - a2), 3.0 * (a1 - a2)),
            chest_rot=(1.5 * breath + 2.0 * nod, 0.0, 5.0 * (a1 - a2) - 5.0 * look_raka),
            head_rot=(-1.5 * breath + 9.0 * nod, 0.0, -14.0 * look_raka + 6.0 * (1.0 - look_raka)),
            arm_r=(arm_swing, -3.0, 0.0), fore_r=(14.0 + 8.0 * max(0.0, arm_swing / 14.0), 0.0, 0.0),
            arm_l=(-arm_swing, 3.0, 0.0), fore_l=(14.0 + 8.0 * max(0.0, -arm_swing / 14.0), 0.0, 0.0),
            foot_r=fr, foot_l=fl,
            heel_r=0.02 * a2, heel_l=0.02 * (a1 + a3),
        )

    rig.smooth_action_curves(owner, "owner")
    rig.smooth_action_curves(mechanic, "mechanic")
    rig.smooth_action_curves(player, "player")

    # Camera cuts (workshop-local GAME coords: +z toward street, -z into garage; clear of tree (-1.8, 7.1) & posts)
    rig.keyframe_camera_cuts(shot, aim, [
        # Cut 1 (0..108): Low wide approach from street edge toward dim shuttered workshop
        (0, 108,   (1.9, 1.15, 6.2),   (0.8, 1.25, 4.9),   (-2.2, 1.15, 1.4),  (-2.5, 1.25, 1.8)),
        # Cut 2 (109..216): Side-medium from yard right watching Pak Darmo notice & rise
        (109, 216, (1.6, 1.42, 3.3),   (1.1, 1.48, 3.0),   (-2.8, 1.38, 1.9),  (-2.8, 1.52, 1.9)),
        # Cut 3 (217..318): Over-shoulder behind player toward Pak Darmo & Raka
        (217, 318, (-0.1, 1.55, 4.6),  (0.1, 1.54, 4.35),  (-1.3, 1.45, 1.8),  (-0.5, 1.48, 1.7)),
        # Cut 4 (319..420): Two-shot from front-right (Pak Darmo left, player right — 180° preserved)
        (319, 420, (1.3, 1.48, 4.5),   (1.5, 1.50, 4.8),   (-1.9, 1.42, 2.5),  (-1.8, 1.44, 2.6)),
    ])

    m_owner = rig.measure_foot_slide(owner, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, end_frame)]})
    m_mech = rig.measure_foot_slide(mechanic, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, 204), (237, end_frame)]})
    m_player = rig.measure_foot_slide(player, 0, end_frame, {"R": [(0, 39), (72, end_frame)], "L": [(0, 12), (42, 69), (99, end_frame)]})

    out_glb = os.path.join(OUT_ANIM, "scene-1-arrival.glb")
    out_blend = os.path.join(OUT_BUILD, "scene-1-arrival.blend")
    size_b = rig.export_scene_glb(out_glb, end_frame, blend_out=out_blend)

    info = {
        "duration_s": round(end_frame / FPS, 2),
        "size_kb": round(size_b / 1024.0, 1),
        "actors": {"owner": m_owner, "mechanic": m_mech, "player": m_player},
    }
    print("SCENE_1_OK", json.dumps(info))
    for role, m in info["actors"].items():
        assert m["max_slide_cm"] <= 3.0, f"Scene 1 {role} slide > 3cm: {m}"
        assert m["min_toe_z_cm"] >= -0.5, f"Scene 1 {role} floor penetration: {m}"
    save_metrics("scene-1-arrival", info)
    return info


def build_scene_5() -> dict:
    """
    Scene 5: Bengkel Roda Teduh Comes Back to Life (15.0s = 450 frames, 4 cuts).
    Lights & rolling shutters are driven LIVE in-game via Workshop.tsx (setWorkshop),
    matching the player's current day/night clock and weather!
    Actors (4 max):
      - owner (Pak Darmo): flips breaker wall motion, steps out smiling, gestures proudly at the open bays.
      - mechanic (Raka): steps into lit Bay A, raises wrench / inspects lift enthusiastically.
      - neighbor (Bu Ratna): claps & waves warmly from the right yard edge.
      - player: watches the shutters climb, turns admiringly across the yard, gives a pleased nod.
    """
    rig.clear_scene()
    end_frame = 450  # 15.0s

    owner = rig.create_armature("owner")
    mechanic = rig.create_armature("mechanic")
    neighbor = rig.create_armature("neighbor")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    # ---- Pak Darmo (owner): reaches to breaker switch (0.8..2.2s), turns proudly toward yard & gestures ----
    o_r = (HIP_X, BALL, 0.0)
    o_l = (-HIP_X, BALL, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 1.9)
        switch_reach = pulse(t, 0.8, 2.4)
        pride = pulse(t, 11.2, 14.5)
        smile_wave = pulse(t, 7.8, 10.6)
        rig.apply_pose(
            owner, f,
            hips_offset=(0.015 * math.sin(t * 0.65), 0.02 * pride, 0.004 * breath),
            hips_rot=(2.0 * switch_reach, -2.0 * math.sin(t * 0.65), -4.0 * switch_reach + 3.0 * smile_wave),
            spine_rot=(2.0 * switch_reach, 1.5 * math.sin(t * 0.65), 3.0 * smile_wave),
            chest_rot=(1.8 * breath - 4.0 * pride, 0.0, 5.0 * smile_wave - 4.0 * switch_reach),
            head_rot=(-2.0 * breath + 4.0 * smile_wave, 3.0 * pride, 10.0 * smile_wave - 8.0 * switch_reach),
            arm_r=(68.0 * switch_reach + 44.0 * pride + 28.0 * smile_wave, -6.0 - 14.0 * pride, -10.0 * pride),
            fore_r=(24.0 * switch_reach + 26.0 * pride + 46.0 * smile_wave + 14.0, 0.0, 12.0 * smile_wave),
            arm_l=(10.0 + 26.0 * pride, 6.0 + 10.0 * pride, 8.0 * pride),
            fore_l=(16.0 + 20.0 * pride, 0.0, -8.0 * pride),
            foot_r=o_r, foot_l=o_l,
            foot_r_yaw=-0.10, foot_l_yaw=0.10,
        )

    # ---- Raka (mechanic): lively bay work & wrench turn as doors climb ----
    m_r = (HIP_X + 0.02, BALL, 0.0)
    m_l = (-HIP_X - 0.02, BALL + 0.08, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.3 + 0.5)
        cheer = pulse(t, 3.8, 7.2)
        work = math.sin(t * 3.8) * smoothstep((t - 6.8) / 1.2)
        rig.apply_pose(
            mechanic, f,
            hips_offset=(0.02 * math.sin(t * 1.1), 0.03 * cheer, -0.015 * abs(work) + 0.004 * breath),
            hips_rot=(4.0 * smoothstep((t - 7.0) / 1.0), -2.5 * math.sin(t * 1.1), 4.0 * work),
            spine_rot=(5.0 * smoothstep((t - 7.0) / 1.0), 2.0 * math.sin(t * 1.1), -3.0 * work),
            chest_rot=(2.0 * breath - 4.0 * cheer, 0.0, 4.0 * cheer),
            head_rot=(-4.0 * cheer + 5.0 * smoothstep((t - 7.0) / 1.0), 3.0 * cheer, 12.0 * cheer),
            arm_r=(88.0 * cheer + (46.0 + 18.0 * work) * smoothstep((t - 6.8) / 1.0), -8.0, -10.0 * cheer),
            fore_r=(26.0 + 38.0 * cheer + 30.0 * smoothstep((t - 6.8) / 1.0), 0.0, 14.0 * work),
            arm_l=(18.0 * cheer + 34.0 * smoothstep((t - 6.8) / 1.0), 6.0, 6.0),
            fore_l=(20.0 + 36.0 * smoothstep((t - 6.8) / 1.0), 0.0, -10.0),
            foot_r=m_r, foot_l=m_l,
            foot_r_yaw=-0.12, foot_l_yaw=0.08,
        )

    # ---- Bu Ratna (neighbor): warm applause & friendly wave from right yard ----
    n_r = (HIP_X, BALL, 0.0)
    n_l = (-HIP_X, BALL, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.1 + 1.1)
        clap_env = pulse(t, 7.6, 11.4)
        clap_osc = math.sin(t * 12.0) * clap_env
        wave = pulse(t, 11.2, 14.4)
        rig.apply_pose(
            neighbor, f,
            hips_offset=(0.015 * math.sin(t * 0.9), 0.0, 0.004 * breath),
            hips_rot=(0.0, -1.5 * math.sin(t * 0.9), 3.0 * clap_env),
            spine_rot=(2.0 * clap_env, 1.0 * math.sin(t * 0.9), -2.0 * clap_env),
            chest_rot=(1.6 * breath, 0.0, 4.0 * wave),
            head_rot=(-2.0 * breath + 4.0 * clap_env, 4.0 * wave, 8.0 * clap_env),
            arm_r=(34.0 * clap_env + 76.0 * wave, -8.0 * wave - 14.0 * clap_env, -12.0 * clap_env - 10.0 * math.sin(t * 7.0) * wave),
            fore_r=(62.0 * clap_env + 48.0 * wave + 14.0, 0.0, (24.0 + 14.0 * clap_osc) * clap_env),
            arm_l=(34.0 * clap_env + 8.0, 14.0 * clap_env + 4.0, 12.0 * clap_env),
            fore_l=(62.0 * clap_env + 14.0, 0.0, (-24.0 - 14.0 * clap_osc) * clap_env),
            foot_r=n_r, foot_l=n_l,
        )

    # ---- Player: gazes up as shutters rise, looks across to Raka & Bu Ratna, satisfied nod ----
    p_r = (HIP_X, BALL, 0.0)
    p_l = (-HIP_X, BALL, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 1.85 + 2.0)
        look_up = pulse(t, 1.8, 5.2)
        look_right = pulse(t, 7.6, 11.0)
        nod = pulse(t, 12.2, 14.0)
        rig.apply_pose(
            player, f,
            hips_offset=(0.018 * math.sin(t * 0.55), 0.0, 0.004 * breath),
            hips_rot=(0.0, -1.5 * math.sin(t * 0.55), -4.0 * look_right),
            spine_rot=(1.0, 1.0 * math.sin(t * 0.55), 2.0 * look_right),
            chest_rot=(1.5 * breath - 4.0 * look_up, 0.0, -6.0 * look_right),
            head_rot=(-12.0 * look_up + 8.0 * nod - 1.5 * breath, 0.0, -16.0 * look_right + 10.0 * look_up),
            arm_r=(8.0 + 18.0 * nod, -4.0, 0.0), fore_r=(16.0 + 18.0 * nod, 0.0, 0.0),
            arm_l=(4.0, 4.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=p_r, foot_l=p_l,
        )

    rig.smooth_action_curves(owner, "owner")
    rig.smooth_action_curves(mechanic, "mechanic")
    rig.smooth_action_curves(neighbor, "neighbor")
    rig.smooth_action_curves(player, "player")

    rig.keyframe_camera_cuts(shot, aim, [
        # Cut 1 (0..114): Wide establishing shot from front yard edge as lights ignite & shutters roll up
        (0, 114,   (0.5, 1.35, 6.2),   (0.1, 1.48, 5.4),   (-0.6, 2.05, 0.0),  (-0.6, 2.35, 0.0)),
        # Cut 2 (115..228): Medium left yard looking through rising Bay A shutter to Raka working
        (115, 228, (-3.6, 1.48, 3.6),  (-3.1, 1.52, 2.8),  (-3.1, 1.45, -1.8), (-3.1, 1.48, -2.0)),
        # Cut 3 (229..336): Over-shoulder past player toward Pak Darmo & Bu Ratna celebrating
        (229, 336, (-0.1, 1.55, 4.6),  (0.4, 1.56, 4.35),  (2.4, 1.48, 0.8),   (3.4, 1.48, 1.6)),
        # Cut 4 (337..450): Hero slow pull-back framing full open garage, neon theme & project car
        (337, 450, (2.2, 1.65, 5.4),   (3.1, 1.85, 6.6),   (-0.4, 1.65, 0.5),  (-0.2, 1.85, 0.2)),
    ])

    m_owner = rig.measure_foot_slide(owner, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, end_frame)]})
    m_mech = rig.measure_foot_slide(mechanic, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, end_frame)]})
    m_neigh = rig.measure_foot_slide(neighbor, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, end_frame)]})
    m_player = rig.measure_foot_slide(player, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, end_frame)]})

    out_glb = os.path.join(OUT_ANIM, "scene-5-reopen.glb")
    out_blend = os.path.join(OUT_BUILD, "scene-5-reopen.blend")
    size_b = rig.export_scene_glb(out_glb, end_frame, blend_out=out_blend)

    info = {
        "duration_s": round(end_frame / FPS, 2),
        "size_kb": round(size_b / 1024.0, 1),
        "actors": {"owner": m_owner, "mechanic": m_mech, "neighbor": m_neigh, "player": m_player},
    }
    print("SCENE_5_OK", json.dumps(info))
    for role, m in info["actors"].items():
        assert m["max_slide_cm"] <= 3.0, f"Scene 5 {role} slide > 3cm: {m}"
        assert m["min_toe_z_cm"] >= -0.5, f"Scene 5 {role} floor penetration: {m}"
    save_metrics("scene-5-reopen", info)
    return info


if __name__ == "__main__":
    build_scene_1()
    build_scene_5()
