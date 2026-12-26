"""
Shared 16-bone character armature, analytic 2-bone leg IK (zero foot slide),
natural motion helpers, foot-slide verifier, and glTF exporter for Mampir cutscenes.

Bone names and rest coordinates match src/game/body.ts (BONES & REST) exactly.
Game coords (x, y, z) -> Blender coords (x, -z, y) so characters face +Y with +Z up.
Run via Blender 5.3 headless:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup -P scripts/blender/missions-anim-rig.py
"""
from __future__ import annotations

import json
import math
import os
import sys
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

FPS = 30
BALL_OFFSET = 0.115  # ankle to ball of foot (+Y in Blender, -z in game)
ANKLE_H = 0.085
HIP_X = 0.096
HIP_Z = 0.92
KNEE_Z = 0.50
THIGH_LEN = HIP_Z - KNEE_Z       # 0.42 m
SHIN_LEN = KNEE_Z - ANKLE_H      # 0.415 m

# Exact (name, parent, game_xyz, tail_game_xyz) from src/game/body.ts REST
BONE_SPECS = [
    ("hips",      None,        (0.0,    0.95,  0.0),    (0.0,    1.05,  0.01)),
    ("spine",     "hips",      (0.0,    1.05,  0.01),   (0.0,    1.20,  0.02)),
    ("chest",     "spine",     (0.0,    1.20,  0.02),   (0.0,    1.46,  0.02)),
    ("head",      "chest",     (0.0,    1.46,  0.02),   (0.0,    1.68,  0.02)),
    ("upperArmR", "chest",     (0.165,  1.372, 0.018),  (0.215,  1.10,  0.04)),
    ("foreArmR",  "upperArmR", (0.215,  1.10,  0.04),   (0.245,  0.86,  0.01)),
    ("upperArmL", "chest",     (-0.165, 1.372, 0.018),  (-0.215, 1.10,  0.04)),
    ("foreArmL",  "upperArmL", (-0.215, 1.10,  0.04),   (-0.245, 0.86,  0.01)),
    ("thighR",    "hips",      (0.096,  0.92,  0.0),    (0.096,  0.50,  0.0)),
    ("shinR",     "thighR",    (0.096,  0.50,  0.0),    (0.096,  0.085, 0.0)),
    ("footR",     "shinR",     (0.096,  0.085, 0.0),    (0.096,  0.0,  -0.115)),
    ("toesR",     "footR",     (0.096,  0.0,  -0.115),  (0.096,  0.0,  -0.205)),
    ("thighL",    "hips",      (-0.096, 0.92,  0.0),    (-0.096, 0.50,  0.0)),
    ("shinL",     "thighL",    (-0.096, 0.50,  0.0),    (-0.096, 0.085, 0.0)),
    ("footL",     "shinL",     (-0.096, 0.085, 0.0),    (-0.096, 0.0,  -0.115)),
    ("toesL",     "footL",     (-0.096, 0.0,  -0.115),  (-0.096, 0.0,  -0.205)),
]


def game_to_blender(p: tuple[float, float, float]) -> Vector:
    """Converts game (x, y, z) to Blender (x, -z, y) so +Y is forward and +Z is up."""
    return Vector((p[0], -p[2], p[1]))


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.render.fps_base = 1.0


def create_armature(name: str) -> bpy.types.Object:
    """Creates the exact 16-bone armature in standing arms-down rest pose."""
    arm_data = bpy.data.armatures.new(f"{name}_Arm")
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    edit_bones = arm_data.edit_bones
    created = {}
    for bname, parent_name, head_g, tail_g in BONE_SPECS:
        eb = edit_bones.new(bname)
        eb.head = game_to_blender(head_g)
        eb.tail = game_to_blender(tail_g)
        eb.use_connect = False
        eb.roll = 0.0
        if parent_name:
            eb.parent = created[parent_name]
        created[bname] = eb

    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.rotation_mode = "XYZ"

    # Use quaternion rotations on every pose bone so slerp/bezier never gimbal-locks
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"

    return arm_obj


