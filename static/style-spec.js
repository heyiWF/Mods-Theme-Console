export default {
 "*": {
  "hidden": ["隐藏图层", "bool", false],
  "anchorX": ["水平", {"start":"左","center":"居中","end":"右","stretch":"左右拉伸"}, "center"],
  "anchorY": ["垂直", {"start":"顶","center":"居中","end":"底","stretch":"上下拉伸"}, "center"],
  "opacity": ["不透明度", 0, 1, 1],
  "rotation": ["旋转 °", -360, 360, 0],
  "flipX": ["水平翻转", "bool", false],
  "flipY": ["垂直翻转", "bool", false],
  "x": ["横坐标 dp", -16384, 16384, 0],
  "y": ["纵坐标 dp", -16384, 16384, 0],
  "w": ["宽 dp", 1, 16384, 1],
  "h": ["高 dp", 1, 16384, 1]
 },
 "text field analog month week agenda progress control status rect ellipse line polygon star triangle heart diamond arrow arc ring cross tag bubble wave path motif": {
  "fill": ["颜色", "color", "accent"]
 },
 "text field month week agenda": {
  "size": ["字号", 1, 1200, 18]
 },
 "text field month week agenda progress analog": {
  "weight": ["字重", {"100":"100","200":"200","300":"300","400":"400","500":"500","600":"600","700":"700","800":"800","900":"900"}, 400]
 },
 "month week agenda analog progress": {
  "accent": ["强调色", "color", "accent"]
 },
 "month week": {
  "weekStart": ["每周起始", {"0":"周日","1":"周一","6":"周六"}, 1]
 },
 "field": {
  "format": ["自定义格式", "text", 200, ""]
 },
 "text field": {
  "role": ["文字类别", {"auto":"自动识别","time":"时间文字","date":"日期文字","supporting":"辅助文字"}, "auto"],
  "speed": ["速度 dp/s", 10, 120, 40],
  "pause": ["停顿 ms", 0, 5000, 1000],
  "gap": ["间隔 dp", 8, 96, 24],
  "align": ["对齐", {"left":"左对齐","center":"居中","right":"右对齐"}, "center"],
  "italic": ["斜体", "bool", false],
  "spacing": ["字距", -30, 100, 0],
  "lineHeight": ["行高", 0.2, 5, 1.25],
  "motion": ["切换动画", {"inherit":"跟随主题","none":"无动画","fade":"淡入淡出","slide_up":"上滑","slide_down":"下滑","slide_right":"右滑","scale":"缩放","flip":"翻转","scan":"扫描"}, "inherit"],
  "overflow": ["内容溢出", {"auto":"自动","marquee":"跑马灯","shrink":"自动缩小","wrap":"自动换行","ellipsis":"省略号"}, "auto"]
 },
 "text": {
  "text": ["文本内容", "text", 2000, ""]
 },
 "control": {
  "text": ["控件标签", "text", 80, ""]
 },
 "text field analog month week agenda progress status rect ellipse line polygon star triangle heart diamond arrow arc ring cross tag bubble wave path motif image video weather material": {
  "shadow": ["阴影", 0, 80, 0],
  "blur": ["图层高斯模糊", 0, 64, 0]
 },
 "text field rect ellipse line polygon star triangle heart diamond arrow arc ring cross tag bubble wave path motif": {
  "gradient": ["渐变终点颜色", "color", "fill"],
  "angle": ["渐变角度", -360, 360, 0]
 },
 "rect image video progress material": {
  "radius": ["圆角", 0, 4096, 0]
 },
 "text field rect ellipse line polygon star triangle heart diamond arrow arc ring cross tag bubble wave path motif image video": {
  "strokeWidth": ["线宽", 0, 128, 0],
  "stroke": ["描边", "color", "#000000"]
 },
 "image video": {
  "fit": ["缩放", {"cover":"裁切","contain":"完整","stretch":"拉伸"}, "cover"]
 }
}
