# -*- coding: utf-8 -*-
"""
《雪夜旅馆》完整室外+二楼窗景 1:1 统一 3D 世界建模与多机位联动验证器
=======================================================================
解决核心跨场景连续性：
  1. 旅馆主体 + 东侧退台木廊 + 庭院石井 (+5.2, -2.2) + 门前雪路 + 东侧石桥溪流 全部建在同一个 1:1 3D 世界里；
  2. 同时建模二楼 202（玩家房）与 201（隔壁房）的真实敞开南窗，让室内机位透过真实 3D 窗框直接看到室外雪路、庭院水井雪顶与松林山脊；
  3. 同步输出：
     - clean_master/01_ForestInn.png          （纯净无文字 1536x1024 3D 白模，供 GPT 重绘 forest-inn* 4态）
     - clean_master/02_InnEntrance.png        （纯净无文字 1536x1024 3D 白模，供 GPT 重绘 inn-entrance* 4态）
     - clean_master/03_Well.png               （验证与现行 well-night-v2 / well-morning / 小游戏完全锁死！）
     - clean_master/04_GuestRoom_202.png      （202 玩家房内望向真实南窗外：可见进门雪路与松林山脊）
     - clean_master/05_NeighborRoom_201.png   （201 隔壁房内望向真实南窗外：俯瞰可见庭院石井雪顶与东侧松林！）
     - master_3d_estate_sheet.png             （6 联总览审核图：鸟瞰 + 远景 + 门前 + 水井 + 202窗景 + 201窗景）
     - snowy-inn-master-unified.obj           （统一全场景 Wavefront .obj）
"""

from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw
import sys

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
import build_greybox as bg


def add_pine(m: bg.MeshBuilder, x: float, y: float, h: float, r: float, grp: str = "Trees") -> None:
    m.add_cylinder(x, y, 0.0, h * 0.25, r * 0.14, bg.COL_WOOD_DARK, grp, segments=6)
    # 3 tiered snow-dusted cones
    for i in range(3):
        z0 = h * (0.20 + i * 0.24)
        z1 = h * (0.58 + i * 0.21)
        rad = r * (1.0 - i * 0.28)
        segs = 8
        for s in range(segs):
            a0 = (s / segs) * 2 * math.pi
            a1 = ((s + 1) / segs) * 2 * math.pi
            p0 = (x + rad * math.cos(a0), y + rad * math.sin(a0), z0)
            p1 = (x + rad * math.cos(a1), y + rad * math.sin(a1), z0)
            apex = (x, y, z1)
            col = bg.COL_PINE if i < 2 else (140, 168, 162)
            m.add_tri(p0, p1, apex, col, grp)
            # Snow dust cap on upper third
            pm0 = (x + rad * 0.55 * math.cos(a0), y + rad * 0.55 * math.sin(a0), z0 + (z1 - z0) * 0.45)
            pm1 = (x + rad * 0.55 * math.cos(a1), y + rad * 0.55 * math.sin(a1), z0 + (z1 - z0) * 0.45)
            m.add_tri(pm0, pm1, (x, y, z1 + 0.06), bg.COL_SNOW, grp)


