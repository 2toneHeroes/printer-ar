"""printers.json の寸法(mm)から実寸の GLB / USDZ を作る。
blender -b --factory-startup -P tools/build_models.py
座標: X=左右, -Y=正面, Z=上。原点は本体の底面中央。"""
import bpy, json, math, os
from mathutils import Vector
DOCS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")
OUT = os.path.join(DOCS, "models")
COL = {  # 色(linear), 粗さ, 不透明度
 "shell": ((.23,.24,.25),.55,1), "dark": ((.025,.028,.032),.4,1), "glass": ((.05,.06,.07),.12,1),
 "light": ((.62,.63,.64),.5,1), "bed": ((.30,.22,.10),.6,1), "screen": ((.10,.42,.40),.3,1),
 "lid": ((.10,.11,.12),.15,.45), "s1": ((.75,.12,.06),.5,1), "s2": ((.85,.55,.05),.5,1),
 "s3": ((.05,.35,.55),.5,1), "s4": ((.7,.7,.68),.5,1), "zone": ((1,.27,.02),.6,1)}
mats, objs = {}, []

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats.clear(); objs.clear()

def mat(n):
    if n not in mats:
        c, r, a = COL[n]
        m = bpy.data.materials.new(n); m.use_nodes = True
        b = next(x for x in m.node_tree.nodes if x.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = (*c, 1)
        b.inputs["Roughness"].default_value = r
        b.inputs["Alpha"].default_value = a
        if a < 1: m.surface_render_method = "BLENDED"
        mats[n] = m
    return mats[n]

def finish(o, m, bevel=0):
    if bevel:
        bpy.context.view_layer.objects.active = o
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel/1000; b.segments = 2
        bpy.ops.object.modifier_apply(modifier="b")
    o.data.materials.append(mat(m)); objs.append(o)

def box(x0, x1, y0, y1, z0, z1, m, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    s = Vector((x1-x0, y1-y0, z1-z0))/1000; c = Vector((x0+x1, y0+y1, z0+z1))/2000
    for v in o.data.vertices: v.co = Vector(a*b for a, b in zip(v.co, s)) + c
    finish(o, m, bevel)

def spool(cx, cy, cz, r, w, m):
    """軸がX方向のスプール"""
    for rr, ww, mm in ((r, 4, "dark"), (r*.86, w-8, m), (r, 4, "dark")):
        dx = 0 if mm != "dark" else (w/2-2)*(-1 if not getattr(spool, "f", 0) else 1)
        if mm == "dark": spool.f = 1-getattr(spool, "f", 0)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=rr/1000, depth=ww/1000,
            location=((cx+dx)/1000, cy/1000, cz/1000), rotation=(0, math.pi/2, 0))
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        finish(bpy.context.object, mm)

def core(W, D, H):
    x, y = W/2, D/2
    box(-x+2, x-2, -y+8, y, 0, H, "shell", 14)  # 側面パネルと面が重ならないよう2mm内側
    box(-x+22, x-22, -y+2, -y+12, 60, H-75, "glass", 3)       # 正面扉
    box(-x+34, -x+44, -y, -y+6, H*.42, H*.58, "light", 2)      # 取っ手
    box(x-150, x-30, -y+3, -y+12, H-62, H-16, "screen", 3)     # 画面
    for s in (-1, 1):
        a, b = sorted((s*x, s*(x-6)))
        box(a, b, -y+60, y-60, 90, H-90, "dark")               # 側面パネル

def bedslinger(W, D, H, mini):
    x, y = W/2, D/2
    box(-x, x, -y+20, y, 0, 75, "light", 12)
    box(x-120, x-25, -y, -y+26, 12, 66, "screen", 4)
    b = W*(.32 if mini else .34)
    box(-b, b, -y+15, y-15, 84, 96, "bed", 3)
    box(-b*.5, b*.5, -y+40, y-40, 74, 85, "dark")
    cols = [x-62] if mini else [-x+8, x-62]
    for c in cols: box(c, c+54, y-130, y-60, 60, H, "light", 10)
    if not mini: box(-x+8, x-8, y-125, y-65, H-45, H, "light", 10)
    z = H*.62
    box(-x+8, x-8, y-160, y-128, z-22, z+22, "dark", 5)
    box(-45, 35, y-215, y-158, z-55, z+60, "shell", 8)

def ams(a, x, y, z):
    """x,y=中心, z=底"""
    W, D, H = a["size"]; hx, hy = W/2, D/2
    if a["type"] == "lite":
        box(x-hx, x+hx, y-hy, y+hy, 0, 22, "light", 8)
        box(x-14, x+14, y-45, y+45, 15, H-40, "light", 6)
        r = 97
        for i, (dy, up) in enumerate(((-1, 0), (1, 0), (-1, 1), (1, 1))):
            spool(x+(-1 if up else 1)*58, y+dy*(hy-r), H-r if up else 24+r, r, 66, f"s{i+1}")
        return
    base = H*(.42 if a["type"] == "dome" else .5)
    box(x-hx, x+hx, y-hy, y+hy, z, z+base, "shell", 12)
    box(x-hx+20, x+hx-20, y-hy-1+3, y-hy+8, z+base*.25, z+base*.75, "dark", 2)
    box(x-hx+6, x+hx-6, y-hy+6, y+hy-6, z+base-4, z+H, "lid", 26)
    n = 4; pitch = (W-50)/n; r = min(98, (hy-14), (H-14)*.5)
    rows = [y] if D < 420 else [y-hy/2+4, y+hy/2-4]
    for ry in rows:
        rr = min(r, hy-14 if len(rows) == 1 else hy/2-8)
        for i in range(n):
            spool(x-hx+25+pitch*(i+.5), ry, z+H-8-rr, rr, min(66, pitch-8), f"s{i+1}")

def zone(x0, x1, y0, y1, h):
    """必要スペースの枠線。外側の面が寸法と一致する"""
    t = 7
    for z in (0, h-t):
        for yy in (y0, y1-t): box(x0, x1, yy, yy+t, z, z+t, "zone")
        for xx in (x0, x1-t): box(xx, xx+t, y0, y1, z, z+t, "zone")
    for xx in (x0, x1-t):
        for yy in (y0, y1-t): box(xx, xx+t, yy, yy+t, 0, h, "zone")

def pack_usdz(f):
    """Blenderの書き出しは固定値の透明度を落とすので、書き戻してからUSDZにまとめる"""
    from pxr import Usd, UsdShade, UsdUtils, Sdf
    st = Usd.Stage.Open(f+".usdc")
    for p in st.Traverse():
        a = COL.get(p.GetParent().GetName(), (0, 0, 1))[2]
        if p.IsA(UsdShade.Shader) and a < 1:
            UsdShade.Shader(p).CreateInput("opacity", Sdf.ValueTypeNames.Float).Set(a)
    st.GetRootLayer().Save(); del st
    assert UsdUtils.CreateNewUsdzPackage(Sdf.AssetPath(f+".usdc"), f+".usdz")
    os.remove(f+".usdc")

def build(p, combo, space):
    reset()
    W, D, H = p["body"]; a = p["ams"]
    core(W, D, H) if p["kind"] == "core" else bedslinger(W, D, H, p["kind"] == "mini")
    x0, x1, y0, y1, h = -W/2, W/2, -D/2, D/2, H
    if combo:
        aw, ad, ah = a["size"]
        if a["pos"] == "top":
            ams(a, 0, 0, H); h = H+ah
        else:
            ax = W/2+a["gap"]+aw/2
            ams(a, ax, 0, 0); x1 = ax+aw/2; h = max(H, ah)
            y0, y1 = min(y0, -ad/2), max(y1, ad/2)
    want = [x1-x0, y1-y0, h]
    if space:
        s = p["space"]
        # 奥行の余白は本体が基準。AMSの方が張り出す場合はそちらに合わせる
        zy0, zy1 = min(y0, -D/2-s["front"]), max(y1, D/2+s["back"])
        # 上置きAMSの上余白はふたの開閉分なので、本体のみの時は付けない
        top = 0 if (a["pos"] == "top" and not combo) else s["top"]
        zone(x0-s["side"], x1+s["side"], zy0, zy1, h+top)
        want = [x1-x0+2*s["side"], zy1-zy0, h+top]
    # 寸法検証: 0.5mm以上ずれたら止める
    pts = [v.co for o in objs for v in o.data.vertices]
    got = [(max(q[i] for q in pts)-min(q[i] for q in pts))*1000 for i in range(3)]
    assert all(abs(g-w) < .5 for g, w in zip(got, want)), (p["id"], combo, space, got, want)
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); bpy.context.object.name = "printer"
    name = f'{p["id"]}-{"combo" if combo else "solo"}{"-space" if space else ""}'
    f = os.path.join(OUT, name)
    bpy.ops.export_scene.gltf(filepath=f+".glb", export_format="GLB")
    bpy.ops.wm.usd_export(filepath=f+".usdc", convert_orientation=True,
        export_global_forward_selection="NEGATIVE_Z", export_global_up_selection="Y",
        export_animation=False, export_lights=False, export_cameras=False, convert_world_material=False)
    pack_usdz(f)
    return name, [round(w) for w in want]

# 引数(-- h3c p3c ...)で機種を絞れる。寸法は機種ごとに書き出し build.sh がまとめる
import sys
only = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
for p in json.load(open(os.path.join(DOCS, "printers.json"), encoding="utf-8")):
    if only and p["id"] not in only: continue
    sizes = dict(build(p, c, s) for c in (0, 1) for s in (0, 1))
    json.dump(sizes, open(os.path.join(OUT, p["id"]+".size.json"), "w"))
    print("DONE", p["id"])
