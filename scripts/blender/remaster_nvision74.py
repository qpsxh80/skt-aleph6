import bpy
import bmesh
import mathutils
import os

dst = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "n-vision-74.glb"))

# 1) Remove any stray cameras/lights
for obj in list(bpy.data.objects):
    if obj.type in ("CAMERA", "LIGHT"):
        bpy.data.objects.remove(obj, do_unlink=True)

# Convert FONT object (if any) to mesh cleanly
for obj in list(bpy.data.objects):
    if obj.type == "FONT":
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target="MESH")

def rebuild_pbr(mat, new_name=None, color=(0.5, 0.5, 0.5), metallic=0.0, roughness=0.5,
                coat=0.0, coat_rough=0.12, alpha=1.0, emission=None, em_strength=0.0):
    if new_name:
        mat.name = new_name
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Alpha"].default_value = alpha
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_strength

    if alpha < 0.99:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"

# 2) Dedicated authentic N Vision 74 concept materials (matching real Hyundai Motorstudio show car!)
wheel_alloy_mat = bpy.data.materials.new("AlloyMachined")
rebuild_pbr(wheel_alloy_mat, "AlloyMachined", color=(0.84, 0.86, 0.90), metallic=0.18, roughness=0.28, coat=0.45)

gloss_black_bar_mat = bpy.data.materials.new("ObsidianNoseBar")
rebuild_pbr(gloss_black_bar_mat, "ObsidianNoseBar", color=(0.015, 0.017, 0.022), metallic=0.22, roughness=0.20, coat=0.70, coat_rough=0.08)

aero_gunmetal_mat = bpy.data.materials.new("AeroGunmetal")
rebuild_pbr(aero_gunmetal_mat, "AeroGunmetal", color=(0.068, 0.075, 0.086), metallic=0.40, roughness=0.35, coat=0.30, coat_rough=0.18)

# 3) Split joined left/right wheel axles ('Circle' = Rear, 'Circle.002' = Front) into 4 steerable/spinnable turbofan wheels!
def split_wheel_axle(obj_name, left_name, right_name):
    obj = bpy.data.objects.get(obj_name)
    if not obj or obj.type != "MESH":
        print(f"WARN: wheel axle {obj_name} not found")
        return

    for mod in list(obj.modifiers):
        if mod.type == "SUBSURF":
            obj.modifiers.remove(mod)
    if len(obj.data.polygons) > 16000:
        dec = obj.modifiers.new("WebOpt", "DECIMATE")
        dec.ratio = 0.36
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier="WebOpt")

    for i, m in enumerate(obj.data.materials):
        if m and m.name.strip() == "Material.001":
            obj.data.materials[i] = wheel_alloy_mat

    mw = obj.matrix_world.copy()
    parent = obj.parent

    for target_name, keep_positive_x in [(left_name, True), (right_name, False)]:
        new_mesh = obj.data.copy()
        new_mesh.name = target_name + "_Mesh"
        bm = bmesh.new()
        bm.from_mesh(new_mesh)
        bm.faces.ensure_lookup_table()
        to_del = []
        for f in bm.faces:
            world_c = mw @ f.calc_center_median()
            if (world_c.x >= 0.0) != keep_positive_x:
                to_del.append(f)
        bmesh.ops.delete(bm, geom=to_del, context="FACES")
        bm.to_mesh(new_mesh)
        bm.free()

        new_obj = bpy.data.objects.new(target_name, new_mesh)
        new_obj.matrix_world = mw
        if parent:
            new_obj.parent = parent
            new_obj.matrix_parent_inverse = parent.matrix_world.inverted()
        bpy.context.collection.objects.link(new_obj)
        print(f"CREATED WHEEL {target_name}: {len(new_mesh.polygons)} polys")

    bpy.data.objects.remove(obj, do_unlink=True)

split_wheel_axle("Circle.002", "mycar-wheel.Ft.L", "mycar-wheel.Ft.R")
split_wheel_axle("Circle", "mycar-wheel.Bk.L", "mycar-wheel.Bk.R")