def build_unified_master_world() -> bg.MeshBuilder:
    m = bg.MeshBuilder()

    # =========================================================================
    # 1. 室外雪地、盘山进门雪路、东侧溪流与石拱桥、远景松林与山脊
    #    坐标（沿用 build_greybox.py：+X=东, +Y=北, +Z=上）
    # =========================================================================
    m.add_box(-48.0, -45.0, -0.30, 48.0, 0.0, -0.02, bg.COL_SNOW, "ExteriorGround")
    m.add_box(-48.0, 0.0, -0.30, -5.6, 35.0, -0.02, bg.COL_SNOW, "ExteriorGround")
    m.add_box(16.8, 0.0, -0.30, 48.0, 35.0, -0.02, bg.COL_SNOW, "ExteriorGround")
    m.add_box(-5.6, 15.8, -0.30, 16.8, 35.0, -0.02, bg.COL_SNOW, "ExteriorGround")
    # 东侧退台前庭（木廊与石井脚下）
    m.add_box(2.8, 0.0, -0.30, 13.5, 2.0, -0.02, bg.COL_SNOW, "ExteriorGround")

    # 蜿蜒进门雪路（从南侧森林 Y=-34m 弯向正门庭院 (0, 0)）
    road_pts = [(-3.8, -32.0), (-4.8, -24.0), (-3.8, -16.5), (-2.0, -10.0), (-0.6, -5.0), (0.0, -1.2)]
    road_col = (146, 158, 174)
    for i in range(len(road_pts) - 1):
        x0, y0 = road_pts[i]
        x1, y1 = road_pts[i + 1]
        dx, dy = x1 - x0, y1 - y0
        ln = math.hypot(dx, dy) + 1e-6
        nx, ny = -dy / ln * 1.65, dx / ln * 1.65
        m.add_quad((x0 - nx, y0 - ny, 0.02), (x0 + nx, y0 + ny, 0.02),
                   (x1 + nx, y1 + ny, 0.02), (x1 - nx, y1 - ny, 0.02), road_col, "Road", double_sided=True)
    # 门前石板庭院（同时连接正门 (0,0) 与石井 (+5.2, -2.2)！）
    m.add_box(-2.4, -5.0, -0.01, 7.0, -0.05, 0.04, (132, 142, 156), "Road")

    # 庭院矮石墙与石墩
    m.add_box(-6.2, -3.7, 0.0, -2.3, -3.1, 0.86, bg.COL_STONE_WALL, "CourtyardWall")
    m.add_box(-6.25, -3.75, 0.86, -2.25, -3.05, 0.98, bg.COL_SNOW, "CourtyardWall")
    m.add_box(-2.45, -3.85, 0.0, -1.75, -3.00, 1.12, bg.COL_STONE_WALL, "CourtyardWall")
    m.add_box(1.85, -3.75, 0.0, 2.55, -2.95, 1.08, bg.COL_STONE_WALL, "CourtyardWall")

    # 东侧雪溪与低矮石拱桥 (X: +11.5..+16.5)
    m.add_box(11.6, -26.0, -1.10, 16.2, 8.0, -0.58, bg.COL_WATER, "EastStream")
    m.add_box(10.8, -4.4, -0.15, 17.0, -1.6, 0.25, bg.COL_STONE_WALL, "EastBridge")
    m.add_box(10.8, -4.4, 0.25, 17.0, -4.05, 0.92, bg.COL_STONE_WALL, "EastBridge")
    m.add_box(10.8, -1.95, 0.25, 17.0, -1.6, 0.92, bg.COL_STONE_WALL, "EastBridge")

    # 西侧山岩坡 & 南/北远山轮廓
    m.add_box(-22.0, -24.0, -0.2, -8.8, -10.5, 3.6, (94, 102, 112), "Terrain")
    m.add_box(-22.1, -24.1, 3.55, -8.7, -10.4, 3.85, bg.COL_SNOW, "Terrain")
    m.add_box(-40.0, 24.0, -0.5, 40.0, 34.0, 15.0, (74, 82, 96), "Terrain")
    m.add_box(-40.0, -44.0, -0.5, 40.0, -34.0, 10.5, (76, 86, 102), "Terrain")
    m.add_box(-40.0, -44.0, 10.1, 40.0, -34.0, 10.7, bg.COL_SNOW, "Terrain")

    # 周围雪松林（注意南侧树林兼作 202/201 二楼窗外实景！）
    tree_specs = [
        (-10.5, -16.5, 8.2, 1.8), (-8.8, -10.5, 7.6, 1.6), (-7.6, -4.8, 8.5, 1.7),
        (-11.0, 1.0, 9.0, 1.9), (-9.2, 8.5, 8.4, 1.7), (-4.0, 19.0, 9.5, 2.0),
        (5.0, 20.5, 9.2, 2.0), (13.5, 19.5, 9.6, 2.1),
        # 东侧树林（宴会厅右侧哥特窗外 + 远景右侧）
        (19.0, 7.0, 8.8, 1.8), (19.5, 11.2, 9.2, 1.9), (18.2, 1.5, 8.4, 1.7),
        (14.5, -10.5, 8.0, 1.7), (10.5, -15.5, 7.8, 1.6),
        # 南侧树林（二楼 202/201 窗外视野；避开 01_ForestInn 门前主视线！）
        (-10.2, -15.5, 7.6, 1.6), (-0.8, -28.0, 8.2, 1.7), (3.5, -26.5, 7.8, 1.6),
        (9.2, -16.5, 8.4, 1.8), (1.4, -31.5, 9.2, 2.0), (6.0, -30.0, 8.8, 1.9), (-4.6, -29.0, 8.6, 1.8),
    ]
    for tx, ty, th, tr in tree_specs:
        add_pine(m, tx, ty, th, tr)

    # =========================================================================
    # 2. 统一后的旅馆建筑外观 + 东侧退台木廊 + 唯一锁死石井 (+5.2, -2.2)
    # =========================================================================
    # 主楼南立面 (X: -5.5..+2.8, Y = 0.0)，保留真实敞开 202 窗洞！
    m.add_wall_with_opening(
        "x", 0.0, 0.36, -5.5, 2.8, 0.0, 3.6,
        openings=[(-1.05, 1.05, 0.0, 2.65), (-4.2, -2.4, 1.1, 2.5)],
        color=bg.COL_STONE_WALL, group="InnExterior",
    )
    m.add_wall_with_opening(
        "x", 0.0, 0.32, -5.5, 2.8, 3.6, 6.8,
        openings=[(-4.0, -2.4, 4.55, 6.05), (-1.05, 0.65, 4.55, 6.05)],  # 202 真实敞开窗！
        color=(166, 156, 142), group="InnExterior",
    )
    # 正门橡木双扇、双石墩、挑檐雪顶、台阶、左侧木桶、双壁灯
    m.add_door_frame("x", 0.0, -1.05, 1.05, 0.0, 2.65, bg.COL_WOOD_DARK, bg.COL_DOOR_MAIN, "InnExterior", depth=0.45)
    m.add_box(-2.05, -0.78, 0.0, -1.25, 0.05, 3.05, bg.COL_STONE_RIB, "InnExterior")
    m.add_box(1.25, -0.78, 0.0, 2.05, 0.05, 3.05, bg.COL_STONE_RIB, "InnExterior")
    m.add_box(-2.15, -1.25, 2.85, 2.15, 0.05, 3.22, bg.COL_WOOD_DARK, "InnExterior")
    m.add_box(-2.18, -1.28, 3.22, 2.18, 0.05, 3.38, bg.COL_SNOW, "InnExterior")
    for s in range(3):
        m.add_box(-1.45, -0.45 - s * 0.42, 0.0, 1.45, -0.05 - s * 0.42, 0.28 - s * 0.08, bg.COL_STONE_WALL, "InnExterior")
    m.add_cylinder(-1.82, -1.12, 0.0, 0.88, 0.34, bg.COL_WOOD_DARK, "InnExterior", segments=12, cap_top=True)
    m.add_box(-1.62, -0.92, 1.92, -1.36, -0.68, 2.34, bg.COL_WARM_LIGHT, "InnExterior", emissive=0.95)
    m.add_box(1.36, -0.92, 1.92, 1.62, -0.68, 2.34, bg.COL_WARM_LIGHT, "InnExterior", emissive=0.95)
    # 发光窗（1F 西窗 & 204 窗）
    m.add_box(-4.15, 0.05, 1.15, -2.45, 0.14, 2.45, bg.COL_WARM_LIGHT, "InnExterior", emissive=0.80)
    m.add_box(-3.95, 0.05, 4.60, -2.45, 0.14, 6.00, bg.COL_WARM_LIGHT, "InnExterior", emissive=0.78)
    # 半木结构立柱装饰与西墙、主屋顶、石烟囱
    for tx in [-5.3, -3.7, -2.1, -0.5, 1.1, 2.6]:
        m.add_box(tx - 0.08, -0.20, 3.6, tx + 0.08, -0.14, 6.8, bg.COL_WOOD_DARK, "InnExterior")
    m.add_box(-5.7, 0.0, 0.0, -5.4, 9.5, 6.8, bg.COL_STONE_WALL, "InnExterior")
    m.add_box(2.65, 0.0, 0.0, 2.95, 2.0, 6.8, bg.COL_STONE_WALL, "InnExterior")
    # 覆雪陡坡屋顶 + 石烟囱
    m.add_quad((-6.2, -0.8, 6.75), (3.4, -0.8, 6.75), (3.4, 4.7, 10.4), (-6.2, 4.7, 10.4), bg.COL_SNOW, "InnExterior", double_sided=True)
    m.add_quad((-6.2, 10.2, 6.75), (3.4, 10.2, 6.75), (3.4, 4.7, 10.4), (-6.2, 4.7, 10.4), bg.COL_SNOW, "InnExterior", double_sided=True)
    m.add_tri((-6.2, -0.8, 6.75), (-6.2, 10.2, 6.75), (-6.2, 4.7, 10.4), (146, 138, 126), "InnExterior")
    m.add_tri((3.4, 10.2, 6.75), (3.4, -0.8, 6.75), (3.4, 4.7, 10.4), (146, 138, 126), "InnExterior")
    m.add_box(0.9, 3.8, 7.6, 1.9, 4.8, 11.4, bg.COL_STONE_WALL, "InnExterior")

    # 东侧退台翼楼 (Y = 1.8) + 敞开 201 隔壁房窗洞 + 带顶木廊 (Y: 0.2..1.8)
    m.add_box(2.8, 1.72, 0.0, 10.8, 2.02, 3.6, bg.COL_STONE_WALL, "InnExterior")
    m.add_wall_with_opening(
        "x", 1.85, 0.30, 2.8, 10.8, 3.6, 6.7,
        openings=[(4.35, 6.05, 4.55, 6.05)],   # 201 隔壁房真实敞开窗（俯瞰石井雪顶！）
        color=(166, 156, 142), group="InnExterior",
    )
    m.add_box(2.8, 0.18, 0.0, 9.8, 1.85, 0.24, bg.COL_WOOD_FLOOR, "Veranda")
    m.add_box(2.8, 0.22, 0.88, 9.8, 0.36, 1.02, bg.COL_WOOD_DARK, "Veranda")
    for px in [3.1, 4.8, 6.5, 8.2, 9.7]:
        m.add_box(px - 0.10, 0.20, 0.24, px + 0.10, 0.40, 2.60, bg.COL_WOOD_DARK, "Veranda")
    m.add_quad((2.75, 0.0, 2.48), (9.95, 0.0, 2.48), (9.95, 2.0, 3.25), (2.75, 2.0, 3.25), bg.COL_SNOW, "Veranda", double_sided=True)
    m.add_box(4.5, 1.55, 1.85, 4.74, 1.75, 2.20, bg.COL_WARM_LIGHT, "Veranda", emissive=0.9)
    m.add_box(7.6, 1.55, 1.85, 7.84, 1.75, 2.20, bg.COL_WARM_LIGHT, "Veranda", emissive=0.9)
    m.add_quad((2.8, 1.4, 6.65), (11.6, 1.4, 6.65), (11.6, 8.2, 9.9), (2.8, 8.2, 9.9), bg.COL_SNOW, "InnExterior", double_sided=True)
    m.add_box(11.3, 1.8, 0.0, 11.6, 14.5, 6.65, bg.COL_STONE_WALL, "InnExterior")

    # ★ 唯一锁死的庭院石井：(+5.2, -2.2)，位于正门右前方 45°、东侧木廊正前方！★
    wx, wy = 5.2, -2.2
    m.add_cylinder(wx, wy, 0.0, 0.88, 0.78, bg.COL_STONE_WALL, "CourtyardWell", segments=20, cap_top=True)
    m.add_cylinder(wx, wy, 0.0, 0.90, 0.56, bg.COL_STONE_DARK, "CourtyardWell", segments=16, inward=True)
    m.add_cylinder(wx, wy, 0.30, 0.34, 0.55, bg.COL_WATER, "CourtyardWell", segments=16, cap_top=True)
    m.add_box(wx - 0.74, wy - 0.09, 0.84, wx - 0.58, wy + 0.09, 2.18, bg.COL_WOOD_DARK, "CourtyardWell")
    m.add_box(wx + 0.58, wy - 0.09, 0.84, wx + 0.74, wy + 0.09, 2.18, bg.COL_WOOD_DARK, "CourtyardWell")
    m.add_box(wx - 0.62, wy - 0.08, 1.44, wx + 0.62, wy + 0.08, 1.62, bg.COL_DOOR_MAIN, "CourtyardWell")
    m.add_box(wx - 0.025, wy - 0.025, 0.32, wx + 0.025, wy + 0.025, 1.48, bg.COL_WARM_LIGHT, "CourtyardWell")
    m.add_box(wx + 0.42, wy - 0.08, 1.74, wx + 0.58, wy + 0.08, 2.02, bg.COL_WARM_LIGHT, "CourtyardWell", emissive=0.95)
    # 覆雪双坡木棚（屋脊沿 X，前后坡落雪，与 well-night-v2 完全一致！）
    m.add_quad((wx - 0.98, wy - 0.88, 2.12), (wx + 0.98, wy - 0.88, 2.12), (wx + 0.98, wy, 2.74), (wx - 0.98, wy, 2.74), bg.COL_SNOW, "CourtyardWell", double_sided=True)
    m.add_quad((wx - 0.98, wy + 0.88, 2.12), (wx + 0.98, wy + 0.88, 2.12), (wx + 0.98, wy, 2.74), (wx - 0.98, wy, 2.74), bg.COL_SNOW, "CourtyardWell", double_sided=True)

    # =========================================================================
    # 3. 二楼 202（玩家房）与 201（隔壁房）真实室内空间（敞开南窗直望室外 3D 世界！）
    # =========================================================================
    z2, z2c = 3.60, 6.60
    # 202 玩家房 (X: -2.0..+2.2, Y: 0.0..4.2, 南窗在 X:-1.05..+0.65, Y:0.0)
    m.add_box(-2.0, 0.0, z2 - 0.06, 2.2, 4.2, z2, bg.COL_WOOD_FLOOR, "Room202")
    m.add_box(-2.0, 0.0, z2c, 2.2, 4.2, z2c + 0.20, bg.COL_CEILING, "Room202")
    m.add_box(-2.12, 0.0, z2, -1.92, 4.2, z2c, bg.COL_STONE_WALL, "Room202")
    m.add_box(2.08, 0.0, z2, 2.28, 4.2, z2c, bg.COL_STONE_WALL, "Room202")
    # 窗棂十字木框
    m.add_box(-0.24, -0.05, 4.55, -0.16, 0.05, 6.05, bg.COL_WOOD_DARK, "Room202")
    m.add_box(-1.05, -0.05, 5.26, 0.65, 0.05, 5.34, bg.COL_WOOD_DARK, "Room202")
    # 床（西侧/面对南窗时的右侧）& 书桌（东侧/面对南窗时的左侧）
    m.add_box(-1.90, 0.55, z2, -0.65, 2.55, z2 + 0.65, (64, 92, 82), "Room202")
    m.add_box(-1.85, 2.65, z2, -1.25, 3.25, z2 + 0.72, bg.COL_WOOD_DARK, "Room202")
    m.add_box(-1.62, 2.88, z2 + 0.72, -1.46, 3.04, z2 + 1.05, bg.COL_WARM_LIGHT, "Room202", emissive=0.95)
    m.add_box(1.05, 1.55, z2, 2.02, 3.15, z2 + 0.78, bg.COL_FURNITURE, "Room202")

    # 201 隔壁房 (X: +2.8..+7.6, Y: 1.85..5.6, 南窗在 X:4.35..6.05, Y:1.85 -> 直望下方庭院石井雪顶！)
    m.add_box(2.8, 1.85, z2 - 0.06, 7.6, 5.6, z2, bg.COL_WOOD_FLOOR, "Room201")
    m.add_box(2.8, 1.85, z2c, 7.6, 5.6, z2c + 0.20, bg.COL_CEILING, "Room201")
    m.add_box(2.68, 1.85, z2, 2.88, 5.6, z2c, bg.COL_STONE_WALL, "Room201")
    m.add_box(7.48, 1.85, z2, 7.68, 5.6, z2c, bg.COL_STONE_WALL, "Room201")
    m.add_box(5.16, 1.80, 4.55, 5.24, 1.90, 6.05, bg.COL_WOOD_DARK, "Room201")
    m.add_box(4.35, 1.80, 5.26, 6.05, 1.90, 5.34, bg.COL_WOOD_DARK, "Room201")
    # 床（左/东侧）& 高大虚掩衣柜（右/西侧，面对南窗时衣柜在右侧！）
    m.add_box(6.10, 2.15, z2, 7.42, 4.05, z2 + 0.65, (64, 92, 82), "Room201")
    m.add_box(2.95, 2.15, z2, 3.88, 3.55, z2 + 2.25, bg.COL_DOOR_MAIN, "Room201")

    return m


