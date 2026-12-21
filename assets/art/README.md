# 原创美术资源

## 2026-12-12 城池徽章与挂件交付规范

### 位图盘点

本节按当前运行清单整理。下方各日期章节记录历次制作过程，尺寸与加载路径以 [assets.ts](../../src/render/assets.ts) 为准。`raw_assets/` 另有两张面板原稿。浏览器与微信共用以下基础文件，另按实际文件加载可选 PNG。

| 用途 | 运行文件 | 内容 |
| --- | --- | --- |
| 城池与静态兵种 | `siege-camps.png` | 656×656，前 3 行是 4 种营地 × 3 级，第 4 行是步、弓、骑、守。母版为 `siege-camps-master.png`，768×768 |
| 行军动画 | `warfront-infantry.png`、`warfront-foot.png`、`warfront-cavalry.png` | 四兵种各 6 帧。步兵图集另有三级步营样图 |
| 策略与每日加成 | `strategy-props.png` | 576×288，上排为厉兵秣马、兵贵神速、奇兵天降、火烧连营。下排为休养生息、长驱直入、以逸待劳和战场特效。母版 640×320 |
| 主动策略 | `strategy-orders.png` | 320×320，上排为万箭齐发、固若金汤，下排为鸣金收兵、十面埋伏。母版 1254×1254 |
| 每日加成 | `strategy-daily.png` | 320×160，左为破釜沉舟，右为运筹帷幄 |
| 框体 | `plaque-frame.png`、`panel-frame.png` | 徽章复用前者的三段式纹理，面板使用后者 |
| 升级徽章 | [upgrade-arrow.png](upgrade-arrow.png) | 54×54 透明 PNG，战场和玩法说明共用 |
| 地表与地貌 | `field-plains.jpg`、`field-snow.jpg`、`field-desert.jpg`、`warfront-landforms.png`、`warfront-bridges.png` | 草地、雪地、沙地、地貌与桥梁图集 |
| 场景 | `warfront-home.jpg`、`field-tent.jpg`、`war-table.jpg`、`drill-yard.jpg`、`order-archive.jpg` | 主界面与各功能页背景 |
| 首页导航 | [home-nav.png](home-nav.png) | 288×96 透明图集，从左到右为练兵、兵法图鉴、将府。每格 96×96，以 32×32 绘制 |
| 夺城换旗 | [capture-flags.png](capture-flags.png) | 192×48 透明图集，每格 48×48，依次为赤、蓝、绿、黄 |

运行 `node scripts/prepare-capture-flags.mjs` 从本项目 `home-nav.png` 的将府格提取将旗，按透明度加权缩小后预制四种阵营色，保留布纹阴影和透明边。四格合计 5,352 字节，双端共用。缺图时使用阵营色名和原城牌，不新增字体。

首页导航用浅色鼓面的木质战鼓表示练兵、红绳竹简表示兵法图鉴、深红布面将旗表示将府。参考 `strategy-props.png` 和 `strategy-orders.png` 的材质，用内置 imagegen 生成[透明母版](home-nav-master.png)（2172×724）。逐格居中，以预乘 Alpha 等比缩小后编码为索引色 PNG。浏览器和微信构建均只打包 `home-nav.png`。

首页插画采用无损渐进式 JPEG 重编码，尺寸和解码像素保持不变。

`buildings.png`、`warfront-camps.png`、`a-battle.png`、`a-battle-sample.png` 等旧图集保留作参考。策略图集的母版文件名均在扩展名前加 `-master`。原城防与兵种徽章由程序绘制，当前没有独立原图。全身军士缩到徽章尺寸时细节会丢失，建议使用下表的近景主体。

### PNG 文件清单

战场、战前缩略图和图鉴按城防能力加载 `assets/props/` 中的 6 张挂件，三个等级共用同一张图。其余可选槽位沿用 `assets/art/`。正面城防徽章只在详情页独立展示，兵力军徽两侧不画徽章或文字。粮仓增兵时，“+”出现在粮仓上方。

| 类别与建议主体 | 正面徽章，64×64 | 城池挂件，128×128 |
| --- | --- | --- |
| 步兵 · 旧盔与盾 | 无 | `city-camp-infantry.png` |
| 弓兵 · 弓与箭囊 | 无 | `city-camp-archer.png` |
| 骑兵 · 马首与缰绳 | 无 | `city-camp-cavalry.png` |
| 守备兵 · 厚方盾 | 无 | `city-camp-guard.png` |
| 箭塔 · 木石哨塔 | `ability_tower.png` | [prop_tower.png](../props/prop_tower.png) |
| 投石 · 投石车 | `ability_stone.png` | [prop_stone.png](../props/prop_stone.png) |
| 火油 · 青铜火鼎 | `ability_fire.png` | [prop_fire.png](../props/prop_fire.png) |
| 木垒 · 弧形木栅 | `ability_wood.png` | [prop_wood.png](../props/prop_wood.png) |
| 战鼓 · 暗朱皮鼓 | `ability_drum.png` | [prop_drum.png](../props/prop_drum.png) |
| 粮仓 · 粮囤与麦穗 | `ability_grain.png` | [prop_grain.png](../props/prop_grain.png) |

使用透明 RGBA PNG，sRGB。徽章建议保留 128×128 或更大的分层母稿，导出 64×64，上下左右各留约 3 px 透明边。主物件居中，光线从左上方来。保留旧木、石材、氧化金属等质感，轮廓靠明暗区分。不要烘焙文字、框体、地面、阵营染色或外投影。挂件底边接地，左右留透明余量。

挂件以 `siege-camps-master.png` 第二行的步兵营与守备营为视角参考，以 `strategy-props-master.png` 的火油、麦袋与木栅为材质参考。使用内置 `image_gen` 分别生成洋红底原图，经 `remove_chroma_key.py --auto-key border --soft-matte --despill` 去底。火油淡烟单独去除洋红溢色，保留暖灰色半透明烟气。轻微压低亮度和饱和度后，用预乘 Alpha 和两级 Lanczos 等比缩放，主体长边约 116 px。每张图的 RGB 颜色压缩到 64 色，保留独立的 8 位 Alpha。不同挂件的投影由渲染层绘制。

