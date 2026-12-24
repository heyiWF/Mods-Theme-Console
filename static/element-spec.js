export default {
 "field": {
  "blinkColon": ["时间冒号闪烁", "bool", false],
  "colonBlinkRate": ["闪烁频率", {"half_second":"亮 0.5 秒，灭 0.5 秒","one_second":"亮 1 秒，灭 1 秒"}, "half_second"]
 },
 "status": {
  "indicator": ["状态类型", {"network":"网络状态","battery":"电池电量"}, "network"],
  "iconSet": ["图标风格", {"material":"Material","android":"Material Android","lucide":"Lucide"}, "material"]
 },
 "analog": {
  "face": [
   "盘面",
   {
    "plain": "透明",
    "round": "圆盘",
    "petal": "花瓣",
    "square": "圆角方盘",
    "burst": "齿轮"
   },
   "plain"
  ],
  "plate": ["盘面色", "color", "#eee7ff"],
  "numerals": [
   "数字",
   {
    "none": "隐藏",
    "all": "阿拉伯数字",
    "quarters": "四个整点",
    "even": "偶数",
    "roman": "罗马数字",
    "han": "中文",
    "minutes": "分钟",
    "dual": "24 小时"
   },
   "none"
  ],
  "numberSize": ["数字大小", 7, 36, 14],
  "numberRadius": ["数字半径 %", 38, 90, 70],
  "numberColor": ["数字色", "color", "fill"],
  "ticks": [
   "刻度",
   {
    "none": "隐藏",
    "hours": "整点",
    "lines": "分钟",
    "dots": "圆点",
    "bars": "胶囊",
    "rail": "轨道"
   },
   "lines"
  ],
  "tickLength": ["长刻度", 1, 32, 12],
  "tickWidth": ["刻度粗细", 0.5, 10, 3],
  "minorLength": ["短刻度", 1, 20, 3],
  "tickColor": ["刻度色", "color", "fill"],
  "hourHand": [
   "时针",
   {
    "round": "圆头",
    "needle": "柳叶",
    "arrow": "箭头",
    "block": "平头",
    "circle": "空心圆",
    "kite": "菱形"
   },
   "round"
  ],
  "hourWidth": ["时针粗细", 0.4, 14, 7],
  "hourLength": ["时针长度", 15, 94, 47],
  "hourInk": ["时针颜色", "color", "fill"],
  "minuteHand": [
   "分针",
   {
    "round": "圆头",
    "needle": "柳叶",
    "arrow": "箭头",
    "block": "平头",
    "circle": "空心圆",
    "kite": "菱形"
   },
   "round"
  ],
  "minuteWidth": ["分针粗细", 0.4, 14, 4],
  "minuteLength": ["分针长度", 15, 94, 72],
  "minuteInk": ["分针颜色", "color", "fill"],
  "secondHand": [
   "秒针",
   {
    "round": "圆头",
    "needle": "柳叶",
    "arrow": "箭头",
    "block": "平头",
    "circle": "空心圆",
    "kite": "菱形"
   },
   "round"
  ],
  "secondWidth": ["秒针粗细", 0.4, 14, 1.6],
  "secondLength": ["秒针长度", 15, 94, 78],
  "secondInk": ["秒针颜色", "color", "accent"],
  "seconds": ["显示秒针", "bool", true],
  "sweepHand": ["连续走秒", "bool", true],
  "hub": ["轴心大小", 0, 12, 4],
  "tail": ["指针尾长", 0, 25, 5]
 },
 "month week": {
  "swipe": ["允许横滑翻页", "bool", false],
  "weekdays": ["星期标题", "bool", true],
  "weekendInk": ["周末颜色", "color", "fill"],
  "todayMark": [
   "今天",
   {
    "circle": "圆形",
    "squircle": "圆角",
    "dot": "圆点",
    "ring": "描边",
    "line": "下划线",
    "none": "不标记"
   },
   "circle"
  ],
  "todayInk": ["今天文字", "color", "#ffffff"],
  "cellGap": ["格间距", 0, 12, 2],
  "showLunar": ["显示农历", "bool", false],
  "showTerm": ["节气", "bool", false],
  "showFestival": ["节日", "bool", false],
  "showPhase": ["月相", "bool", false],
  "showCycle": ["干支日", "bool", false],
  "showAnimal": ["生肖", "bool", false],
  "rotateFields": ["轮播所选字段", "bool", false],
  "interval": ["间隔 秒", 1, 90, 4],
  "detailSize": ["副行字号", 4, 40, 9],
  "detailInk": ["副行颜色", "color", "fill"]
 },
 "month": {
  "showTitle": ["显示月份标题", "bool", false],
  "titleFormat": ["标题格式", "text", 80, "yyyy年M月"],
  "titleSize": ["标题字号", 6, 120, 19],
  "showArrows": ["切换月份箭头", "bool", false],
  "showJump": ["跳转日期按钮", "bool", false],
  "adjacent": ["相邻月份", "bool", false],
  "compact": ["按周数紧凑排列", "bool", false]
 },
 "week": {
  "direction": [
   "排列方向",
   {
    "horizontal": "横向",
    "vertical": "纵向"
   },
   "horizontal"
  ]
 },
 "agenda": {
  "agendaRows": ["可见日程行数", 1, 12, 3],
  "agendaEmpty": ["无日程时显示", "text", 80, "暂无日程"],
  "agendaTime": ["显示日程时间", "bool", true],
  "agendaLines": ["显示分隔线", "bool", true]
 },
 "progress": {
  "period": [
   "周期",
   {
    "minute": "分钟",
    "hour": "小时",
    "day": "日",
    "week": "周",
    "month": "月",
    "quarter": "季度",
    "year": "年"
   },
   "day"
  ],
  "meter": [
   "样式",
   {
    "bar": "线条",
    "vertical": "竖条",
    "dots": "圆点",
    "blocks": "分段",
    "wave": "波浪",
    "ring": "圆环",
    "arc": "仪表",
    "orbit": "星轨"
   },
   "bar"
  ],
  "segments": ["分段数量", 2, 120, 12],
  "band": ["环宽 / 波宽", 1, 80, 9],
  "invert": ["显示剩余", "bool", false],
  "caption": [
   "文字",
   {
    "none": "隐藏",
    "percent": "百分比",
    "label": "周期与百分比",
    "fraction": "当前 / 总数"
   },
   "none"
  ],
  "textInk": ["文字颜色", "color", "#22213e"],
  "labelSize": ["字号", 5, 120, 18]
 },
 "motif": {
  "motif": [
   "轮廓",
   {
    "Circle": "圆形",
    "Square": "圆角方形",
    "Slanted": "斜方形",
    "Arch": "拱门",
    "Fan": "扇形",
    "Arrow": "箭头",
    "SemiCircle": "半圆",
    "Oval": "椭圆",
    "Pill": "胶囊",
    "Triangle": "圆角三角",
    "Diamond": "菱形",
    "ClamShell": "贝壳",
    "Pentagon": "五边形",
    "Gem": "宝石",
    "Sunny": "阳光",
    "VerySunny": "烈日",
    "Cookie4Sided": "四角饼干",
    "Cookie6Sided": "六角饼干",
    "Cookie7Sided": "七角饼干",
    "Cookie9Sided": "九角饼干",
    "Cookie12Sided": "十二角饼",
    "Ghostish": "幽灵",
    "Clover4Leaf": "四叶草",
    "Clover8Leaf": "八叶草",
    "Burst": "放射星",
    "SoftBurst": "柔和放射",
    "Boom": "爆炸星",
    "SoftBoom": "柔和爆炸",
    "Flower": "花朵",
    "Puffy": "蓬松云",
    "PuffyDiamond": "云朵菱形",
    "PixelCircle": "像素圆",
    "PixelTriangle": "像素三角",
    "Bun": "面包",
    "Heart": "爱心",
    "bloom": "团花",
    "cookie": "饼干",
    "sun": "太阳",
    "clover": "四叶",
    "fan": "扇贝",
    "pill": "胶囊",
    "pebble": "卵石",
    "arch": "拱门",
    "gem": "宝石",
    "spark": "星芒",
    "ripple": "涟漪",
    "bun": "云团"
   },
   "bloom"
  ],
  "petals": ["瓣数", 3, 36, 12],
  "roundness": ["起伏 %", 0, 75, 18]
 }
}