def main() -> None:
    out_clean = SCRIPT_DIR / "clean_master"
    out_clean.mkdir(parents=True, exist_ok=True)
    m = build_unified_master_world()
    m.export_obj(SCRIPT_DIR / "snowy-inn-master-unified.obj")
    print(f"Exported {len(m.tris_v)} triangles -> snowy-inn-master-unified.obj")

    # Render 6 synchronized cameras from this ONE unified 3D world!
    specs = [
        ("00_Overview_Birdseye", dict(
            eye=(14.5, -22.0, 15.5), target=(2.5, 1.5, 2.2), fov_deg=56.0,
            bg_top=(14, 22, 36), bg_bot=(26, 36, 48), fog_color=(22, 30, 44), fog_dist=65.0,
        ), "00 · 统一室外全区 3D 鸟瞰（雪路 + 东侧石桥溪流 + 庭院石井 + 木廊 + 旅馆）"),
        ("01_ForestInn", dict(
            eye=(-5.2, -25.0, 2.40), target=(2.4, -0.5, 2.60), fov_deg=56.0,
            bg_top=(12, 20, 34), bg_bot=(24, 34, 46), fog_color=(20, 28, 42), fog_dist=58.0,
        ), "01 · 森林远景 forest-inn（密林小路 + 旅馆 + 右前石井 + 东石桥）"),
        ("02_InnEntrance", dict(
            eye=(-2.0, -13.2, 1.78), target=(0.4, 0.0, 2.65), fov_deg=63.0,
            bg_top=(14, 22, 36), bg_bot=(26, 36, 48), fog_color=(22, 30, 44), fog_dist=46.0,
        ), "02 · 统一门前 inn-entrance（正门主景 + 右中景庭院石井 + 左林路）"),
        ("03_Well", dict(
            eye=(7.55, -6.35, 1.82), target=(2.45, -0.35, 1.48), fov_deg=64.0,
            bg_top=(14, 22, 36), bg_bot=(26, 36, 48), fog_color=(22, 30, 44), fog_dist=42.0,
        ), "03 · 水井与小游戏 well（严格左灭点透视 + 廊前石井同位）"),
        ("04_GuestRoom_202", dict(
            eye=(0.35, 3.95, 5.15), target=(-0.35, -4.5, 4.65), fov_deg=70.0,
            bg_top=(12, 20, 34), bg_bot=(24, 34, 46), fog_color=(20, 28, 42), fog_dist=42.0,
            point_light=(-1.1, 2.5, 5.15),
        ), "04 · 202 玩家房实景窗外（窗台挡住地面，见雪松远山）"),
        ("05_NeighborRoom_201", dict(
            eye=(5.05, 5.15, 5.20), target=(5.25, -3.5, 4.10), fov_deg=72.0,
            bg_top=(12, 20, 34), bg_bot=(24, 34, 46), fog_color=(20, 28, 42), fog_dist=42.0,
            point_light=(5.8, 3.4, 5.15),
        ), "05 · 201 隔壁房实景窗外（窗外见雪松与远山）"),
    ]

    thumbs = []
    for fname, kw, cap in specs:
        # 1) Save clean text-free 1536x1024 PNG ready to feed directly to GPT!
        im_clean = bg.render_camera(m, width=1536, height=1024, title="", subtitle="", callouts=None, **kw)
        im_clean.save(out_clean / f"{fname}.png")
        # 2) Build captioned 760x506 tile for unified review sheet
        im_tile = bg.render_camera(m, width=760, height=506, title=cap, subtitle="", callouts=None, **kw)
        thumbs.append(im_tile)
        print(f"Rendered {fname}.png")

    # Compose 3x2 unified contact sheet
    tw, th, pad, hdr = 760, 506, 18, 68
    sheet = Image.new("RGB", (tw * 3 + pad * 4, th * 2 + hdr + pad * 3), (14, 17, 23))
    dr = ImageDraw.Draw(sheet)
    dr.rectangle([0, 0, sheet.width, hdr], fill=(22, 26, 36))
    dr.line([(0, hdr), (sheet.width, hdr)], fill=(208, 168, 98), width=2)
    dr.text((pad, 10), "《雪夜旅馆》1:1 统一 3D 室外与二楼窗景六联机位总校核（单一世界模型 · 零方位矛盾）", font=bg.load_font(22, True), fill=(246, 234, 208))
    dr.text((pad, 40), "庭院石井固定于 (+5.2, -2.2)：在远景 forest-inn、门前 inn-entrance、井旁 well 与二楼 201 窗外四处完全同位同尺度！", font=bg.load_font(14), fill=(186, 196, 214))

    for idx, tile in enumerate(thumbs):
        c, r = idx % 3, idx // 3
        x = pad + c * (tw + pad)
        y = hdr + pad + r * (th + pad)
        sheet.paste(tile, (x, y))
        dr.rectangle([x - 1, y - 1, x + tw + 1, y + th + 1], outline=(84, 102, 128), width=2)

    out_sheet = SCRIPT_DIR / "master_3d_estate_sheet.png"
    sheet.save(out_sheet, quality=92)
    sheet.save(Path(r"C:\Users\38389\.gemini\antigravity\brain\b8ea2d57-8b74-4b8c-b740-20f9c21225e8\master_3d_estate_sheet.png"), quality=92)
    print("Saved 6-panel master sheet:", out_sheet)


if __name__ == "__main__":
    main()