def create_camera_empties() -> tuple[bpy.types.Object, bpy.types.Object]:
    """Creates the `shot` and `aim` empties that control the game camera."""
    shot = bpy.data.objects.new("shot", None)
    shot.empty_display_type = "PLAIN_AXES"
    shot.empty_display_size = 0.4
    bpy.context.collection.objects.link(shot)

    aim = bpy.data.objects.new("aim", None)
    aim.empty_display_type = "SPHERE"
    aim.empty_display_size = 0.25
    bpy.context.collection.objects.link(aim)
    return shot, aim


def _rot_from_vec_to_vec(a: Vector, b: Vector) -> Quaternion:
    a_n = a.normalized()
    b_n = b.normalized()
    dot = max(-1.0, min(1.0, a_n.dot(b_n)))
    if dot > 0.99999:
        return Quaternion((1.0, 0.0, 0.0, 0.0))
    if dot < -0.99999:
        axis = Vector((1.0, 0.0, 0.0)) if abs(a_n.x) < 0.9 else Vector((0.0, 1.0, 0.0))
        return Quaternion(axis.cross(a_n).normalized(), math.pi)
    return a_n.rotation_difference(b_n)


def _set_world_rot(arm_obj: bpy.types.Object, bone_name: str, world_rot: Quaternion) -> None:
    """Sets a pose bone's local rotation quaternion so its armature-space orientation matches `world_rot`."""
    pb = arm_obj.pose.bones[bone_name]
    rest_mat = pb.bone.matrix_local.to_3x3()
    if pb.parent:
        parent_pose = pb.parent.matrix.to_3x3()
        parent_rest = pb.parent.bone.matrix_local.to_3x3()
        # Local pose matrix M_local satisfies: parent_pose @ (parent_rest^-1 @ rest_mat) @ M_local = target_rot @ rest_mat
        basis = parent_pose @ parent_rest.inverted() @ rest_mat
    else:
        basis = rest_mat
    target_mat = world_rot.to_matrix() @ rest_mat
    local_mat = basis.inverted() @ target_mat
    pb.rotation_quaternion = local_mat.to_quaternion()


def _world_head(arm_obj: bpy.types.Object, bone_name: str) -> Vector:
    pb = arm_obj.pose.bones[bone_name]
    return pb.matrix.to_translation()


