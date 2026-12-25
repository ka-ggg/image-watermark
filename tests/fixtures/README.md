# E2E 测试素材

`tests/browser.e2e.js` 使用的固定素材，由 `make_fixtures.py`（Pillow）生成：

| 文件 | 原始像素 | EXIF Orientation | 浏览器显示尺寸 | 用途 |
|---|---|---|---|---|
| `示例图.jpg` | 600×400 | 6（顺时针转 90°） | 400×600 | 中文名、竖拍自动转正 |
| `exif-200x100.jpg` | 200×100 | 6 | 100×200 | 规格要求的 200×100 → 100×200 验证 |
| `商品图.jpg` | 800×600 | — | 800×600 | 中文名、批量处理 |
| `dup/商品图.jpg` | 640×480 | — | 640×480 | 与上一张同名，验证 ZIP 去重 |
| `大图.jpg` | 3000×2000 | — | 3000×2000 | 最大边长缩放 / JPG 质量 |
| `logo.png` | 240×160 透明 PNG | — | — | Logo 与「文字 + Logo」模式 |
| `corrupt.jpg` / `empty.jpg` | — | — | — | 损坏/空文件失败提示 |

重新生成：

```bash
python3 tests/fixtures/make_fixtures.py
```
