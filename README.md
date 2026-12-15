<div align="center">

# 雪夜旅馆 · Snowy Inn

**「漫长的风雪里，终于有一扇窗，还亮着灯。」**

一款 1860 年代哥特悬疑风格的离线叙事解谜冒险游戏  
基于 TypeScript · Vite 8 · 原生 DOM / Canvas · 程序化 Web Audio · Tauri 2 构建

[![Version](https://img.shields.io/badge/version-v0.3.5-8b5a2b?style=flat-square)](https://github.com/DOUDOUDOU-cs/snowy-inn/releases/tag/v0.3.5)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64%20%7C%20Web-2c3e50?style=flat-square)](https://github.com/DOUDOUDOU-cs/snowy-inn/releases/latest)
[![Runtime](https://img.shields.io/badge/runtime-100%25%20Offline-3a5f4b?style=flat-square)](#核心特色)
[![Tests](https://img.shields.io/badge/tests-129%20passing-4a6b3b?style=flat-square)](#本地开发与构建)

[下载试玩 v0.3.5](https://github.com/DOUDOUDOU-cs/snowy-inn/releases/tag/v0.3.5) · [实机画面](#实机画面) · [核心特色](#核心特色) · [本地开发](#本地开发与构建) · [设计资料](#设计资料与空间建模) · [更新日志](CHANGELOG.md)

<br />

![雪夜旅馆 · 云杉林与暖窗](public/scenes/forest-inn.webp)

</div>

---

## 游戏简介

一场没有尽头的冬雪将你困在荒僻的云杉林中。沿林间小路前行，一座与周遭荒废村屋格格不入的石木旅馆亮着温暖的灯火。

前台小姐神情平静，登记簿上的退房日期却整页空白；夜半楼下传来沉闷的剁切声，清晨餐桌上的肉香与昨夜所见隐隐矛盾；废弃宴会厅地板上留着通向门外的椅脚拖痕，隔壁虚掩的衣柜背后藏着一面没有倒影的老银镜……

在这里，**人物的说法未必是真相**。你需要通过实景观察、物理机关解谜、物证比对与跨时空调查，一点点拼凑出 1682 年那个雪夜发生在这座旅馆与旧村庄之间的秘密，并亲手在登记簿上落笔，决定自己与留在这里之人的去留。

---

## 实机画面

| 旅馆门前与石井（1:1 3D 统一外景） | 烛火前台与接待大厅 |
| :---: | :---: |
| ![旅馆门前](public/scenes/inn-entrance.webp) | ![前台接待](public/scenes/reception-attended.webp) |
| **镜中 · 1682 婚宴雪夜** | **地下室 · 双向石砌螺旋楼梯** |
| ![镜中婚宴厅](public/scenes/mirror-banquet-night.webp) | ![地下室螺旋楼梯](public/scenes/basement-stairs.webp) |

---

## 核心特色

### 1. 实景直触式探索与无阻塞叙事
- **画面即界面**：内置 **76 张** `1536×1024` 统一油画质感本地实景（涵盖昼夜、衰老、镜中世界、面对面交谈与调查特写），外景与地下室由 1:1 3D 空间模型校准几何与动线；画中门、人物与物件均可直接点击交互。
- **零阻塞节奏**：无框浮字旁白自动避让画面热区；所有非结局选项首帧立即可见、支持数字键 `1–9` 直选，未读旁白不吞热区点击；多物件房间支持跨线索直切，无需反复进出。
- **沉浸观景与阅读调节**：按 `H` 隐藏全部文字与界面纯赏画幅；支持四档旁白字号调节（`-` / `=`）与自适应大屏/窄屏排布。

### 2. 拟物化实景机关与蘸墨亲笔手写
- **遗迹雪坡物理交互**：无文字选项提示，直接刮开覆雪、搬移断木与平顶支点石、压石撬起橡木门楣并塞稳石楔拾取戒指。
- **井边 3D 卷绳与手摇辘轳**：抵达水井即可在实景中直接拖拽 3D 弧形湿麻绳与锻铁摇把打捞井底旧物。
- **双频老银镜与方位罗盘暗匣**：隔壁衣柜四枚级联黄铜刻轮支持双频调谐，开启 1682 婚宴雪夜的宏阔镜中旅馆；202 房配全画幅胡桃木四铜罗盘暗匣与旧村羊皮手绘草图。
- **登记簿铁胆墨水亲笔手写**：采用二次贝塞尔笔锋压感与随笔速调制的纸面沙沙声，支持在表格栏与羊皮落笔区同步书写——第一夜入住签下的名字会随当前旅程留存在登记簿末行，直至你在常规退房或隐藏结局中亲手补上最后的退房落款。

### 3. 六则残章 · 多结局与火漆书简存档
- **6 个独立收束结局**：每条终局均配专属油画与尾声，「六则残章」图鉴自动跨当前旅程、往昔手札与三个手动火漆存档统计收集进度，未启封残章仅以隐晦诗签提示，不剧透谜底。
- **1860 年代桌面实物系统**：烛光橡木桌案行囊（支持 3D 翻开账本、3D 翻转旧照背面铅笔字）、中缝下凹曲面皮面日记本、三封实体蜂蜡火漆书简存档，以及底部彩色贝塞尔 **Git-Tree 关键节点分岔回溯树**。

### 4. 100% 离线程序化声景与室内乐配乐
- 全作零外部网络请求、零外部音频包，完全由浏览器 / WebView2 原生 **Web Audio API** 实时合成：
  - **环境音场**：风雪云杉林、暖炉前厅、冷廊木响、夜间厨房、地下室滴水、水下暗流、空宴会厅回响与镜中婚宴喧腾；
  - **原创程序化主题配乐**：标题页雪夜音乐盒、现实空宴会厅幽远残响华尔兹、镜中婚宴明朗 3/4 室内乐提琴华尔兹与终局余韵；
  - **细节音效**：角色共振峰发声、纸页翻动、笔尖蘸墨刮纸、器物拾取与两百年木梁松响。

---

## 下载与试玩

前往 **[GitHub Releases · v0.3.5](https://github.com/DOUDOUDOU-cs/snowy-inn/releases/tag/v0.3.5)** 下载 Windows 64 位离线包：

| 版本 | 文件名 | 说明 |
| --- | --- | --- |
| **Windows 安装版** | `snowy-inn-v0.3.5-windows-x64-setup.exe` | 标准 NSIS 安装向导，支持覆盖升级旧版本 |
| **Windows 绿色便携版** | `snowy-inn-v0.3.5-windows-x64-portable.zip` | 解压后双击 `雪夜旅馆.exe` 即可离线游玩 |
| **校验摘要** | `SHA256SUMS.txt` | 安装包与便携包 SHA-256 哈希核验文件 |

> **提示**：安装包尚未做商业代码签名，Windows SmartScreen 首次提示时点击 **「更多信息 → 仍要运行」** 即可。进度保存在本机应用数据目录中，向下兼容 `0.2.*`–`0.3.4` 本地存档。

### 常用快捷键

| 按键 | 功能 |
| --- | --- |
| `Space` / `Enter` / `→` | 推进旁白（打字中立即补全当前页） |
| `←` | 回看上一段旁白 |
| `1` – `9` | 直接选择当前文字选项 |
| `H` | 隐藏 / 恢复全部文字与界面（纯观景模式） |
| `-` / `=` | 缩小 / 放大旁白字号（四档调节） |
| `M` | 开启 / 关闭背景音乐与环境音效 |
| `Esc` | 关闭当前特写菜单、物品桌面或系统界面 |

---

## 本地开发与构建

### 环境要求
- **Node.js** `22.18+`（推荐使用 Node.js 24，使用内置 `node --test` 执行测试）
- **Rust / Cargo**（仅在本地启动或打包 Tauri 2 桌面端时需要）

### 常用命令

```powershell
# 安装前端依赖
npm install

# 浏览器开发预览（默认 http://localhost:1420）
npm run dev

# 运行全量单元测试（129 项规则、存档、呈现、音场与手写测试）
npm test

# TypeScript 类型检查 + Vite 生产构建
npm run build

# Tauri 2 桌面端开发预览
npm run tauri dev

# 构建 Windows x64 NSIS 安装程序与可执行文件
npm run tauri build
```

---

## 设计资料与空间建模

仓库完整保留了从最初灵感草图到 3D 统一空间建模的核心资料，便于跨设备继续开发或查阅设计演进：

- **原始流程与剧情设计初稿**：
  - [docs/设计图/原始设计.drawio](docs/设计图/原始设计.drawio)（最初手绘剧情与谜题结构初稿）
  - [docs/设计图/优化展示版.drawio](docs/设计图/优化展示版.drawio)（整理优化后的剧情流程图）
- **1:1 3D 统一建筑空间模型**：
  - [docs/spatial/build_master_world.py](docs/spatial/build_master_world.py)（旅馆室外、水井、二楼窗景与地下室 3D 灰盒生成脚本）
  - [docs/spatial/snowy-inn-master-unified.obj](docs/spatial/snowy-inn-master-unified.obj)（导出网格模型）
  - [docs/spatial/master_3d_estate_sheet.png](docs/spatial/master_3d_estate_sheet.png) · [平面图](docs/spatial/floorplan_all_floors.png) · [剖面图](docs/spatial/elevation_cross_section.png)
- **项目上下文与开发文档**：
  - [docs/项目上下文.md](docs/项目上下文.md)（架构共识、现状基线与后续迭代方向）
  - [docs/发布说明-v0.3.5.md](docs/发布说明-v0.3.5.md)（当前版本完整说明）
  - [docs/场景图生成记录.md](docs/场景图生成记录.md) · [docs/开发记录.md](docs/开发记录.md)

---

## 目录结构

```text
snowy-inn/
├── public/                 # 154 项本地离线 WebP 资产（零冗余）
│   ├── scenes/             #   76 张 1536×1024 场景与结局油画
│   ├── items/              #    9 张随身器物实物图
│   └── ui/                 #   69 张桌面书简、印章、摇把、积雪等精灵图
├── src/
│   ├── story/              # 剧情节点文本、分支与物品定义（opening.ts / items.ts）
│   ├── game/               # 纯规则引擎、状态机、结局目录、存档回溯与机关逻辑
│   └── ui/                 # 场景舞台、热区布局、物理机关、蘸墨手写、离线音频引擎
├── tests/                  # 17 组 Node 原生自动化测试（129 项用例）
├── src-tauri/              # Tauri 2 桌面端外壳与 Windows NSIS 打包配置
├── docs/                   # 原始 .drawio 设计稿、3D 空间模型与项目文档
├── CHANGELOG.md            # 版本演进日志
└── package.json            # 项目脚本与版本清单（当前 v0.3.5）
```