def solve_leg_ik(
    arm_obj: bpy.types.Object,
    side: str,
    toe_target: Vector,
    foot_yaw: float = 0.0,
    heel_lift: float = 0.0,
) -> None:
    """
    Analytic 2-bone IK placing the ball of the foot (`toesR`/`toesL`) at `toe_target`
    (with Z >= 0) so planted feet never slide or penetrate the ground.
    """
    thigh_name = f"thigh{side}"
    shin_name = f"shin{side}"
    foot_name = f"foot{side}"
    toes_name = f"toes{side}"

    # Ankle sits behind the ball of the foot along foot_yaw, raised by ANKLE_H + heel_lift
    fwd = Vector((-math.sin(foot_yaw), math.cos(foot_yaw), 0.0))
    clamped_toe = Vector((toe_target.x, toe_target.y, max(0.0, toe_target.z)))
    foot_pitch = math.asin(max(-0.5, min(0.75, heel_lift / max(0.05, BALL_OFFSET))))
    ankle_target = clamped_toe - fwd * (BALL_OFFSET * math.cos(foot_pitch)) + Vector((0.0, 0.0, ANKLE_H + heel_lift))

    bpy.context.view_layer.update()
    hip_pos = _world_head(arm_obj, thigh_name)
    diff = ankle_target - hip_pos
    dist = diff.length
    max_reach = (THIGH_LEN + SHIN_LEN) * 0.992
    min_reach = 0.14
    d = max(min_reach, min(max_reach, dist))

    # Law of cosines for knee bend (knee bends forward along `fwd`)
    cos_a = (THIGH_LEN * THIGH_LEN + d * d - SHIN_LEN * SHIN_LEN) / (2.0 * THIGH_LEN * d)
    cos_a = max(-1.0, min(1.0, cos_a))
    angle_a = math.acos(cos_a)

    dir_v = diff.normalized() if dist > 1e-5 else Vector((0.0, 0.0, -1.0))
    # Build knee bend plane perpendicular to side axis
    pole_fwd = Vector((-math.sin(foot_yaw), math.cos(foot_yaw), 0.0))
    # Project pole_fwd orthogonal to dir_v
    bend_dir = pole_fwd - dir_v * pole_fwd.dot(dir_v)
    if bend_dir.length < 1e-4:
        bend_dir = Vector((0.0, 1.0, 0.0))
    else:
        bend_dir.normalize()

    knee_pos = hip_pos + (dir_v * math.cos(angle_a) + bend_dir * math.sin(angle_a)) * THIGH_LEN
    thigh_vec = (knee_pos - hip_pos).normalized()
    shin_vec = (ankle_target - knee_pos).normalized()

    # Align thigh & shin from their rest direction (0, 0, -1) with yaw around knee plane
    yaw_q = Quaternion((0.0, 0.0, 1.0), foot_yaw)
    rest_down = Vector((0.0, 0.0, -1.0))
    thigh_q = _rot_from_vec_to_vec(rest_down, thigh_vec) @ yaw_q
    shin_q = _rot_from_vec_to_vec(rest_down, shin_vec) @ yaw_q

    _set_world_rot(arm_obj, thigh_name, thigh_q)
    bpy.context.view_layer.update()
    _set_world_rot(arm_obj, shin_name, shin_q)
    bpy.context.view_layer.update()

    # Foot aligns from rest ankle->toe vector so toes land squarely at clamped_toe
    actual_ankle = _world_head(arm_obj, foot_name)
    rest_foot_vec = Vector((0.0, BALL_OFFSET, -ANKLE_H)).normalized()
    want_foot_vec = (clamped_toe - actual_ankle)
    if want_foot_vec.length > 1e-4:
        foot_q = _rot_from_vec_to_vec(rest_foot_vec, want_foot_vec.normalized())
    else:
        foot_q = yaw_q
    _set_world_rot(arm_obj, foot_name, foot_q)
    bpy.context.view_layer.update()

    # Keep toes flat on the ground along foot_yaw
    _set_world_rot(arm_obj, toes_name, yaw_q)
    bpy.context.view_layer.update()