# 4) Assign two-tone factory N Vision 74 color zones (separate from silver CarPaint!):
#    - Gloss Obsidian Black front nose bar & grille fascia (iconic black front mask!)
#    - Dark Satin Gunmetal lower aero splitter, side skirts, rear diffuser, wing & side mirrors!
BLACK_NOSE_PARTS = {
    "Plane.006", "Plane.009", "Plane.010", "Plane.011",
    "Plane.018", "Plane.019", "Plane.020",
    "Plane.069", "Plane.070", "Plane.071", "Plane.072", "Plane.073", "Plane.074",
}
GUNMETAL_AERO_PARTS = {
    "Plane.012", "Plane.014", "Plane.016", "Plane.017",
    "Plane.027", "Plane.028",
    "Plane.048", "Plane.049", "Plane.050", "Plane.051", "Plane.052",
    "Plane.053", "Plane.054", "Plane.055", "Plane.056", "Plane.057", "Plane.058", "Plane.059",
    "Plane.061", "Plane.062", "Plane.063", "Plane.064",
    "Plane.065", "Plane.067", "Plane.068",
    "Plane.075", "Plane.076", "Plane.077",
}

for obj in bpy.data.objects:
    if obj.type != "MESH":
        continue
    if obj.name in BLACK_NOSE_PARTS:
        for i, m in enumerate(obj.data.materials):
            if m and m.name.strip() in ("Material.001", "Material.002"):
                obj.data.materials[i] = gloss_black_bar_mat
    elif obj.name in GUNMETAL_AERO_PARTS:
        for i, m in enumerate(obj.data.materials):
            if m and m.name.strip() in ("Material.001", "Material.002"):
                obj.data.materials[i] = aero_gunmetal_mat

# 5) Center car cleanly in X/Y and ground at Z=0
bpy.context.view_layer.update()
meshes = [o for o in bpy.data.objects if o.type == "MESH" and len(o.data.polygons) > 0]
xs, ys, zs = [], [], []
for o in meshes:
    for corner in o.bound_box:
        p = o.matrix_world @ mathutils.Vector(corner)
        xs.append(p.x)
        ys.append(p.y)
        zs.append(p.z)

cx = (min(xs) + max(xs)) * 0.5
cy = (min(ys) + max(ys)) * 0.5
z0 = min(zs)
offset = mathutils.Vector((-cx, -cy, -z0))

root_empty = bpy.data.objects.get("Hyundai Vision N 74")
if root_empty:
    root_empty.matrix_world.translation += offset
else:
    for o in meshes:
        if o.parent is None:
            o.matrix_world.translation += offset

bpy.context.view_layer.update()
print(f"CENTERED N VISION 74: size=({max(xs)-min(xs):.2f} x {max(ys)-min(ys):.2f} x {max(zs)-min(zs):.2f}), shift={tuple(round(v, 3) for v in offset)}")

