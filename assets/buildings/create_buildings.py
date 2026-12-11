"""Run in Blender's Scripting workspace. Creates a NEW scene; preserves existing scenes.
Designed for Blender 4.x/5.x. No external assets or dependencies.
"""
import bpy
import math
from pathlib import Path
from mathutils import Vector

# Set an absolute directory here if desired. Existing output files are never overwritten.
OUTPUT_DIR = Path.home() / 'Desktop' / 'BuildingPack'
EXPORT_GLB = True
RENDER_PREVIEW = False

scene = bpy.data.scenes.new('Building_Presentation')
bpy.context.window.scene = scene
scene.unit_settings.system = 'METRIC'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.render.resolution_x = 1600
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.world = bpy.data.worlds.new('Building_World')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.12, .16, .23, 1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value = .45

def material(name, color, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = .65
    p.inputs['Metallic'].default_value = metal
    return m

wall = material('Slate blue | wall', (.17, .23, .33))
trim = material('Pale concrete | trim', (.47, .57, .69))
dark = material('Deep navy | recess', (.055, .085, .13))
glass = material('Opaque blue | window', (.24, .53, .72), .25)
cream = material('Warm plaster | house', (.70, .66, .55))
roofmat = material('Muted terracotta | roof', (.39, .19, .15))
teal = material('Desaturated teal | base', (.13, .31, .32))
orange = material('Safety amber', (.95, .47, .10))
ground = material('Display ground', (.09, .12, .17))
current = None
root = None

def own(obj, name, mat):
    obj.name = name
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    current.objects.link(obj)
    obj.parent = root
    if mat:
        obj.data.materials.append(mat)
    return obj

def box(name, loc, size, mat, bevel=.045):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = own(bpy.context.object, name, mat)
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        b = obj.modifiers.new('Soft architectural edges', 'BEVEL')
        b.width = bevel
        b.segments = 2
        obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
    return obj

def cylinder(name, loc, radius, depth, mat, vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    return own(bpy.context.object, name, mat)

def start(name):
    global current, root
    current = bpy.data.collections.new(name)
    scene.collection.children.link(current)
    root = bpy.data.objects.new(name + '_ROOT', None)
    current.objects.link(root)
    root['role'] = 'Building'
    root['asset_id'] = name
    root['front'] = '-Y'
    root['units'] = 'meters'
    return current, root

def window(x, y, z, width=1.3, height=.95, side=False):
    # The opaque pane lies in front of a dark recess; separate thin frame rails.
    def part(n, dx, dz, w, h, depth, mat):
        loc = (x, y+dx, z+dz) if side else (x+dx, y, z+dz)
        size = (depth, w, h) if side else (w, depth, h)
        return box(n, loc, size, mat, .018)
    part('Window recess', 0, 0, width+.14, height+.14, .10, dark)
    # Offset along outward normal so panes and frames never coincide.
    normal = 1 if side else -1
    pane = part('Blue window pane', 0, 0, width-.08, height-.08, .11, glass)
    pane.location[0 if side else 1] += normal*.055
    for dx in (-width/2, width/2):
        rail = part('Window jamb', dx, 0, .085, height+.12, .18, trim)
        rail.location[0 if side else 1] += normal*.06
    for dz in (-height/2, height/2):
        rail = part('Window sill / lintel', 0, dz, width+.08, .085, .18, trim)
        rail.location[0 if side else 1] += normal*.06
    for dx in (-width/6, width/6):
        rail = part('Window mullion', dx, 0, .055, height, .15, trim)
        rail.location[0 if side else 1] += normal*.075

def parapet(w, d, z):
    for y in (-d/2, d/2):
        box('Roof parapet', (0,y,z), (w+.2,.18,.32), trim)
    for x in (-w/2, w/2):
        box('Roof parapet', (x,0,z), (.18,d,.32), trim)

assets = []

# Reference-inspired three-story city building.
c, r = start('building_urban'); assets.append((c,r,-0.5))
box('Foundation', (0,0,.13), (4.4,3.9,.26), trim)
box('Ground floor', (0,0,.95), (4,3.5,1.65), cream)
box('Upper blue facade', (0,0,3.55), (4,3.5,3.55), wall)
for z in (1.82,3.48,5.32):
    box('Floor belt', (0,0,z), (4.16,3.66,.16), trim)
for z in (2.62,4.42):
    window(0,-1.80,z,3.35,.88)
    window(2.04,.40,z,1.45,.88,True)
box('Entrance recess',(0,-1.79,.92),(1.12,.12,1.48),dark)
box('Entrance glass',(0,-1.87,.94),(.88,.08,1.27),glass)
box('Entrance canopy',(0,-2.12,1.68),(4.35,1.08,.20),trim)
for x in (-1.89,1.89):
    box('Canopy column',(x,-2.5,.81),(.14,.14,1.62),wall)
parapet(4.12,3.62,5.51)
box('Skylight curb',(0,.25,5.65),(1.9,1.55,.35),dark)
box('Skylight rim',(0,.25,5.85),(1.96,1.61,.12),trim)
box('Skylight glass',(0,.25,5.92),(1.72,1.37,.06),glass)
for y in (-.16,.25,.66):
    box('Skylight bar',(0,y,5.96),(1.75,.055,.06),wall)
for x in (-1.35,-1.07):
    cylinder('Roof vent',(x,.85,5.79),.105,.65,trim)
    cylinder('Vent cap',(x,.85,6.13),.15,.10,wall)
cylinder('Facade rain pipe',(1.88,-1.89,2.7),.065,5.2,trim)
for z in (.5,1.8,3.3,4.8):
    cylinder('Pipe collar',(1.88,-1.89,z),.095,.10,wall)

# Compact house with a true pitched roof and a covered porch.
c, r = start('building_house'); assets.append((c,r,-7))
box('House plinth',(0,0,.15),(4.5,3.8,.30),trim)
box('House walls',(0,0,1.52),(4.1,3.4,2.55),cream)
verts = [(-2.05,-1.7,2.79),(2.05,-1.7,2.79),(0,-1.7,3.92),
         (-2.05,1.7,2.79),(2.05,1.7,2.79),(0,1.7,3.92)]
mesh = bpy.data.meshes.new('Gable geometry')
mesh.from_pydata(verts, [], [(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)])
mesh.update()
gable = bpy.data.objects.new('Plaster gables',mesh); current.objects.link(gable)
gable.parent = root; mesh.materials.append(cream)
angle = math.atan2(1.13,2.05)
for sign in (-1,1):
    panel = box('Pitched roof',(sign*1.12,0,3.36),(2.62,3.95,.16),roofmat)
    panel.rotation_euler.y = sign*angle
    for y in (-1.85,-.95,0,.95,1.85):
        seam = box('Roof standing seam',(sign*1.12,y,3.46),(2.62,.035,.035),roofmat,.008)
        seam.rotation_euler.y = sign*angle
box('Roof ridge',(0,0,4.01),(.18,4.0,.18),roofmat)
box('Chimney',(1.15,.65,3.78),(.45,.48,1.15),wall)
box('Chimney cap',(1.15,.65,4.4),(.60,.63,.14),trim)
window(-1.15,-1.75,1.65,1.1,1.05)
window(1.15,-1.75,1.65,1.1,1.05)
window(2.10,.3,1.65,1.4,1.05,True)
box('Front door',(0,-1.76,1.1),(.75,.13,1.7),teal)
box('Door handle',(.25,-1.85,1.05),(.05,.06,.14),orange,.01)
box('Porch deck',(0,-2.12,.25),(2.35,.92,.24),trim)
box('Porch canopy',(0,-2.15,2.3),(2.6,1.08,.16),roofmat)
for x in (-1.1,1.1):
    box('Porch post',(x,-2.52,1.25),(.11,.11,2.05),teal)
for i in range(2):
    box('Entry step',(0,-2.78-i*.23,.16-i*.065),(1.25,.3,.12),trim)

# Research / operations base with armored panels, hangar and communications mast.
c, r = start('building_base'); assets.append((c,r,7))
box('Base foundation',(0,0,.16),(6.4,4.9,.32),trim)
box('Operations shell',(0,0,1.42),(5.8,4.3,2.5),teal)
for x in (-2.65,-1.75,1.75,2.65):
    box('Armored facade rib',(x,-2.2,1.48),(.13,.18,2.48),trim)
box('Hangar surround',(0,-2.2,1.32),(2.7,.18,2.28),dark)
box('Hangar door',(0,-2.32,1.27),(2.38,.12,2.08),wall)
for z in (.45,.75,1.05,1.35,1.65,1.95):
    box('Hangar horizontal seam',(0,-2.39,z),(2.3,.03,.035),trim,.005)
box('Amber lintel',(0,-2.4,2.44),(2.8,.13,.14),orange)
window(2.96,.25,1.55,2.2,.7,True)
box('Roof cap',(0,0,2.78),(6.05,4.55,.22),trim)
box('Control room',(1,.5,3.38),(2.9,2.7,1.02),wall)
window(1,-.90,3.42,2.55,.55)
window(2.5,.55,3.42,1.85,.55,True)
box('Control room roof',(1,.5,3.96),(3.13,2.92,.18),trim)
for x in (-1.9,-1.25):
    box('Vent housing',(x,.8,3.04),(.46,1.35,.40),dark)
    for y in (.3,.55,.8,1.05,1.3):
        box('Vent louver',(x,y,3.27),(.47,.055,.055),trim,.008)
cylinder('Mast foot',(-2,-1.05,2.98),.24,.25,wall)
cylinder('Communications mast',(-2,-1.05,4.18),.065,2.25,trim)
box('Antenna cross arm',(-2,-1.05,4.9),(1.1,.07,.07),trim)
for x in (-2.48,-2,-1.52):
    cylinder('Antenna element',(x,-1.05,5.04),.027,.48,trim,8)
cylinder('Amber beacon',(1,.5,4.15),.12,.23,orange)
for x in (-2.6,2.6):
    cylinder('Entry bollard',(x,-2.8,.52),.12,.74,wall)
    cylinder('Bollard amber band',(x,-2.8,.72),.125,.13,orange)

# Dedicated presentation collection: never included in model exports.
current = bpy.data.collections.new('Presentation'); scene.collection.children.link(current)
root = None
box('Backdrop',(0,0,-.16),(24,17,.24),ground,.10)
bpy.ops.object.camera_add(location=(16,-25,19))
camera = own(bpy.context.object,'Presentation camera',None)
camera.rotation_euler = (Vector((0,0,2))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'; camera.data.ortho_scale = 24
scene.camera = camera
for loc, energy, size in [((1,-9,15),2200,9),((-10,-2,8),1500,7),((6,8,12),2600,8)]:
    bpy.ops.object.light_add(type='AREA', location=loc)
    lamp = own(bpy.context.object,'Studio softbox',None)
    lamp.data.energy = energy; lamp.data.shape = 'DISK'; lamp.data.size = size
    lamp.rotation_euler = (Vector((0,0,2))-lamp.location).to_track_quat('-Z','Y').to_euler()

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
def unique_path(name):
    p = OUTPUT_DIR / name
    n = 1
    while p.exists():
        p = OUTPUT_DIR / (Path(name).stem + '_' + str(n) + Path(name).suffix)
        n += 1
    return p

errors = []
for collection, asset_root, offset in assets:
    # Export at ground-centered origin before arranging the presentation.
    if EXPORT_GLB:
        bpy.ops.object.select_all(action='DESELECT')
        for obj in collection.objects:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = asset_root
        try:
            bpy.ops.export_scene.gltf(filepath=str(unique_path(collection.name+'.glb')),
                export_format='GLB', use_selection=True, export_apply=True,
                export_animations=False, export_extras=True)
        except Exception as exc:
            errors.append(collection.name + ': ' + str(exc))
    asset_root.location.x = offset

bpy.ops.object.select_all(action='DESELECT')
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
        area.spaces.active.shading.color_type = 'MATERIAL'
# Save a copy, so the user's current file path remains unchanged.
bpy.ops.wm.save_as_mainfile(filepath=str(unique_path('building_pack.blend')), copy=True)
if RENDER_PREVIEW:
    scene.render.filepath = str(unique_path('building_preview.png'))
    bpy.ops.render.render(write_still=True)
print('Building pack saved to:', OUTPUT_DIR)
if errors:
    raise RuntimeError('Scene saved, but some GLB exports failed: ' + '; '.join(errors))
