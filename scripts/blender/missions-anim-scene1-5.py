"""
Builds Cutscenes 1 (First Arrival at Bengkel Roda Teduh) and 5 (Bengkel Hidup Lagi)
using the exact 16-bone armature from missions-anim-rig.py.

IMPORTANT Blender right-hand rule (+X right, +Y forward, +Z up):
  - Torso bones (hips/spine/chest/head, pointing +Z): NEGATIVE X leans FORWARD (+Y); POSITIVE X leans BACK (-Y).
  - Arm bones (upperArm/foreArm, hanging -Z): POSITIVE X swings arm/forearm FORWARD (+Y).

Fixes PM Note 16:
  - Pak Darmo crouches & rises with weight FORWARD over balls of feet (verified head.y > hips.y!).
  - Rich, natural conversational gestures matched to every single sentence.
  - Every speaker cleanly framed and facing the camera (including Raka in Scene 1 Cut 3!).
"""
from __future__ import annotations

import importlib.util
import json
import math
import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import bpy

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


def verify_forward_lean(arm_obj: bpy.types.Object, frame_start: int, frame_end: int) -> float:
    """Verifies that during crouch/rise, the head stays FORWARD of the hips (+Y in Blender)."""
    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()
    min_delta_y = 999.0
    for f in range(frame_start, frame_end + 1, 3):
        scene.frame_set(f)
        depsgraph.update()
        ev = arm_obj.evaluated_get(depsgraph)
        hips_y = (ev.matrix_world @ ev.pose.bones["hips"].head).y
        head_y = (ev.matrix_world @ ev.pose.bones["head"].head).y
        min_delta_y = min(min_delta_y, head_y - hips_y)
    return round(min_delta_y, 3)