# 6) Remaster all remaining materials into real Hyundai N Vision 74 Cyber Silver + Obsidian Black + Amber Pixel LEDs!
created_mats = {wheel_alloy_mat, gloss_black_bar_mat, aero_gunmetal_mat}
for m in list(bpy.data.materials):
    if m in created_mats:
        continue
    n = m.name.strip()
    nl = n.lower()
    if n == "Material.001":
        # Iconic Satin Brushed Cyber Silver Body (recolorable via CarPaint!)
        rebuild_pbr(m, "CarPaint", color=(0.64, 0.69, 0.75), metallic=0.48, roughness=0.32, coat=0.45, coat_rough=0.14)
    elif n == "Material.002":
        # Replace copper-bronze trim/side intakes/louvers with sleek Satin Obsidian Black!
        rebuild_pbr(m, "ObsidianTrim", color=(0.020, 0.023, 0.028), metallic=0.25, roughness=0.30, coat=0.45)
    elif nl == "headlights":
        # Iconic Hyundai N Vision 74 Glowing Warm Golden-Amber Parametric Pixel Headlights!
        rebuild_pbr(m, "DRLWhite", color=(1.0, 0.74, 0.24), metallic=0.0, roughness=0.08,
                    emission=(1.0, 0.54, 0.08), em_strength=6.5)
    elif nl in ("daytime running lights", "day time running lights"):
        # Secondary Front Amber Pixel DRL Bars
        rebuild_pbr(m, "DRLWhiteSecondary", color=(1.0, 0.68, 0.16), metallic=0.0, roughness=0.10,
                    emission=(1.0, 0.46, 0.05), em_strength=5.2)
    elif nl == "lights glass":
        # Crystal Clear Transparent Front Pixel Light Cover Glass!
        rebuild_pbr(m, "HeadlightLens", color=(0.88, 0.92, 0.98), metallic=0.04, roughness=0.04, coat=0.90, alpha=0.10)
    elif nl == "backlights":
        # Iconic Glowing Crimson-Red Parametric Pixel Rear Taillights!
        rebuild_pbr(m, "TaillightRed", color=(0.98, 0.02, 0.04), metallic=0.02, roughness=0.08,
                    emission=(1.0, 0.03, 0.05), em_strength=6.2)
    elif nl == "glass":
        # Deep Dark Smoked Automotive Glass
        rebuild_pbr(m, "SmokedGlass", color=(0.015, 0.024, 0.036), metallic=0.18, roughness=0.08, coat=0.85, coat_rough=0.05)
    elif nl == "tire":
        # Deep Matte Motorsport Tire Rubber
        rebuild_pbr(m, color=(0.018, 0.020, 0.024), metallic=0.0, roughness=0.88)
    elif n in ("Material.005", "Material.010"):
        # Hyundai N Crimson Red Grille Accent & Rear Cap
        rebuild_pbr(m, color=(0.86, 0.04, 0.06), metallic=0.30, roughness=0.25, coat=0.45)
    elif n == "Material.008":
        # Hyundai N Performance Blue Hydrogen Fuel Cell Accent
        rebuild_pbr(m, color=(0.06, 0.56, 0.88), metallic=0.35, roughness=0.25, coat=0.45)
    elif n in ("Material.004",):
        rebuild_pbr(m, color=(0.05, 0.055, 0.062), metallic=0.35, roughness=0.32)
    elif n in ("Material.006", "Material.007", "Material.009"):
        # Brushed Satin Titanium Silver Badges & Trim
        rebuild_pbr(m, color=(0.72, 0.76, 0.82), metallic=0.86, roughness=0.24)
    else:
        rebuild_pbr(m, color=(0.022, 0.025, 0.030), metallic=0.22, roughness=0.38, coat=0.25)

# 7) Prevent WIREFRAME miter spikes (Plane.030!) & cap SUBSURF cleanly for fast 60fps web rendering!
for o in meshes:
    pc = len(o.data.polygons)
    has_wire_or_arr = any(mod.type in ("WIREFRAME", "ARRAY", "DECIMATE") for mod in o.modifiers)
    for mod in list(o.modifiers):
        if mod.type == "WIREFRAME":
            mod.use_even_offset = False
            mod.use_relative_offset = False
            mod.thickness = min(mod.thickness, 0.012)
        elif mod.type == "DECIMATE" and o.name == "Plane.030":
            o.modifiers.remove(mod)
        elif mod.type == "SUBSURF":
            if has_wire_or_arr or pc > 1500:
                mod.levels = 0
                mod.render_levels = 0
            else:
                mod.levels = min(mod.levels, 1)
                mod.render_levels = min(mod.render_levels, 1)

bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_materials="EXPORT",
    export_image_format="AUTO",
    export_draco_mesh_compression_enable=False,
)
print(f"EXPORTED CYBER SILVER N VISION 74 GLB: {dst} ({os.path.getsize(dst)/1024/1024:.2f} MB)")