### 位置与安全区

城防挂件使用 [CITY_FITTINGS](../../src/render/camp-architecture.ts) 的中心坐标和方形绘制尺寸。建筑局部坐标向右、向下为正，基准底边在 `y=22`。战场按 `size / 28` 等比缩放，短屏随建筑整体适配。木垒用连续浅弧环绕城基正前方，[cityBaseLift](../../src/render/field-city.ts) 按等级将城墙和营地挂件一起上移，使门洞下沿高于木垒尖端。其他城防挂件放在左侧，避开右侧营地挂件的预留位置。

| 等级 | 侧方挂件边长 | 木垒中心与边长 |
| --- | --- | --- |
| Lv1 | 19 至 26 | (0, 16) · 52 |
| Lv2 | 23 至 33 | (0, 14.5) · 69 |
| Lv3 | 27 至 39 | (0, 13) · 87 |

战场和图鉴共用 [drawFieldCity](../../src/render/field-city.ts) 与 [drawCityPlaque](../../src/render/city-identity.ts)。圆形军徽居中显示兵力及容量弧，城防点击区跟随挂件，木垒以左段为准。压制期间挂件与投影降至正常不透明度的 32%，军徽保持清晰。缺失挂件时保留原城池。详情页的独立城防徽章仍可回退到文字。

### 升级金箭头

[upgradeArrowRect](../../src/render/city-identity.ts) 以军徽圆心为原点，向右偏移 14、向上偏移 16 个逻辑像素。箭头边长为 12 个逻辑像素，箭柄贴合原军徽外沿，按住时亮起淡金色。军徽和箭头共用缩放系数。战场单独用 `upgradeTapRect` 保留原来 18×18 的箭头触区和四周 3 像素的触摸余量。平时只有阴影的柔和程度随战局时间轻微变化，暂停时定格，开启“减少动态”时保持静止。图片暂不可用时，原位显示金色“↑”。

使用内置 imagegen 编辑首版圆框箭头，依次参考 [城池](siege-camps.png)、[七策](strategy-props.png) 和 [四令](strategy-orders.png) 的贴图。裁去多余的透明边，等比缩至 54×54，保留透明通道。生成提示词如下。

> 重做图 1 的游戏升级图标，以图 2 的古城工艺和图 3、图 4 的策略道具为真实材质与光色参考。只输出一枚独立的正面向上金箭头形金属军徽，剪影即箭头，彻底去掉圆底和圆框。像从古代城门上取下的一枚鎏金铜饰，宽而有力的三角箭尖，略内收的翼角，粗短直柄，底部平直。略微起脊的宽阔哑光金面占主体，麦穗般温暖的浅金高光，沿整个箭头外形贴一圈窄而厚实的深褐色旧铜斜边，略带锤纹、细小磨损。保持正面左右对称，左上方自然光，厚度只在右下沿微微可见。暗褐古风写实沙盘微缩道具，缩小至 18 像素时一眼就认得。方形透明 PNG，单枚居中，宽高接近 1:1，完整轮廓四周留少量透明边。无背板、无方框、无圆形、无文字、无附加物、无高饱和亮黄、无外发光、无黑描线、无投影，无场景。

为保留微信包余量，`warfront-infantry.png` 只重压缩了 PNG 的 IDAT 数据，从 345,268 字节缩至 327,644 字节。768×512 的全部像素、透明通道、色彩与 EXIF 信息均保持一致。

### 本地验收与打包

