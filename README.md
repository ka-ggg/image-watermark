# 图片批量加水印

免费在线给图片批量加水印：一次选多张，文字 / Logo 图片 / 两者叠加，自定义字号、颜色与透明度，选九宫格位置或全图平铺防盗图，常用设置存预设，逐张下载或打包 ZIP。适合发图、作业截图、商品图打标，与[图片压缩/格式转换](https://ka-ggg.github.io/image-compress/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)是同一批图片处理需求。

**在线使用：https://ka-ggg.github.io/image-watermark/**

## 特点

- 纯浏览器本地处理，图片不上传服务器，免注册打开即用；支持拖拽、点击选择、粘贴图片
- 文字水印：内容、字号（占图宽百分比，批量图尺寸不一时比例一致）、颜色、透明度、倾斜角度、可选深色描边
- Logo 水印：上传透明底 PNG 等 Logo 图，可单独用或与文字上下叠加，大小按占图宽百分比、透明度与文字共用
- 预设保存：3 个内置预设（右下角署名 / 全图防盗平铺 / 居中大字）+ 自存预设（只存本机浏览器 localStorage，小 Logo 随预设一起存），下次一键套用
- 位置：九宫格单水印，或全图平铺（奇偶行错开、默认倾斜 -30°）
- 实时预览（点列表行切换预览图），批量处理后逐张下载或一键打包 ZIP
- 输出 JPG / PNG；零依赖原生 JS（Canvas 绘制 + 自写 ZIP store 打包），单页即可运行、离线可用

## 为什么这样做（竞品与取舍）

- **Logo 水印**：卖家、博主真正要打的是品牌 Logo，不只是文字。设计类平台（如 Canva、稿定一类）能做，但要注册登录、进编辑器逐张排版，批量几十张商品图很费时；本工具上传一次 Logo、选好比例，整批图同一标准出图，且 Logo 和原图都不离开本机——品牌素材不上云，对商家是实打实的安心点。
- **平铺防盗模式**：单角水印一裁就没，防盗图（样图、稿件预览、未付款预览）必须全图平铺+倾斜。桌面软件能做但要装、要学；在线水印站多要先把原图上传——防盗图先上传给陌生服务器，逻辑上就别扭。本工具平铺奇偶行错开、覆盖旋转后的四角，本地生成，预览图发出去之前原图没出过这台电脑。
- **批量打包 ZIP**：逐张点下载在几十张时是灾难，浏览器还会拦连续下载。不少免费在线工具把「批量/ZIP」放在付费或注册墙后；这里零依赖自写 ZIP 打包（store 模式），不引 CDN、断网也能用，批量是默认能力不是付费项——这是和图片压缩同一用户群（发图前批量处理）最顺手的衔接。
- **预设保存**：水印是重复劳动——同一家店、同一账号每次参数都一样。竞品靠账号云同步保存，代价是注册和数据上云；本工具预设存本机浏览器，零注册、零上传，下次打开一键套用。对个人卖家/学生博主这种单机高频场景，本地预设比云账号更轻；代价是换设备不互通，如实说明，不假装有云同步。

一句话定位：不和设计平台拼模板，只做「批量、本地、免注册」这一件小事做到顺手。

## 说明

转 JPG 时透明背景填白色。加水印后无法从成品恢复原图，请保留原图。

## 本地运行

直接用浏览器打开 `index.html` 即可。核心逻辑在 `core.js`，自测：`node tests/core.test.js`。

## 作者说明

作者是一名高二在读学生，负责提需求与验收；本工具主要由 AI（Muse）协助完成，在此致谢。同系列还有[表格清洗](https://ka-ggg.github.io/table-cleaner/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)、[表格拆分/合并](https://ka-ggg.github.io/table-split-merge/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)、[证件照换底色](https://ka-ggg.github.io/id-photo-bg/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)与[图片压缩/格式转换](https://ka-ggg.github.io/image-compress/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)。

MIT License
