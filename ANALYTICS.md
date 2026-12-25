# 访问统计接入（GoatCounter，可插拔）

当前状态：**未启用**。`index.html` 里的 `window.GOATCOUNTER_CODE = "";` 留空时，
页面不加载任何外部脚本，也不产生任何统计数据。

## 启用步骤（注册后约 1 分钟）

1. 在 https://www.goatcounter.com/ 注册。注册时选的账号名就是站点代码，
   形如 `xxx.goatcounter.com` 里的 `xxx`（同系列工具同在 ka-ggg.github.io 下、
   路径不同，共用同一个 GoatCounter 站点即可按路径区分，不用每个工具都建站）。
2. 把 `index.html` 里的 `GOATCOUNTER_CODE` 空字符串改成站点代码，例如
   `window.GOATCOUNTER_CODE = "ka-ggg";`（只填代码，不要把官网给的整段
   `<script>` 贴进来；同系列工具仓库做同样改动，变量名统一为 `window.GOATCOUNTER_CODE`）。
3. 提交并等 GitHub Pages 上线后，自己打开页面一次，到 GoatCounter 后台
   确认出现该路径的访问记录，再开始对外分发。

## 归因口径（已埋好，无需再改链接）

- 页脚互链：`utm_source=image-watermark&utm_medium=footer&utm_campaign=micro-tools`
- README 互链：`utm_source=image-watermark&utm_medium=readme&utm_campaign=micro-tools`
- 完成/下载后导流卡（图片压缩/格式转换、证件照换底色）：`utm_source=image-watermark&utm_medium=done`
- 不要用 `?from=`，GoatCounter 不认这个参数。

## 本工具的边界

- 本工具纯前端，图片在浏览器本地处理，预设只保存在本浏览器 localStorage；
  启用统计脚本只记录页面访问，不接触图片内容或预设。
- 默认留空，因此「页面不加载第三方统计脚本」在当前配置下成立；启用后页脚
  这句文案仍按工具页当前实现描述，若要继续对外宣称不加载第三方脚本，就保持
  留空，或同步调整文案（以实际配置为准，不许写多）。
- GoatCounter 无 cookie、不存个人数据，只记页面访问，不碰用户文件。
- 广告拦截器会挡掉一部分统计（作者估计约三成），数据只作量级参考。
