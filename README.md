# 贴片助手 · LIPEX BOM Scan

拿起一袋元件，扫一下立创商城的料袋二维码，手机就会在 3D 电路板上框出对应焊位。贴好一颗，标记一颗，下次打开接着贴。

**[下载最新版 Android APK](https://github.com/XayahTheRebel/LIPEX_BOM_Scan/releases/latest/download/LIPEX_BOM_Scan.apk)** · [版本记录](https://github.com/XayahTheRebel/LIPEX_BOM_Scan/releases) · [MIT 许可证](LICENSE)

适用于 Android 8.0 及以上。使用嘉立创 EDA 专业版导出的**单板交互式 BOM（.html）**，文件在手机上解析，断网也能用。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/scan-dark.png">
  <img src="docs/images/scan-light.png" alt="扫描 C86295 的演示二维码。正面有 8 个黄色焊位框，切到背面还能看到 C516 和 C517。">
</picture>

**清单里有 10 颗，为什么只看到 8 颗？** 图中的 PCB1 正面有 8 颗，另 2 颗在背面。点「背面」就能看到 `C516` 和 `C517`。底部的位号带「背」字，也可以直接点它跳到背面。

图中是应用界面和模拟料袋。二维码只用于演示料号匹配，安装包不含 PCB1。若你的 BOM 里也有 `C86295`，可以扫图试用，数量和位置以你导入的板卡为准。

## 第一次贴片

### 1. 在电脑上导出，在手机上导入

在嘉立创 EDA 专业版的 **PCB 编辑器**中选择 **「导出」→「交互式BOM」**。把完整的 `.html` 文件传到手机，打开贴片助手，点「导入交互式 BOM」选中它。

<img src="docs/images/export.png" width="440" alt="应用内的导出菜单示意图。选择高亮的交互式 BOM，普通物料清单不包含板卡视图。">

也可以从「工具」打开「焊接辅助工具」，再选「导出」→「离线html」。导入后点顶部的「?」能重看教程，返回时保留贴装进度。[查看嘉立创图文教程](https://prodocs.lceda.cn/cn/pcb/export-interactive-bom/)

### 2. 扫料袋，找焊位

点「扫描料袋」，一次只把**一个二维码**放进框里。识别到商品编号后，视图会移到对应区域。

| 想做什么 | 怎么操作 |
| --- | --- |
| 看清某一颗 | 点板上的位号标签或底部的位号。单指拖动，双指缩放 |
| 核对另一面或焊盘 | 点「正面」「背面」切换板面，点「焊盘」隐藏或恢复元件模型 |
| 回到全板 | 点视图右上角的四角框按钮 |
| 料袋反光或只有照片 | 点「相册识别」，选择照片。识别不到时可先裁到二维码附近 |
| 没有二维码或 BOM 缺少商品编号 | 点「查料」，输入位号（如 `R10`）、型号或料号，点选结果 |

### 3. 贴好后标记进度

选中 `C516`，贴好后点「标记已贴」。黄色框变成带 ✓ 的绿色框，这种物料的进度从 **0/10** 变为 **1/10**。点「撤销已贴」可恢复为待贴。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/mark-dark.png">
  <img src="docs/images/mark-light.png" alt="C516 标记前后对比。选中单个位号后，标记已贴按钮变为撤销已贴，其余 9 个位号不变。">
</picture>

> **「全部」包括正反两面。** 只贴了一颗时，先点它的位号。选中「全部」后再点「标记已贴」或「跳过」，会改动同一物料的所有位号，包括先前跳过的位号。撤销会将当前选中的位号重置为待贴。

顶部显示整板进度，跳过的位号不计入整板总数。底部显示当前物料的进度，跳过数量单独列出。进度按板卡和位号保存在本机。

## 常见问题

<details>
<summary>扫出来的料号找不到，或者识别成了别的编号？</summary>

优先扫料袋二维码。订单条码可能不含商品编号。应用会读取 `{pc:C86295,qty:10}` 中的 `pc` 或单独的 `C86295`，按完整编号匹配。袋装数量不决定要贴多少颗。若当前板卡缺少该编号，请核对导入的文件，再用位号或型号查料。

</details>

<details>
<summary>扫描窗口关了，为什么相机还显示「待命」？</summary>

首次点「扫描料袋」时申请相机权限。已授权后，载入板卡会提前打开后置相机。扫码完成或关闭窗口后，应用在前台最多保留 45 秒预览，方便连续扫码。待命时停止识码，不录音、不保存视频，但会额外耗电，系统可能继续显示相机指示灯。

点工具栏相机图标可立即关闭相机。切到后台、导入文件、查看教程或从扫码切换到相册或手动输入时也会释放相机。相机已关闭或断开时，点图标可重新打开扫码窗口。

</details>

<details>
<summary>哪些文件可以导入？板子缺一块或模型不完整怎么办？</summary>

- 支持单板交互式 HTML，最大 100 MB，最多 5000 个位号。普通 Excel、CSV 和拼板不支持。导出版本不同，文件结构可能有差异。
- 应用从 `window.files` 读取 `bom_merge`，通过 `designator_info` 获取位号与坐标，并使用导出文件中的 `web` 图层、丝印、焊盘和 OBJ 模型。缺失模型会显示为简化外形。
- 建议更新 Android System WebView。没有 WebGL 2 时回退到二维视图。大文件和高分辨率照片会占用较多内存。
- 分段板框、异形槽、背面镜像和特殊封装可能显示不完整。贴装前请核对实板方向、元件极性和不贴清单。

</details>

<details>
<summary>数据保存在哪里？能切换亮暗主题吗？</summary>

应用只申请相机权限，界面、3D 和识码库随 APK 提供。应用读取选中的文件，不执行 HTML 中的脚本。最近一块板的解析数据和各板进度保存在手机上，清除应用数据会一起删除。

默认跟随系统主题。点顶部的太阳或月亮切换主题，应用会记住选择。系统开启减少动态效果时，视图会直接定位。

</details>

## 从源码构建

Windows PowerShell 7、Node.js 22+、JDK 17、Android SDK Platform 35、Build Tools 35.0.0。

```powershell
npm ci
node --test tests/bom.test.mjs tests/frame.test.mjs tests/camera.test.mjs tests/labels.test.mjs
./build.ps1 -Sdk "$env:ANDROID_HOME"
```

安装包输出到 `dist/LIPEX_BOM_Scan.apk`。首次构建在 `.local/` 生成独立签名密钥和口令，请妥善保管并自行备份。自编译版本和发布版本签名不同，换签安装前请注意保留进度。

默认使用文字标识。可将授权的单路径 `lipex_icon_only.svg` 和 `trademark_black.svg` 放入 `.local/brand/` 参与本机构建。应用图标的 SVG 和 PNG 预览会输出至 `dist/`。

运行 `node build.mjs` 可以单独构建网页资源。在本机通过 localhost 提供 `build/assets/` 即可调试。相机需要安全上下文。

## 测试范围

自动测试包含编号字段解析、正反面分组、坐标变更、拒绝错误文件、单点取景和多位号取景、连续扫码复用、超时和相机断开。在桌面 Chromium 移动视口验证了导入、相册识别、亮暗主题、定位动画和位置高亮，安卓真机相机和不同设备兼容性仍需验证。

依赖授权见 [THIRD_PARTY.md](THIRD_PARTY.md)。请勿在公开 issue 中上传带有订单、客户信息或未公开电路的原始文件。
