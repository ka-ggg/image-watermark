# 图片批量加水印

免费在线给图片批量加水印：一次选多张，文字 / Logo 图片 / 两者叠加，自定义字号、颜色与透明度，九宫格位置或全图平铺防盗图，常用设置存预设，逐张下载、打包 ZIP，或把成品导出为多页 PDF。手机竖拍图会自动按 EXIF 方向转正，可调 JPG 质量、限制最大边长，导出时重新编码，不带定位/设备等 EXIF 元数据。适合发图、作业截图、商品图打标、证件/复印件用途声明。

**在线使用：https://ka-ggg.github.io/image-watermark/**

## 特点

- 纯浏览器本地处理，图片不上传服务器，免注册打开即用；支持拖拽、点击选择、粘贴图片
- 文字水印：内容、字号（占图宽百分比，批量图尺寸不一时比例一致）、颜色、透明度、倾斜角度、可选深色描边
- Logo 水印：上传透明底 PNG 等 Logo 图，可单独用或与文字上下叠加，大小按占图宽百分比、透明度与文字共用
- 预设保存：4 个内置预设（右下角署名 / 全图防盗平铺 / 居中大字 / 证件·复印件用途）+ 自存预设（只存本机浏览器 localStorage，小 Logo 随预设一起存），下次一键套用
  - 「证件/复印件用途」为 `仅供 报名 使用 · 他用无效`，平铺、倾斜 -25°、透明度 30%、字号 4.5%，深色字适配浅色证件/复印纸；只是用途声明模板，是否满足受理方要求以对方规定为准
- 位置：九宫格单水印，或全图平铺（奇偶行错开、默认倾斜 -30°）
- 输出控制：JPG 质量 50–100（默认 92）；最大边长可选原尺寸 / 2048 / 1280 像素，只缩小不放大；处理后列表显示每张成品的尺寸与大小
- EXIF 方向：用 `createImageBitmap(file, { imageOrientation: 'from-image' })` 自动按 EXIF Orientation 转正，不可用时回退到 `Image`；Canvas 重编码会去掉定位、设备等 EXIF 元数据
- 多页 PDF：每张成品一页，A4 纵向等比居中；JPG 成品直接以 DCTDecode 嵌入，PNG 成品按当前 JPG 质量用 Canvas 转成 JPEG；零依赖自写 PDF 结构，生成器在 `core.js`
- 实时预览（点列表行切换预览图）；批量处理后逐张下载、一键打包 ZIP（重名自动加序号，不互相覆盖）或导出 `watermarked-images.pdf`
- 完成态导流：处理完成/下载后显示「下一步」卡，推荐同用户群的图片压缩/格式转换与证件照换底色（`utm_source=image-watermark&utm_medium=done`）；开始新一轮处理或清空后隐藏，不打断主流程
- 输出 JPG / PNG；零依赖原生 JS（Canvas 绘制 + 自写 ZIP store 打包 + 自写最小 PDF），单页即可运行、离线可用

## 隐私

纯前端本地处理，图片不上传服务器，页面使用 GoatCounter 访问统计（无 cookie，只记页面访问）；关掉页面图片即消失。
（同系列的表格清洗在线版不同：文件会上传到服务器内存中处理。）

预设只存在本浏览器 localStorage，不会上传，也不会跨设备同步。访问统计是可插拔的 GoatCounter 钩子，当前默认留空、不加载任何外部脚本；启用方式与口径见 [ANALYTICS.md](ANALYTICS.md)。

## 为什么做这个（市场与取舍）

先说清楚：**批量加水印不是我们的差异化护城河。** 2026-12-25 核查时：

- [智数云图片加水印](https://zsrhkj.com/tools/image-watermark/)：免费、本地、文字/Logo/组合、单个/平铺/随机、批量 ZIP、导出 PDF、用途模板。
- [TapCub 加水印](http://tapcub.com/zh/tools/add-text-to-image/add-watermark)：免费本地、文字+Logo、九宫格/平铺、批量套用打包 ZIP。
- [iLoveIMG](https://www.iloveimg.com/zh-cn/watermark-image)：免费水印每任务 30 个文件。

水印功能已被免费本地竞品做满，单做水印没有护城河。保留它的理由是**矩阵同用户群承接**：和图片压缩、证件照换底色是同一批「发图 / 报名 / 交作业 / 商品图」用户，页脚互链最自然。能提供的是组合而不是独有功能：零依赖纯本地、批量不限张数免登录、预设只存本机、证件/复印件用途声明模板、成品直接导出多页 PDF。

未做/砍掉项与原因：

- 云端同步、账号体系：和「不注册、不上传」冲突，不做。
- 随机分布水印：九宫格精确位置与全图平铺已覆盖主要用途，不做。
- EXIF 拍摄时间/地点叠加：读取原图元数据有隐私顾虑，优先级低，不做。
- PDF 通用编辑（合并/拆分页面等）：不在本工具职责内，且会引入外部 PDF 库，不做。
- HEIC / 相机 RAW 解码：浏览器不能原生解码，需额外 WASM，不在本次范围；读取失败会明确提示，请先转成 JPG/PNG。
- 云端/跨设备预设同步：只做本机 localStorage，换设备不互通。

## 已知限制

- PDF 固定 A4 纵向、每张一页、等比居中，不提供纸张尺寸选项。
- 水印只是叠加在画面上，不提供版权法律保护；请保留原图，加水印后无法从成品恢复。
- 已实测环境为 Linux 上的 Chromium 156 headless（桌面 1440×900 + 移动 390×844）；iOS Safari、微信内置浏览器尚未真机验证。

## 本地运行与测试

直接用浏览器打开 `index.html` 即可（或在本目录运行 `python3 -m http.server` 后访问）。核心逻辑在 `core.js`。

```bash
node tests/core.test.js                      # 核心逻辑单元测试
python3 tests/fixtures/make_fixtures.py      # 重新生成 E2E 素材（需要 Pillow，可选）

# 浏览器端到端测试（需要可用的 Chromium 与 puppeteer-core）
NODE_PATH=<含 puppeteer-core 的 node_modules> node tests/browser.e2e.js
# 可选：CHROME_PATH=/path/to/chrome 指定浏览器
```

`tests/browser.e2e.js` 覆盖：桌面 1440×900 与移动 390×844；EXIF 转正（200×100 + Orientation=6 → 100×200）；JPG 质量与最大边长；4 个内置预设；单张下载 / ZIP 去重 / 多页 PDF 真实下载与结构校验；Logo 与「文字+Logo」模式；PNG 成品转 JPEG 进 PDF；损坏/空文件失败提示；完成态导流卡的显示/隐藏与 UTM；页面不加载第三方脚本与页脚隐私口径。素材说明见 [tests/fixtures/README.md](tests/fixtures/README.md)。

## 作者说明

作者是一名高二在读学生，负责提需求与验收；本工具主要由 AI（Muse）协助完成，在此致谢。

## 同系列微工具

- [表格清洗](https://ka-ggg.github.io/table-cleaner/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)（在线版为服务器内存中处理，与其余纯前端工具不同）
- [表格拆分/合并](https://ka-ggg.github.io/table-split-merge/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)
- [证件照换底色](https://ka-ggg.github.io/id-photo-bg/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)
- [图片压缩/格式转换](https://ka-ggg.github.io/image-compress/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)

MIT License
