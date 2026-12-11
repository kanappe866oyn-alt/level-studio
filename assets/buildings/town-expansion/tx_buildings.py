"""The three building designs. Each builder returns (Model, info) in a local frame;
the caller recentres the model and applies the same shift to `info`."""
import numpy as np

from tx_geom import Model, Face, window, door, gable_roof


def mats(wall, roof, base, wood, glass='#4f6670', **extra):
    m = {
        'wall_plaster': dict(color=wall, rough=0.95, role='wall'),
        'roof_tile': dict(color=roof, rough=0.9, role='roof'),
        'base_stone': dict(color=base, rough=0.95, role='base'),
        'frame_wood': dict(color=wood, rough=0.85, role='frame/wood'),
        'window_glass': dict(color=glass, rough=0.35, role='window'),
    }
    for k, (c, role) in extra.items():
        m[k] = dict(color=c, rough=0.9, role=role)
    return m


# ---------------------------------------------------------------------------
def shop_house():
    M = Model('shop_house_two_story', mats(
        '#d9cbb0', '#94604a', '#9b9588', '#6a4a33',
        door_paint=('#486e70', 'door/shutter paint'), awning_red=('#a14a3d', 'awning stripe'),
        awning_cream=('#e3d9bc', 'awning stripe / sign')))
    W, D, PH = 4.2, 4.5, 0.25
    EAVE, SLOPE = 6.4, 2.3 / 4.5
    FR, BK, RT, LF = Face('front', D), Face('back', D), Face('right', W), Face('left', W)

    M.box('Plinth', 'base_stone', -W - .1, W + .1, 0, PH, -D - .1, D + .1)
    M.box('Walls', 'wall_plaster', -W, W, PH, EAVE, -D, D)
    for sx in (-1, 1):                                       # stone quoins on the corners
        for sz in (-1, 1):
            xa, xb = sorted((sx * (W - .35), sx * (W + .05)))
            za, zb = sorted((sz * (D - .35), sz * (D + .05)))
            M.box('Quoins', 'base_stone', xa, xb, PH, EAVE, za, zb)
    M.box('Trim', 'frame_wood', -W - .06, W + .06, 3.25, 3.4, -D - .06, D + .06)      # belt course
    # roof: ridge along X, eaves face front and back
    gable_roof(M, 'x', 0, D, EAVE, SLOPE, -W, W, 0.55, 0.5)
    # shop front -------------------------------------------------------
    M.box('Shop front', 'frame_wood', -3.6, 1.5, PH, 1.15, D, D + .06)                # riser panel
    FR.box(M, 'Shop front', 'frame_wood', -3.6, -3.5, 1.15, 2.85, 0, .12)
    FR.box(M, 'Shop front', 'frame_wood', 1.4, 1.5, 1.15, 2.85, 0, .12)
    FR.box(M, 'Shop front', 'frame_wood', -3.6, 1.5, 2.75, 2.85, 0, .12)
    FR.box(M, 'Shop front', 'frame_wood', -3.7, 1.6, 1.07, 1.15, 0, .2)               # counter sill
    FR.box(M, 'Shop front', 'window_glass', -3.5, 1.4, 1.15, 2.75, 0, .03)
    for x in (-1.87, -0.23):
        FR.box(M, 'Shop front', 'frame_wood', x - .03, x + .03, 1.15, 2.75, 0, .09)
    FR.box(M, 'Shop front', 'frame_wood', -3.5, 1.4, 1.95, 1.99, 0, .08)
    door(M, FR, 2.9, PH, 1.3, 2.3, 'door_paint')
    # fascia sign
    FR.box(M, 'Sign', 'frame_wood', -3.8, 1.1, 3.4, 3.85, .06, .14)
    FR.box(M, 'Sign', 'awning_cream', -3.65, .95, 3.48, 3.77, .14, .16)
    FR.box(M, 'Sign', 'door_paint', -3.3, .6, 3.58, 3.67, .16, .18)
    # striped awning, high at the wall, valance at the outer edge
    for i in range(13):
        x0 = -3.9 + i * .6
        mat = 'awning_red' if i % 2 == 0 else 'awning_cream'
        M.extrude('Awning', mat, [(D, 3.12), (D + 1.3, 2.82), (D + 1.3, 2.87), (D, 3.17)], x0, x0 + .6, 'x')
        M.box('Awning', mat, x0, x0 + .6, 2.55, 2.87, D + 1.27, D + 1.31)
    for x in (-3.9, 3.84):
        M.extrude('Awning', 'frame_wood', [(D, 2.62), (D + 1.2, 2.84), (D + 1.2, 2.9), (D, 2.7)], x, x + .06, 'x')
    # front steps (two risers of 0.125 up to the 0.25 plinth)
    M.box('Entry steps', 'base_stone', 2.0, 3.8, 0, .125, D + .1, D + .75)
    # upper floor
    for x in (-2.6, 2.6):
        window(M, FR, x, 5.05, 1.2, 1.5, shutter='door_paint')
    door(M, FR, 0, 4.3, 1.2, 1.9, 'window_glass', part='Balcony', glass_panel=False)
    M.box('Balcony', 'frame_wood', -1.4, 1.4, 4.12, 4.28, D, D + .95)
    for x in (-1.2, 1.2):
        M.extrude('Balcony', 'frame_wood', [(D, 3.75), (D + .8, 4.12), (D, 4.12)], x - .04, x + .04, 'x')
    M.box('Balcony', 'frame_wood', -1.4, 1.4, 5.12, 5.2, D + .88, D + .95)
    for x in (-1.4, 1.4):
        M.box('Balcony', 'frame_wood', x - .04, x + .04, 5.12, 5.2, D, D + .95)
        M.box('Balcony', 'frame_wood', x - .04, x + .04, 4.28, 5.12, D + .87, D + .95)
    for i in range(1, 10):
        M.box('Balcony', 'frame_wood', -1.4 + i * .28 - .02, -1.4 + i * .28 + .02, 4.28, 5.12, D + .9, D + .93)
    for sx in (-1.4, 1.4):
        for z in (D + .3, D + .6):
            M.box('Balcony', 'frame_wood', sx - .02, sx + .02, 4.28, 5.12, z - .02, z + .02)
    # sides
    for u in (-1.8, 1.8):
        window(M, RT, u, 1.9, 1.1, 1.3)
        window(M, RT, u, 5.0, 1.1, 1.3)
    window(M, RT, 0, 7.3, .7, .6, mull='louvre', sill=False)
    window(M, LF, -2.2, 1.9, 1.1, 1.3)
    window(M, LF, 2.0, 1.9, 1.1, 1.3)
    window(M, LF, -1.8, 5.0, 1.1, 1.3)
    window(M, LF, 1.8, 5.0, 1.1, 1.3)
    M.box('Chimney', 'base_stone', -W - .55, -W, 0, 9.2, -.45, .45)                    # exterior stack
    M.box('Chimney', 'base_stone', -W - .65, -W + .1, 9.2, 9.4, -.55, .55)
    # back
    door(M, BK, 2.4, PH, 1.0, 2.2, 'door_paint', part='Back door')
    M.box('Back door', 'base_stone', -3.1, -1.7, 0, .125, -D - .1, -D - .65)
    M.extrude('Back door', 'roof_tile', [(-D, 3.0), (-D - 1.2, 2.75), (-D - 1.2, 2.88), (-D, 3.13)], -3.25, -1.55, 'x')
    for x in (-3.15, -1.65):
        M.extrude('Back door', 'frame_wood', [(-D, 2.55), (-D - 1.0, 2.72), (-D - 1.0, 2.8), (-D, 2.64)], x - .04, x + .04, 'x')
    window(M, BK, -1.4, 1.9, 1.4, 1.3)
    window(M, BK, -3.3, 1.9, 1.0, 1.3)
    for u in (-2.6, 0, 2.6):
        window(M, BK, u, 5.05, 1.2, 1.4)
    # shop props kept to a barrel and two crates beside the display window
    M.cyl('Shop props', 'frame_wood', -3.5, D + .75, 0, .85, .32)
    M.box('Shop props', 'frame_wood', -2.9, -2.25, 0, .55, D + .5, D + 1.05)
    M.box('Shop props', 'frame_wood', -2.8, -2.3, .55, 1.0, D + .55, D + 1.0)

    info = dict(
        label_ja='店舗付き住宅', front_wall_z=D, door_u=2.9, door_w=1.3, door_h=2.3, floor_y=PH,
        steps=[dict(top=.125, z0=D + .1, z1=D + .75, x0=2.0, x1=3.8)],
        overhang_bottom=2.55, plinth=(-W - .1, W + .1, -D - .1, D + .1),
        approach_z=D, notes='side-gable (ridge along X): street frontage is the long eave side')
    return M, info


