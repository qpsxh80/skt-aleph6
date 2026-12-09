import bpy
import mathutils
import os

dst = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "amg-gt-63.glb"))

# 1) Reset rig pose bones so front wheels are 100% straight, unparent meshes keeping world transform, delete armature & WGT rig shapes!
for obj in list(bpy.data.objects):
    if obj.type == "ARMATURE" and obj.pose:
        for pb in obj.pose.bones:
            pb.location = (0.0, 0.0, 0.0)
            pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
            pb.rotation_euler = (0.0, 0.0, 0.0)
            pb.scale = (1.0, 1.0, 1.0)

bpy.context.view_layer.update()

# Remove widget helper shapes & front/rear license plates (Cube.045 = front plate, Cube.035 = rear plate)
for obj in list(bpy.data.objects):
    if obj.name.startswith("WGT-") or obj.name in ("Cube.045", "Cube.035"):
        bpy.data.objects.remove(obj, do_unlink=True)

# Detach real meshes from armature while keeping exact world transform
for obj in list(bpy.data.objects):
    if obj.type == "MESH" and obj.parent is not None:
        mw = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = mw
    if obj.type == "MESH":
        for mod in list(obj.modifiers):
            if mod.type == "ARMATURE":
                obj.modifiers.remove(mod)

# Remove armature(s) and cameras/lights
for obj in list(bpy.data.objects):
    if obj.type in ("ARMATURE", "CAMERA", "LIGHT"):
        bpy.data.objects.remove(obj, do_unlink=True)

bpy.context.view_layer.update()

# Center car cleanly in X/Y and ground at Z=0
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
for o in meshes:
    o.matrix_world.translation += offset

bpy.context.view_layer.update()
print(f"CENTERED AMG GT 63: size=({max(xs)-min(xs):.2f} x {max(ys)-min(ys):.2f} x {max(zs)-min(zs):.2f}), shift={tuple(round(v, 3) for v in offset)}")

# Preserve any image textures used by logo / mercedes logo
def find_linked_image(mat):
    if not mat.node_tree:
        return None
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image is not None:
            return n.image
    return None

logo_imgs = {}
for m in bpy.data.materials:
    if m.name.strip().lower() in ("logo", "mercedes logo"):
        img = find_linked_image(m)
        if img:
            img.pack()
            logo_imgs[m.name.strip().lower()] = img

def rebuild_pbr(mat, new_name=None, color=(0.5, 0.5, 0.5), metallic=0.0, roughness=0.5,
                coat=0.0, coat_rough=0.12, alpha=1.0, emission=None, em_strength=0.0,
                tex_img=None):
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

    if tex_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = tex_img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if alpha < 0.99:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"

# Remaster all materials into calm luxury Stealth Matte Black Wrap + crisp working LEDs!
for m in list(bpy.data.materials):
    n = m.name.strip()
    nl = n.lower()
    if nl == "black carpaint":
        # Calm Luxury Stealth Matte Black Wrap (recolorable via CarPaint!)
        rebuild_pbr(m, "CarPaint", color=(0.020, 0.023, 0.029), metallic=0.22, roughness=0.50, coat=0.10, coat_rough=0.45)
    elif nl == "headlight glass":
        # Crystal Clear Transparent Outer Headlight & Taillight Lens!
        rebuild_pbr(m, "HeadlightLens", color=(0.86, 0.92, 0.98), metallic=0.04, roughness=0.04, coat=0.90, alpha=0.12)
    elif nl == "head light led tube":
        # REAL Glowing Mercedes-AMG Multibeam Xenon White LEDs!
        rebuild_pbr(m, "DRLWhite", color=(0.94, 0.98, 1.0), metallic=0.0, roughness=0.08,
                    emission=(0.90, 0.96, 1.0), em_strength=6.0)
    elif nl == "tailight led tube":
        # REAL Glowing Crimson Ruby AMG GT 63 LED Taillight Bars!
        rebuild_pbr(m, "TaillightRed", color=(0.98, 0.02, 0.04), metallic=0.02, roughness=0.08,
                    emission=(1.0, 0.03, 0.05), em_strength=6.0)
    elif nl == "tailight led tube.001":
        # Secondary rear bumper/lamp ruby LEDs
        rebuild_pbr(m, "TaillightRedSecondary", color=(0.95, 0.02, 0.04), metallic=0.02, roughness=0.10,
                    emission=(0.95, 0.03, 0.04), em_strength=4.5)
    elif nl == "indicatores":
        # Subtle dark smoked amber signal strip
        rebuild_pbr(m, color=(0.45, 0.16, 0.02), metallic=0.10, roughness=0.22, coat=0.50)
    elif nl == "rims":
        # Forged AMG Y-Spoke Alloy Wheels (recolorable via AlloyMachined!)
        rebuild_pbr(m, "AlloyMachined", color=(0.14, 0.16, 0.19), metallic=0.84, roughness=0.28, coat=0.35)
    elif nl == "red clipper":
        # AMG Performance Satin Red Brake Calipers
        rebuild_pbr(m, "BrakeCaliper", color=(0.74, 0.05, 0.08), metallic=0.40, roughness=0.30, coat=0.45)
    elif nl == "gril":
        # Panamericana Grille Slats, Window Trim, Exhausts & Brake Discs -> Dark Brushed Satin Titanium
        rebuild_pbr(m, color=(0.34, 0.37, 0.42), metallic=0.88, roughness=0.24, coat=0.30)
    elif nl == "chrome":
        # Satin Dark Chrome rear accent bar
        rebuild_pbr(m, color=(0.52, 0.55, 0.60), metallic=0.90, roughness=0.20)
    elif nl == "wind":
        # Deep Dark Smoked Automotive Glass & Sunroof
        rebuild_pbr(m, "SmokedGlass", color=(0.015, 0.024, 0.036), metallic=0.16, roughness=0.08, coat=0.85, coat_rough=0.05)
    elif nl in ("tyre", "tyre side wall"):
        # Deep Matte Motorsport Tire Rubber (zero bright lettering!)
        rebuild_pbr(m, color=(0.018, 0.020, 0.024), metallic=0.0, roughness=0.88)
    elif nl in ("plastic", "black button"):
        # Clean Satin Obsidian Motorsport Trim, Diffuser, Spoiler & Lamp Housings
        rebuild_pbr(m, color=(0.020, 0.023, 0.028), metallic=0.20, roughness=0.34, coat=0.35)
    elif nl == "mirror":
        rebuild_pbr(m, color=(0.70, 0.74, 0.80), metallic=0.95, roughness=0.05)
    elif nl in ("logo", "mercedes logo"):
        rebuild_pbr(m, color=(0.88, 0.90, 0.94), metallic=0.65, roughness=0.20, coat=0.50,
                    tex_img=logo_imgs.get(nl))
    else:
        rebuild_pbr(m, color=(0.04, 0.045, 0.052), metallic=0.25, roughness=0.36)

# Strip unused images (keep only logo textures)
keep_imgs = set(logo_imgs.values())
for img in list(bpy.data.images):
    if img not in keep_imgs:
        bpy.data.images.remove(img)

# Keep SUBSURF fast & crisp (avoid render_levels=2 -> 842k poly explosion!)
for o in meshes:
    pc = len(o.data.polygons)
    for mod in o.modifiers:
        if mod.type == "SUBSURF":
            if pc > 2500:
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
print(f"EXPORTED AMG GT 63 GLB: {dst} ({os.path.getsize(dst)/1024/1024:.2f} MB)")