def apply_pose(
    arm_obj: bpy.types.Object,
    frame: int,
    hips_offset: tuple[float, float, float] = (0.0, 0.0, 0.0),
    hips_rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    spine_rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    chest_rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    head_rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    arm_r: tuple[float, float, float] = (0.0, 0.0, 0.0),
    fore_r: tuple[float, float, float] = (0.0, 0.0, 0.0),
    arm_l: tuple[float, float, float] = (0.0, 0.0, 0.0),
    fore_l: tuple[float, float, float] = (0.0, 0.0, 0.0),
    foot_r: tuple[float, float, float] = (HIP_X, BALL_OFFSET, 0.0),
    foot_l: tuple[float, float, float] = (-HIP_X, BALL_OFFSET, 0.0),
    foot_r_yaw: float = 0.0,
    foot_l_yaw: float = 0.0,
    heel_r: float = 0.0,
    heel_l: float = 0.0,
) -> None:
    """
    Applies a complete weighted body pose at `frame` using Euler angles (degrees, XYZ in Blender:
    X = pitch forward/back, Y = roll side-tilt, Z = yaw left/right) and solves both legs via IK.
    """
    def eq(deg: tuple[float, float, float]) -> Quaternion:
        return Euler((math.radians(deg[0]), math.radians(deg[1]), math.radians(deg[2])), "XYZ").to_quaternion()

    pb_hips = arm_obj.pose.bones["hips"]
    # Hips location is in hips bone-local space; convert world delta into rest-bone-local space
    rest_hips_mat = pb_hips.bone.matrix_local.to_3x3()
    pb_hips.location = rest_hips_mat.inverted() @ Vector(hips_offset)
    _set_world_rot(arm_obj, "hips", eq(hips_rot))
    bpy.context.view_layer.update()

    # Upper body additive chain (keeps counter-rotation & head-lead intuitive)
    hips_q = eq(hips_rot)
    spine_q = hips_q @ eq(spine_rot)
    chest_q = spine_q @ eq(chest_rot)
    head_q = chest_q @ eq(head_rot)
    _set_world_rot(arm_obj, "spine", spine_q)
    bpy.context.view_layer.update()
    _set_world_rot(arm_obj, "chest", chest_q)
    bpy.context.view_layer.update()
    _set_world_rot(arm_obj, "head", head_q)
    bpy.context.view_layer.update()

    # Arms relative to chest orientation (pitch +X raises arm forward in Blender +Y!)
    arm_r_q = chest_q @ eq(arm_r)
    fore_r_q = arm_r_q @ eq(fore_r)
    arm_l_q = chest_q @ eq(arm_l)
    fore_l_q = arm_l_q @ eq(fore_l)
    _set_world_rot(arm_obj, "upperArmR", arm_r_q)
    bpy.context.view_layer.update()
    _set_world_rot(arm_obj, "foreArmR", fore_r_q)
    bpy.context.view_layer.update()
    _set_world_rot(arm_obj, "upperArmL", arm_l_q)
    bpy.context.view_layer.update()
    _set_world_rot(arm_obj, "foreArmL", fore_l_q)
    bpy.context.view_layer.update()

    # Analytic 2-bone IK for both legs -> planted feet locked to floor
    solve_leg_ik(arm_obj, "R", Vector(foot_r), foot_yaw=foot_r_yaw, heel_lift=heel_r)
    solve_leg_ik(arm_obj, "L", Vector(foot_l), foot_yaw=foot_l_yaw, heel_lift=heel_l)

    # Keyframe hips location + all 16 bone rotations
    pb_hips.keyframe_insert(data_path="location", frame=frame)
    for pb in arm_obj.pose.bones:
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)


def smooth_action_curves(obj: bpy.types.Object, action_name: str, constant_frames: set[int] | None = None) -> None:
    """Names the object's action and applies smooth AUTO_CLAMPED Bezier handles (never linear)."""
    ad = obj.animation_data
    if not ad or not ad.action:
        return
    action = ad.action
    action.name = action_name
    constant_frames = constant_frames or set()

    # Blender 5.x layered actions store fcurves inside channelbags; fallback to action.fcurves for older API
    fcurves = []
    if hasattr(action, "layers") and action.layers:
        for layer in action.layers:
            for strip in layer.strips:
                for bag in getattr(strip, "channelbags", []):
                    fcurves.extend(bag.fcurves)
    elif hasattr(action, "fcurves"):
        fcurves.extend(action.fcurves)

    for fc in fcurves:
        for kp in fc.keyframe_points:
            f_int = int(round(kp.co.x))
            if f_int in constant_frames:
                kp.interpolation = "CONSTANT"
            else:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = "AUTO_CLAMPED"
                kp.handle_right_type = "AUTO_CLAMPED"


def keyframe_camera_cuts(
    shot: bpy.types.Object,
    aim: bpy.types.Object,
    cuts: list[tuple[int, int, tuple[float, float, float], tuple[float, float, float], tuple[float, float, float], tuple[float, float, float]]],
) -> None:
    """
    Keyframes `shot` and `aim` empties for a list of camera cuts:
      (start_frame, end_frame, shot_start_game, shot_end_game, aim_start_game, aim_end_game)
    Coordinates are given in workshop/scene-local GAME space (x, y, z) and converted to Blender (x, -z, y).
    End frame of each cut (except last) uses CONSTANT interpolation so cuts snap crisply without flying through walls.
    """
    constant_frames: set[int] = set()
    for idx, (f0, f1, s0, s1, a0, a1) in enumerate(cuts):
        shot.location = game_to_blender(s0)
        aim.location = game_to_blender(a0)
        shot.keyframe_insert("location", frame=f0)
        aim.keyframe_insert("location", frame=f0)

        shot.location = game_to_blender(s1)
        aim.location = game_to_blender(a1)
        shot.keyframe_insert("location", frame=f1)
        aim.keyframe_insert("location", frame=f1)

        if idx < len(cuts) - 1:
            constant_frames.add(f1)

    smooth_action_curves(shot, "shot", constant_frames=constant_frames)
    smooth_action_curves(aim, "aim", constant_frames=constant_frames)