# ---------------------------------------------------------------------------
def machiya():
    M = Model('machiya_townhouse', mats(
        '#cfc7b6', '#5a5f66', '#8f8a80', '#4b3526',
        door_paint=('#5b4634', 'door leaf'), noren_cloth=('#8f4a3e', 'noren curtain')))
    W, D, PH = 2.5, 5.0, 0.3
    EAVE, SLOPE = 5.9, 0.75
    FR, BK, RT, LF = Face('front', D), Face('back', D), Face('right', W), Face('left', W)

    M.box('Plinth', 'base_stone', -W - .1, W + .1, 0, PH, -D - .1, D + .1)
    M.box('Walls', 'wall_plaster', -W, W, PH, EAVE, -D, D)
    # dark board wainscot on the long sides and the back
    for F, a, b in ((LF, -D, D), (RT, -D, D), (BK, -W, W)):
        F.box(M, 'Wainscot', 'frame_wood', a, b, PH, 1.25, 0, .05)
    M.box('Trim', 'frame_wood', -W - .06, W + .06, 3.1, 3.4, -D - .06, D + .06)
    gable_roof(M, 'z', 0, W, EAVE, SLOPE, -D, D, 0.6, 0.6, ribs=0.55)
    # front: koshi lattice, door with noren
    door(M, FR, -1.1, PH, 1.2, 2.25, 'door_paint', glass_panel=False)
    FR.box(M, 'Lattice', 'window_glass', .25, 2.25, .95, 2.65, 0, .03)
    for r in (.95 - .07, 2.65):
        FR.box(M, 'Lattice', 'frame_wood', .15, 2.35, r, r + .07, 0, .12)
    for u in (.15, 2.28):
        FR.box(M, 'Lattice', 'frame_wood', u, u + .07, .88, 2.72, 0, .12)
    n = 16
    for i in range(n):
        u = .3 + i * (1.9 / (n - 1))
        FR.box(M, 'Lattice', 'frame_wood', u - .022, u + .022, 1.02, 2.65, .03, .10)
    FR.box(M, 'Lattice', 'frame_wood', .25, 2.25, 1.78, 1.82, .03, .09)
    for sx in (-1, 1):                                       # noren: two cloth flaps
        FR.box(M, 'Noren', 'noren_cloth', -1.1 + (.03 if sx > 0 else -.58), -1.1 + (.58 if sx > 0 else -.03), 1.7, 2.45, .15, .17)
    M.box('Entry steps', 'base_stone', -1.9, -.3, 0, .15, D + .1, D + .55)
    # hisashi: low tiled canopy over the ground floor
    M.extrude('Hisashi', 'roof_tile', [(D, 3.6), (D + .9, 3.32), (D + .9, 3.44), (D, 3.72)], -2.9, 2.9, 'x')
    M.box('Hisashi', 'frame_wood', -2.9, 2.9, 3.28, 3.44, D + .84, D + .9)
    for x in (-2.2, 2.2):
        M.extrude('Hisashi', 'frame_wood', [(D, 2.9), (D + .8, 3.3), (D + .8, 3.38), (D, 3.0)], x - .05, x + .05, 'x')
    # projecting bay window on the second floor
    M.box('Bay window', 'frame_wood', -1.25, 1.25, 3.82, 5.45, D, D + .65)
    M.extrude('Bay window', 'roof_tile', [(D, 5.78), (D + .95, 5.5), (D + .95, 5.62), (D, 5.9)], -1.45, 1.45, 'x')
    FR.box(M, 'Bay window', 'window_glass', -1.1, 1.1, 4.08, 5.2, .65, .68)
    for u in (-.37, .37):
        FR.box(M, 'Bay window', 'frame_wood', u - .035, u + .035, 4.0, 5.3, .65, .74)
    FR.box(M, 'Bay window', 'frame_wood', -1.15, 1.15, 4.6, 4.65, .65, .72)
    for s in (-1, 1):                                        # side glass of the bay
        M.box('Bay window', 'window_glass', s * 1.25, s * 1.28, 4.08, 5.2, D + .15, D + .5)
    for x in (-1.9, 1.9):
        window(M, FR, x, 4.65, .6, .9, mull='vert')
    window(M, FR, 0, 6.55, .8, .65, mull='louvre', sill=False)
    # long sides (windows at the first floor sit above the wainscot)
    for u in (-3.2, -.4, 3.0):
        window(M, LF, u, 2.05, .9, .8, mull='vert')
    for u in (-3.0, 1.6):
        window(M, LF, u, 4.65, 1.1, 1.0)
    for u in (-3.6, -1.2):
        window(M, RT, u, 2.05, .9, .8, mull='vert')
    for u in (-3.4, 2.0):
        window(M, RT, u, 4.65, 1.1, 1.0)
    # side lean-to (storage) on the right, towards the back
    ax1, az0, az1 = 4.1, -4.4, -0.6
    M.box('Annex', 'base_stone', W, ax1 + .1, 0, PH, az0 - .1, az1 + .1)
    M.box('Annex', 'wall_plaster', W, ax1, PH, 2.75, az0, az1)
    M.extrude('Annex', 'roof_tile', [(W, 3.2), (ax1 + .35, 2.82), (ax1 + .35, 2.96), (W, 3.34)], az0 - .25, az1 + .25, 'z')
    AF = Face('front', az1)
    window(M, AF, (W + ax1) / 2, 1.8, .8, .9, part='Annex', mull='vert')
    ARt = Face('right', ax1)
    window(M, ARt, 2.5, 1.8, .9, .9, part='Annex', mull='vert')
    ARt.box(M, 'Annex', 'frame_wood', .8, 4.0, PH, 1.1, 0, .05)   # board panel beside the window
    ABk = Face('back', -az0)
    window(M, ABk, -3.3, 1.8, .8, .9, part='Annex', mull='vert')
    # back: balcony with posts to the ground, door and window below
    BD = 0.8
    M.box('Balcony', 'frame_wood', -2.15, 2.15, 3.4, 3.56, -D, -D - BD)
    for x in (-2.05, 2.05):
        M.box('Balcony', 'frame_wood', x - .05, x + .05, 0, 4.5, -D - BD + .05, -D - BD + .15)
    M.box('Balcony', 'frame_wood', -2.15, 2.15, 4.4, 4.5, -D - BD, -D - BD + .1)
    for x in (-2.15, 2.15):
        M.box('Balcony', 'frame_wood', x - .05, x + .05, 3.56, 4.5, -D - BD, -D)
    for i in range(1, 23):
        M.box('Balcony', 'frame_wood', -2.1 + i * .18 - .02, -2.1 + i * .18 + .02, 3.56, 4.4, -D - BD + .05, -D - BD + .09)
    for z in (-D - .3, -D - .55):
        for x in (-2.15, 2.15):
            M.box('Balcony', 'frame_wood', x - .02, x + .02, 3.56, 4.4, z - .02, z + .02)
    window(M, BK, 0, 4.55, 1.8, 1.9, part='Balcony door', mull='vert', sill=False)
    door(M, BK, -1.0, PH, 1.0, 2.2, 'door_paint', part='Back door')
    M.box('Back door', 'base_stone', -1.6, -.4, 0, .15, -D - .1, -D - .5)
    window(M, BK, 1.55, 1.9, 1.0, 1.0, part='Windows', mull='vert')
    window(M, BK, 0, 6.55, .8, .65, mull='louvre', sill=False)

    info = dict(
        label_ja='町家', front_wall_z=D, door_u=-1.1, door_w=1.2, door_h=2.25, floor_y=PH,
        steps=[dict(top=.15, z0=D + .1, z1=D + .55, x0=-1.9, x1=-.3)],
        overhang_bottom=3.26, plinth=(-W - .1, ax1 + .1, -D - .1, D + .1),
        approach_z=D, notes='tsuma-iri (gable to the street), narrow frontage with hisashi and bay window')
    return M, info


