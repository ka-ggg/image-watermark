# 图片批量加水印

免费在线给图片批量加文字水印：一次选多张，自定义水印内容、字号、颜色与透明度，选九宫格位置或全图平铺防盗图，逐张下载或打包 ZIP。适合发图、作业截图、商品图打标，与[图片压缩/格式转换](https://ka-ggg.github.io/image-compress/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)是同一批图片处理需求。

**在线使用：https://ka-ggg.github.io/image-watermark/**

## 特点

- 纯浏览器本地处理，图片不上传服务器，免注册打开即用；支持拖拽、点击选择、粘贴图片
- 文字水印：内容、字号（占图宽百分比，批量图尺寸不一时比例一致）、颜色、透明度、倾斜角度、可选深色描边
- 位置：九宫格单水印，或全图平铺（奇偶行错开、默认倾斜 -30°）
- 实时预览（点列表行切换预览图），批量处理后逐张下载或一键打包 ZIP
- 输出 JPG / PNG；零依赖原生 JS（Canvas 绘制 + 自写 ZIP store 打包），单页即可运行、离线可用

## 说明

转 JPG 时透明背景填白色。加水印后无法从成品恢复原图，请保留原图。

## 本地运行

直接用浏览器打开 `index.html` 即可。核心逻辑在 `core.js`，自测：`node tests/core.test.js`。

## 作者说明

作者是一名高二在读学生，负责提需求与验收；本工具主要由 AI（Muse）协助完成，在此致谢。同系列还有[表格清洗](https://ka-ggg.github.io/table-cleaner/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)、[表格拆分/合并](https://ka-ggg.github.io/table-split-merge/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)、[证件照换底色](https://ka-ggg.github.io/id-photo-bg/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)与[图片压缩/格式转换](https://ka-ggg.github.io/image-compress/?utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools)。

MIT License