def measure_foot_slide(
    arm_obj: bpy.types.Object,
    start_frame: int,
    end_frame: int,
    planted_ranges: dict[str, list[tuple[int, int]]],
) -> dict[str, float]:
    """
    Evaluates the armature at every frame in Blender's depsgraph and measures:
      - max_slide_cm: largest horizontal drift of `toesR`/`toesL` during planted intervals
      - min_toe_z_m: lowest toe height across the entire clip (must not penetrate floor < -0.005 m)
    """
    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()
    positions: dict[str, dict[int, Vector]] = {"R": {}, "L": {}}
    min_z = 999.0

    for f in range(start_frame, end_frame + 1):
        scene.frame_set(f)
        depsgraph.update()
        eval_arm = arm_obj.evaluated_get(depsgraph)
        for side in ("R", "L"):
            pb = eval_arm.pose.bones[f"toes{side}"]
            world_p = eval_arm.matrix_world @ pb.head
            positions[side][f] = world_p.copy()
            if world_p.z < min_z:
                min_z = world_p.z

    max_slide_m = 0.0
    for side in ("R", "L"):
        for f0, f1 in planted_ranges.get(side, []):
            if f0 not in positions[side]:
                continue
            anchor = positions[side][f0]
            for f in range(f0, f1 + 1):
                p = positions[side][f]
                drift = math.hypot(p.x - anchor.x, p.y - anchor.y)
                if drift > max_slide_m:
                    max_slide_m = drift

    return {
        "max_slide_cm": round(max_slide_m * 100.0, 2),
        "min_toe_z_cm": round(min_z * 100.0, 2),
    }


def export_scene_glb(
    out_glb: str,
    end_frame: int,
    blend_out: str | None = None,
) -> int:
    """Exports ONLY armatures + camera empties (`shot`, `aim`) and their named actions at 30 fps."""
    scene = bpy.context.scene
    scene.frame_start = 0
    scene.frame_end = end_frame
    scene.frame_set(0)

    os.makedirs(os.path.dirname(out_glb), exist_ok=True)
    if blend_out:
        os.makedirs(os.path.dirname(blend_out), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=blend_out)

    # Export with ACTIONS mode so each object's named action (owner, mechanic, player, shot, aim)
    # is preserved cleanly, baked at 30 fps with no mesh geometry.
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_frame_range=True,
        export_frame_step=1,
        export_force_sampling=True,
        export_bake_animation=True,
        export_optimize_animation_size=True,
        export_optimize_animation_keep_anim_armature=False,
        export_optimize_animation_keep_anim_object=False,
        export_nla_strips=False,
        export_skins=False,
        export_cameras=False,
        export_lights=False,
        export_materials="NONE",
        export_yup=True,
    )
    return os.path.getsize(out_glb)


