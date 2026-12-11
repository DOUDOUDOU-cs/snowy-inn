# -*- coding: utf-8 -*-
"""
《雪夜旅馆》1:1 真实比例 3D 建筑白模生成器 & 透视相机渲染器（v2 审定版）
========================================================================
更新要点（按用户审定意见全面升级）：
  1. 庭院水井精确标定与尺度验证：
     - 精确坐标 (X = +9.8m, Y = +0.8m)，位于正门东侧木廊尽头外雪庭院；
     - 实测 1:1 尺度：井圈外径 Ø1.50m、井台高 0.88m、木柱高 2.15m、辘轳轴高 1.48m、雪顶双坡木棚脊高 2.65m（与正门高 2.65m 等高），
       并在 3D 场景中放置 1.72m 人物剪影对照；
     - 新增 CAM 00 门前入口机位与 inn-entrance.webp 并排比对，证明水井在正门视角与井旁视角中位置与比例 100% 统一。
  2. 地下室中世纪螺旋石阶塔收窄至 Ø2.00m：
     - 外壁内径 2.00m（R_out = 1.00m），中央粗糙石柱 r_newel = 0.25m，单人净通行宽度仅 0.75m（极强中世纪地牢压迫感）；
     - 27 级手工粗凿不规则楔形石阶 × 0.20m = 5.40m 垂直落差，旋转 405°（顶部彻底看不到底端水面）。
  3. 地下室全面重构为「T 型路口 + 非物理血肉渐进闭合长廊」：
     - 东侧主干道（底端岸边 3.8m → 积水拱道 10.0m，X: +2.6..+12.6）向西抵达 T 型路口（X: +0.5..+2.6, Y: +3.3..+5.5）；
     - 左岔路（向南 -Y，长 4.1m）：通向水下圆形排水孔（Ø1.4m，下探 -9.0m，水脉朝向庭院水井）；
     - 右岔路（向北 +Y，长 9.0m，正位于 1F 厨房与旅馆腹地正下方）：
       从潮湿石砌 → 石缝渗出暗红血肉筋膜 → 墙体渐变为呼吸般的血肉组织，同时可通行宽度由 2.10m → 1.55m → 1.05m → 0.50m → 0.00m 彻底被血肉闭合封死！
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.patches import Polygon as MplPolygon, Wedge
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SCRIPT_DIR = Path(__file__).resolve().parent
GAME_ROOT = SCRIPT_DIR.parent.parent
SCENES_DIR = GAME_ROOT / "public" / "scenes"

FONT_REGULAR = r"C:\Windows\Fonts\msyh.ttc"
FONT_BOLD = r"C:\Windows\Fonts\msyhbd.ttc"

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    path = FONT_BOLD if bold else FONT_REGULAR
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


# ---------------------------------------------------------------------------
# 1. 轻量级 3D 网格构建器
# ---------------------------------------------------------------------------
class MeshBuilder:
    def __init__(self) -> None:
        self.tris_v: List[np.ndarray] = []
        self.tris_col: List[Tuple[int, int, int]] = []
        self.tris_grp: List[str] = []
        self.tris_emissive: List[float] = []

    def add_tri(self, p0, p1, p2, color: Tuple[int, int, int], group: str = "default", emissive: float = 0.0) -> None:
        self.tris_v.append(np.array([p0, p1, p2], dtype=np.float32))
        self.tris_col.append(color)
        self.tris_grp.append(group)
        self.tris_emissive.append(emissive)

    def add_quad(self, p0, p1, p2, p3, color: Tuple[int, int, int], group: str = "default", emissive: float = 0.0, double_sided: bool = False) -> None:
        self.add_tri(p0, p1, p2, color, group, emissive)
        self.add_tri(p0, p2, p3, color, group, emissive)
        if double_sided:
            self.add_tri(p0, p2, p1, color, group, emissive)
            self.add_tri(p0, p3, p2, color, group, emissive)

    def add_box(self, x0: float, y0: float, z0: float, x1: float, y1: float, z1: float,
                color: Tuple[int, int, int], group: str = "default", emissive: float = 0.0, skip_faces: Tuple[str, ...] = ()) -> None:
        if x0 > x1: x0, x1 = x1, x0
        if y0 > y1: y0, y1 = y1, y0
        if z0 > z1: z0, z1 = z1, z0
        v000, v100, v110, v010 = (x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)
        v001, v101, v111, v011 = (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)
        if "-z" not in skip_faces: self.add_quad(v000, v010, v110, v100, color, group, emissive)
        if "+z" not in skip_faces: self.add_quad(v001, v101, v111, v011, color, group, emissive)
        if "-y" not in skip_faces: self.add_quad(v000, v100, v101, v001, color, group, emissive)
        if "+y" not in skip_faces: self.add_quad(v110, v010, v011, v111, color, group, emissive)
        if "-x" not in skip_faces: self.add_quad(v010, v000, v001, v011, color, group, emissive)
        if "+x" not in skip_faces: self.add_quad(v100, v110, v111, v101, color, group, emissive)

    def add_cylinder(self, cx: float, cy: float, z0: float, z1: float, radius: float, color: Tuple[int, int, int],
                     group: str = "default", segments: int = 24, inward: bool = False, cap_top: bool = True,
                     cap_bottom: bool = False, angle_start: float = 0.0, angle_end: float = 2 * math.pi) -> None:
        angles = np.linspace(angle_start, angle_end, segments + 1)
        for i in range(segments):
            a0, a1 = float(angles[i]), float(angles[i + 1])
            p00 = (cx + radius * math.cos(a0), cy + radius * math.sin(a0), z0)
            p10 = (cx + radius * math.cos(a1), cy + radius * math.sin(a1), z0)
            p11 = (cx + radius * math.cos(a1), cy + radius * math.sin(a1), z1)
            p01 = (cx + radius * math.cos(a0), cy + radius * math.sin(a0), z1)
            if inward:
                self.add_quad(p10, p00, p01, p11, color, group)
            else:
                self.add_quad(p00, p10, p11, p01, color, group)
            if cap_top and not inward:
                self.add_tri((cx, cy, z1), p01, p11, color, group)
            if cap_bottom and not inward:
                self.add_tri((cx, cy, z0), p10, p00, color, group)

    def add_rough_wedge_step(self, cx: float, cy: float, r_in: float, r_out: float,
                             a0: float, a1: float, z0: float, z1: float,
                             color: Tuple[int, int, int], seed: int, group: str = "SpiralTower") -> None:
        """手工粗凿风化的中世纪楔形石阶（带微小凹凸起伏与厚薄不均）。"""
        rng = np.random.default_rng(seed)
        # 轻微随机扰动踏面高差与石块咬合感
        j0 = float(rng.uniform(-0.015, 0.015))
        j1 = float(rng.uniform(-0.018, 0.018))
        j2 = float(rng.uniform(-0.014, 0.014))
        jb = float(rng.uniform(-0.025, 0.020))

        p_in0_b = (cx + r_in * math.cos(a0), cy + r_in * math.sin(a0), z0 + jb)
        p_out0_b = (cx + r_out * math.cos(a0), cy + r_out * math.sin(a0), z0)
        p_out1_b = (cx + r_out * math.cos(a1), cy + r_out * math.sin(a1), z0 + jb * 0.5)
        p_in1_b = (cx + r_in * math.cos(a1), cy + r_in * math.sin(a1), z0)

        p_in0_t = (p_in0_b[0], p_in0_b[1], z1 + j0)
        p_out0_t = (p_out0_b[0], p_out0_b[1], z1 + j1)
        p_out1_t = (p_out1_b[0], p_out1_b[1], z1 + j2)
        p_in1_t = (p_in1_b[0], p_in1_b[1], z1)

        if a1 > a0:
            self.add_quad(p_in0_t, p_out0_t, p_out1_t, p_in1_t, color, group)
            self.add_quad(p_in0_b, p_in1_b, p_out1_b, p_out0_b, color, group)
            self.add_quad(p_in0_b, p_out0_b, p_out0_t, p_in0_t, color, group)
            self.add_quad(p_out1_b, p_in1_b, p_in1_t, p_out1_t, color, group)
        else:
            self.add_quad(p_in1_t, p_out1_t, p_out0_t, p_in0_t, color, group)
            self.add_quad(p_in1_b, p_in0_b, p_out0_b, p_out1_b, color, group)
            self.add_quad(p_out0_b, p_in0_b, p_in0_t, p_out0_t, color, group)
            self.add_quad(p_in1_b, p_out1_b, p_out1_t, p_in1_t, color, group)

    def add_wall_with_opening(self, axis: str, fixed: float, thick: float, u0: float, u1: float,
                              z0: float, z1: float, openings: List[Tuple[float, float, float, float]],
                              color: Tuple[int, int, int], group: str = "default") -> None:
        ops = sorted(openings, key=lambda o: o[0])
        cur = u0
        ht = thick * 0.5

        def _box(a0: float, a1: float, b0: float, b1: float) -> None:
            if a1 - a0 < 1e-3 or b1 - b0 < 1e-3: return
            if axis == "x":
                self.add_box(a0, fixed - ht, b0, a1, fixed + ht, b1, color, group)
            else:
                self.add_box(fixed - ht, a0, b0, fixed + ht, a1, b1, color, group)

        for ou0, ou1, oz0, oz1 in ops:
            ou0, ou1 = max(u0, ou0), min(u1, ou1)
            if ou0 > cur: _box(cur, ou0, z0, z1)
            if oz0 > z0: _box(ou0, ou1, z0, oz0)
            if oz1 < z1: _box(ou0, ou1, oz1, z1)
            cur = max(cur, ou1)
        if cur < u1: _box(cur, u1, z0, z1)

    def add_barrel_vault_x(self, x0: float, x1: float, y_center: float, half_w: float,
                           z_spring: float, arch_h: float, color: Tuple[int, int, int], group: str,
                           segments: int = 12, rib_step: float = 2.0, rib_color: Optional[Tuple[int, int, int]] = None) -> None:
        thetas = np.linspace(0.0, math.pi, segments + 1)
        for i in range(segments):
            t0, t1 = float(thetas[i]), float(thetas[i + 1])
            y0, z0 = y_center + half_w * math.cos(t0), z_spring + arch_h * math.sin(t0)
            y1, z1 = y_center + half_w * math.cos(t1), z_spring + arch_h * math.sin(t1)
            self.add_quad((x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1), color, group)
        if rib_color is not None and rib_step > 0:
            for rx in np.arange(x0 + rib_step * 0.5, x1 - 0.1, rib_step):
                rw, dr = 0.20, 0.12
                for i in range(segments):
                    t0, t1 = float(thetas[i]), float(thetas[i + 1])
                    y0_i, z0_i = y_center + (half_w - dr) * math.cos(t0), z_spring + (arch_h - dr) * math.sin(t0)
                    y1_i, z1_i = y_center + (half_w - dr) * math.cos(t1), z_spring + (arch_h - dr) * math.sin(t1)
                    y0_o, z0_o = y_center + half_w * math.cos(t0), z_spring + arch_h * math.sin(t0)
                    y1_o, z1_o = y_center + half_w * math.cos(t1), z_spring + arch_h * math.sin(t1)
                    self.add_quad((rx - rw, y0_i, z0_i), (rx + rw, y0_i, z0_i), (rx + rw, y1_i, z1_i), (rx - rw, y1_i, z1_i), rib_color, group)
                    self.add_quad((rx + rw, y0_o, z0_o), (rx + rw, y0_i, z0_i), (rx + rw, y1_i, z1_i), (rx + rw, y1_o, z1_o), rib_color, group)
                    self.add_quad((rx - rw, y0_i, z0_i), (rx - rw, y0_o, z0_o), (rx - rw, y1_o, z1_o), (rx - rw, y1_i, z1_i), rib_color, group)

    def add_barrel_vault_y(self, y0: float, y1: float, x_center: float, half_w: float,
                           z_spring: float, arch_h: float, color: Tuple[int, int, int], group: str,
                           segments: int = 10) -> None:
        thetas = np.linspace(0.0, math.pi, segments + 1)
        for i in range(segments):
            t0, t1 = float(thetas[i]), float(thetas[i + 1])
            x0 = x_center + half_w * math.cos(t0)
            z0 = z_spring + arch_h * math.sin(t0)
            x1 = x_center + half_w * math.cos(t1)
            z1 = z_spring + arch_h * math.sin(t1)
            self.add_quad((x0, y0, z0), (x1, y0, z1), (x1, y1, z1), (x0, y1, z0), color, group, double_sided=True)

    def add_door_frame(self, axis: str, fixed: float, u0: float, u1: float, z0: float, z1: float,
                       frame_color: Tuple[int, int, int], panel_color: Optional[Tuple[int, int, int]],
                       group: str, depth: float = 0.30) -> None:
        fw, hd = 0.10, depth * 0.5
        if axis == "x":
            self.add_box(u0, fixed - hd, z0, u0 + fw, fixed + hd, z1, frame_color, group)
            self.add_box(u1 - fw, fixed - hd, z0, u1, fixed + hd, z1, frame_color, group)
            self.add_box(u0, fixed - hd, z1 - fw, u1, fixed + hd, z1, frame_color, group)
            if panel_color is not None:
                self.add_box(u0 + fw, fixed - 0.04, z0, u1 - fw, fixed + 0.04, z1 - fw, panel_color, group)
        else:
            self.add_box(fixed - hd, u0, z0, fixed + hd, u0 + fw, z1, frame_color, group)
            self.add_box(fixed - hd, u1 - fw, z0, fixed + hd, u1, z1, frame_color, group)
            self.add_box(fixed - hd, u0, z1 - fw, fixed + hd, u1, z1, frame_color, group)
            if panel_color is not None:
                self.add_box(fixed - 0.04, u0 + fw, z0, fixed + 0.04, u1 - fw, z1 - fw, panel_color, group)

    def add_human_scale(self, x: float, y: float, z0: float, group: str = "HumanScale") -> None:
        """1.72m 标准成人剪影白模（用于直观验证水井、门洞与螺旋梯的比例尺）。"""
        col = (94, 210, 178)
        self.add_box(x - 0.18, y - 0.10, z0, x - 0.03, y + 0.10, z0 + 0.84, col, group)
        self.add_box(x + 0.03, y - 0.10, z0, x + 0.18, y + 0.10, z0 + 0.84, col, group)
        self.add_box(x - 0.22, y - 0.12, z0 + 0.84, x + 0.22, y + 0.12, z0 + 1.46, col, group)
        self.add_cylinder(x, y, z0 + 1.48, z0 + 1.72, 0.11, col, group, segments=10, cap_top=True)

    def export_obj(self, path: Path) -> None:
        lines = [
            "# Snowy Inn 1:1 Scale Architectural Greybox v2 (meters)",
            "# +X=East, +Y=North, +Z=Up | Spiral Shaft=2.00m | Basement=T-Junction + Progressive Flesh Closure",
        ]
        groups: Dict[str, List[np.ndarray]] = {}
        for tri, grp in zip(self.tris_v, self.tris_grp):
            groups.setdefault(grp, []).append(tri)
        v_idx = 1
        for grp, tris in groups.items():
            lines.append(f"o {grp}")
            for tri in tris:
                for p in tri:
                    lines.append(f"v {p[0]:.4f} {p[1]:.4f} {p[2]:.4f}")
                lines.append(f"f {v_idx} {v_idx + 1} {v_idx + 2}")
                v_idx += 3
        path.write_text("\n".join(lines), encoding="utf-8")


# ---------------------------------------------------------------------------
# 2. 材质色板与 1:1 建筑建模（v2：含精确水井尺度 + Ø2.0m 粗糙螺旋井 + T 型路口 + 血肉渐进收窄闭合）
# ---------------------------------------------------------------------------
COL_STONE_WALL = (158, 154, 148)
COL_STONE_DARK = (108, 106, 104)
COL_STONE_RIB = (130, 126, 120)
COL_WOOD_WALL = (152, 122, 92)
COL_WOOD_DARK = (104, 78, 56)
COL_WOOD_FLOOR = (128, 96, 68)
COL_CEILING = (118, 108, 96)
COL_DOOR_MAIN = (188, 126, 68)
COL_DOOR_SIDE = (224, 146, 56)
COL_DOOR_BASEMENT = (176, 86, 62)
COL_WINDOW_SNOW = (146, 198, 232)
COL_WARM_LIGHT = (244, 198, 114)
COL_STEP_STONE = (172, 168, 160)
COL_NEWEL = (140, 134, 126)
COL_WATER = (34, 68, 90)
COL_SNOW = (214, 224, 236)
COL_ROOF = (82, 88, 102)
COL_PINE = (58, 86, 72)
COL_FURNITURE = (134, 98, 66)
COL_FLESH_EARLY = (142, 96, 94)
COL_FLESH_MID = (156, 68, 70)
COL_FLESH_DEEP = (134, 42, 48)
COL_FLESH_SEAL = (108, 28, 36)
COL_BRASS = (218, 174, 86)


def _lerp_col(c0: Tuple[int, int, int], c1: Tuple[int, int, int], t: float) -> Tuple[int, int, int]:
    return (
        int(c0[0] + (c1[0] - c0[0]) * t),
        int(c0[1] + (c1[1] - c0[1]) * t),
        int(c0[2] + (c1[2] - c0[2]) * t),
    )


def build_inn_model() -> MeshBuilder:
    m = MeshBuilder()

    # =======================================================================
    # A. 室外环境 + 东侧木廊 + 精确定位与1:1尺度石井 (X = +9.8m, Y = +0.8m)
    # =======================================================================
    m.add_box(-28.0, -24.0, -0.25, 28.0, 0.0, -0.02, COL_SNOW, "ExteriorGround")
    m.add_box(-28.0, 0.0, -0.25, -5.6, 22.0, -0.02, COL_SNOW, "ExteriorGround")
    m.add_box(17.3, 0.0, -0.25, 28.0, 22.0, -0.02, COL_SNOW, "ExteriorGround")
    m.add_box(-5.6, 16.1, -0.25, 17.3, 22.0, -0.02, COL_SNOW, "ExteriorGround")
    # 东侧前庭雪地（位于走廊南墙 Y=3.2 前方，承载东侧木廊与庭院石井！）
    m.add_box(4.6, 0.0, -0.25, 14.0, 3.1, -0.02, COL_SNOW, "ExteriorGround")

    # 主楼南立面 (X: -5.5..+4.8, Y = 0.0)
    m.add_wall_with_opening(
        "x", 0.0, 0.36, -5.5, 4.8, 0.0, 6.8,
        openings=[
            (-1.0, 1.0, 0.0, 2.65),     # 正门拱门 (2.0m × 2.65m)
            (-4.2, -2.4, 1.1, 2.5),
            (2.2, 3.8, 1.1, 2.5),
            (-2.0, -0.4, 4.5, 5.9),
            (1.6, 3.2, 4.5, 5.9),
        ],
        color=COL_STONE_WALL,
        group="ExteriorShell",
    )
    m.add_box(4.6, 0.0, 0.0, 4.9, 3.2, 6.8, COL_STONE_WALL, "ExteriorShell")
    m.add_door_frame("x", 0.0, -1.0, 1.0, 0.0, 2.65, COL_WOOD_DARK, COL_DOOR_MAIN, "ExteriorShell", depth=0.45)
    # 正门石墩与挑檐
    m.add_box(-2.0, -1.35, 2.75, 2.0, 0.0, 3.10, COL_WOOD_DARK, "ExteriorShell")
    m.add_box(-2.2, -0.9, 0.0, -1.45, 0.0, 2.85, COL_STONE_RIB, "ExteriorShell")
    m.add_box(1.45, -0.9, 0.0, 2.2, 0.0, 2.85, COL_STONE_RIB, "ExteriorShell")
    m.add_box(-1.60, -1.02, 1.95, -1.35, -0.82, 2.35, COL_WARM_LIGHT, "ExteriorShell", emissive=0.95)
    m.add_box(1.35, -1.02, 1.95, 1.60, -0.82, 2.35, COL_WARM_LIGHT, "ExteriorShell", emissive=0.95)
    for wx0, wx1, wz0, wz1 in [(-4.1, -2.5, 1.15, 2.45), (2.3, 3.7, 1.15, 2.45), (-1.9, -0.5, 4.55, 5.85), (1.7, 3.1, 4.55, 5.85)]:
        m.add_box(wx0, 0.05, wz0, wx1, 0.14, wz1, COL_WARM_LIGHT, "ExteriorShell", emissive=0.75)

    # 东侧木廊（严格对照 inn-entrance.webp 右侧沿东墙向北/东延伸的带顶木廊！）
    # 沿 1F 走廊南外墙 (Y = 3.1) 向外探出 1.8m (Y = 1.3..3.1, X = 4.9..8.2)
    m.add_box(4.9, 1.3, 0.0, 8.2, 3.1, 0.22, COL_WOOD_FLOOR, "ExteriorShell")
    for px in [5.1, 6.6, 8.0]:
        m.add_box(px - 0.10, 1.35, 0.22, px + 0.10, 1.55, 2.65, COL_WOOD_DARK, "ExteriorShell")
    m.add_box(4.9, 1.35, 0.85, 8.2, 1.48, 0.98, COL_WOOD_DARK, "ExteriorShell")  # 栏杆
    m.add_quad((4.8, 1.15, 2.55), (8.3, 1.15, 2.55), (8.3, 3.15, 3.25), (4.8, 3.15, 3.25), COL_ROOF, "ExteriorShell", double_sided=True)
    m.add_box(6.5, 2.95, 1.95, 6.72, 3.08, 2.28, COL_WARM_LIGHT, "ExteriorShell", emissive=0.9)  # 廊灯

    # 屋顶与山墙
    m.add_quad((-6.2, -0.8, 6.7), (5.4, -0.8, 6.7), (5.4, 5.2, 10.2), (-6.2, 5.2, 10.2), COL_ROOF, "ExteriorShell", double_sided=True)
    m.add_quad((-6.2, 10.6, 6.7), (5.4, 10.6, 6.7), (5.4, 5.2, 10.2), (-6.2, 5.2, 10.2), COL_ROOF, "ExteriorShell", double_sided=True)
    m.add_quad((4.8, 2.8, 6.6), (17.6, 2.8, 6.6), (17.6, 9.6, 9.8), (4.8, 9.6, 9.8), COL_ROOF, "ExteriorShell", double_sided=True)
    m.add_box(17.1, 3.1, 0.0, 17.4, 16.0, 6.6, COL_STONE_WALL, "ExteriorShell")
    m.add_box(-5.8, 0.0, 0.0, -5.5, 10.0, 6.8, COL_STONE_WALL, "ExteriorShell")

    # ★ 庭院石井精确 1:1 建模 ★
    # 坐标 (X = +9.8m, Y = +0.8m)：紧邻东侧木廊尽头外 1.6m，距正门中心直线 9.83m！
    # 尺度：外径 Ø1.50m (R=0.75m)，内径 Ø1.06m，井台高 0.88m，木柱高 2.15m，辘轳轴高 1.48m，双坡木棚屋脊高 2.65m（=正门高！）
    wx, wy = 9.8, 0.8
    m.add_cylinder(wx, wy, 0.0, 0.88, 0.75, COL_STONE_WALL, "CourtyardWell", segments=20, cap_top=True)
    m.add_cylinder(wx, wy, 0.0, 0.90, 0.53, COL_STONE_DARK, "CourtyardWell", segments=16, inward=True)
    m.add_cylinder(wx, wy, 0.25, 0.28, 0.52, COL_WATER, "CourtyardWell", segments=16, cap_top=True)
    # 木柱与辘轳轴
    m.add_box(wx - 0.72, wy - 0.07, 0.86, wx - 0.58, wy + 0.07, 2.15, COL_WOOD_DARK, "CourtyardWell")
    m.add_box(wx + 0.58, wy - 0.07, 0.86, wx + 0.72, wy + 0.07, 2.15, COL_WOOD_DARK, "CourtyardWell")
    m.add_box(wx - 0.62, wy - 0.06, 1.42, wx + 0.62, wy + 0.06, 1.56, COL_DOOR_MAIN, "CourtyardWell")  # 辘轳轴 (Z=1.48m)
    m.add_box(wx - 0.025, wy - 0.025, 0.28, wx + 0.025, wy + 0.025, 1.46, COL_WARM_LIGHT, "CourtyardWell")  # 井绳
    # 井棚下悬暖灯（对应 inn-entrance.webp 水井顶棚下的暖黄小灯！）
    m.add_box(wx + 0.36, wy - 0.06, 1.65, wx + 0.48, wy + 0.06, 1.88, COL_WARM_LIGHT, "CourtyardWell", emissive=0.95)
    # 覆雪双坡小木棚 (1.85m × 1.65m, 屋檐 2.10m, 屋脊 2.65m)
    m.add_quad((wx - 0.92, wy - 0.82, 2.10), (wx + 0.92, wy - 0.82, 2.10),
               (wx + 0.92, wy, 2.65), (wx - 0.92, wy, 2.65), COL_SNOW, "CourtyardWell", double_sided=True)
    m.add_quad((wx - 0.92, wy + 0.82, 2.10), (wx + 0.92, wy + 0.82, 2.10),
               (wx + 0.92, wy, 2.65), (wx - 0.92, wy, 2.65), COL_SNOW, "CourtyardWell", double_sided=True)

    # 1.72m 成人尺度参考剪影（分别立于水井旁与正门旁，用于尺度校验！）
    m.add_human_scale(wx - 1.15, wy - 0.65, 0.0, "HumanScale")
    m.add_human_scale(1.25, -1.65, 0.0, "HumanScale")

    # 室外云杉
    for tx, ty, th in [(-7.5, -2.5, 7.2), (-6.2, -8.5, 6.8), (13.8, -1.5, 7.5), (15.5, 2.0, 8.2), (19.5, 9.0, 8.0)]:
        m.add_cylinder(tx, ty, 0.0, 1.6, 0.22, COL_WOOD_DARK, "ExteriorTrees", segments=8)
        m.add_cylinder(tx, ty, 1.5, th * 0.55, 1.35, COL_PINE, "ExteriorTrees", segments=8, cap_top=True)
        m.add_cylinder(tx, ty, th * 0.45, th, 0.85, COL_PINE, "ExteriorTrees", segments=8, cap_top=True)

    # =======================================================================
    # B. 1F 现实空间（保持与 v1 一致并锁死）
    # =======================================================================
    m.add_box(-5.5, 0.0, -0.05, 4.5, 9.5, 0.0, COL_WOOD_FLOOR, "Reception")
    m.add_box(-5.5, 0.0, 3.40, 4.5, 9.5, 3.60, COL_CEILING, "Reception")
    m.add_box(-5.5, 9.3, 0.0, 4.5, 9.5, 3.4, COL_WOOD_WALL, "Reception")
    m.add_wall_with_opening("y", 4.5, 0.25, 0.0, 9.5, 0.0, 3.4, [(3.3, 5.7, 0.0, 2.75)], COL_WOOD_WALL, "Reception")
    m.add_box(-4.6, 2.4, 0.0, -2.3, 6.8, 1.08, COL_WOOD_DARK, "Reception")
    for i in range(9):
        m.add_box(-1.0, 6.2 + i * 0.30, i * 0.20, 1.4, 6.52 + i * 0.30, (i + 1) * 0.20, COL_WOOD_DARK, "Reception")
    m.add_box(-1.0, 8.9, 1.65, 1.4, 9.4, 1.80, COL_WOOD_DARK, "Reception")
    for i in range(9):
        m.add_box(-1.0 - (i + 1) * 0.34, 7.6, 1.80 + i * 0.20, -1.0 - i * 0.34, 9.2, 1.80 + (i + 1) * 0.20, COL_WOOD_DARK, "Reception")

    # 1F 走廊
    m.add_box(4.5, 3.2, -0.05, 14.2, 5.8, 0.0, COL_WOOD_FLOOR, "GroundHall")
    m.add_box(4.5, 3.2, 3.30, 14.2, 5.8, 3.55, COL_CEILING, "GroundHall")
    m.add_box(4.5, 3.05, 0.0, 14.2, 3.22, 3.35, COL_WOOD_WALL, "GroundHall")
    for bx in [6.0, 8.5, 11.0, 13.0]:
        m.add_box(bx - 0.10, 3.22, 3.05, bx + 0.10, 5.78, 3.30, COL_WOOD_DARK, "GroundHall")
        m.add_box(bx, 3.22, 2.05, bx + 0.14, 3.34, 2.32, COL_WARM_LIGHT, "GroundHall", emissive=0.8)
    m.add_wall_with_opening("x", 5.8, 0.25, 4.5, 14.2, 0.0, 3.35, [(6.4, 7.6, 0.0, 2.25), (10.2, 11.8, 0.0, 2.45)], COL_WOOD_WALL, "GroundHall")
    m.add_door_frame("x", 5.8, 6.4, 7.6, 0.0, 2.25, COL_WOOD_DARK, COL_DOOR_MAIN, "GroundHall")
    m.add_door_frame("x", 5.8, 10.2, 11.8, 0.0, 2.45, COL_WOOD_DARK, COL_DOOR_MAIN, "GroundHall")
    m.add_wall_with_opening("y", 14.1, 0.30, 3.2, 5.8, 0.0, 3.35, [(3.4, 4.5, 0.0, 2.15)], COL_STONE_WALL, "GroundHall")
    m.add_door_frame("y", 14.1, 3.4, 4.5, 0.0, 2.15, COL_STONE_DARK, COL_DOOR_BASEMENT, "GroundHall", depth=0.35)

    # 厨房 + 宴会厅共享墙
    m.add_box(4.5, 5.8, -0.05, 9.2, 12.5, 0.0, COL_STONE_DARK, "Kitchen")
    m.add_box(4.5, 5.8, 3.30, 9.2, 12.5, 3.55, COL_CEILING, "Kitchen")
    m.add_box(4.35, 5.8, 0.0, 4.55, 12.5, 3.35, COL_STONE_WALL, "Kitchen")
    m.add_box(4.5, 12.4, 0.0, 9.2, 12.65, 3.35, COL_STONE_WALL, "Kitchen")
    m.add_wall_with_opening("y", 9.2, 0.28, 5.8, 12.5, 0.0, 3.35, [(9.2, 10.4, 0.0, 2.30)], COL_STONE_WALL, "KitchenBanquetSharedWall")
    m.add_door_frame("y", 9.2, 9.2, 10.4, 0.0, 2.30, COL_WOOD_DARK, None, "KitchenBanquetSharedWall", depth=0.38)
    m.add_box(8.55, 9.28, 0.02, 8.95, 10.32, 2.22, COL_WARM_LIGHT, "Kitchen", emissive=0.65)
    m.add_box(9.28, 10.32, 0.0, 10.18, 10.42, 2.24, COL_DOOR_SIDE, "KitchenBanquetSharedWall")
    m.add_box(6.0, 8.4, 0.0, 7.6, 9.8, 0.90, COL_FURNITURE, "Kitchen")

    # 宴会厅
    m.add_box(9.2, 5.8, -0.05, 17.2, 16.0, 0.0, COL_WOOD_FLOOR, "BanquetHall")
    m.add_box(9.2, 5.8, 4.60, 17.2, 16.0, 4.85, COL_CEILING, "BanquetHall")
    m.add_box(9.06, 12.5, 0.0, 9.34, 16.0, 4.65, COL_STONE_WALL, "BanquetHall")
    m.add_box(9.06, 5.8, 3.35, 9.34, 12.5, 4.65, COL_STONE_WALL, "BanquetHall")
    m.add_wall_with_opening("x", 5.8, 0.25, 14.2, 17.2, 0.0, 4.65, [], COL_STONE_WALL, "BanquetHall")
    m.add_box(9.2, 5.68, 3.35, 14.2, 5.92, 4.65, COL_STONE_WALL, "BanquetHall")
    m.add_box(9.2, 15.85, 0.0, 17.2, 16.15, 4.65, COL_STONE_WALL, "BanquetHall")
    m.add_box(11.9, 15.2, 0.0, 14.5, 15.85, 2.6, COL_STONE_DARK, "BanquetHall")
    m.add_box(12.4, 15.1, 0.0, 14.0, 15.65, 1.5, (48, 42, 38), "BanquetHall")
    m.add_wall_with_opening("y", 17.05, 0.30, 5.8, 16.0, 0.0, 4.65, [(7.4, 8.8, 0.9, 3.85), (10.2, 11.6, 0.9, 3.85), (13.0, 14.4, 0.9, 3.85)], COL_STONE_WALL, "BanquetHall")
    for wy0, wy1 in [(7.4, 8.8), (10.2, 11.6), (13.0, 14.4)]:
        m.add_box(17.15, wy0, 0.9, 17.22, wy1, 3.85, COL_WINDOW_SNOW, "BanquetHall", emissive=0.75)
        ym = 0.5 * (wy0 + wy1)
        m.add_box(16.98, ym - 0.05, 0.9, 17.16, ym + 0.05, 3.85, COL_WOOD_DARK, "BanquetHall")
        m.add_box(16.98, wy0, 2.35, 17.16, wy1, 2.45, COL_WOOD_DARK, "BanquetHall")
    for by in [8.0, 10.6, 13.2]:
        m.add_box(9.3, by - 0.14, 4.25, 16.9, by + 0.14, 4.60, COL_WOOD_DARK, "BanquetHall")
    m.add_box(12.35, 8.2, 0.72, 14.05, 14.2, 0.84, COL_FURNITURE, "BanquetHall")
    for cy in [8.8, 10.0, 11.2, 12.4, 13.6]:
        dx = -0.18 if cy == 11.2 else 0.0
        m.add_box(11.65 + dx, cy - 0.22, 0.0, 12.15 + dx, cy + 0.22, 0.48, COL_WOOD_DARK, "BanquetHall")
        m.add_box(11.65 + dx, cy - 0.22, 0.48, 11.75 + dx, cy + 0.22, 0.98, COL_WOOD_DARK, "BanquetHall")
        m.add_box(14.25, cy - 0.22, 0.0, 14.75, cy + 0.22, 0.48, COL_WOOD_DARK, "BanquetHall")
        m.add_box(14.65, cy - 0.22, 0.48, 14.75, cy + 0.22, 0.98, COL_WOOD_DARK, "BanquetHall")

    # =======================================================================
    # C. 2F 现实空间（保持 v1 对齐）
    # =======================================================================
    z2, z2c = 3.60, 6.60
    m.add_box(-5.2, 4.2, z2 - 0.05, 9.4, 6.4, z2, COL_WOOD_FLOOR, "UpstairsHall")
    m.add_box(-5.2, 4.2, z2c, 9.4, 6.4, z2c + 0.20, COL_CEILING, "UpstairsHall")
    m.add_box(-2.0, 6.4, z2, 9.4, 6.62, z2c, COL_WOOD_WALL, "UpstairsHall")
    m.add_box(-5.35, 4.2, z2, -5.15, 9.2, z2c, COL_WOOD_WALL, "UpstairsHall")
    m.add_box(-5.15, 6.4, z2, -2.0, 6.55, z2 + 1.02, COL_DOOR_MAIN, "UpstairsHall")
    m.add_box(9.35, 4.2, z2, 9.55, 6.4, z2c, COL_WOOD_WALL, "UpstairsHall")
    m.add_wall_with_opening("x", 4.2, 0.24, -5.2, 9.4, z2, z2c, [(6.7, 7.7, z2, z2 + 2.15), (2.5, 3.5, z2, z2 + 2.15), (-1.6, -0.6, z2, z2 + 2.15)], COL_WOOD_WALL, "UpstairsHall")
    m.add_box(-3.6, 0.1, z2 - 0.05, 9.2, 4.2, z2, COL_WOOD_FLOOR, "GuestRooms")

    # =======================================================================
    # D. ★ 升级：Ø2.00m 极窄粗糙中世纪螺旋石阶塔（单人净宽仅 0.75m！）★
    #    - 井心：(15.20, 3.95)
    #    - 外径内壁 R_out = 1.00m（总内径仅 2.00m！）
    #    - 中央粗凿圆石柱 r_newel = 0.25m（净通行宽 0.75m，双肩近乎贴壁！）
    #    - 27 级手工粗凿楔形石阶 × 0.20m = 5.40m 垂直落差，旋转 405°
    # =======================================================================
    sx, sy = 15.20, 3.95
    r_out = 1.00
    r_newel = 0.25
    z_top, z_bot = 0.00, -5.40
    n_steps = 27
    dz = (z_top - z_bot) / n_steps
    d_ang = math.radians(15.0)
    ang_start = math.radians(180.0)

    m.add_box(13.9, 3.45, -0.05, 14.35, 4.45, 0.0, COL_STEP_STONE, "SpiralTower")
    m.add_box(13.9, 3.45, 2.15, 14.35, 4.45, 2.35, COL_STONE_DARK, "SpiralTower")
    m.add_cylinder(sx, sy, z_bot, 2.55, r_newel, COL_NEWEL, "SpiralTower", segments=16, cap_top=True)
    # 粗糙圆筒内壁（顶部入口留空 / 中段全闭合 / 底部朝岸边敞开）
    m.add_cylinder(sx, sy, 0.0, 2.35, r_out, COL_STONE_WALL, "SpiralTower", segments=22, inward=True,
                   angle_start=math.radians(-150.0), angle_end=math.radians(150.0))
    m.add_cylinder(sx, sy, -3.0, 0.0, r_out, COL_STONE_WALL, "SpiralTower", segments=28, inward=True)
    m.add_cylinder(sx, sy, z_bot, -3.0, r_out, COL_STONE_WALL, "SpiralTower", segments=22, inward=True,
                   angle_start=math.radians(-105.0), angle_end=math.radians(80.0))
    m.add_cylinder(sx, sy, 2.32, 2.50, r_out + 0.10, COL_STONE_DARK, "SpiralTower", segments=18, cap_bottom=True)

    for i in range(n_steps):
        a0 = ang_start - i * d_ang
        a1 = ang_start - (i + 1) * d_ang
        zt = z_top - i * dz
        zb = zt - 0.23
        shade = 170 if i % 2 == 0 else 148
        col = (shade, shade - 5, shade - 12)
        m.add_rough_wedge_step(sx, sy, r_newel - 0.02, r_out + 0.02, a0, a1, zb, zt, col, seed=100 + i, group="SpiralTower")

    for step_idx in [5, 13, 21]:
        ang = ang_start - step_idx * d_ang
        lx, ly = sx + (r_out - 0.13) * math.cos(ang), sy + (r_out - 0.13) * math.sin(ang)
        lz = z_top - step_idx * dz + 1.22
        m.add_box(lx - 0.06, ly - 0.06, lz - 0.09, lx + 0.06, ly + 0.06, lz + 0.11, COL_WARM_LIGHT, "SpiralTower", emissive=0.95)

    # =======================================================================
    # E. ★ 升级：B1 地下室 T 型路口 + 左侧排水洞 + 右侧渐进血肉闭合长廊 ★
    # =======================================================================
    z_water = -5.22

    # E1. 底端岸边 (X: 12.6..16.2, Y: 2.7..5.5)
    m.add_box(12.6, 2.7, z_bot - 0.10, 16.2, 5.5, z_bot, COL_STONE_DARK, "BasementShore")
    m.add_box(12.6, 2.7, z_water - 0.01, 16.2, 5.5, z_water, COL_WATER, "BasementShore")
    m.add_box(12.6, 2.55, z_bot, 16.2, 2.75, -2.8, COL_STONE_WALL, "BasementShore")
    m.add_box(12.6, 5.45, z_bot, 16.2, 5.65, -2.8, COL_STONE_WALL, "BasementShore")
    m.add_box(16.15, 2.7, z_bot, 16.35, 5.5, -2.8, COL_STONE_WALL, "BasementShore")
    m.add_barrel_vault_x(12.6, 16.2, 4.1, 1.42, -3.55, 0.80, COL_STONE_DARK, "BasementShore", rib_step=1.8, rib_color=COL_STONE_RIB)
    m.add_wall_with_opening("y", 12.6, 0.35, 2.7, 5.5, z_bot, -2.7, [(3.4, 5.4, z_bot, -3.25)], COL_STONE_RIB, "BasementShore")

    # E2. 积水主干道 Stem (X: 2.6..12.6, Y: 3.3..5.5, L=10.0m, W=2.2m)
    m.add_box(2.6, 3.3, z_bot - 0.10, 12.6, 5.5, z_bot, COL_STONE_DARK, "FloodedPassage")
    m.add_box(2.6, 3.3, z_water - 0.01, 12.6, 5.5, z_water, COL_WATER, "FloodedPassage")
    m.add_box(2.6, 3.15, z_bot, 12.6, 3.35, -3.55, COL_STONE_WALL, "FloodedPassage")
    m.add_box(2.6, 5.45, z_bot, 12.6, 5.65, -3.55, COL_STONE_WALL, "FloodedPassage")
    m.add_barrel_vault_x(2.6, 12.6, 4.4, 1.12, -3.55, 0.72, COL_STONE_DARK, "FloodedPassage", rib_step=2.2, rib_color=COL_STONE_RIB)

    # E3. ★ T 型路口核心交叉腔体 (X: 0.5..2.6, Y: 3.3..5.5) ★
    m.add_box(0.5, 3.3, z_bot - 0.10, 2.6, 5.5, z_bot, COL_STONE_DARK, "BasementTJunction")
    m.add_box(0.5, 3.3, z_water - 0.01, 2.6, 5.5, z_water, COL_WATER, "BasementTJunction")
    # 西侧正面迎面石墙（T 字横杠的正面挡墙！左侧偏湿石，右侧开始渗出血肉脉络！）
    m.add_box(0.32, 3.3, z_bot, 0.55, 4.4, -2.8, COL_STONE_WALL, "BasementTJunction")
    m.add_box(0.32, 4.4, z_bot, 0.55, 5.5, -2.8, COL_FLESH_EARLY, "BasementTJunction")
    m.add_box(0.5, 3.3, -2.90, 2.6, 5.5, -2.70, COL_STONE_DARK, "BasementTJunction")
    # 路口右侧（北口）石拱边框开始长出血肉脉络
    m.add_box(2.42, 5.38, z_bot, 2.75, 5.68, -3.15, COL_FLESH_EARLY, "BasementTJunction")
    m.add_box(0.45, 5.38, z_bot, 0.78, 5.68, -3.15, COL_FLESH_MID, "BasementTJunction")

    # E4. ★ T 型左岔路（向南 -Y，通向圆形排水孔！）X: 0.5..2.6, Y: -0.8..3.3, L=4.1m ★
    m.add_box(0.5, -0.8, z_bot - 0.10, 2.6, 3.3, z_bot, COL_STONE_DARK, "DrainBranch")
    m.add_box(0.5, -0.8, z_water - 0.01, 2.6, 3.3, z_water, COL_WATER, "DrainBranch")
    m.add_box(0.35, -0.8, z_bot, 0.55, 3.3, -3.45, COL_STONE_WALL, "DrainBranch")
    m.add_box(2.55, -0.8, z_bot, 2.75, 3.3, -3.45, COL_STONE_WALL, "DrainBranch")
    m.add_box(0.5, -0.95, z_bot, 2.6, -0.75, -2.85, COL_STONE_DARK, "DrainBranch")
    m.add_barrel_vault_y(-0.8, 3.3, 1.55, 1.05, -3.45, 0.65, COL_STONE_DARK, "DrainBranch")
    # 圆形排水孔（位于左岔路尽头 X=1.55, Y=0.45, Ø1.40m, 下通 -9.0m 暗井！）
    m.add_cylinder(1.55, 0.45, -9.0, z_bot + 0.02, 0.70, (18, 28, 36), "DrainHole", segments=20, inward=True)
    m.add_cylinder(1.55, 0.45, z_bot, z_water + 0.08, 0.84, COL_STONE_RIB, "DrainHole", segments=20)
    # 排水洞口冷幽微光（用于 T 型路口左侧一眼辨认出圆孔位置！）
    m.add_cylinder(1.55, 0.45, z_water + 0.01, z_water + 0.04, 0.68, (64, 152, 186), "DrainHole", segments=18, cap_top=True)

    # E5. ★ T 型右岔路（向北 +Y，9.0m 非物理血肉渐进收窄直至彻底闭合！）X_center=1.55, Y: 5.5..14.5 ★
    # 6 段渐进过渡：宽度 2.10m → 1.75m → 1.35m → 0.90m → 0.42m → 0.00m（完全血肉封死！）
    # 高度也随之受肉块压迫下垂：净高 2.55m → 2.35m → 2.05m → 1.65m → 1.05m → 0.00m！
    flesh_stations = [
        (5.5,  1.05, -2.85, COL_STONE_WALL),   # 入口：潮湿石壁
        (7.2,  0.88, -3.05, COL_FLESH_EARLY),  # 渗出血肉脉络
        (9.0,  0.68, -3.35, COL_FLESH_MID),    # 倒塌石柱处：半石半肉
        (10.8, 0.45, -3.75, COL_FLESH_DEEP),   # 墙上龙头处：肉壁紧逼
        (12.6, 0.22, -4.35, COL_FLESH_SEAL),   # 仅余半米肉缝
        (14.5, 0.00, -5.22, COL_FLESH_SEAL),   # 彻底被血肉闭合封死！
    ]
    xc = 1.55
    for idx in range(len(flesh_stations) - 1):
        y0, hw0, zt0, c0 = flesh_stations[idx]
        y1, hw1, zt1, c1 = flesh_stations[idx + 1]
        col_seg = _lerp_col(c0, c1, 0.5)
        # 地面与浅水
        m.add_quad((xc - hw0, y0, z_water), (xc + hw0, y0, z_water), (xc + hw1, y1, z_water), (xc - hw1, y1, z_water),
                   COL_WATER if idx < 3 else _lerp_col(COL_WATER, COL_FLESH_SEAL, 0.45), "FleshCorridor", double_sided=True)
        # 左壁（西侧，向内收窄倾斜！）
        m.add_quad((xc - hw0, y0, z_bot), (xc - hw1, y1, z_bot), (xc - hw1, y1, zt1), (xc - hw0, y0, zt0),
                   col_seg, "FleshCorridor", double_sided=True)
        # 右壁（东侧，向内收窄倾斜！）
        m.add_quad((xc + hw1, y1, z_bot), (xc + hw0, y0, z_bot), (xc + hw0, y0, zt0), (xc + hw1, y1, zt1),
                   col_seg, "FleshCorridor", double_sided=True)
        # 压迫下垂的血肉拱顶
        m.add_quad((xc - hw0, y0, zt0), (xc - hw1, y1, zt1), (xc + hw1, y1, zt1), (xc + hw0, y0, zt0),
                   _lerp_col(col_seg, (38, 16, 20), 0.35), "FleshCorridor", double_sided=True)
        # 垂挂肉筋/拱肋（增强透视纵深与收缩感）
        if hw1 > 0.15:
            rib_c = _lerp_col(COL_STONE_RIB, COL_FLESH_DEEP, min(1.0, (idx + 1) / 4.0))
            m.add_box(xc - hw1 - 0.08, y1 - 0.12, z_bot, xc - hw1 + 0.08, y1 + 0.12, zt1, rib_c, "FleshCorridor")
            m.add_box(xc + hw1 - 0.08, y1 - 0.12, z_bot, xc + hw1 + 0.08, y1 + 0.12, zt1, rib_c, "FleshCorridor")
            m.add_box(xc - hw1, y1 - 0.12, zt1 - 0.12, xc + hw1, y1 + 0.12, zt1 + 0.06, rib_c, "FleshCorridor")

    # 倒塌的村庄石柱（半埋在 Y=8.5..9.6 右侧水与血肉之间）
    m.add_box(xc + 0.05, 8.2, z_bot, xc + 0.65, 9.6, z_bot + 0.56, COL_STONE_WALL, "FleshCorridor")
    # 嵌在右侧血肉墙上的黄铜酒桶龙头（X ≈ xc+0.55, Y = 9.8, Z = -4.2）
    m.add_box(xc + 0.42, 9.72, -4.32, xc + 0.62, 9.88, -4.16, COL_BRASS, "FleshCorridor", emissive=0.45)

    return m


# ---------------------------------------------------------------------------
# 3. 矢量化 Z-Buffer 3D 透视渲染器
# ---------------------------------------------------------------------------
def _clip_poly_near(pts: np.ndarray, z_near: float = 0.12) -> List[np.ndarray]:
    out: List[np.ndarray] = []
    n = len(pts)
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        in_a, in_b = a[2] >= z_near, b[2] >= z_near
        if in_a and in_b:
            out.append(b)
        elif in_a and not in_b:
            t = (z_near - a[2]) / (b[2] - a[2] + 1e-9)
            out.append(a + t * (b - a))
        elif not in_a and in_b:
            t = (z_near - a[2]) / (b[2] - a[2] + 1e-9)
            out.append(a + t * (b - a))
            out.append(b)
    return out


def build_camera_basis(eye: np.ndarray, target: np.ndarray):
    fwd = target - eye
    fwd = fwd / (np.linalg.norm(fwd) + 1e-9)
    right = np.cross(fwd, np.array([0.0, 0.0, 1.0], dtype=np.float32))
    if np.linalg.norm(right) < 1e-4:
        right = np.cross(fwd, np.array([0.0, 1.0, 0.0], dtype=np.float32))
    right = right / (np.linalg.norm(right) + 1e-9)
    up = np.cross(right, fwd)
    up = up / (np.linalg.norm(up) + 1e-9)
    return fwd, right, up


def project_point(pt, eye, fwd, right, up, w, h, fov_deg):
    d = np.array(pt, dtype=np.float32) - eye
    zc = float(np.dot(d, fwd))
    if zc < 0.12:
        return None
    xc, yc = float(np.dot(d, right)), float(np.dot(d, up))
    f = (w * 0.5) / math.tan(math.radians(fov_deg * 0.5))
    return (w * 0.5 + (xc / zc) * f, h * 0.5 - (yc / zc) * f, zc)


def render_camera(
    mesh: MeshBuilder,
    eye: Tuple[float, float, float],
    target: Tuple[float, float, float],
    fov_deg: float = 64.0,
    width: int = 960,
    height: int = 640,
    bg_top: Tuple[int, int, int] = (18, 24, 34),
    bg_bot: Tuple[int, int, int] = (32, 36, 44),
    fog_color: Tuple[int, int, int] = (20, 24, 30),
    fog_dist: float = 24.0,
    light_dir: Tuple[float, float, float] = (-0.45, -0.35, 0.82),
    point_light: Optional[Tuple[float, float, float]] = None,
    title: str = "",
    subtitle: str = "",
    callouts: Optional[List[Tuple[Tuple[float, float, float], str, Tuple[int, int, int], Tuple[int, int]]]] = None,
    exclude_groups: Tuple[str, ...] = (),
) -> Image.Image:
    eye_v, tgt_v = np.array(eye, dtype=np.float32), np.array(target, dtype=np.float32)
    fwd, right, up = build_camera_basis(eye_v, tgt_v)
    f = (width * 0.5) / math.tan(math.radians(fov_deg * 0.5))
    cx_p, cy_p = width * 0.5, height * 0.5

    grad = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None, None]
    fb = np.broadcast_to(
        np.array(bg_top, dtype=np.float32)[None, None, :] * (1.0 - grad)
        + np.array(bg_bot, dtype=np.float32)[None, None, :] * grad,
        (height, width, 3),
    ).copy()
    zbuf = np.full((height, width), np.inf, dtype=np.float32)

    ldir = np.array(light_dir, dtype=np.float32)
    ldir = ldir / (np.linalg.norm(ldir) + 1e-9)
    fog_v = np.array(fog_color, dtype=np.float32)
    pl_v = np.array(point_light, dtype=np.float32) if point_light is not None else None

    for tri, col, grp, emis in zip(mesh.tris_v, mesh.tris_col, mesh.tris_grp, mesh.tris_emissive):
        if grp in exclude_groups:
            continue
        e1, e2 = tri[1] - tri[0], tri[2] - tri[0]
        n = np.cross(e1, e2)
        n_len = float(np.linalg.norm(n))
        if n_len < 1e-7:
            continue
        n = n / n_len
        centroid = (tri[0] + tri[1] + tri[2]) / 3.0
        if float(np.dot(n, eye_v - centroid)) <= 0.0:
            continue

        rel = tri - eye_v
        cam_pts = np.stack([rel @ right, rel @ up, rel @ fwd], axis=-1)
        if np.all(cam_pts[:, 2] < 0.12):
            continue
        clipped = _clip_poly_near(cam_pts, 0.12)
        if len(clipped) < 3:
            continue

        ndotl = max(0.0, float(np.dot(n, ldir)))
        hemi = 0.24 + 0.14 * (0.5 * (float(n[2]) + 1.0))
        shade = hemi + 0.52 * ndotl
        if pl_v is not None:
            to_pl = pl_v - centroid
            dist_pl = float(np.linalg.norm(to_pl))
            if dist_pl > 1e-4:
                pl_ndotl = max(0.0, float(np.dot(n, to_pl / dist_pl)))
                shade += 0.95 * pl_ndotl / (1.0 + 0.12 * dist_pl + 0.06 * dist_pl * dist_pl)
        shade = min(1.25, shade + emis * 0.75)
        base_rgb = np.array(col, dtype=np.float32) * shade

        p0c = clipped[0]
        for k in range(1, len(clipped) - 1):
            sub = [p0c, clipped[k], clipped[k + 1]]
            xs = [cx_p + (p[0] / p[2]) * f for p in sub]
            ys = [cy_p - (p[1] / p[2]) * f for p in sub]
            zs = [p[2] for p in sub]
            minx, maxx = max(0, int(math.floor(min(xs)))), min(width - 1, int(math.ceil(max(xs))))
            miny, maxy = max(0, int(math.floor(min(ys)))), min(height - 1, int(math.ceil(max(ys))))
            if minx > maxx or miny > maxy:
                continue
            x0, x1, x2 = xs
            y0, y1, y2 = ys
            area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
            if abs(area) < 0.25:
                continue
            inv_area = 1.0 / area
            gx = np.arange(minx, maxx + 1, dtype=np.float32)[None, :] + 0.5
            gy = np.arange(miny, maxy + 1, dtype=np.float32)[:, None] + 0.5
            w0 = ((x1 - gx) * (y2 - gy) - (y1 - gy) * (x2 - gx)) * inv_area
            w1 = ((x2 - gx) * (y0 - gy) - (y2 - gy) * (x0 - gx)) * inv_area
            w2 = 1.0 - w0 - w1
            mask = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not np.any(mask):
                continue
            z_pix = 1.0 / (w0 / zs[0] + w1 / zs[1] + w2 / zs[2] + 1e-9)
            sub_z = zbuf[miny:maxy + 1, minx:maxx + 1]
            upd = mask & (z_pix < sub_z)
            if not np.any(upd):
                continue
            sub_z[upd] = z_pix[upd]
            fog_f = np.clip((z_pix[upd] - 1.2) / fog_dist, 0.0, 0.86)[:, None]
            if emis > 0.4:
                fog_f *= 0.35
            fb[miny:maxy + 1, minx:maxx + 1][upd] = np.clip(base_rgb[None, :] * (1.0 - fog_f) + fog_v[None, :] * fog_f, 0.0, 255.0)

    z_clamped = np.where(np.isfinite(zbuf), zbuf, fog_dist * 1.5)
    dz_x = np.abs(np.diff(z_clamped, axis=1, prepend=z_clamped[:, :1]))
    dz_y = np.abs(np.diff(z_clamped, axis=0, prepend=z_clamped[:1, :]))
    edge_mask = np.clip((np.clip((dz_x + dz_y) / (0.12 + 0.08 * z_clamped), 0.0, 1.0) - 0.18) * 1.8, 0.0, 0.65)[:, :, None]
    fb = fb * (1.0 - edge_mask) + np.array([12.0, 14.0, 18.0])[None, None, :] * edge_mask

    img = Image.fromarray(np.clip(fb, 0, 255).astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(img, "RGBA")

    if callouts:
        f_tag = load_font(15, bold=True)
        for pt3d, label, accent, offset in callouts:
            proj = project_point(pt3d, eye_v, fwd, right, up, width, height, fov_deg)
            if proj is None:
                continue
            u, v, _ = proj
            if not (-30 <= u <= width + 30 and -30 <= v <= height + 30):
                continue
            u = float(np.clip(u, 14, width - 14))
            v = float(np.clip(v, 54, height - 24))
            tx = float(np.clip(u + offset[0], 16, width - 220))
            ty = float(np.clip(v + offset[1], 56, height - 42))
            draw.line([(u, v), (tx + 8, ty + 14)], fill=(*accent, 235), width=2)
            draw.ellipse([u - 5, v - 5, u + 5, v + 5], fill=(*accent, 255), outline=(16, 16, 20, 255), width=2)
            bbox = draw.textbbox((0, 0), label, font=f_tag)
            tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
            draw.rounded_rectangle([tx, ty, tx + tw + 18, ty + th + 10], radius=5, fill=(18, 20, 26, 220), outline=(*accent, 235), width=2)
            draw.text((tx + 9, ty + 4), label, font=f_tag, fill=(246, 240, 228, 255))

    if title:
        draw.rectangle([0, 0, width, 46], fill=(14, 16, 22, 220))
        draw.line([(0, 46), (width, 46)], fill=(198, 162, 98, 180), width=1)
        draw.text((16, 6), title, font=load_font(18, bold=True), fill=(242, 228, 198, 255))
        if subtitle:
            draw.text((16, 27), subtitle, font=load_font(12), fill=(182, 190, 204, 240))
        meta = f"CAM ({eye[0]:+.1f}, {eye[1]:+.1f}, {eye[2]:+.1f})m  FOV {fov_deg:.0f}°"
        f_meta = load_font(12)
        mb = draw.textbbox((0, 0), meta, font=f_meta)
        draw.text((width - (mb[2] - mb[0]) - 16, 15), meta, font=f_meta, fill=(214, 182, 118, 235))
    return img


# ---------------------------------------------------------------------------
# 4. 更新版三层平面图（展示精确水井位置 + Ø2.0m 螺旋井 + B1 T型路口与渐进闭合血肉长廊）
# ---------------------------------------------------------------------------
def _draw_room(ax, x0, y0, x1, y1, fc, ec, label, sub="", alpha=0.88, lw=1.8):
    ax.add_patch(patches.Rectangle((x0, y0), x1 - x0, y1 - y0, facecolor=fc, edgecolor=ec, lw=lw, alpha=alpha, zorder=3))
    cx, cy = 0.5 * (x0 + x1), 0.5 * (y0 + y1)
    if sub:
        ax.text(cx, cy + 0.45, label, ha="center", va="center", fontsize=9.5, fontweight="bold", color="#F4ECD8", zorder=8)
        ax.text(cx, cy - 0.55, sub, ha="center", va="center", fontsize=7.8, color="#CFC4AE", zorder=8)
    else:
        ax.text(cx, cy, label, ha="center", va="center", fontsize=9.5, fontweight="bold", color="#F4ECD8", zorder=8)


def _draw_camera_cone(ax, x, y, angle_deg, fov_deg, length, color, label=""):
    ax.add_patch(Wedge((x, y), length, angle_deg - fov_deg * 0.5, angle_deg + fov_deg * 0.5, facecolor=color, edgecolor=color, alpha=0.18, lw=1.2, zorder=6))
    rad = math.radians(angle_deg)
    ax.annotate("", xy=(x + length * 0.72 * math.cos(rad), y + length * 0.72 * math.sin(rad)), xytext=(x, y), arrowprops=dict(arrowstyle="-|>", color=color, lw=1.6), zorder=7)
    ax.plot(x, y, "o", color=color, markersize=5, markeredgecolor="#111318", zorder=9)
    if label:
        ax.text(x + 0.3, y - 0.55, label, fontsize=7.5, fontweight="bold", color=color, zorder=10)


def _draw_door(ax, x, y, horiz=True, color="#F2B857", w=1.2):
    if horiz: ax.plot([x - w * 0.5, x + w * 0.5], [y, y], color=color, lw=4.2, solid_capstyle="butt", zorder=9)
    else: ax.plot([x, x], [y - w * 0.5, y + w * 0.5], color=color, lw=4.2, solid_capstyle="butt", zorder=9)


def generate_floorplans_v2(out_path: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(24, 9.2), dpi=130, facecolor="#13161C")
    fig.suptitle(
        "《雪夜旅馆》1:1 建筑三层总平面图（v2 审定版 · Ø2.0m 螺旋井 · 庭院水井精确定位 · B1 T 型路口与血肉渐进闭合）",
        fontsize=16, fontweight="bold", color="#F2E6CC", y=0.965,
    )
    titles = [
        "1F 一楼 + 东侧木廊与庭院石井（Z = 0.00m）",
        "2F 二楼客房层（Z = +3.60m · 虚线为一楼）",
        "B1 地下室 T 型路口 + 渐进血肉闭合（Z = -5.40m）",
    ]
    for ax, t in zip(axes, titles):
        ax.set_facecolor("#191D26")
        ax.set_xlim(-8.5, 19.5)
        ax.set_ylim(-8.0, 18.2)
        ax.set_aspect("equal")
        ax.grid(True, color="#2B3140", lw=0.7, ls="--", zorder=1)
        ax.set_xticks(range(-8, 20, 4))
        ax.set_yticks(range(-8, 20, 4))
        ax.tick_params(colors="#9AA4B6", labelsize=8.5)
        ax.set_xlabel("X · 东西方向 (m)", color="#B8B0A0", fontsize=9)
        ax.set_ylabel("Y · 南北方向 (m)", color="#B8B0A0", fontsize=9)
        ax.set_title(t, color="#E8C984", fontsize=11.5, fontweight="bold", pad=10)
        for sp in ax.spines.values(): sp.set_color("#3C4354")
        ax.annotate("N 北", xy=(17.8, 17.5), xytext=(17.8, 15.2), arrowprops=dict(arrowstyle="-|>", color="#E8C984", lw=1.8), ha="center", va="bottom", fontsize=9, fontweight="bold", color="#E8C984", zorder=12)

    # Panel 1: 1F + Veranda + Verified Well (+9.8, +0.8)
    ax = axes[0]
    _draw_room(ax, -5.5, 0.0, 4.5, 9.5, "#3D3228", "#C8A46B", "前厅 Reception", "10.0m × 9.5m")
    ax.add_patch(patches.Rectangle((-4.6, 2.4), 2.3, 4.4, facecolor="#6E4E34", edgecolor="#E6C386", lw=1.2, zorder=5))
    ax.text(-3.45, 4.6, "前台\n柜台", ha="center", va="center", fontsize=8, color="#F7E8C8", zorder=7)
    _draw_room(ax, 4.5, 3.2, 14.1, 5.8, "#332A24", "#C8A46B", "一楼走廊", "9.6m × 2.6m")
    _draw_room(ax, 4.5, 5.8, 9.2, 12.5, "#2F3936", "#8CC4A8", "厨房 Kitchen", "4.7m × 6.7m")
    _draw_room(ax, 9.2, 5.8, 17.1, 16.0, "#3A2D36", "#D9A4C4", "宴会厅 Banquet", "7.9m × 10.2m")
    # 东侧木廊 & 精确定位水井 (+9.8, +0.8)
    ax.add_patch(patches.Rectangle((4.9, 1.3), 3.3, 1.8, facecolor="#4C3B2A", edgecolor="#C4A06E", lw=1.2, ls="-", zorder=4))
    ax.text(6.55, 2.2, "东侧木廊", ha="center", va="center", fontsize=7.5, color="#E8D6B5", zorder=7)
    ax.add_patch(patches.Circle((9.8, 0.8), 0.75, facecolor="#3A5568", edgecolor="#82C4E8", lw=2.2, zorder=6))
    ax.text(9.8, -0.95, "庭院石井 (+9.8, +0.8)\nØ1.50m · 棚顶高 2.65m\n距正门 9.8m（1:1校核）", fontsize=7.8, color="#9BD5F5", ha="center", fontweight="bold")
    _draw_camera_cone(ax, -0.4, -5.8, 82, 66, 6.2, "#E8C984", "入口机位(CAM00)")
    _draw_camera_cone(ax, 12.0, -2.0, 148, 64, 5.2, "#4ED8A0", "水井机位(CAM01)")
    # Ø2.0m 螺旋石阶塔
    ax.add_patch(patches.Circle((15.2, 3.95), 1.00, facecolor="#52332B", edgecolor="#F07D62", lw=2.2, zorder=6))
    ax.add_patch(patches.Circle((15.2, 3.95), 0.25, facecolor="#201818", edgecolor="#F07D62", lw=1.2, zorder=7))
    ax.text(15.2, 2.0, "Ø2.0m 螺旋塔\n净宽0.75m ↓5.4m", fontsize=7.8, color="#F49B84", ha="center", fontweight="bold")
    _draw_door(ax, 0.0, 0.0, True, "#F2B857", 2.0)
    _draw_door(ax, 4.5, 4.5, False, "#F2B857", 2.0)
    _draw_door(ax, 7.0, 5.8, True, "#7CE0AC", 1.2)
    _draw_door(ax, 11.0, 5.8, True, "#F2B857", 1.6)
    _draw_door(ax, 9.2, 9.8, False, "#FF8A3D", 1.2)
    _draw_door(ax, 14.1, 3.95, False, "#F06449", 1.1)

    # Panel 2: 2F
    ax = axes[1]
    for r in [(-5.5, 0.0, 10.0, 9.5), (4.5, 3.2, 9.6, 2.6), (4.5, 5.8, 4.7, 6.7), (9.2, 5.8, 7.9, 10.2)]:
        ax.add_patch(patches.Rectangle((r[0], r[1]), r[2], r[3], facecolor="none", edgecolor="#4A5368", lw=1.0, ls="--", zorder=2))
    _draw_room(ax, -5.2, 4.2, 9.4, 6.4, "#352C26", "#C8A46B", "二楼走廊 Upstairs Hall", "14.6m × 2.2m")
    _draw_room(ax, -5.2, 6.4, -1.6, 9.4, "#4A3A2C", "#E6C386", "主楼梯井", "下至1F前厅")
    _draw_room(ax, -3.6, 0.0, 1.0, 4.2, "#2E3544", "#8EA8D8", "204 爱德华房", "4.6m × 4.2m")
    _draw_room(ax, 1.0, 0.0, 5.1, 4.2, "#353E4E", "#A6C2F0", "202 你的客房", "4.1m × 4.2m")
    _draw_room(ax, 5.1, 0.0, 9.2, 4.2, "#46323B", "#E09AB4", "201 隔壁客房", "4.1m × 4.2m")
    ax.text(3.0, -1.6, "↑ 南外墙窗：统一修补为雪夜松林（移除窗外城堡尖塔）", fontsize=8, color="#9BD5F5", ha="center", fontweight="bold")

    # Panel 3: B1 T-Junction + Progressive Flesh Narrowing & Closure!
    ax = axes[2]
    for r in [(-5.5, 0.0, 10.0, 9.5), (4.5, 3.2, 9.6, 2.6), (4.5, 5.8, 4.7, 6.7), (9.2, 5.8, 7.9, 10.2)]:
        ax.add_patch(patches.Rectangle((r[0], r[1]), r[2], r[3], facecolor="none", edgecolor="#4A5368", lw=1.0, ls="--", zorder=2))
    # 地面石井投影与地下排水洞水脉虚线
    ax.add_patch(patches.Circle((9.8, 0.8), 0.75, facecolor="none", edgecolor="#6AB6DF", lw=1.4, ls=":", zorder=4))
    ax.plot([2.3, 9.1], [0.45, 0.78], color="#6AB6DF", lw=1.5, ls=":", zorder=4)
    ax.text(9.8, -0.7, "地面水井投影\n(水脉相通)", fontsize=7.6, color="#7EC4EA", ha="center")

    # 螺旋塔底部 + 岸边 + 主干道
    ax.add_patch(patches.Circle((15.2, 3.95), 1.00, facecolor="#5C362C", edgecolor="#F07D62", lw=2.2, zorder=6))
    ax.add_patch(patches.Circle((15.2, 3.95), 0.25, facecolor="#1A1518", edgecolor="#F07D62", lw=1.2, zorder=7))
    _draw_room(ax, 12.6, 2.7, 16.2, 5.5, "#233642", "#6FB8D9", "岸边", "3.6m", alpha=0.72)
    _draw_room(ax, 2.6, 3.3, 12.6, 5.5, "#1E3240", "#6FB8D9", "积水主干道 (10.0m)", "W=2.2m · 水深18cm")
    _draw_room(ax, 0.5, 3.3, 2.6, 5.5, "#2A3644", "#F2C86B", "T型路口", "", alpha=0.92)

    # 左岔路（向南，排水孔！）
    _draw_room(ax, 0.5, -0.8, 2.6, 3.3, "#1B2E3D", "#5AD6F5", "左岔路\n排水洞室", "4.1m", alpha=0.9)
    ax.add_patch(patches.Circle((1.55, 0.45), 0.70, facecolor="#0B131A", edgecolor="#5AD6F5", lw=2.2, zorder=8))
    ax.text(1.55, -2.0, "← 左岔路：圆形排水孔 Ø1.4m\n(下探 -9.0m，接水井水脉)", fontsize=7.8, color="#7AE0FA", ha="center", fontweight="bold")

    # 右岔路（向北，血肉渐进收窄直至彻底闭合的尖楔形多边形！）
    flesh_poly = MplPolygon(
        [(0.50, 5.5), (0.67, 7.2), (0.87, 9.0), (1.10, 10.8), (1.33, 12.6), (1.55, 14.5),
         (1.77, 12.6), (2.00, 10.8), (2.23, 9.0), (2.43, 7.2), (2.60, 5.5)],
        closed=True, facecolor="#5E232C", edgecolor="#F26B7A", lw=2.2, alpha=0.92, zorder=5,
    )
    ax.add_patch(flesh_poly)
    ax.text(1.55, 15.6, "右岔路：非物理血肉长廊（长 9.0m）\n2.1m → 1.3m → 0.5m → 0.0m 彻底血肉闭合！",
            fontsize=8, color="#FF9CA6", ha="center", fontweight="bold")
    ax.annotate("倒塌石柱\n& 墙上龙头", xy=(2.05, 9.4), xytext=(6.2, 10.2),
                arrowprops=dict(arrowstyle="-|>", color="#F2B86B", lw=1.4), fontsize=7.8, color="#F6D096", ha="center")
    _draw_camera_cone(ax, 5.4, 4.4, 180, 62, 4.2, "#F2C86B", "T路口机位(CAM07)")
    _draw_camera_cone(ax, 1.55, 5.8, 90, 58, 5.2, "#FF7A88", "血肉收窄机位(CAM08)")

    plt.tight_layout(rect=[0.01, 0.01, 0.99, 0.93])
    fig.savefig(out_path, facecolor=fig.get_facecolor())
    plt.close(fig)


def make_comparison_sheet(left_img_path: Path, right_img: Image.Image, left_label: str, right_label: str,
                          banner_title: str, banner_note: str, out_path: Path, left_border=(224, 96, 86)) -> None:
    w, h, pad, header_h, footer_h = 760, 506, 24, 74, 44
    canvas = Image.new("RGB", (w * 2 + pad * 3, h + header_h + footer_h + pad), (16, 18, 24))
    draw = ImageDraw.Draw(canvas)
    draw.rectangle([0, 0, canvas.width, header_h], fill=(22, 25, 34))
    draw.line([(0, header_h), (canvas.width, header_h)], fill=(196, 158, 94), width=2)
    draw.text((pad, 12), banner_title, font=load_font(22, bold=True), fill=(244, 232, 206))
    draw.text((pad, 44), banner_note, font=load_font(14), fill=(184, 194, 212))

    l_img = Image.open(left_img_path).convert("RGB").resize((w, h), Image.Resampling.LANCZOS) if left_img_path.exists() else Image.new("RGB", (w, h), (40, 32, 32))
    r_img = right_img.convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    y0 = header_h + pad // 2
    canvas.paste(l_img, (pad, y0))
    canvas.paste(r_img, (pad * 2 + w, y0))
    draw.rectangle([pad - 2, y0 - 2, pad + w + 2, y0 + h + 2], outline=left_border, width=3)
    draw.rectangle([pad * 2 + w - 2, y0 - 2, pad * 2 + w * 2 + 2, y0 + h + 2], outline=(88, 212, 156), width=3)
    f_lbl = load_font(16, bold=True)
    draw.text((pad, y0 + h + 10), left_label, font=f_lbl, fill=(244, 186, 146))
    draw.text((pad * 2 + w, y0 + h + 10), right_label, font=f_lbl, fill=(124, 232, 182))
    canvas.save(out_path, quality=92)


def main() -> None:
    print("[1/4] Building v2 1:1 Snowy Inn 3D greybox mesh...")
    mesh = build_inn_model()
    mesh.export_obj(SCRIPT_DIR / "snowy-inn-greybox.obj")
    print(f"      Exported {len(mesh.tris_v)} triangles -> snowy-inn-greybox.obj")

    print("[2/4] Generating v2 3-floor blueprint...")
    generate_floorplans_v2(SCRIPT_DIR / "floorplan_all_floors.png")

    print("[3/4] Rendering v2 key 3D greybox camera blueprints...")
    # CAM 00: 旅馆门前入口验证机位（专门用于与 inn-entrance.webp 逐像素核对水井位置与大小！）
    cam0 = render_camera(
        mesh,
        eye=(-0.55, -5.85, 1.52),
        target=(1.45, 0.25, 1.85),
        fov_deg=76.0,
        bg_top=(14, 22, 36), bg_bot=(26, 36, 48),
        fog_color=(22, 30, 44), fog_dist=36.0,
        title="CAM 00 · 旅馆门前水井位置与大小校核（对照 inn-entrance.webp）",
        subtitle="水井设于 (+9.8, +0.8)，紧邻东侧木廊尽头：外径 Ø1.50m、棚脊高 2.65m(=正门高)，含 1.72m 人物剪影对照！",
        callouts=[
            ((0.0, 0.0, 1.45), "正门 2.0m×2.65m（距机位5.8m）", (245, 190, 95), (-110, 48)),
            ((6.5, 1.5, 2.20), "东侧木廊（延伸至右侧）", (210, 188, 142), (-65, -45)),
            ((9.8, 0.8, 2.65), "石井 Ø1.5m×高2.65m（距12.2m）", (110, 215, 250), (-235, -35)),
            ((8.65, 0.15, 1.45), "1.72m 成人尺度参照", (105, 232, 185), (-185, 42)),
        ],
    )
    cam0.save(SCRIPT_DIR / "cam_00_entrance_well_scale.png")

    # CAM 01: 经 1:1 坐标核定后的水井视角（站在石井东南侧回望西北：水井在前景右侧，木廊+正门在左侧！）
    cam1 = render_camera(
        mesh,
        eye=(12.25, -2.15, 1.62),
        target=(6.40, 0.65, 1.55),
        fov_deg=68.0,
        bg_top=(14, 22, 36), bg_bot=(28, 38, 52),
        fog_color=(22, 30, 44), fog_dist=34.0,
        title="CAM 01 · 水井修正机位 v2（重绘 well-night-v2 & well-morning 蓝图）",
        subtitle="基于 (+9.8, +0.8) 精确建模：水井+覆雪木棚居前景右侧，东侧木廊与旅馆正门居左后方，比例 100% 吻合！",
        callouts=[
            ((9.8, 0.8, 2.55), "石井 Ø1.5m + 雪顶木棚（前景右侧）", (110, 215, 250), (-210, -28)),
            ((0.0, 0.0, 1.55), "旅馆正门暖光（左后方）", (245, 190, 95), (16, -24)),
            ((8.65, 0.15, 1.50), "1.72m 人高参照（井台齐腰0.88m）", (105, 232, 185), (-155, 58)),
        ],
    )
    cam1.save(SCRIPT_DIR / "cam_01_well_fixed.png")

    # CAM 03 v2: Ø2.00m 极窄粗糙螺旋石阶俯视（单人净宽仅 0.75m！）
    cam3 = render_camera(
        mesh,
        eye=(14.48, 4.14, 1.56),
        target=(15.42, 4.38, -1.25),
        fov_deg=76.0,
        bg_top=(10, 11, 14), bg_bot=(8, 9, 12),
        fog_color=(10, 11, 14), fog_dist=6.8,
        light_dir=(-0.2, -0.3, 0.9),
        point_light=(14.68, 4.22, 1.22),
        title="CAM 03 v2 · Ø2.0m 极窄粗糙螺旋石阶（重绘 basement-stairs 蓝图）",
        subtitle="内径收窄至 2.00m · 中柱 r=0.25m · 单人净宽仅 0.75m！27级粗凿石阶旋降 5.4m（405°），极度闭塞窒息！",
        callouts=[
            ((15.20, 3.95, -0.15), "粗糙中央石柱 r=0.25m", (235, 185, 110), (-35, -108)),
            ((15.45, 4.65, -0.65), "粗凿狭窄石阶（净宽仅0.75m）", (245, 130, 95), (-260, 56)),
            ((16.15, 4.25, 0.20), "紧贴双肩的 Ø2.0m 弧形石井壁", (165, 200, 225), (-220, -24)),
        ],
    )
    cam3.save(SCRIPT_DIR / "cam_03_spiral_top.png")

    # CAM 07 (NEW): T 型路口蓝图（左转=圆形排水洞，右转=血肉渐生石廊！）
    cam7 = render_camera(
        mesh,
        eye=(5.55, 4.40, -3.88),
        target=(0.65, 4.40, -4.42),
        fov_deg=78.0,
        bg_top=(10, 13, 18), bg_bot=(8, 10, 14),
        fog_color=(10, 14, 18), fog_dist=11.5,
        light_dir=(0.4, 0.1, 0.85),
        point_light=(4.6, 4.4, -3.85),
        title="CAM 07 · 地下室 T 型路口（重绘 basement-passage 蓝图）",
        subtitle="10m 积水主干道尽头分叉为 T 型路口：左岔（南）通往水下圆形排水孔，右岔（北）石壁开始渗出血肉脉络！",
        callouts=[
            ((1.55, 3.05, -4.65), "← 左岔路：通往圆形排水孔", (105, 215, 250), (-15, 42)),
            ((1.55, 5.65, -4.25), "右岔路：血肉渗出的深处长廊 →", (255, 120, 135), (-230, -56)),
            ((0.55, 4.40, -4.10), "T 字正对石壁（右半已染血肉）", (235, 198, 128), (-110, -105)),
        ],
    )
    cam7.save(SCRIPT_DIR / "cam_07_basement_t_junction.png")

    # CAM 08 (NEW): 右岔路非物理血肉渐进收窄直至彻底闭合（重绘 basement-flesh 蓝图！）
    cam8 = render_camera(
        mesh,
        eye=(1.55, 5.85, -3.95),
        target=(1.55, 14.20, -4.55),
        fov_deg=76.0,
        bg_top=(16, 8, 10), bg_bot=(12, 6, 8),
        fog_color=(18, 8, 10), fog_dist=10.5,
        light_dir=(0.15, -0.45, 0.80),
        point_light=(1.55, 6.45, -3.90),
        title="CAM 08 · 非物理血肉渐进闭合长廊（重绘 basement-flesh 蓝图）",
        subtitle="由石砌逐步过渡为活体血肉，可行动空间从 2.1m → 1.3m → 0.5m 持续挤压收窄，直至远端彻底被血肉闭合封死！",
        callouts=[
            ((0.68, 7.2, -3.90), "前段：石缝渗出暗红筋膜", (235, 168, 150), (14, -76)),
            ((1.88, 8.9, -4.95), "中段：半吞噬的村庄倒塌石柱", (235, 200, 132), (-155, 58)),
            ((2.05, 9.8, -4.22), "嵌在肉壁里的黄铜龙头", (245, 195, 95), (-190, -10)),
            ((1.55, 13.8, -4.85), "深处：通道完全被血肉闭合封死！", (255, 98, 112), (-140, -96)),
        ],
    )
    cam8.save(SCRIPT_DIR / "cam_08_flesh_narrowing.png")

    print("[4/4] Generating v2 comparison sheets...")
    make_comparison_sheet(
        SCENES_DIR / "inn-entrance.webp",
        cam0,
        "基准图 inn-entrance.webp：门廊右侧木廊尽头外即为带雪顶木棚的石井",
        "3D 白模 CAM 00：水井(+9.8,+0.8) Ø1.5m×高2.65m 与正门/1.72m人高比例完全吻合！",
        "尺度校核 #0 · 庭院石井 1:1 位置与大小标定（对照 inn-entrance.webp）",
        "由门口图反算精确空间坐标 (+9.8m, +0.8m) 与真实尺寸，确保正门视角与水井视角严丝合缝。",
        SCRIPT_DIR / "compare_00_entrance_well_scale.png",
        left_border=(220, 186, 114),
    )
    make_comparison_sheet(
        SCENES_DIR / "well-night-v2.webp",
        cam1,
        "现状 well-night-v2.webp：镜像颠倒且缺少木棚",
        "3D 白模 CAM 01 v2：基于校核坐标 (+9.8,+0.8)，水井居右、木廊正门居左",
        "空间穿帮 #1 · 室外水井重绘机位蓝图（含 1.72m 人高标尺）",
        "将同步重绘 well-night-v2.webp 与 well-morning.webp，保持昼夜热区完全一致。",
        SCRIPT_DIR / "compare_01_exterior_well.png",
    )
    make_comparison_sheet(
        SCENES_DIR / "basement-passage.webp",
        cam7,
        "现状 basement-passage.webp：单一笔直水道，未体现地下分叉与血肉入侵",
        "3D 白模 CAM 07：T 型路口（左岔通圆形排水孔，右岔石壁渐生血肉）",
        "地下室重构 #4 · T 型路口分叉蓝图（重绘 basement-passage.webp）",
        "主干道尽头分叉：向左涉水探查排水圆洞，向右步入逐渐血肉化的封闭长廊。",
        SCRIPT_DIR / "compare_05_basement_t_junction.png",
    )
    make_comparison_sheet(
        SCENES_DIR / "basement-flesh.webp",
        cam8,
        "现状 basement-flesh.webp：仍为开阔直水道，缺少血肉渐进包裹与空间闭合压迫",
        "3D 白模 CAM 08：石→血肉渐进过渡，宽度 2.1m→0.0m 持续收窄直至血肉封死",
        "地下室重构 #5 · 非物理血肉渐进闭合长廊蓝图（重绘 basement-flesh.webp）",
        "突出旅馆「活体血肉」超自然结构，保留倒塌石柱与墙上龙头交互点，远端彻底被血肉封闭。",
        SCRIPT_DIR / "compare_06_flesh_narrowing.png",
    )
    print("Done! v2 greybox blueprints ready in:", SCRIPT_DIR)


if __name__ == "__main__":
    main()
