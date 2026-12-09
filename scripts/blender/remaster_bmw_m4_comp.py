import bpy
import math
import os

dst = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "bmw-m4-competition.glb"))

# 1) Crisp 128x128 2x2 Twill Carbon Fiber texture
def make_carbon_image():
    size = 128
    img = bpy.data.images.new("M4C_CarbonWeave", width=size, height=size, alpha=False)
    pixels = [0.0] * (size * size * 4)
    cell = 8
    for y in range(size):
        for x in range(size):
            gx = (x // cell) % 4
            gy = (y // cell) % 4
            lx = (x % cell) / float(cell)
            ly = (y % cell) / float(cell)
            is_warp = ((gx + gy) % 4) < 2
            shade = (0.055 + 0.042 * (1.0 - abs(lx - 0.5) * 2.0)) if is_warp else (0.025 + 0.025 * (1.0 - abs(ly - 0.5) * 2.0))
            idx = (y * size + x) * 4
            pixels[idx:idx+4] = [shade, shade * 1.03, shade * 1.10, 1.0]
    img.pixels.foreach_set(pixels)
    img.pack()
    return img

# 2) Crisp 256x256 BMW Roundel Emblem Texture
def make_bmw_roundel_image():
    size = 256
    img = bpy.data.images.new("M4C_BMWRoundel_Crisp", width=size, height=size, alpha=True)
    pixels = [0.0] * (size * size * 4)
    cx = cy = (size - 1) / 2.0
    r_outer = size * 0.49
    for py in range(size):
        for px in range(size):
            dx = (px - cx) / r_outer
            dy = (py - cy) / r_outer
            d = math.hypot(dx, dy)
            idx = (py * size + px) * 4
            if d > 1.0:
                pixels[idx:idx+4] = [0.02, 0.02, 0.025, 1.0]
            elif d > 0.90:
                pixels[idx:idx+4] = [0.82, 0.85, 0.90, 1.0]
            elif d > 0.62:
                pixels[idx:idx+4] = [0.02, 0.022, 0.028, 1.0]
            elif d > 0.57:
                pixels[idx:idx+4] = [0.85, 0.88, 0.92, 1.0]
            else:
                is_blue = (dx < 0 and dy > 0) or (dx >= 0 and dy <= 0)
                if abs(dx) < 0.035 or abs(dy) < 0.035:
                    pixels[idx:idx+4] = [0.82, 0.85, 0.90, 1.0]
                elif is_blue:
                    pixels[idx:idx+4] = [0.02, 0.38, 0.84, 1.0]
                else:
                    pixels[idx:idx+4] = [0.95, 0.96, 0.98, 1.0]
    img.pixels.foreach_set(pixels)
    img.pack()
    return img

carbon_img = make_carbon_image()
roundel_img = make_bmw_roundel_image()
keep_images = {carbon_img, roundel_img}

sidewall_img = None
for img in bpy.data.images:
    if "sidewall" in img.name.lower():
        sidewall_img = img
        img.pack()
        keep_images.add(img)

def rebuild_pbr(mat, new_name=None, color=(0.5, 0.5, 0.5), metallic=0.0, roughness=0.5,
                coat=0.0, coat_rough=0.12, alpha=1.0, emission=None, em_strength=0.0,
                tex_img=None, tex_scale=1.0):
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
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (tex_scale, tex_scale, tex_scale)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = tex_img
        nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if alpha < 0.99:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"

# Split shared glass material ('Two light gains darker') into 3 dedicated glass roles:
# 1) SmokedGlass -> Windshield, Side Windows, Rear Glass
# 2) HeadlightLens -> Crystal Clear Transparent Front Headlight Outer Glass (Plane.017!)
# 3) TaillightLens -> Smoked Ruby Transparent Rear Taillight Outer Glass (Plane.031, Plane.047!)
smoked_glass = bpy.data.materials.new("SmokedGlass")
rebuild_pbr(smoked_glass, "SmokedGlass", color=(0.015, 0.024, 0.036), metallic=0.16, roughness=0.08, coat=0.85, coat_rough=0.05)

headlight_lens = bpy.data.materials.new("HeadlightLens")
rebuild_pbr(headlight_lens, "HeadlightLens", color=(0.86, 0.93, 1.0), metallic=0.04, roughness=0.04, coat=0.90, alpha=0.10)

taillight_lens = bpy.data.materials.new("TaillightLens")
rebuild_pbr(taillight_lens, "TaillightLens", color=(0.42, 0.02, 0.03), metallic=0.06, roughness=0.06, coat=0.85, alpha=0.22)

for obj_name, mat_target in [
    ("Plane.010", smoked_glass),
    ("Plane.044", smoked_glass),
    ("Plane.045", smoked_glass),
    ("Plane.017", headlight_lens),
    ("Plane.031", taillight_lens),
    ("Plane.047", taillight_lens),
]:
    obj = bpy.data.objects.get(obj_name)
    if obj and obj.type == "MESH":
        obj.data.materials.clear()
        obj.data.materials.append(mat_target)

created_mats = {smoked_glass, headlight_lens, taillight_lens}

# Remaster all remaining materials based on verified original shader roles!
for m in list(bpy.data.materials):
    if m in created_mats:
        continue
    n = m.name.strip()
    if n == "Carbon fiber":
        # Main Body Panels -> Deep Rich BMW Isle of Man Emerald-Teal (recolorable via CarPaint!)
        rebuild_pbr(m, "CarPaint", color=(0.014, 0.135, 0.115), metallic=0.45, roughness=0.33, coat=0.45, coat_rough=0.14)
    elif n in ("Carbon fiber.003", "dark Carbon fiber.001"):
        # Mirror Caps, Lower Aero Blades & Rear Diffuser -> Crisp Satin 2x2 Woven Carbon Fiber
        rebuild_pbr(m, color=(0.042, 0.046, 0.054), metallic=0.22, roughness=0.34, coat=0.40, coat_rough=0.16,
                    tex_img=carbon_img, tex_scale=22.0)
    elif n == "Material.015":
        # Roof Trim, OEM Trunk Lip Spoiler, Window Trim, Door Handles, Side Gills, Antenna -> Satin Obsidian Black
        rebuild_pbr(m, color=(0.018, 0.021, 0.026), metallic=0.24, roughness=0.28, coat=0.48)
    elif n == "Material.003":
        # Sleek Satin Obsidian Black Kidney Grille Slats (user requested black instead of gold!)
        rebuild_pbr(m, "GrilleBlack", color=(0.018, 0.020, 0.025), metallic=0.28, roughness=0.28, coat=0.45)
    elif n == "Exhaust and tank":
        # Brushed Satin Warm Titanium Quad Exhaust Tips
        rebuild_pbr(m, color=(0.56, 0.52, 0.48), metallic=0.88, roughness=0.25)
    elif n == "Rim.001":
        # Forged 826M Multi-Spoke Wheels (recolorable via AlloyMachined! Dark default keeps barrel sleek!)
        rebuild_pbr(m, "AlloyMachined", color=(0.14, 0.16, 0.19), metallic=0.84, roughness=0.28, coat=0.35)
    elif n == "Wheel Brake Disk.005":
        # Dark Brushed Steel Brake Rotor (NO white inner wheel!)
        rebuild_pbr(m, "BrakeRotor", color=(0.22, 0.24, 0.28), metallic=0.86, roughness=0.38)
    elif n in ("Steel.005", "Steel.006"):
        # Deep Dark Gunmetal Inner Wheel Barrel & Hub (CRITICAL FIX: replaces pure white!)
        rebuild_pbr(m, color=(0.055, 0.065, 0.080), metallic=0.78, roughness=0.42)
    elif n == "Clipper.005":
        # M Performance Satin Crimson Red Brake Caliper
        rebuild_pbr(m, "BrakeCaliper", color=(0.74, 0.05, 0.08), metallic=0.40, roughness=0.30, coat=0.45)
    elif n in ("Tyre.005", "Rubber.001"):
        rebuild_pbr(m, color=(0.018, 0.020, 0.024), metallic=0.0, roughness=0.88)
    elif n == "Side wall.001":
        rebuild_pbr(m, color=(0.022, 0.024, 0.028), metallic=0.0, roughness=0.86,
                    tex_img=sidewall_img, tex_scale=1.0)
    elif n in ("BMW Logo", "Logo.002", "Logo Alpha.001"):
        rebuild_pbr(m, color=(0.95, 0.95, 0.95), metallic=0.18, roughness=0.22, coat=0.55,
                    tex_img=roundel_img, tex_scale=1.0)
    elif n == "BMW Logo Clear Plastic":
        rebuild_pbr(m, "BadgeClearCoat", color=(0.95, 0.97, 1.0), metallic=0.05, roughness=0.06, coat=0.8, alpha=0.14)
    elif n == "headlights":
        # VERIFIED ORIGINAL EMISSIVE (15.0): BMW Laserlight Ice-White / Cyan Angel Eye DRLs & Projectors!
        rebuild_pbr(m, "DRLWhite", color=(0.88, 0.98, 1.0), metallic=0.0, roughness=0.08,
                    emission=(0.76, 0.96, 1.0), em_strength=6.0)
    elif n == "Glass.001":
        # Inner headlight projector glass -> crystal transparent so DRLs shine cleanly through!
        rebuild_pbr(m, "HeadlightInnerLens", color=(0.82, 0.94, 1.0), metallic=0.04, roughness=0.04, coat=0.85, alpha=0.12)
    elif n == "Inner headlights":
        # Dark satin blue-graphite headlight inner housing/shroud (original emission=0)
        rebuild_pbr(m, color=(0.022, 0.036, 0.045), metallic=0.45, roughness=0.26)
    elif n == "Tail lights":
        # VERIFIED ORIGINAL EMISSIVE (15.0): Glowing Deep Crimson Ruby BMW M4 LED Taillight Bars!
        rebuild_pbr(m, "TaillightRed", color=(0.98, 0.02, 0.04), metallic=0.02, roughness=0.08,
                    emission=(1.0, 0.03, 0.05), em_strength=6.0)
    elif n == "Inner red Lights":
        # Deep ruby satin inner taillight reflector housing (original emission=0)
        rebuild_pbr(m, color=(0.14, 0.015, 0.02), metallic=0.35, roughness=0.26)
    elif n in ("Inner headlights darker", "Two light gains darker", "Jet Black", "Grills", "Wipers"):
        rebuild_pbr(m, color=(0.018, 0.021, 0.026), metallic=0.22, roughness=0.32, coat=0.35)
    elif n == "Material.022":
        rebuild_pbr(m, color=(0.68, 0.72, 0.78), metallic=0.95, roughness=0.06)
    else:
        rebuild_pbr(m, color=(0.06, 0.07, 0.085), metallic=0.45, roughness=0.30)

# Strip unused original bitmaps
for img in list(bpy.data.images):
    if img not in keep_images:
        bpy.data.images.remove(img)

# Keep SUBSURF fast & crisp
for o in bpy.data.objects:
    if o.type != "MESH":
        continue
    poly_count = len(o.data.polygons)
    has_wire = any(mod.type == "WIREFRAME" for mod in o.modifiers)
    for mod in o.modifiers:
        if mod.type == "SUBSURF":
            if has_wire or poly_count > 4000:
                mod.levels = 0
                mod.render_levels = 0
            else:
                mod.levels = min(mod.levels, 1)
                mod.render_levels = min(mod.render_levels, 1)

# Lightly optimize ultra-dense wheel meshes
for o in bpy.data.objects:
    if o.type == "MESH" and len(o.data.polygons) > 15000 and not any(m.type == "SUBSURF" for m in o.modifiers):
        dec = o.modifiers.new("WebOpt", "DECIMATE")
        dec.ratio = 0.42
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier="WebOpt")

bpy.ops.export_scene.gltf(
    filepath=dst,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_materials="EXPORT",
    export_image_format="AUTO",
    export_draco_mesh_compression_enable=False,
)
print(f"EXPORTED BMW M4 COMPETITION GLB: {dst} ({os.path.getsize(dst)/1024/1024:.2f} MB)")