def build_rig_smoke_test() -> None:
    """Standalone test: builds a 4-second weighted idle + step + wave clip and verifies foot slide <= 3 cm."""
    clear_scene()
    actor = create_armature("tester")
    shot, aim = create_camera_empties()

    # 0..120 frames (4.0s at 30fps): breathing, weight shift right, step forward with left foot, settle
    r_base = (HIP_X, BALL_OFFSET, 0.0)
    l_base = (-HIP_X, BALL_OFFSET, 0.0)
    l_step = (-HIP_X - 0.02, BALL_OFFSET + 0.36, 0.0)

    for f in range(0, 121, 3):
        t = f / FPS
        breath = math.sin(t * 2.0 * math.pi / 3.2)
        if f <= 30:
            # Weight shifts onto right foot before left lifts
            u = f / 30.0
            s = u * u * (3 - 2 * u)
            apply_pose(
                actor, f,
                hips_offset=(0.045 * s, 0.01 * s, -0.015 * s + 0.004 * breath),
                hips_rot=(2.0 * s, -2.5 * s, -3.0 * s),
                spine_rot=(1.0 * s, 1.5 * s, 2.0 * s),
                chest_rot=(1.5 * breath, 1.0 * s, 3.0 * s),
                head_rot=(-1.5 * breath, 0.0, 6.0 * s),
                arm_r=(-4.0 * s, -3.0, 0.0), fore_r=(14.0, 0.0, 0.0),
                arm_l=(6.0 * s, 3.0, 0.0), fore_l=(12.0, 0.0, 0.0),
                foot_r=r_base, foot_l=l_base,
            )
        elif f <= 60:
            # Left foot swings forward smoothly; right foot stays planted
            u = (f - 30) / 30.0
            s = u * u * (3 - 2 * u)
            arc_z = math.sin(u * math.pi) * 0.085
            fl = (
                l_base[0] + (l_step[0] - l_base[0]) * s,
                l_base[1] + (l_step[1] - l_base[1]) * s,
                arc_z,
            )
            apply_pose(
                actor, f,
                hips_offset=(0.045 * (1 - s) - 0.01 * s, 0.01 + 0.17 * s, -0.02 * math.sin(u * math.pi)),
                hips_rot=(3.0 * math.sin(u * math.pi), 2.0 * (s - 0.5), -3.0 + 7.0 * s),
                spine_rot=(1.0, -1.5 * s, -4.0 * s),
                chest_rot=(1.5 * breath, -1.0 * s, -5.0 * s),
                head_rot=(-1.5 * breath, 0.0, 4.0 * (1 - s)),
                arm_r=(14.0 * s, -4.0, 0.0), fore_r=(18.0 + 10.0 * s, 0.0, 0.0),
                arm_l=(-8.0 * s, 4.0, 0.0), fore_l=(14.0, 0.0, 0.0),
                foot_r=r_base, foot_l=fl,
                heel_l=0.02 * math.sin(u * math.pi),
            )
        else:
            # Settled stance with friendly gesture & follow-through
            u = (f - 60) / 60.0
            g = math.sin(u * math.pi)
            apply_pose(
                actor, f,
                hips_offset=(-0.01 + 0.012 * g, 0.18, -0.008 + 0.004 * breath),
                hips_rot=(0.0, 1.5 * g, 4.0),
                spine_rot=(1.0, -1.0 * g, -2.0),
                chest_rot=(1.8 * breath + 2.0 * g, 0.0, -2.0),
                head_rot=(-2.0 * breath, 2.0 * g, -4.0 * g),
                arm_r=(14.0 + 36.0 * g, -6.0 - 8.0 * g, -6.0 * g),
                fore_r=(24.0 + 44.0 * g, 0.0, 10.0 * g),
                arm_l=(-4.0, 4.0, 0.0), fore_l=(14.0, 0.0, 0.0),
                foot_r=r_base, foot_l=l_step,
            )

    smooth_action_curves(actor, "tester")
    keyframe_camera_cuts(shot, aim, [(0, 120, (0.8, 1.35, 2.4), (0.5, 1.35, 2.1), (0.0, 1.25, -0.1), (0.0, 1.25, -0.15))])

    metrics = measure_foot_slide(actor, 0, 120, {"R": [(0, 120)], "L": [(0, 30), (60, 120)]})
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    out_glb = os.path.join(root, "assets", "build", "missions", "rig-test.glb")
    out_blend = os.path.join(root, "assets", "build", "missions", "rig-test.blend")
    size_bytes = export_scene_glb(out_glb, 120, blend_out=out_blend)
    print(f"RIG_TEST_OK size={size_bytes}B metrics={json.dumps(metrics)}")
    assert metrics["max_slide_cm"] <= 3.0, f"Foot slide too large: {metrics}"
    assert metrics["min_toe_z_cm"] >= -0.5, f"Foot penetrated floor: {metrics}"


if __name__ == "__main__":
    build_rig_smoke_test()
