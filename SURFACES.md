# 形状、材质和渐变

## 液态玻璃的增强参数

先把带细线的图片放在玻璃下，再用「材质对照」观察边缘。建议先选清透、棱镜或透镜预设，每次只改一项。旧版经典折射可在图层属性中切换到增强折射。

| 属性 | 范围 / 默认值 | 观察位置 |
| --- | --- | --- |
| 折射率 × 100 | 100–300 / 150 | 用折射角调节边缘的位移。数值 150 对应相对折射率 1.5 |
| 边缘曲线 | 25–300% / 100% | 调整折射沿边缘向中心衰减的分布 |
| 镜面高光 | 0–200% / 85% | 朝向光源的一侧亮度 |
| 高光锐度 | 1–64 / 4 | 数值越大，亮带越集中 |
| 内阴影 | 0–100% / 12% | 内缘的暗部层次 |

参考 [Ybouane 的在线调节示例](https://liquid-glass.ybouane.com/) 与 [archisvaze 的 WebGL 实现](https://github.com/archisvaze/liquid-glass/blob/main/webgl.html) 的折射率、边缘与高光控制思路。项目将这些参数映射到 [optics.js](static/optics.js) 的 WebGL 2 着色器和 CPU 像素处理。两端按相同公式计算，保留旧画板的参数默认值。显示效果为屏幕空间近似，会受背景分辨率、硬件和浏览器的采样差异影响。

## 放置与调节

1. 在左侧「形状」中点击轮廓，或拖动到画板上。Material 分组提供 AndroidX 的 35 个轮廓。可以搜索本地化名称或原始名称，例如 Clover4Leaf、Cookie12Sided、PixelTriangle。右侧「轮廓」可以原位换形状。
2. 在要处理的背景上面放置形状，在形状上面放文字。进入「形状材质」选普通填充、模糊玻璃、亚克力、液态玻璃。多选时只改可编辑的填充形状。线段、圆环、圆弧、自由笔迹等没有填充面的图层不提供材质。
3. 用「材质对照」查看当前帧。背景要有明暗或纹理变化才容易看清效果。每块画板最多启用 12 个材质图层，包含隐藏层。

![在花形轮廓上设置亚克力](docs/studio-lens.png)

| 效果 | 调节方法 |
| --- | --- |
| 模糊玻璃 | 高斯模糊与毛玻璃是同一材质下的两组参数。先选「高斯模糊」，再增加着色、饱和度和边缘高光即可逐步过渡到「毛玻璃」。下方「图层高斯模糊」只影响当前图层自身。 |
| Fluent 亚克力 | 先选亚克力颜色和着色强度。自动亮度会根据底色明度、饱和度和着色比例调节混合。关闭后用「亮度混合」单独调节。颗粒强度可设为 0。切换到亚克力会保留形状原有的填充与渐变，切回其他材质时再次使用。 |
| 液态玻璃 | 先调折射、边缘厚度和亮度，再调色散与放大。带凹口的轮廓也会沿内缘折射。对照经典与增强算法时保持背景和时间相同。 |

## 多段渐变

「外观 → ＋ 渐变」把原填充设为起点。点击「＋ 色标」在最大间隙中插入一个插值颜色，拖动位置条或输入百分比改变位置。两端固定在 0% 和 100%，内侧色标不能越过相邻位置。最多 16 个色标。可删除中间色标、反转整个渐变、改变角度，或移除渐变恢复为起点色。

点颜色块打开取色面板。可在色板上拖动、用方向键调整饱和度和亮度、拖动色相条，或粘贴六位 HEX。颜色实时预览，Esc 恢复本次打开前的颜色。画板上选区文字的颜色在确认时写入。

![编辑多段渐变](docs/studio-stops.png)

## 语言与输入

登录页、侧栏和画板顶部均可选择简体中文、繁體中文、English。默认简体中文。面板将选择保存在当前站点的 `mods_lang` Cookie 中，有效期一年。切换前，画板先保存已完成的编辑。遇到冲突或保存失败时留在当前页。未提交的普通表单会先提示确认。

- 界面语言与画板「语言」分开。作品文字、作者名、已保存的图层名、备注、上传文件名及格式指令保留作者输入。时间、农历等预览取决于作品配置。字段标记如 `{宜}` 必须保留原写法，切换界面语言不会改写标记。
- 在时间选择器上切换月份或输入年份，用方向键选择日期，再输入时分秒并确认。清除时间或点击「实时」恢复当前设备时间。时间只用于预览。
- 下拉菜单按 ↑ ↓ 移动，Enter 选择，Esc 关闭。超过 8 个选项会显示搜索框。文件选择由系统文件管理器完成。
- 开发时在 `static/messages.js` 维护三语表，键为简体文案，值依次是繁体与英文。模板使用 `tr()`，网页模块使用 `t()`。不要翻译数据 ID、存储值或用户输入。编辑器和管理面板从同一张表读取，更新后需重启服务。

## 协议与实现

沿用画板 schema 1。新版编辑器能打开旧版 `blur`、`frost`、`liquid` 和旧版造型。发布含新轮廓、亚克力或多段渐变的作品前，应先更新离线播放器，旧版校验器可能拒绝新增字段。

| 字段 | 含义 |
| --- | --- |
| `motif` | 形状图层使用 `kind: "motif"` 以及区分大小写的 AndroidX 名称。旧名称继续解码。 |
| `fill`、`gradient`、`angle` | 线性渐变两端的 RGB 颜色与角度。没有渐变时仅使用填充。 |
| `stops` | 可省略。例 `[{"at":28,"color":"#8577ee"},{"at":75,"color":"#ee7799"}]`。最多 14 个中间点，位置为 1 至 99 之间严格递增的整数。 |
| `effect` | 普通填充无需此字段。模糊玻璃的两组新预设都写为 `frost`。亚克力写为 `acrylic`，液态玻璃写为 `liquid`。 |
| `acrylicColor`、`autoLuminosity`、`luminosity`、`noise` | 仅亚克力使用。默认 #F3F3F3、自动、72%、2%。手动亮度 0–100%，噪点 0–20%。 |

### 材质来源与差异

- [WinUI AcrylicBrush.cpp](https://github.com/microsoft/microsoft-ui-xaml/blob/main/controls/dev/Materials/Acrylic/AcrylicBrush.cpp) 是主要参考。[微软亚克力设计说明](https://learn.microsoft.com/windows/apps/design/style/acrylic) 介绍背景与应用内的区别。默认使用 30 dp 模糊和 2% 纹理。按 Canvas 的合成模式依次混合亮度、颜色和固定噪点纹理，避免动画中每一帧颗粒闪烁。
- 交叉参考 [Avalonia 的 ExperimentalAcrylicMaterial](https://github.com/AvaloniaUI/Avalonia/blob/master/src/Avalonia.Base/Media/ExperimentalAcrylicMaterial.cs) 的色调与有效透明度处理。Canvas 仅采样画板中已绘制的图层，不读取桌面。模糊核、色彩空间、纹理与 Windows 合成器有差别。
- [AndroidX MaterialShapes](https://developer.android.com/reference/kotlin/androidx/compose/material3/MaterialShapes) 的轮廓由 `tools/ExportShapes.java` 从 Material3 Android 1.5.0-beta01、graphics-shapes Android 1.0.1 导出。版权和许可见 [轮廓说明](static/MATERIAL-SHAPES-NOTICES.txt) 和 [Apache 2.0](static/GLASS-APACHE.txt)。不需要运行时下载。更换版本时，把 AAR 内的 classes.jar、Compose 图形及几何依赖、collection-jvm、Kotlin 标准库放入 Java classpath，再运行以下命令。

```sh
java -cp "$SHAPES_CLASSPATH" tools/ExportShapes.java > material-shapes.new.js
diff -u static/material-shapes.js material-shapes.new.js
```

审核轮廓差异，同步名称、静态资源和校验规则，再按 [离线播放器说明](STUDIO.md) 执行 `sync-player.mjs`。带凹口的轮廓经过栅格化与欧氏距离计算，CPU 和 WebGL 2 共用边缘法线。测试覆盖全部 35 种轮廓、材质裁剪、渐变插值、噪点稳定性与两套渲染路径。
