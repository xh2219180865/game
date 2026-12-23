# 本地题字字集

2026-12-21 全量界面文案补字：当前发布字集 **424,836 字节、925 个 Unicode 映射**，SHA-256 为 `63613d61c6db462db72f63375c23bf87392e95669de83b01db1b70cf9173cbcd`。保留此前全部 644 个映射，补入 `src/` 中全部 270 个缺失汉字（含「商、店、购、买、币、视、频、批、转、抽、份、利、我、铁、卫」等按钮与界面字）及 11 个标点符号，补充原件保存在 `artifacts/ui-direction-v2/page-design/fonts/wenkai-tc-5.ttf`。

2026-12-03 古风文案补字：前版发布字集 **277,832 字节、644 个 Unicode 映射**，SHA-256 为 `0a34a77a197401564b48b238bacbcdc344215c3f8787d92988d58ee5ad9db472`。保留此前全部 611 个映射，补入「帐、议、舆、辞、赏」等 33 字；补充原件 `wenkai-tc-4.ttf`、请求地址与哈希见同一来源清单。通过 [Google Fonts 的按字取集接口](https://developers.google.com/fonts/docs/getting_started#optimizing_your_font_requests)取得同源 LXGW WenKai TC 字形，合并后继续使用 Shanhe WenKai 名称与原许可。发布包仅包含合并字集，不依赖临时原件或运行时联网。

当前 Canvas 全部横排、使用普通数字；构建字集移除未用的竖排和可选分数字形替换，保留横排 contextual alternates。补字后包内字体反而比前版少 640 字节，不改变原有 Unicode 字符的横排轮廓。下文 2026-11-10 数据为前版记录。

`shanhe-wenkai.ttf` 用于题名、设置项和操作牌，不替换长正文、倒计时或战场精确人数。来源为设计稿保存的四段 LXGW WenKai TC 字集，原始 URL、SHA-256 与许可见 [来源清单](../../artifacts/ui-direction-v2/page-design/fonts/manifest.json)。完整 SIL Open Font License 保留在 `OFL.txt`。

2026-11-10 发布字集用 fontTools 合并上述四个 TTF，按 `src/render`、`src/core`、`src/app` 的 TypeScript 文案取子集、去 hinting，并将 family／full／PostScript 等名称改为 **Shanhe WenKai**，避免沿用上游保留名称。未改笔画。文件 278,472 字节，包含 611 个 Unicode 映射；SHA-256 为 `6cf3668c5dc8939373fdc891310dfe95c71f8f0919817b3a6366126472dc38ed`。这是有限显示字集，不是完整中文字库；新增文案需检查缺字。

浏览器经 FontFace 从包内加载，微信经可选 `wx.loadFont`；失败或缺字使用系统楷体、宋体、serif。浏览器加载不阻塞开局与存档。字体和许可均随两端构建复制，无 CDN 请求、运行时依赖或系统安装。桌面实际加载证据及真机待验范围见 [开发计划](../../docs/10-开发计划.md)。