# ---------------------------------------------------------------------------
def warehouse():
    M = Model('small_warehouse_dock', mats(
        '#bfb59f', '#7a5c4a', '#8f8a7d', '#5e4630',
        door_paint=('#486e70', 'door/sliding door paint')))
    W, D, PH = 3.5, 4.0, 0.2
    EAVE, SLOPE = 4.8, 0.58
    FR, BK, RT, LF = Face('front', D), Face('back', D), Face('right', W), Face('left', W)

    M.box('Plinth', 'base_stone', -W - .05, W + .05, 0, PH, -D - .05, D + .05)
    M.box('Walls', 'wall_plaster', -W, W, PH, EAVE, -D, D)
    for F, a, b in ((FR, -W, W), (BK, -W, W), (RT, -D, D), (LF, -D, D)):     # rubble stone course
        F.box(M, 'Stone course', 'base_stone', a - .05, b + .05, PH, 1.1, 0, .06)
    M.box('Timber frame', 'frame_wood', -W - .08, W + .08, 3.2, 3.38, -D - .08, D + .08)
    M.box('Timber frame', 'frame_wood', -W - .08, W + .08, 4.55, EAVE, -D - .08, D + .08)
    for x in (-W, W):
        for z in (-D, D):
            M.box('Timber frame', 'frame_wood', x - .1, x + .1, PH, EAVE, z - .1, z + .1)
    for z in (-2.0, 0.0, 2.0):
        for x in (-W, W):
            M.box('Timber frame', 'frame_wood', x - .07, x + .07, 1.1, 4.55, z - .07, z + .07)
    for x in (-1.75, 1.75):
        M.box('Timber frame', 'frame_wood', x - .07, x + .07, 1.1, 4.55, -D - .07, -D + .07)
    gable_roof(M, 'z', 0, W, EAVE, SLOPE, -D, D, 0.5, 0.55, ribs=0.6)
    # loading dock ---------------------------------------------------------
    DOCK_Y = 1.1
    dx0, dx1, dz1 = -0.9, 3.4, D + 1.9
    M.box('Dock', 'base_stone', dx0, dx1, 0, DOCK_Y - .06, D, dz1)
    M.box('Dock', 'frame_wood', dx0 - .05, dx1 + .05, DOCK_Y - .06, DOCK_Y, D, dz1 + .05)
    for i in range(3):                                       # stairs down towards -x, 4 risers of 0.275
        h = DOCK_Y - .275 * (i + 1)
        M.box('Dock stairs', 'base_stone', dx0 - .3 * (i + 1), dx0 - .3 * i, 0, h, D + .5, D + 1.7)
    # big sliding door (dock level), one leaf slid across to show the opening
    FR.box(M, 'Dock door', 'window_glass', -.6, 3.0, DOCK_Y, DOCK_Y + 3.0, 0, .02)
    FR.box(M, 'Dock door', 'frame_wood', -.85, -.6, DOCK_Y, DOCK_Y + 3.45, 0, .16)
    FR.box(M, 'Dock door', 'frame_wood', 3.0, 3.25, DOCK_Y, DOCK_Y + 3.45, 0, .16)
    FR.box(M, 'Dock door', 'frame_wood', -.85, 3.25, DOCK_Y + 3.0, DOCK_Y + 3.45, 0, .2)
    FR.box(M, 'Dock door', 'door_paint', 1.2, 3.0, DOCK_Y, DOCK_Y + 3.0, .03, .11)
    FR.box(M, 'Dock door', 'door_paint', .3, 2.1, DOCK_Y, DOCK_Y + 3.0, .13, .21)
    for y in (DOCK_Y + .5, DOCK_Y + 2.45):
        FR.box(M, 'Dock door', 'frame_wood', .3, 3.0, y, y + .12, .21, .25)
    for u in (.5, .9, 1.6, 2.4, 2.8):
        FR.box(M, 'Dock door', 'frame_wood', u - .02, u + .02, DOCK_Y, DOCK_Y + 3.0, .21, .23)
    # dock canopy on two posts
    M.extrude('Dock canopy', 'roof_tile', [(D, 4.5), (dz1 + .5, 4.12), (dz1 + .5, 4.26), (D, 4.64)], dx0 - .3, dx1 + .3, 'x')
    for x in (dx0 + .1, dx1 - .1):
        M.box('Dock canopy', 'frame_wood', x - .09, x + .09, DOCK_Y, 4.2, dz1 + .25, dz1 + .43)
        M.extrude('Dock canopy', 'frame_wood', [(D, 3.3), (dz1 + .3, 4.1), (dz1 + .3, 4.25), (D, 3.5)], x - .05, x + .05, 'x')
    # hoist beam and loft door in the gable
    door(M, FR, 0, 5.05, 1.0, 1.15, 'door_paint', part='Loft door', glass_panel=False)
    M.box('Hoist', 'frame_wood', -.1, .1, 6.2, 6.4, D - .1, D + 1.45)
    M.cyl_x('Hoist', 'frame_wood', 6.05, D + 1.3, -.07, .07, .13)
    M.box('Hoist', 'frame_wood', -.012, .012, 4.9, 6.05, D + 1.28, D + 1.32)
    M.box('Hoist', 'frame_wood', -.07, .07, 4.8, 4.9, D + 1.23, D + 1.37)
    window(M, FR, -2.0, 2.65, 1.0, 1.0)
    # props on the dock: crates, a barrel, a pallet with sacks
    M.box('Dock props', 'frame_wood', 2.65, 3.3, DOCK_Y, DOCK_Y + .65, D + 1.1, D + 1.75)
    M.box('Dock props', 'frame_wood', 2.75, 3.25, DOCK_Y + .65, DOCK_Y + 1.1, D + 1.15, D + 1.65)
    M.cyl('Dock props', 'frame_wood', -.35, D + 1.45, DOCK_Y, DOCK_Y + .9, .33)
    M.box('Dock props', 'frame_wood', .6, 1.7, DOCK_Y, DOCK_Y + .12, D + .9, D + 1.8)
    M.box('Dock props', 'wall_plaster', .7, 1.2, DOCK_Y + .12, DOCK_Y + .5, D + 1.0, D + 1.7)
    M.box('Dock props', 'wall_plaster', 1.15, 1.65, DOCK_Y + .12, DOCK_Y + .5, D + 1.0, D + 1.7)
    # office annex (low shed roof) on the left, with the pedestrian door
    ax0, az0, az1 = -5.6, -3.6, 2.2
    M.box('Annex', 'base_stone', ax0 - .05, -W, 0, PH, az0 - .05, az1 + .05)
    M.box('Annex', 'wall_plaster', ax0, -W, PH, 3.3, az0, az1)
    M.extrude('Annex', 'roof_tile', [(-W, 3.9), (ax0 - .3, 3.42), (ax0 - .3, 3.56), (-W, 4.04)], az0 - .25, az1 + .3, 'z')
    AF = Face('front', az1)
    door(M, AF, -4.7, PH, 1.0, 2.2, 'door_paint')
    M.box('Entrance hood', 'frame_wood', -5.25, -4.15, 2.62, 2.74, az1, az1 + .65)
    for x in (-5.2, -4.2):
        M.extrude('Entrance hood', 'frame_wood', [(az1, 2.2), (az1 + .6, 2.62), (az1 + .6, 2.7), (az1, 2.32)], x - .03, x + .03, 'x')
    M.box('Entry steps', 'base_stone', -5.2, -4.2, 0, .1, az1 + .05, az1 + .5)
    ALf = Face('left', -ax0)
    window(M, ALf, -1.5, 1.9, .9, .9, part='Annex')
    window(M, ALf, .5, 1.9, .9, .9, part='Annex')
    window(M, Face('back', -az0), 4.7, 1.9, .9, .9, part='Annex')
    # right side and back
    for u in (-1.6, 1.6):
        window(M, RT, u, 3.95, .8, .55, mull='vert', sill=False)
    window(M, RT, 0, 2.2, 1.0, 1.0)
    door(M, BK, 0, PH, 1.0, 2.2, 'door_paint', part='Back door')
    M.box('Back door', 'base_stone', -.6, .6, 0, .1, -D - .05, -D - .5)
    for u in (-2.6, 2.6):
        window(M, BK, u, 2.6, .8, .8)
    window(M, BK, 0, 5.8, .8, .65, mull='louvre', sill=False)

    info = dict(
        label_ja='小さな倉庫', front_wall_z=az1, door_u=-4.7, door_w=1.0, door_h=2.2, floor_y=PH,
        steps=[dict(top=.1, z0=az1 + .05, z1=az1 + .5, x0=-5.2, x1=-4.2)],
        overhang_bottom=2.62, plinth=(ax0 - .05, W + .05, -D - .05, D + .05),
        approach_z=az1,
        secondary=dict(role='loading_dock', u=1.2, w=3.6, h=3.0, floor_y=DOCK_Y, wall_z=D,
                       stairs=dict(x0=dx0 - .9, x1=dx0, z0=D + .5, z1=D + 1.7, riser=.275, count=4),
                       dock=dict(x0=dx0, x1=dx1, z0=D, z1=dz1, top=DOCK_Y)),
        notes='main hall gable faces the street; pedestrian door sits on the lower annex, goods go through the raised dock door')
    return M, info


BUILDERS = {'shop_house_two_story': shop_house, 'machiya_townhouse': machiya, 'small_warehouse_dock': warehouse}