运行 `npm run visual`，在浏览器打开 [72 组合图鉴](http://127.0.0.1:4174/city-matrix) 或 [390×844 开局预览](http://127.0.0.1:4174/?screen=battle&scene=readability-live&motion=reduced)。开局预览沿用地图原始兵种、等级、驻军与策略冷却。浏览器设为 390×844。图鉴可切换地表、阵营、容量、火袭、动态及缩放。选择「实战尺寸」核对文字，点城池放大检查。

本地 `npm run dev`、图鉴和战场样板在前台约每 1.2 秒检查一次文件变动。新增、替换、撤下单张图片均可直接预览。离线导出的 HTML 为导出时的快照。微信小游戏和浏览器发布包需重新运行 `npm run build`。未安装的 PNG 不发起请求，已安装但解码失败的文件回退到文字或空挂件。用 `npm run check` 复核测试与项目的微信包体限制。

## 2026-12-21 策略卡插画更新

**已完成**。第一批采用反戈易帜、城墙崩裂、三人援军、劈裂铜釜、双守军近景和筑城工具。第二批采用 C 版。降将跪献虎符表现「招降纳叛」，红披风单骑冲锋表现「兵贵神速」，白马领队的骑阵表现「长驱直入」，弩箭和甲片表现「兵精械利」。兵种图鉴的移速标记复用单骑冲锋图。

第三批「厉兵秣马」采用完整红鼓和擂鼓将士，「万箭齐发」采用远近分明的箭雨，「囤粮聚兵」采用双粮仓、营帐和军旗。城池征兵状态同步使用擂鼓图。

| 发布图集 | 单格 | 本次替换位置（从左至右） |
| --- | --- | --- |
| `strategy-props.png` | 144×144 | 上排前 3 格为厉兵秣马、兵贵神速、奇兵天降，下排第 2 格为长驱直入。母版 `strategy-props-master.png` 的同位置为 160×160 |
| `strategy-orders.png` | 160×160 | 左上格为万箭齐发。母版 `strategy-orders-master.png` 的同位置为 627×627 |
| `strategy-orders-extra.png` | 160×160 | 临阵倒戈、招降纳叛、破壁拆城 |
| `strategy-daily.png` | 160×160 | 第 1 格为破釜沉舟 |
| `strategy-daily-extra.png` | 160×160 | 上排为以战养战、富国强兵，下排为囤粮聚兵、兵精械利 |

发布图中的新卡面等比缩放，四周留 4 像素透明边。两张扩展图集从 JPG 改为 PNG。主动策略加载失败时沿用文字提示，冷却时保留卡签和倒计时。

战场飞箭沿用旧「万箭齐发」中的单箭，已独立放在 `strategy-props.png` 的右下特效格内。`fx-arrow` 取图范围为 (434, 255, 140, 30)，箭尖朝右，局部锚点为 (137, 16)。后续换卡时保留这一区域和原有的盾矛、火焰。

三批均通过 `npm run check`。已核对浏览器 390×844 策略库、详情、商店、战斗栏、兵种图鉴和 240×400 小屏保护，另验单箭六向绘制。微信与浏览器构建中的策略图集均与源文件一致。微信真机未验。

## 2026-12-20 策略卡插画

兵贵神速用扬尘的战靴表示加速突击，奇兵天降用落地的三顶战盔表示即时补兵，火烧连营用燃烧的火油罐表示持续灼烧。内置 imagegen 生成透明三联图后，逐格按预乘 Alpha 等比缩放，放入 `strategy-props-master.png` 和 `strategy-props.png` 的上排第 2～4 格。右下格独立保留部队抵达时的盾矛和战场火焰，取图位置见 `assets.ts` 的 `fx-arrival` 与 `fx-flame`。

<details>
<summary>生成提示词（依次参考 strategy-props-master.png 调整前版本和 strategy-orders.png）</summary>

> Edit the first reference sprite sheet for the Chinese Three Kingdoms strategy game. Deliver ONLY its revised three adjacent top-row icons (march, reinforcements, fire), arranged as a single horizontal strip of exactly THREE evenly spaced square cells, aspect ratio 3:1, genuine transparent RGBA. The second sheet is for matching the existing painted style and scale.
>
> Left third: 兵贵神速 rapid charge. Make the original boots into one large running military boot in profile, toe to the right and heel raised, old dark brown leather wrapped in tawny bindings, bronze shin guard, a long muted teal fabric tie fluttering horizontally backwards off the calf to the left, small streak of windblown dust under heel. Dynamic diagonal forward motion. No wings or luggage.
>
> Middle third: 奇兵天降 instant reinforcements. Replace shield with a clearly readable compact formation of THREE ancient Chinese infantry helmets arriving together, one large burnished bronze Han lamellar helmet with a flowing vermilion horsehair plume in front, two slightly smaller matching helmets behind left and right. No bodies or faces. Behind them a few short vertical golden shafts of sunlight falling on them from above, a small puff of pale dust on landing beneath. They read as a group of new soldiers, no shields, no grass.
>
> Right third: 火烧连营 sustained fire attack. Retain original dark earthenware oil jar with frayed cloth and rope, now the open neck is ablaze with a broad vigorous golden orange flame bending to upper right, occupying the upper half of the cell. No other objects.
>
> Preserve the original dark warm brown historical realism, upper-left natural light, weathered, detailed painterly miniature game props, strong distinct silhouettes against dark wood when tiny. No text, no badges, frames, outlines, backgrounds, ground planes, shadows, watermark, cartoon styling or neon effects. Each group fully visible and centered at 1/6, 1/2 and 5/6 of width. Wide clear transparent gaps between groups.

</details>

## 2026-12-12 补充四张军令器物

`strategy-orders.png` 是带透明通道的 2×2 图集，每格 160×160。上排依次为万箭齐发、坚壁固守，下排依次为鸣金收兵、伏兵截道。原有七张器物仍从 `strategy-props.png` 取图。

以项目已有的 `strategy-props.png` 为风格参考，用内置 imagegen 生成 `strategy-orders-master.png`（1254×1254）。母版仅供美术维护，发布图使用 `sips -Z 320 strategy-orders-master.png --out strategy-orders.png` 等比缩小，构建只打包发布图。

生成提示词

> 将参考图集改绘为方形 2×2 透明游戏精灵图集，四格全部换成新器物。保持参考图的三国写实手绘笔触、暖灰棕色旧木、磨损青铜、粗麻、左上侧光和清晰的大轮廓，缩至 32 像素仍容易分辨。左上为三支带羽尾的木箭斜向左下飞落，右上为厚重木盾靠着一小段灰砖城垛，左下为有暗红挂绳的圆铜锣与木槌，右下为半藏在枯黄芦苇丛中的旧铁盔，露出短小暗红缨。四件等大，完整居于各自象限的中心，象限四边留透明空隙，互不接触。无人物、无文字、无边框、无底板、无发光，背景完全透明。

## 2026-12-06 图集发布尺寸下调（包体余量）

新增军牌与面板两张贴图后微信包超出 3.5 MiB 余量线（HEAD 基线本已 3.55 MiB）。以下五张 RGBA 图集经预乘 alpha 盒式降采样重新发布，原尺寸母版保留为同名 `-master.png`，不进入运行清单与构建包；裁切窗均为比例 UV，无需改动：

| 运行图 | 原尺寸 → 发布尺寸 | 原字节 → 新字节 |
| --- | --- | --- |
| siege-camps.png | 768×768 → 656×656 | 888,533 → 672,365 |
| warfront-foot.png | 1024×341 → 922×307 | 351,464 → 263,131 |
| strategy-props.png | 640×320 → 576×288 | 308,559 → 259,193 |
| warfront-cavalry.png | 576×384 → 432×288 | 222,045 → 124,619 |

`warfront-infantry.png` 保持 768×512：发布检查要求 3∶2 画幅且宽 ≥768。发布尺寸下限由既有精灵窗检查约束（营寨静态军士窗与六帧迈步窗均需 >90 源像素、帧间轮廓掩码保持可区分），656 为营寨图集同时满足包体与细节底线的最大值；三级营寨最大绘制 66×56 逻辑像素，@2x 需 132px，656 图集单格约 157px，仍高于显示需求。发布后微信包 3,446,527 / 4,194,304 字节，满足至少 512 KiB 余量的既有检查。

## 2026-12-05 暗石九宫格面板

`node scripts/prepare-panel.mjs` 复用军牌预处理的连通域裁边、去白底和平滑缩放，保留原色不透明石纹，不执行灰度半透明化。默认读取 `raw_assets/panel_raw.png`，输出 `panel-frame.png` 与同名 JSON；可指定输入、输出和宽度（64～512）。当前导出 400×176 px、156,366 字节，主体原图裁切 x=26、y=299、w=971、h=428。

九宫格切分与内容安全边距为上／右／下／左各 60 源像素，中段 280×56；按 @2x 使用时边角各 30 逻辑像素，保留完整铆钉。`drawAncientPanel` 已用于暂停面板，复用双端图片缓存、失败重试与打包清单（当前 16 张运行图片）。九宫格各区域单次平滑拉伸，四角固定，避免平铺方块接缝；内框叠加中心 0.45 至边缘 0.58 的深炭暗角，压低石纹对文字的干扰。极小目标统一缩小边角，加载失败显示暗木细铜框。暂停面板增加标题分隔线、切角操作按钮、暗朱砂放弃按钮与内凹深褐状态条。不会创建逐帧离屏画布或影响仿真。

使用边界：保留已确认的暂停弹窗；其他二次确认框仅在高度不超过宽度 1.3 倍时使用贴图，较长确认内容自动使用轻量暖棕卡片。练兵、周榜、行军须知、战前、设置、兵法和战报等全屏页面禁止使用此贴图外框。全屏背景为场景原画＋rgba(16, 12, 8, 0.55) 均匀遮罩；内容卡片复用 `warm-card.ts` 的暖棕半透明底、1px 暗金线和四角短 L 线，不铺贴图。城池 `plaque-frame.png` 三宫格保持独立，不受此限制影响。

## 2026-12-05 军牌透明材质（三宫格已接入）

`plaque-frame.png` 来自用户提供的 `raw_assets/plaque_raw.png`，由 `node scripts/prepare-plaque.mjs` 确定性导出；`pngjs` 仅为制作期开发依赖。军牌已加入 `ART_SOURCES`，复用浏览器／微信图片缓存与重试机制并随双端构建复制，当前运行图片共 15 张；加载前或加载失败时保留简洁 Canvas 兜底。运行高度 22 逻辑像素、左右端帽各 7.5，宽度随数字位数调整，内芯下先填阵营渐变；不在运行时解析 PNG 或创建离屏纹理。

输出为 RGBA 115×44 px、11,856 字节。原图 1024×1024；主体裁切为 x=29、y=327、w=967、h=369，右下角水印与主体分离并被排除。内部金边以内石纹转为中性灰度、alpha=0.32（安全区实际 82/255）；外缘使用去白底、亚像素羽化与预乘 alpha 面积缩放。

水平三宫格源像素：左帽 15、中段 85、右帽 15。中段从 x=15 开始，右帽从 x=100 开始；安全区内边距为上 10、右 15、下 10、左 15，安全内容矩形 x=15、y=10、w=85、h=24。以上均为图片像素，@2x 显示时除以 2。端帽包含 1px 保护余量，避免拉伸金属角饰。参数保存在同目录 `plaque-frame.json`。

可指定输入、输出和目标高度：`node scripts/prepare-plaque.mjs input.png output.png 44`。脚本选择居中最大非白连通域，通过暖金色边轨识别内芯；仅适合这类白底、单主体、内金边闭合的军牌。缺少主体或无法可靠识别边轨时直接报错，不猜测裁切后写出。参数与异常路径测试：`node --test tests/plaque-preprocess.test.ts`。


## 2026-11-15 俯视战场地表

新增三张运行替换图 `field-plains.jpg`（478×960、83,388 字节）、`field-snow.jpg`（478×960、101,848 字节）、`field-desert.jpg`（478×960、86,400 字节）。来自内置 imagegen 同一三联母图，替换 11 月 13 日的三个地表路径，运行仍为 14 张图片；旧图保留且不打包。地图、道路、河流、桥和营寨仍由真实状态叠绘。见 [母版／提示词／导出记录](../../artifacts/ui-direction-v2/battle-style/README.md)。

## 2026-11-13 战场与军令材质

本次以正式首页为画风参照，用内置 imagegen 新制地表、营寨与七策器物；[制作母版、完整提示词和导出记录](../../artifacts/ui-direction-v2/battle-style/README.md) 均已保存。下列五张替换原地表／营寨／卡图的运行路径，图片总数仍为 14；旧图不删除，但不随包复制。运行清单仍以 `src/render/assets.ts` 为准。

| 运行图 | 尺寸 | 字节 | 用途 |
| --- | --- | --- | --- |
| battlefield-plains.jpg | 589×887 | 87,881 | 旧土、灰岩、疏林地表 |
| battlefield-snow.jpg | 590×887 | 94,296 | 冷灰冻土、稀疏霜雪 |
| battlefield-desert.jpg | 589×887 | 85,383 | 干燥边地、风化岩坡 |
| siege-camps.png | 768×768 | 888,533 | 十二营寨与四个静态军士源窗，真 RGBA |
| strategy-props.png | 640×320 | 308,559 | 七种器物，4×2 图集末格留空，真 RGBA |

三种地表不再覆盖浅色洗白层；完整地表载入后不叠加额外小石堆，失败保留原 Canvas 景物。营寨用旧木、灰石、烟色瓦檐，一级／二级／三级绘制预算为 52×44／60×51／66×56，仍在原 66×56 包络内底对齐。四类六帧军士沿用原图集。七策器物共用于战场、图鉴、详情、战前与选策，图鉴／选策另用现有绢布纹理与木条装裱；锁态继续使用灰色 Canvas 轮廓。

## 2026-11-10 正式内页场景

运行清单以 `src/render/assets.ts` 的 14 张图为准。下方各日期的 7／9／10 张数量是历史记录。新增三张场景来自 [逐页设计母图和完整提示词](../../artifacts/ui-direction-v2/page-design/image-prompts.json)，没有再生成或覆盖母图；文字、状态、地图和按钮由 Canvas 实时绘制。

| 运行图 | 尺寸 | 字节 | 来源与用途 |
| --- | --- | --- | --- |
| war-table.jpg | 550×825 | 57,261 | scenes/war-table.png；俯视手册、战前、记录案 |
| drill-yard.jpg | 550×825 | 79,418 | scenes/drill-yard.png；演武场关目 |
| order-archive.jpg | 550×825 | 42,079 | scenes/order-archive.png；军令架和周榜告示 |
| command-cards.jpg | 768×384 | 75,225 | 既有 a-cards.jpg 等比编码；七策画片 |

以上以 Pillow JPEG 76、优化／渐进编码制作，工具仅用于制作，不加入项目依赖。`command-cards.jpg` 替换旧大卡图的运行路径，旧图保留为源记录；不降低营地或军士图集尺寸。纸面材质复用 war-table 的空白绢布裁切，不新增图片。字体资产另见 [本地题字字集](../fonts/README.md)。包体与桌面／真机验证边界只记在开发计划。

军帐设置使用 field-tent.jpg（550×1100，109,885 字节）。用 imagegen 生成帐篷、灯盏、木案和空白绢布。母版 exec-b976940d-3164-4cc1-a6e6-7ddf6e87b746.png。JPEG 66。文字和可交互控件由 Canvas 绘制。


2026-11-08 首页运行图改用 warfront-home.jpg（700×1400）。根据用户双屏参考图的左侧，通过 imagegen 生成无字的汉末城关、火盆、旗帜与行军背景，留出顶部标题与底部控件空间；母版 exec-42df7c0d-50ab-4c7c-adc9-dc76762c3a31.png，JPEG 73。标题、军衔和导航由 Canvas 绘制。


## 2026-11-04 山川地貌图集（正式运行新增一张）

内置 imagegen 以现有 `warfront-camps.png` 为画风参考制作6组低矮山脊／山石：3列为平原、雪地、砂地，2行为变化。母版 `warfront-landforms-master.png`（1536×1024）保留，运行版 `warfront-landforms.png`（384×256，95,420字节）经sips等比编码；该次只调整新素材发布尺寸，未降低旧营地／军士图集质量。内置原文件 `exec-298f6ac5-62df-44e3-b305-6f38c98ecc02.png`。母版及运行版均是真RGBA透明区，实际alpha与裁切窗由测试解码，不把预览底色当透明证明。

运行清单新增landforms后共10张；6个源窗由src/render/assets.ts的LANDFORM_SPRITE_CROPS定义，山石在规划包络内等比底对齐，失败使用同包络Canvas回退。河流、水纹与木桥按真实道路在Canvas绘制，不把整张概念地图带入游戏；运行不依赖母版或.tmp文件。微信4MiB与至少512KiB余量的既有检查保持。

完整生成提示词（内置 imagegen；仅参考原营地画风，不编辑原图）：

```text
Use case: stylized-concept
Asset type: ONE production transparent terrain sprite atlas for an original late-Han Chinese military outpost game. EXACT 3 equal columns by 2 equal rows, landscape canvas 3:2. Six fully isolated compact hand-painted rocky ridges. Reference image is for the existing camp sprites' brush detail, miniature high oblique projection and restrained natural colors only. No buildings in output.
Each cell has ONE entire asymmetrical low mountain ridge cluster made of 3-5 unequal rounded broken crags with smaller loose scree at the feet, generous 12% transparent margins, all roots and tiny bushes INSIDE its cell. Camera high oblique 3/4, light from upper left, all on same plane and foot baseline, ratio each cluster width:height about 1.6:1. Readable at 65px wide on a phone, crisp broken outer silhouettes and coarse warm rock strata; painterly rough detail matching the reference. These must look organic and weathered, NEVER regular triangles, pyramids, crystal points, polygon meshes or flat vector symbols. Not huge towering scenic mountains, not distant blue fog, no black outlines. No rectangular ground tiles, no sky or landscape background.
Top left: weathered grey olive rocks with ochre faces, sparse dark small pines and dry shrubs, sprawling low ridge.
Top middle: cold grey ridge with small pale snow patches settled in crevices, sparse small firs; stone remains visible, not white glacier.
Top right: warm grey sandstone broken low ridge with tan faces, dry grass and sparse scrub; not orange desert.
Bottom left: second grassland ridge variation, slightly narrower, blunt outcrops, dark olive sparse brush.
Bottom middle: second cold rocky snow variation, low broken boulders with snow in shade and tiny firs.
Bottom right: second warm sandstone variation, flat broken slabs and scree with tiny scrub.
True transparent alpha background around all six sprites, no painted checkerboard, no frame, no grid lines, no text, no letters, no labels, no flags, no units, no bridges or water. No cast shadows outside each cell. Restrained muted earth pigments; avoid fantasy, neon, glow, saturated green, photorealistic 3D and exaggerated cartoon proportions.

```


## 十策图标设计（2026-11-04，未接入运行）

[设计资产](../../artifacts/strategy-design-v1/README.md) 保存内置 imagegen 概念板、十张独立透明 SVG 母稿、完整提示词与交互分镜；规格见 05 G8／09 H9。母稿和概念板均未加入本目录正式素材清单，不替换 a-cards，不增加运行图片或微信包体。正式采用时需另做 PNG／Canvas 接入及真机核验。

## 2026-11-03 城池与四军整套重做

本节为当前城池／兵种素材入口，替代下方旧图集运行说明。内置 imagegen 新制四张 RGBA 图集，取代 `a-battle.png`、`a-battle-sample.png`、`a-troop-motion.png`、`a-cavalry-motion.png` 的运行路径，旧源文件保留但不打包；运行图片仍为 9 张，不叠加新旧两套。全六图、战前／图鉴／军令继续共用同一绘制入口。

| 正式运行图 | 尺寸 | 字节 | 制作母版文件名 |
| --- | --- | --- | --- |
| warfront-camps.png | 640×640 | 649,664 | exec-9f9eb55a-700d-4c5c-9fa9-d19eb357c20e.png |
| warfront-infantry.png | 768×512 | 345,268 | exec-fa8aa448-6a81-441a-9f7b-ef1b4fdf8e0f.png |
| warfront-foot.png | 1024×341 | 351,464 | exec-3b4d0033-c9f6-4b2f-b305-d8e11a109489.png |
| warfront-cavalry.png | 576×384 | 222,045 | exec-edaac9f9-de15-428a-8b38-2f0ec46caa8e.png |

母版均位于 `/Users/xuhe/.codex/generated_images/01a1a1a5-d98d-7263-a9ad-afbb8cdb0ca6/`；本机 sips 等比缩小只作发布编码，生产代码不依赖母版目录。骑兵和步兵初稿存在半透明底色，分别经内置图像工具做背景提取后才编码；初稿 `exec-ef7e5f09-3421-413b-bf8d-658ecc9dc167.png` 和 `exec-fb9aa4d7-187e-40d0-be45-77d9e22b7469.png` 没有发布。最终图以实际 alpha 解码验证透明区、非空源窗、四类脚部轮廓变化和无裁切，不把预览底色当透明证据。

城池图集是十二座独立完整营地和四种静态军士；三级用木栅、石墙院、成套门楼角楼递进，弓架／靶场、马厩／拴马、盾矛架、独立高塔分别识别兵种。四兵种各六帧；裁切采用校准后的独立 UV，每类等尺寸窗口，保持绘制锚点和实际队首不变。屋面及中立墙面染色按新素材重定位并验证不越出建筑透明边缘。没有把概念图中的字样、旗号、火器或虚构兵数带入游戏。

### 原始生成提示词（内置 imagegen）

**camps**

> Production sprite atlas for an original late Han Chinese ancient warfare mobile strategy game. Cohesive hand painted 2.5D miniature game art, high oblique view, left upper light, charcoal grey tiled roofs, aged ochre timber, dark desaturated blue grey lamellar armor, muted warm highlights, crisp strong silhouettes readable when downscaled. Real transparent alpha background, absolutely no painted checkerboard, no text, letters, labels, numbers, flags, UI or ground background. Each object completely isolated with transparent gutters. No Western castles, fantasy, modern guns or gold ornament. Square image, STRICT FOUR EQUAL COLUMNS AND FOUR EQUAL ROWS, 16 individual sprites, one object centered within each cell, generous transparent gap; no sprite crosses cell borders. Rows 1-3: exactly TWELVE complete standalone camps, not assembled parts. Columns left to right: infantry barracks, archer training camp, cavalry stable, defensive watchtower. Row 1 tier one: small wooden palisade courtyard with ONE modest building; infantry has shield-and-spear rack at gate, archer has clearly visible round target and bow rack, cavalry has tethered small horse and stable lean-to, tower is a distinctly tall narrow square wooden watchtower with an enclosed ground stockade. Row 2 tier two: enclosed stone-and-timber courtyard with a gated entrance and flanking work sheds; retain each type's clear shield rack / target range / open stable with horse / tall stone lookout identity. Row 3 tier three: fortified compact stone settlement with robust gatehouse and paired corner defenses, larger wall mass and roof tiers, keep each type's primary function visually unmistakable; tower must emphasize a tall central stone watchtower, cavalry must visibly include stable paddock, archer must include open target range. Each camp has complete outer wall/palisade, courtyard ground INSIDE wall only, deep gate recess, textured timber and tiled roofing. Bottom front gate points to lower right, all 12 share same oblique angle. Camps should substantially fill 80% of each square cell, rows 1 to 3 read progressively larger and stronger, not same building recolored. NO hanging flags, no colored faction identifiers, no large shadows outside sprite. FOURTH ROW: four standalone static soldier sprites in same columns: spear-and-round-shield infantry, bow-in-hand archer, mounted lancer on brown horse, heavy rectangular-shield garrison guard. All face right in three quarter view, full bodies, feet on same baseline. The last row is only four soldier sprites, no buildings. 4x4 regular atlas.

**infantry**

> Production sprite atlas for an original late Han Chinese ancient warfare mobile strategy game. Cohesive hand painted 2.5D miniature game art, high oblique view, left upper light, charcoal grey tiled roofs, aged ochre timber, dark desaturated blue grey lamellar armor, muted warm highlights, crisp strong silhouettes readable when downscaled. Real transparent alpha background, absolutely no painted checkerboard, no text, letters, labels, numbers, flags, UI or ground background. Each object completely isolated with transparent gutters. No Western castles, fantasy, modern guns or gold ornament. Landscape image, STRICT THREE EQUAL COLUMNS by THREE EQUAL ROWS, NINE cells. Row 1 contains exactly three complete infantry barracks at levels 1, 2, 3: low timber palisade and shield/spear rack, enclosed courtyard with tiled gate, fortified stone gatehouse with paired corner towers. Neutral grey roofs and weathered timber. Rows 2 and 3 contain SIX successive walk cycle animation frames of THE SAME infantry soldier facing screen-right in three quarter view: row 2 left to right frames 1 2 3; row3 left to right frames4 5 6. Han infantry wears a broad grey lamellar cuirass, small rounded helmet with short black neck guard, ochre sash and brown boots, carries a compact round shield on near arm and a long vertical spear on far side. No plume or long streaming cloth. Full spear and helmet inside every cell. Frame1 left foot reaches forward heel down, right leg reaches back; frame2 left leg supports with right heel lifting; frame3 right knee clearly raised passing left leg; frame4 right foot reaches forward heel down; frame5 right leg supports with left heel lifting; frame6 left knee raised passing right. Same soldier scale, head height, spear orientation, body center and exact ground baseline across all six cells. Animate LEG JOINTS, feet are visibly different; do not just slide or rotate the same sprite. All feet on common relative baseline 88% cell height. Infantry occupies 70% cell height with whitespace above spear tip and generous side gutters. Crisp bold dark silhouette, no detached shadows, no checkerboard.

**foot**

> Production sprite atlas for an original late Han Chinese ancient warfare mobile strategy game. Cohesive hand painted 2.5D miniature game art, high oblique view, left upper light, charcoal grey tiled roofs, aged ochre timber, dark desaturated blue grey lamellar armor, muted warm highlights, crisp strong silhouettes readable when downscaled. Real transparent alpha background, absolutely no painted checkerboard, no text, letters, labels, numbers, flags, UI or ground background. Each object completely isolated with transparent gutters. No Western castles, fantasy, modern guns or gold ornament. Landscape image. STRICT SIX EQUAL COLUMNS by TWO EQUAL ROWS, 12 full-body character animation frames, one centered in each cell. Top row: SIX successive walk cycle frames of the SAME Han archer; bottom row: SIX frames of the SAME Han garrison guard. All face screen-right in three quarter view. ARCHER: lighter grey lamellar vest, short brown sleeves, compact helmet, a prominent large curved wooden bow visibly held in near hand, quiver with feathered arrows on back, no spear, no shield. GUARD: bulky dark lamellar coat, heavier closed helmet and neck guard, massive upright rectangular wooden shield with metal edging covering near forearm and torso, short sword on far side, NO bow, no tower carried, visibly broader than archer. Colors neutral muted slate and ochre, no faction colors. Each row one consistent character identity, proportions and equipment across six frames. Same ground baseline 90% within each cell, same torso height and scale. Frames1 to6: left-foot-forward contact, weight shifts onto left and right heel lifts, right knee lifted in passing, right-foot-forward contact, weight shifts onto right and left heel lifts, left knee lifted in passing. Clearly articulate knees and boot positions in every adjacent frame; do not rotate or slide same image. Weapons are stable but arms swing a little. Occupy 75% cell height, full limbs and all weapon tips inside cell with generous transparent gutters, no characters cut off or touching. No figures besides these exact 12.

**cavalry**

> Production sprite atlas for an original late Han Chinese ancient warfare mobile strategy game. Cohesive hand painted 2.5D miniature game art, high oblique view, left upper light, charcoal grey tiled roofs, aged ochre timber, dark desaturated blue grey lamellar armor, muted warm highlights, crisp strong silhouettes readable when downscaled. Real transparent alpha background, absolutely no painted checkerboard, no text, letters, labels, numbers, flags, UI or ground background. Each object completely isolated with transparent gutters. No Western castles, fantasy, modern guns or gold ornament. Landscape image, STRICT THREE EQUAL COLUMNS by TWO EQUAL ROWS. Exactly SIX successive trot cycle animation sprites of the SAME mounted Han cavalry lancer on the SAME brown horse, all facing screen-right in side three quarter view. Frame order top row 1 2 3, bottom row4 5 6. Rider has dark slate lamellar cuirass, compact helmet, ochre saddle cloth, long upright wooden spear, no banner or plume. Horse is a sturdy small brown warhorse with black mane and tail, visible leather reins, functional saddle, four distinct articulated legs. Rider remains seated and steady, horse silhouette must stay consistent in length and scale, same torso center and common hoof contact baseline at 90% each equal cell. Frame1 near foreleg forward and diagonal far hindleg forward, frame2 weight bearing with opposite knee lifting, frame3 passing pose with two clearly lifted hooves, frame4 opposite diagonal reach, frame5 opposite weight bearing and knee lift, frame6 opposite passing pose. Include believable shoulder/knee/hock articulation; distinct legs and hoof silhouettes in all six frames, not sliding the whole horse or changing camera. Whole horse and rider and full vertical spear visible inside each cell, horse body occupies 75% cell width, at least 10% transparent left and right gutters and clear space over spear tip. No detached shadows or ground.

### 背景提取提示词（内置 imagegen）

**骑兵**

> Background extraction only. The reference is the EDIT TARGET: a 3 column by 2 row six-frame cavalry game sprite sheet. Remove the ENTIRE grey background including all gradient and ground shadows between and inside the horse legs, under the hooves, around spear shafts and between rider and reins. Output genuinely transparent alpha PNG, not a colored or checkerboard background. Preserve all six existing mounted soldiers and horses, their exact positions, proportions, scale, colors, camera, animation poses and spear tips; do not add or remove frames, do not redraw or invent legs, do not rearrange cells. Crisp antialiased cutout edges, no opaque halo or detached shadow. Keep the same 3x2 layout and canvas aspect.

**步兵**

> Background extraction only. EDIT TARGET is this original 3x3 atlas: row1 three infantry camps, rows2-3 six infantry walk frames. Remove ALL brown/grey/black gradient background and ALL soft outer ground shadows, including between the spear shafts and bodies and between legs. Genuine transparent alpha PNG with fully empty transparent gutters and no painted matte or checkerboard. Preserve all nine existing sprites, all exact positions, animation poses, armor, spear tips, camp walls and inside courtyard earth. Keep the same 3 columns and 3 rows and same aspect. Do not redraw the characters, do not crop or merge cells. Isolate only the three camps and six men with clean antialiased cutout edges.


本目录保存“谋定山河”的正式本地素材与制作源，构建复制到浏览器与微信相同路径。图片不包含实际库存、兵数、按钮或卡牌文字；所有交互及真实状态由 Canvas 绘制。

此前方案 A 使用 `a-home.jpg`、`a-cards.jpg`、`a-terrain-plains.jpg`、`a-terrain-snow.jpg`、`a-terrain-desert.jpg`。同名 PNG 是正式制作母版，JPEG 使用 macOS sips 同尺寸编码，质量 76；五张运行图共 1,800,963 字节。另使用 `a-battle.png`（640×640 RGBA、616,913 字节）承载四类三级营地与四兵种，另有 `a-battle-sample.png`（768×512 RGBA、358,796 字节）用于新版三级步兵营和六帧步兵迈步，共七张运行资源。建筑与军士改为手绘立体微缩造型，原有 Canvas 实现仅作加载／绘制失败回退；旧建筑／兵种原图仍保留，已退出运行资源清单与构建包。首页 1024×1536，卡图 1774×887、严格4×2，地表均1024×1536。完整提示词与原始源路径见 [核心插画](../../artifacts/ui-direction-v2/core-art.md) 与 [三种地表](../../artifacts/ui-direction-v2/terrain-art.md)。本轮战场素材使用真实透明母版，校准源区与原始提示词见 [战场造型制作记录](../../artifacts/ui-direction-v2/battle-art.md)。

当前样板制作来源、完整提示词和编码说明见 [A01 战场样板](../../artifacts/ui-direction-v2/battle-sample.md)。两张战场 PNG 母版均保留，不进入构建。

当前运行资源以 `src/render/assets.ts` 的 9 项为准：平原环境已改为下述 `warfront-ground.jpg`，旧 `a-terrain-plains.jpg` 保留为源记录但不再打包；首页使用 `home-courtyard.jpg`，853×1844、JPEG 70、418,529 字节，替换旧 `a-home.jpg`，不同时打包；PNG 母版保留但不进入运行包。出征前庭背景已去除标题、按钮、胶囊及旗帜文字，全部交互实时绘制。完整提示词和制作说明见 [首页制作记录](../../artifacts/ui-direction-v2/home-courtyard-production.md)。

下表为此前版本保留的资源记录。

素材于 2026-09-12 使用内置 `image_gen.imagegen` 文生图制作。用户草图与原创三屏概念用于理解美术方向，未直接复制竞品人物、标识或页面截图。完整制作提示词见 `sources.json`；它是来源记录，不进入运行包。

| 文件 | 职责 | 处理 |
| --- | --- | --- |
| home.jpg | 全幅城关首页、山水与军案 | 原始 948×1659 PNG 编码 JPEG 65，未裁切 |
| cards.jpg | 七策主题插画 | 原始 1448×1086、4 列×2 行，按行征兵／兼行／乡勇／火袭／屯田／神速／扩营／空白；JPEG 65 |
| buildings.png | 四类三级中性建筑 | 原始 1448×1086 RGBA；十二项使用核验后的独立源矩形，不能等分裁切 |
| troops.png | 保留的早期四兵种姿态图集；当前小兵来自 a-battle.png，art.ts 保留 Canvas 回退 | 原始 1774×887 RGBA；八项独立源矩形，弓与阵营标识实时绘制 |
| terrain-plains.jpg | 平原背景 | 1024×1536，JPEG 65；L01／A01 |
| terrain-snow.jpg | 雪地背景 | 1024×1536，JPEG 65；L02／A02 |
| terrain-desert.jpg | 大漠背景 | 1024×1536，JPEG 65；L03／A03 |

编码使用 macOS `sips`，仅转换发布格式，不重新绘制或改变尺寸。cards 原 PNG 带轻微透明度，JPEG 已铺底并实际检查。构建同步清理输出目录中的旧 JPG／PNG，只复制 `ART_SOURCES` 注册的运行图片，不把制作母版、来源文档与概念稿一起发布。

原始生成记录保存在本机图像输出目录，本轮可重建的编码母版保存在 `.tmp/original-art/masters/`；正式程序不依赖该临时目录。生产图片是本目录中的文件。


## 2026-11-03 夯土战场样板

运行文件：`warfront-ground.jpg`，1024×1536，318,701 字节。使用内置 imagegen 文生图制作；母版位于 `/Users/xuhe/.codex/generated_images/01a1a1a5-d98d-7263-a9ad-afbb8cdb0ca6/exec-f85f2159-b048-48db-b782-98db15c46790.png`，以 `sips -s format jpeg -s formatOptions 65` 转换发布格式，不重绘、不裁切。A01 以 86% 不透明度叠于底色；L01 复用淡化层。替换资源清单中的平原路径，图片数仍为 9，旧原图不删除；正式运行只依赖本目录 JPEG，不依赖母版目录。

素材只含开放泥土、低矮碎草和屏边松石。营地、路线、数字、军旗、UI 与效果全部实时绘制，不把概念截图作为战场。概念图中生成的官衔、国号、库存和火器没有接入游戏。

生成提示词（内置工具原文）：

> Use case: stylized-concept. Asset type: production background texture for portrait 2D Canvas mobile ancient Chinese warfare strategy game. Generate ONLY the bare battlefield ground, no UI, no buildings, no troops, no text, no flags, no roads, no paths, no boundaries, no grid, no stones in circular objectives. Tall portrait 2:3 image. High oblique top down hand painted game terrain consistent with late Han miniature war camps. The entire central 90% is open traversable dusty ochre clay earth, worn compacted dirt, subtle broken dry moss and muted olive grass patches, tiny flat gravel, painterly texture, irregular soft natural color planes of warm earth and cooler shadow. NOT pale mint green or white paper. Medium value readable ochre ground like an authentic trampled encampment. Strong atmospheric depth from cooler desaturated far TOP to warmer foreground bottom, restrained saturation. Only the outermost 3% left and right edges and bottom 6% may contain cropped dark pine branches and weathered grey angular boulders, enough to frame foreground without covering gameplay. Top 8% has very distant low scrub blending into ground, no horizon, no sky, no mountains, no river or body of water. Clear center, rich tactile soil but avoid high frequency detail or dark blotches. Left upper light, soft grounded side shadows at edges only. Original handcrafted game production art, visually rich 2.5D, no photorealism, no Japanese architecture or fantasy magic. This will be used behind existing precisely placed nine miniature camps; do not invent camps or roads. All routes will be drawn separately by the engine.