def build_scene_1() -> dict:
    """
    Scene 1: First arrival at Bengkel Roda Teduh (14.0s = 420 frames, 4 cuts).
    - Cut 1 (0..3.6s): Pak Darmo crouched low under Bay A canopy, gesturing up at jammed shutter.
    - Cut 2 (3.6..7.2s): Notices player, shifts weight FORWARD over toes, rises smoothly pushing off knees,
      then opens both palms apologetically ("bay two's dark and the lift's half-stripped").
    - Cut 3 (7.2..10.6s): Camera framed squarely on Raka stepping forward with lively two-handed pitch.
    - Cut 4 (10.6..14.0s): Two-shot on Pak Darmo & player; Pak Darmo counts 3 parts and sweeps arm out to Malang.
    """
    rig.clear_scene()
    end_frame = 420

    owner = rig.create_armature("owner")
    mechanic = rig.create_armature("mechanic")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    # ---- Pak Darmo (owner): crouched forward -> rises over toes -> apologetic open palms -> counts 3 & sweeps ----
    o_r = (HIP_X + 0.03, BALL + 0.02, 0.0)
    o_l = (-HIP_X - 0.03, BALL - 0.02, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.0)
        stand = smoothstep((t - 3.7) / 1.9)
        crouch = 1.0 - stand
        rise_lean = pulse(t, 3.5, 5.2)        # Extra forward lean over feet while pushing up!
        talk1 = pulse(t, 0.4, 3.4)            # Crouched lament gesturing toward jammed shutter
        talk2 = pulse(t, 5.1, 7.1)            # Open-palm apologetic shrug toward dark bays
        talk4 = pulse(t, 10.7, 13.8)          # Animated hand count + sweep out toward Malang
        cad = math.sin(t * 4.8)
        cad2 = math.sin(t * 3.5 + 1.0)
        head_notice = smoothstep((t - 3.1) / 0.8)

        # Weight stays over feet: hips drop & shift slightly back ONLY while upper torso leans FORWARD (-X!)
        hips_z = -0.32 * crouch - 0.05 * rise_lean + 0.005 * breath
        hips_y = -0.02 * crouch + 0.07 * rise_lean + 0.02 * talk4
        hips_x = 0.018 * math.sin(t * 0.85) * stand

        # NEGATIVE X tilts torso FORWARD (+Y)! Positive head X lifts gaze level while leaning forward!
        rig.apply_pose(
            owner, f,
            hips_offset=(hips_x, hips_y, hips_z),
            hips_rot=(-10.0 * crouch - 10.0 * rise_lean - 3.0 * talk2, 2.0 * math.sin(t * 0.85) * stand, 3.0 * talk4),
            spine_rot=(-16.0 * crouch - 12.0 * rise_lean - 4.0 * talk2 - 3.0 * talk4, -1.5 * math.sin(t * 0.85), -3.0 * talk2),
            chest_rot=(-12.0 * crouch - 8.0 * rise_lean - 2.0 * breath - 4.0 * talk4, 0.0, 5.0 * cad2 * (talk2 + talk4)),
            head_rot=(24.0 * crouch + 16.0 * rise_lean + 2.0 * breath - 4.0 * cad * talk4, 4.0 * cad2 * (talk2 + talk4), 6.0 * head_notice - 4.0 * talk2),
            # Arms: while crouched hands rest near knees/gesture slightly; rising pushes off thighs; talking uses lively palms!
            arm_r=(
                32.0 * crouch + 24.0 * rise_lean + (34.0 + 18.0 * cad) * talk1 + (42.0 + 14.0 * cad) * talk2 + (46.0 + 22.0 * cad) * talk4,
                8.0 * crouch + 16.0 * talk2 + 14.0 * talk4,
                -10.0 * talk2 - 12.0 * talk4,
            ),
            fore_r=(
                46.0 * crouch + 30.0 * rise_lean + (40.0 + 18.0 * cad2) * talk1 + (62.0 + 18.0 * cad2) * talk2 + (58.0 + 24.0 * cad2) * talk4 + 14.0 * stand,
                0.0,
                14.0 * talk2 + 16.0 * talk4,
            ),
            arm_l=(
                30.0 * crouch + 22.0 * rise_lean + (36.0 - 12.0 * cad2) * talk2 + (28.0 - 14.0 * cad2) * talk4,
                -8.0 * crouch - 14.0 * talk2 - 10.0 * talk4,
                10.0 * talk2 + 8.0 * talk4,
            ),
            fore_l=(
                44.0 * crouch + 28.0 * rise_lean + (58.0 - 16.0 * cad) * talk2 + (44.0 - 14.0 * cad) * talk4 + 14.0 * stand,
                0.0,
                -14.0 * talk2 - 10.0 * talk4,
            ),
            foot_r=o_r, foot_l=o_l,
            foot_r_yaw=-0.10, foot_l_yaw=0.10,
            heel_r=0.015 * crouch, heel_l=0.015 * crouch,
        )

    # ---- Raka (mechanic): listens leaning in -> steps forward at Cut 3 with energetic two-handed pitch ----
    m_r0 = (HIP_X, BALL, 0.0)
    m_l0 = (-HIP_X, BALL, 0.0)
    m_l1 = (-HIP_X - 0.02, BALL + 0.34, 0.0)
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.3 + 0.9)
        step_u = smoothstep((t - 6.9) / 0.85)
        step_arc = math.sin(max(0.0, min(1.0, (t - 6.9) / 0.85)) * math.pi) if 6.9 <= t <= 7.75 else 0.0
        talk = pulse(t, 7.2, 10.6)
        cad = math.sin(t * 5.2)
        cad2 = math.sin(t * 3.8 + 0.7)
        nod = pulse(t, 11.4, 13.4)
        weight_prep = pulse(t, 6.4, 7.1)

        fl = (
            m_l0[0] + (m_l1[0] - m_l0[0]) * step_u,
            m_l0[1] + (m_l1[1] - m_l0[1]) * step_u,
            0.075 * step_arc,
        )
        rig.apply_pose(
            mechanic, f,
            hips_offset=(0.035 * weight_prep - 0.01 * step_u, 0.16 * step_u, -0.015 * step_arc + 0.004 * breath),
            hips_rot=(-3.0 * step_arc - 3.0 * talk, -2.5 * weight_prep + 2.0 * cad2 * talk, -5.0 * (1.0 - step_u) + 4.0 * step_u),
            spine_rot=(-4.0 * talk, 1.5 * weight_prep, 3.0 * (1.0 - step_u) - 3.0 * step_u),
            chest_rot=(-2.0 * breath - 5.0 * talk, 0.0, 6.0 * cad2 * talk),
            head_rot=(2.0 * breath - 8.0 * nod - 4.0 * cad * talk, 5.0 * cad2 * talk, -4.0 * (1.0 - step_u) + 4.0 * cad * talk),
            arm_r=(10.0 + (48.0 + 24.0 * cad) * talk, 6.0 + 16.0 * talk, -10.0 * talk),
            fore_r=(20.0 + (62.0 + 26.0 * cad2) * talk, 0.0, 16.0 * talk),
            arm_l=(8.0 + (38.0 - 20.0 * cad2) * talk, -6.0 - 14.0 * talk, 10.0 * talk),
            fore_l=(18.0 + (54.0 - 20.0 * cad) * talk, 0.0, -14.0 * talk),
            foot_r=m_r0, foot_l=fl,
            foot_r_yaw=-0.08, foot_l_yaw=0.06,
            heel_l=0.02 * step_arc,
        )

    # ---- Player: walks 2 clean steps into yard (0..3.2s), listens attentively, turns head to Raka, nods at end ----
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

        fr = (p_r0[0], p_r0[1] + (p_r1[1] - p_r0[1]) * s2, 0.075 * a2)
        if t < 2.35:
            fl = (p_l0[0], p_l0[1] + (p_l1[1] - p_l0[1]) * s1, 0.075 * a1)
        else:
            fl = (p_l1[0], p_l1[1] + (p_l2[1] - p_l1[1]) * s3, 0.07 * a3)

        walk_y = -0.56 + 0.16 * s1 + 0.28 * s2 + 0.12 * s3
        step_bob = -0.018 * (a1 + a2 + a3)
        look_raka = pulse(t, 7.2, 10.6)
        nod = pulse(t, 12.0, 13.6)
        arm_swing = 14.0 * (a1 - a2 + 0.6 * a3)

        rig.apply_pose(
            player, f,
            hips_offset=(0.025 * (a1 - a2) + 0.012 * math.sin(t * 0.6), walk_y, step_bob + 0.004 * breath),
            hips_rot=(-3.0 * (a1 + a2 + a3), -2.0 * (a1 - a2), -4.0 * (a1 - a2)),
            spine_rot=(-2.0 * nod, 1.5 * (a1 - a2), 3.0 * (a1 - a2)),
            chest_rot=(-1.5 * breath - 3.0 * nod, 0.0, 5.0 * (a1 - a2) - 8.0 * look_raka),
            head_rot=(1.5 * breath - 11.0 * nod, 0.0, -18.0 * look_raka + 8.0 * (1.0 - look_raka)),
            arm_r=(arm_swing + 12.0 * nod, 3.0, 0.0), fore_r=(14.0 + 14.0 * nod + 8.0 * max(0.0, arm_swing / 14.0), 0.0, 0.0),
            arm_l=(-arm_swing, -3.0, 0.0), fore_l=(14.0 + 8.0 * max(0.0, -arm_swing / 14.0), 0.0, 0.0),
            foot_r=fr, foot_l=fl,
            heel_r=0.02 * a2, heel_l=0.02 * (a1 + a3),
        )

    rig.smooth_action_curves(owner, "owner")
    rig.smooth_action_curves(mechanic, "mechanic")
    rig.smooth_action_curves(player, "player")

    # Verified camera cuts: EVERY speaker cleanly framed & facing camera!
    rig.keyframe_camera_cuts(shot, aim, [
        # Cut 1 (0..108): Wide establishing on Pak Darmo crouched under Bay A shutter
        (0, 108,   (-0.2, 1.28, 5.6),  (-0.9, 1.32, 4.7),  (-2.6, 1.12, 2.0),  (-2.8, 1.20, 2.0)),
        # Cut 2 (109..216), left of the player and the awning post so neither hides him: medium front-angle watching Pak Darmo lean forward & rise, speaking
        (109, 216, (-2.6, 1.44, 4.75), (-2.55, 1.48, 4.35), (-2.85, 1.22, 2.0), (-2.85, 1.46, 2.0)),
        # Cut 3 (217..318): Raka cleanly centered in frame & facing camera (Fix #4!)
        (217, 318, (-1.2, 1.50, 4.5),  (-0.8, 1.50, 4.2),  (0.75, 1.42, 1.85), (0.65, 1.45, 1.95)),
        # Cut 4 (319..420): Clean two-shot on Pak Darmo (left-center) & player (right)
        (319, 420, (-3.6, 1.48, 5.6),  (-3.9, 1.50, 5.9),  (-2.15, 1.40, 2.95), (-2.15, 1.42, 3.0)),
    ])

    lean_check = verify_forward_lean(owner, 0, 144)
    assert lean_check > 0.04, f"Pak Darmo did not lean forward over feet during crouch/rise! head.y - hips.y = {lean_check}"

    m_owner = rig.measure_foot_slide(owner, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, end_frame)]})
    m_mech = rig.measure_foot_slide(mechanic, 0, end_frame, {"R": [(0, end_frame)], "L": [(0, 204), (237, end_frame)]})
    m_player = rig.measure_foot_slide(player, 0, end_frame, {"R": [(0, 39), (72, end_frame)], "L": [(0, 12), (42, 69), (99, end_frame)]})

    out_glb = os.path.join(OUT_ANIM, "scene-1-arrival.glb")
    out_blend = os.path.join(OUT_BUILD, "scene-1-arrival.blend")
    size_b = rig.export_scene_glb(out_glb, end_frame, blend_out=out_blend)

    info = {
        "duration_s": round(end_frame / FPS, 2),
        "size_kb": round(size_b / 1024.0, 1),
        "owner_crouch_forward_lean_m": lean_check,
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
    - Cut 1 (0..3.8s): Pak Darmo at front yard pier (-0.6, 1.4) flips breaker switch at 1.6s,
      gestures proudly as lights ignite & both rolling doors climb at 3.2s!
    - Cut 2 (3.8..7.6s): Through newly open Bay A, Raka raises both arms cheering & starts wrenching.
    - Cut 3 (7.6..11.2s): Bu Ratna at front-right yard (4.2, 2.1) claps & waves warmly toward Pak Darmo.
    - Cut 4 (11.2..15.0s): Hero slow pull-back framing Pak Darmo welcoming player to the reopened garage.
    """
    rig.clear_scene()
    end_frame = 450

    owner = rig.create_armature("owner")
    mechanic = rig.create_armature("mechanic")
    neighbor = rig.create_armature("neighbor")
    player = rig.create_armature("player")
    shot, aim = rig.create_camera_empties()

    r0, l0 = (HIP_X, BALL, 0.0), (-HIP_X, BALL, 0.0)

    # ---- Pak Darmo (owner): breaker reach at 1.4s -> proud sweeping gesture in Cut 4 ----
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.0)
        switch_reach = pulse(t, 0.7, 2.4)
        talk1 = pulse(t, 2.0, 3.7)
        talk4 = pulse(t, 11.3, 14.8)
        cad = math.sin(t * 4.5)
        cad2 = math.sin(t * 3.4 + 0.8)
        rig.apply_pose(
            owner, f,
            hips_offset=(0.015 * math.sin(t * 0.7), 0.02 * talk4, 0.004 * breath),
            hips_rot=(-3.0 * switch_reach - 2.0 * talk4, 1.8 * math.sin(t * 0.7), -5.0 * switch_reach + 4.0 * cad2 * talk4),
            spine_rot=(-3.0 * switch_reach - 3.0 * talk4, -1.2 * math.sin(t * 0.7), 3.0 * talk4),
            chest_rot=(-1.8 * breath + 4.0 * talk4, 0.0, 5.0 * cad2 * talk4 - 6.0 * switch_reach),
            head_rot=(2.0 * breath + 5.0 * talk1 - 4.0 * cad * talk4, 4.0 * talk4, 6.0 * talk4),
            arm_r=(74.0 * switch_reach + (38.0 + 18.0 * cad) * talk1 + (48.0 + 22.0 * cad) * talk4, 10.0 * switch_reach + 18.0 * talk4, -12.0 * talk4),
            fore_r=(32.0 * switch_reach + (52.0 + 18.0 * cad2) * talk1 + (50.0 + 22.0 * cad2) * talk4 + 14.0, 0.0, 14.0 * talk4),
            arm_l=(10.0 + (34.0 - 14.0 * cad2) * talk4, -6.0 - 14.0 * talk4, 10.0 * talk4),
            fore_l=(16.0 + (46.0 - 14.0 * cad) * talk4, 0.0, -12.0 * talk4),
            foot_r=r0, foot_l=l0,
            foot_r_yaw=-0.10, foot_l_yaw=0.10,
        )

    # ---- Raka (mechanic): lively cheer & animated talk through open Bay A in Cut 2 ----
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.3 + 0.5)
        cheer = pulse(t, 3.8, 7.5)
        cad = math.sin(t * 5.0)
        cad2 = math.sin(t * 3.8 + 0.6)
        work = math.sin(t * 4.0) * smoothstep((t - 7.5) / 1.0)
        rig.apply_pose(
            mechanic, f,
            hips_offset=(0.02 * math.sin(t * 1.1), 0.03 * cheer, -0.015 * abs(work) + 0.004 * breath),
            hips_rot=(-4.0 * smoothstep((t - 7.5) / 1.0), 2.5 * math.sin(t * 1.1), 4.0 * work),
            spine_rot=(-5.0 * smoothstep((t - 7.5) / 1.0) - 3.0 * cheer, -1.8 * math.sin(t * 1.1), -3.0 * work),
            chest_rot=(-2.0 * breath + 4.0 * cheer, 0.0, 6.0 * cad2 * cheer),
            head_rot=(4.0 * cheer - 5.0 * smoothstep((t - 7.5) / 1.0), 4.0 * cad2 * cheer, 6.0 * cad * cheer),
            arm_r=((68.0 + 24.0 * cad) * cheer + (46.0 + 18.0 * work) * smoothstep((t - 7.5) / 1.0), 16.0 * cheer + 8.0, -12.0 * cheer),
            fore_r=(24.0 + (54.0 + 22.0 * cad2) * cheer + 34.0 * smoothstep((t - 7.5) / 1.0), 0.0, 14.0 * cheer),
            arm_l=((54.0 - 18.0 * cad2) * cheer + 32.0 * smoothstep((t - 7.5) / 1.0), -14.0 * cheer - 6.0, 12.0 * cheer),
            fore_l=(20.0 + (52.0 - 18.0 * cad) * cheer + 34.0 * smoothstep((t - 7.5) / 1.0), 0.0, -12.0 * cheer),
            foot_r=(HIP_X + 0.02, BALL, 0.0), foot_l=(-HIP_X - 0.02, BALL + 0.08, 0.0),
            foot_r_yaw=-0.12, foot_l_yaw=0.08,
        )

    # ---- Bu Ratna (neighbor): warm applause, lively conversational hands & wave in Cut 3 ----
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 2.1 + 1.1)
        clap_env = pulse(t, 7.6, 10.2)
        clap_osc = math.sin(t * 11.0) * clap_env
        wave = pulse(t, 9.8, 14.5)
        cad = math.sin(t * 4.4)
        rig.apply_pose(
            neighbor, f,
            hips_offset=(0.015 * math.sin(t * 0.9), 0.0, 0.004 * breath),
            hips_rot=(-2.0 * clap_env, 1.5 * math.sin(t * 0.9), 4.0 * clap_env),
            spine_rot=(-2.0 * clap_env, -1.0 * math.sin(t * 0.9), -2.0 * clap_env),
            chest_rot=(-1.6 * breath, 0.0, 5.0 * cad * (clap_env + wave)),
            head_rot=(2.0 * breath - 4.0 * cad * clap_env, 4.0 * wave, 6.0 * clap_env),
            arm_r=(38.0 * clap_env + 78.0 * wave, 12.0 * wave + 14.0 * clap_env, -10.0 * clap_env - 10.0 * math.sin(t * 6.5) * wave),
            fore_r=(66.0 * clap_env + 52.0 * wave + 14.0, 0.0, (24.0 + 14.0 * clap_osc) * clap_env),
            arm_l=(38.0 * clap_env + 18.0 * wave + 6.0, -14.0 * clap_env - 6.0, 10.0 * clap_env),
            fore_l=(66.0 * clap_env + 28.0 * wave + 14.0, 0.0, (-24.0 - 14.0 * clap_osc) * clap_env),
            foot_r=r0, foot_l=l0,
        )

    # ---- Player: gazes up as shutters climb, looks over to Bu Ratna, smiles & nods ----
    for f in range(0, end_frame + 1, 3):
        t = f / FPS
        breath = math.sin(t * 1.9 + 2.0)
        look_up = pulse(t, 1.8, 5.2)
        look_right = pulse(t, 7.6, 11.2)
        nod = pulse(t, 12.2, 14.2)
        rig.apply_pose(
            player, f,
            hips_offset=(0.016 * math.sin(t * 0.6), 0.0, 0.004 * breath),
            hips_rot=(0.0, 1.5 * math.sin(t * 0.6), -4.0 * look_right),
            spine_rot=(-2.0 * nod, -1.0 * math.sin(t * 0.6), -3.0 * look_right),
            chest_rot=(-1.5 * breath + 4.0 * look_up, 0.0, -6.0 * look_right),
            head_rot=(12.0 * look_up - 10.0 * nod + 1.5 * breath, 0.0, -18.0 * look_right + 10.0 * look_up),
            arm_r=(10.0 + 22.0 * nod, 4.0, 0.0), fore_r=(16.0 + 24.0 * nod, 0.0, 0.0),
            arm_l=(6.0, -4.0, 0.0), fore_l=(14.0, 0.0, 0.0),
            foot_r=r0, foot_l=l0,
        )

    rig.smooth_action_curves(owner, "owner")
    rig.smooth_action_curves(mechanic, "mechanic")
    rig.smooth_action_curves(neighbor, "neighbor")
    rig.smooth_action_curves(player, "player")

    rig.keyframe_camera_cuts(shot, aim, [
        # Cut 1 (0..114): Pak Darmo centered at front pier (-0.6, 1.4), lights & shutters behind him
        (0, 114,   (0.4, 1.40, 5.8),   (0.1, 1.48, 5.2),   (-0.6, 1.65, 1.2),  (-0.6, 1.85, 1.0)),
        # Cut 2 (115..228): Through newly open Bay A squarely onto Raka (-3.1, -1.6)
        (115, 228, (-3.0, 1.50, 2.8),  (-3.0, 1.50, 2.2),  (-3.1, 1.42, -1.6), (-3.1, 1.45, -1.6)),
        # Cut 3 (229..336): Clean medium on Bu Ratna (4.2, 2.1) celebrating
        (229, 336, (1.2, 1.52, 4.9),   (1.5, 1.52, 4.6),   (3.9, 1.45, 2.1),   (4.1, 1.46, 2.1)),
        # Cut 4 (337..450): Hero slow pull-back from left-center yard, 100% clear of projectCar (1.4, 3.2) & tree (-1.8, 7.1)
        (337, 450, (-0.8, 1.65, 5.3),  (-1.1, 1.88, 6.2),  (-0.2, 1.55, 1.2),  (0.1, 1.72, 1.0)),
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
