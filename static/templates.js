import {id, template, draw} from "./render.js";
import {component} from "./material.js";
import {surfaces} from "./glass.js";

export const catalog={
  clock:[
    ["aurora","极光轨道","液态玻璃 · 数字时钟"],
    ["mono","番茄刻度","高对比 · Material"],
    ["sunrise","薄暮海岸","毛玻璃 · 指针时钟"],
    ["","星环","经典 · 双时钟"]
  ],
  calendar:[
    ["iris","晴空日程","Material · 月历"],
    ["horizon","暮色周刊","毛玻璃 · 周视图"],
    ["paper","纸上时光","暖白 · 月历"],
    ["","蓝莓月历","经典 · 月历"]
  ],
  pro:[
    ["solstice","山间日签","山水 · 宜忌"],
    ["lagoon","月相潮汐","液态玻璃 · 农历"],
    ["orchid","花事","花瓣 · Material"],
    ["","朝阳","经典 · 插画日历"]
  ]
};

const colors={
  aurora:["#111733","#a9fbec"],mono:["#f2f1ed","#e74427"],sunrise:["#55345c","#ffe5ba"],
  iris:["#f1f2fc","#5151cc"],horizon:["#29213e","#f2d7ff"],paper:["#f9f6ed","#a7462e"],
  solstice:["#f5ecd9","#a03928"],lagoon:["#072f38","#9ff5e0"],orchid:["#fff4f2","#8e3459"]
};
const white="#ffffff", coal="#1d1d20";

export function starter(kind,key) {
  if(!key||!catalog[kind].some(row=>row[0]===key))return template(kind);
  const [bg,accent]=colors[key], base=template(kind),layers=[];
  const add=(type,name,x,y,w,h,fill,extra={})=>{
    layers.push({id:id(),kind:type,name,x,y,w,h,fill,...extra});
  };
  const rect=(x,y,w,h,fill,radius=0,opts={})=>add("rect","色块",x,y,w,h,fill,{radius,...opts});
  const orb=(x,y,w,h,fill,opts={})=>add("ellipse","光斑",x,y,w,h,fill,opts);
  const text=(str,x,y,size,fill,w=310,opt={})=>
    add("text",str,x,y,w,size*1.42,fill,{size,text:str,align:"left",weight:500,...opt});
  const field=(format,x,y,size,fill,w=310,opt={})=>
    add("field",format,x,y,w,size*1.4,fill,{size,format,align:"left",...opt});
  const middle={align:"center"};
  const centered=(label,y,size,color,options={})=>text(label,20,y,size,color,320,{...middle,...options});
  const date=(pattern,y,size,color,options={})=>field(pattern,15,y,size,color,330,{...middle,...options});
  const panel=(effect,x,y,w,h,radius,fill,opts={})=>
    add("rect",surfaces[effect].name,x,y,w,h,fill,{...surfaces[effect],radius,effect,...opts});
  const widget=(type,x,y,w,h,extra={})=>layers.push({id:id(),...component(type,accent),x,y,w,h,...extra});
  const wave=(y,height,fill,opts={})=>add("wave","山峦",-18,y,396,height,fill,opts);
  const rule=(x,y,w,fill)=>rect(x,y,w,1,fill);
  const header=(caption,ink)=>{
    text(caption,24,42,12,ink,220,{weight:700,spacing:1.8});
    field("HH:mm",243,40,15,ink,92,{align:"right",weight:600});
  };
  if(key==="aurora"){
    rect(0,0,360,800,bg,0,{gradient:"#483175",angle:85,locked:true});
    orb(135,8,312,472,"#ff94c5",{gradient:"#624aff",angle:95,rotation:39,blur:19});
    orb(-122,200,480,287,"#91ffee",{gradient:"#2868e6",angle:80,rotation:-36,blur:10});
    orb(-140,492,424,264,"#155b8f",{gradient:"#241952",angle:40,rotation:27,blur:18});
    for(let i=0;i<4;i++)add("ring","光晕",-78+i*8,174+i*8,530-i*16,306-i*16,white,
      {strokeWidth:.7,rotation:-36,opacity:.18+i*.05});
    panel("liquid",20,170,320,206,48,"#111833",{tint:33,bend:24,thickness:27,dispersion:42,fresnel:60,shadow:16});
    panel("frost",29,556,302,106,32,"#10132c",{tint:54});
    centered("A U R O R A    /    0 1",75,11,white,{weight:600,spacing:1});
    date("M 月 d 日     EEEE",202,16,white,{weight:600});
    date("HH:mm",222,90,white,{weight:600,spacing:-1});
    date("{农历}   ·   {节气日}",411,15,white);
    field("ss",136,456,26,accent,88,{...middle,font:"monospace"});
    widget("meter",112,508,136,4,{name:"今日进度",bind:"day",fill:"#555882",radius:2});
    text("晨间提醒",55,578,13,accent,155);
    text("07:30",54,598,31,white,150,{weight:600});
    widget("switch",250,592,52,32,{fill:"#6b7184",onColor:"#16343b",ink:white});
    centered("○    ●    ○",723,10,white);
  }
  if(key==="mono"){
    header("CLOCK  /  01",coal);
    widget("tabs",22,94,316,44,{text:"时钟|闹钟|计时",fill:"#deddd7",ink:coal,accent:coal});
    orb(29,180,302,302,"#e4e2da");
    add("ring","轮廓",48,199,264,264,"#cfcdc4",{strokeWidth:2});
    add("arc","弧形刻度",48,199,264,264,accent,{start:-130,sweep:196,strokeWidth:10});
    date("HH:mm",278,70,coal,{weight:700,spacing:-1});
    date("MM / dd    E",380,15,coal,{weight:600});
    widget("list",22,530,316,72,{text:"工作日闹钟\n周一至周五",fill:white,ink:coal});
    widget("list",22,613,316,72,{text:"睡眠提醒\n每天  23:00",fill:white,icon:"moon",ink:coal});
    widget("fab",150,708,60,60,{radius:30,shadow:6});
  }
  if(key==="sunrise"){
    rect(0,0,360,800,"#81518d",0,{gradient:"#ffb178",angle:84,locked:true});
    orb(204,286,121,121,"#fff6ce",{gradient:"#ffd089",angle:87});
    wave(369,180,"#b16873");wave(416,199,"#854265",{flipX:true});
    wave(478,160,"#552e52");rect(0,633,360,170,"#552e52");
    panel("frost",36,83,288,288,144,"#442946",{tint:32,backdrop:12});
    add("analog","暮色表盘",50,97,260,260,white,{accent:"#ffdc80",seconds:true});
    date("HH:mm:ss",496,45,white,{weight:600});
    date("MM / dd   ·   EEEE",573,18,white);
    centered("D U S K    B A Y",676,11,accent,{spacing:2});
    widget("chip",121,716,118,36,{text:"睡眠模式",icon:"moon",fill:"#714769",ink:accent});
  }
  if(key==="iris"){
    const ink="#232749";
    header("AGENDA",ink);
    field("{完整月份}",22,78,39,ink,230,{weight:700});
    widget("chip",244,91,91,34,{text:"今天",ink:accent,fill:"#e1e1fc"});
    rect(17,158,326,306,white,30);
    add("month","当月",32,179,296,262,ink,{accent,size:15,weekStart:1});
    field("d 日  ·  EEEE",25,488,18,ink,247,{weight:600});
    widget("badge",290,490,39,23,{text:"02"});
    widget("list",18,532,324,69,{text:"设计评审\n09:00 – 09:40",icon:"time",fill:"#dcdefe"});
    widget("list",18,613,324,69,{text:"散步\n17:30 – 18:00",icon:"sun",fill:"#ffdfce",accent:"#ab4a32"});
    widget("nav",18,708,324,68,{fill:white,index:1});
  }
  if(key==="horizon"){
    rect(0,0,360,800,bg,0,{gradient:"#63386f",angle:96,locked:true});
    orb(-145,-65,458,490,"#8547e4",{gradient:"#46265d",angle:94,blur:32});
    orb(183,157,285,440,"#ffbb96",{gradient:"#ef61bd",angle:85,rotation:45,blur:32});
    panel("frost",16,208,328,130,32,"#221331",{tint:32});
    panel("liquid",17,423,326,221,35,"#291837",{tint:48,bend:8});
    header("THIS WEEK",white);
    field("MM / dd",21,85,58,white,300,{weight:700});
    field("EEEE   ·   {农历}",25,167,14,white);
    add("week","本周",29,230,302,84,white,{accent:"#a64a94",size:16,weekStart:1});
    text("今日安排",25,367,23,white,230,{weight:700});
    for(const [i,time,label] of [[0,"09:30","工作会议"],[1,"13:00","午间阅读"],[2,"18:15","健身"]]){
      const y=454+i*60;
      text(time,43,y,15,accent,66,{font:"monospace"});
      rect(120,y,3,24,accent,2);text(label,146,y,16,white,145);
    }
    widget("button",96,695,168,49,{text:"新建日程",icon:"add",ink:"#30193c"});
  }
  if(key==="paper"){
    const ink="#382d24";
    header("日  历   /   月  报",ink);
    rule(24,77,312,ink);
    field("dd",15,81,108,ink,171,{font:"Georgia"});
    field("yyyy / MM",194,134,21,ink,140,{align:"right",font:"Georgia"});
    field("EEEE",201,181,17,accent,133,{align:"right"});
    rule(24,251,312,ink);
    add("month","月历",21,278,318,282,ink,{accent,size:16,weekStart:0,font:"Georgia"});
    rule(24,587,312,ink);
    field("{节气日}",24,621,24,accent,312,{font:"serif"});
    field("{干支年}年  {农历}    /    {物候}",24,675,14,ink);
    add("progress","一天进度",25,740,310,3,"#ded7ca",{accent});
  }
  if(key==="solstice"){
    const ink="#293e32";
    orb(183,111,126,126,"#e16643",{gradient:"#f1ab78",angle:90});
    for(let i=0;i<4;i++)wave(216+i*33,122,["#c7ccb5","#849f90","#476e60","#223e33"][i],{flipX:i%2===0});
    rect(0,432,360,53,"#223e33");
    text("岁时记",24,44,19,ink,160,{font:"serif",spacing:4});
    field("yyyy  /  MM",195,47,16,ink,140,{align:"right",font:"Georgia"});
    field("dd",20,99,80,ink,150,{font:"Georgia"});
    field("EEEE",28,211,15,ink,140);
    date("{干支年}年    {农历}",390,24,bg,{font:"serif"});
    date("{节气}   /   {物候}",444,14,bg);
    for(const [i,key] of ["宜","忌"].entries()){
      const y=538+i*71,col=i?accent:ink;
      rect(27,y,38,38,col,10);
      text(key,27,y+6,18,bg,38,{...middle,font:"serif"});
      field("{"+key+"}",85,y-6,16,ink,246,{font:"serif",h:50,wrap:true});
    }
    rule(25,692,310,ink);
    date("{干支日}日   ·   {时辰}   ·   {生肖}",721,15,ink);
  }
  if(key==="lagoon"){
    rect(0,0,360,800,"#071d32",0,{gradient:"#155669",angle:78,locked:true});
    orb(-165,315,530,454,"#44d5bd",{gradient:"#083646",angle:90,blur:33});
    for(let i=0;i<4;i++)add("ring","潮痕",22-i*34,113-i*34,316+i*68,316+i*68,accent,{opacity:.26-i*.046,strokeWidth:.9});
    orb(89,173,182,182,"#edfff4",{gradient:"#48a2be",angle:78});
    orb(139,144,160,174,"#114c60",{gradient:"#509eab",angle:35,opacity:.85});
    panel("liquid",21,365,318,265,38,"#083643",{tint:48,thickness:20,dispersion:32,shadow:12});
    panel("frost",50,688,260,57,29,"#01333b",{tint:32});
    header("L U N A   /   月 相",white);
    date("{月相}",111,17,white);
    date("MM / dd",392,46,white,{font:"Georgia"});
    date("{农历}    EEEE",466,18,accent);
    rule(52,517,256,"#83c7c2");
    field("宜   {宜}",44,525,14,white,272,{...middle,h:40,wrap:true});
    field("忌   {忌}",44,573,14,white,272,{...middle,h:40,wrap:true});
    date("HH:mm    ·    {时辰}    ·    {干支日}日",705,14,white);
  }
  if(key==="orchid"){
    const ink="#4a263a";
    for(let i=0;i<8;i++){
      const angle=i*Math.PI/4;
      orb(131+68*Math.cos(angle),155+68*Math.sin(angle),98,138,i%2?"#eea7bb":"#f3bbc9",
          {rotation:i*45+90,gradient:"#ffd5b7",angle:84,opacity:.92});
    }
    orb(112,156,136,136,bg);
    header("花   期    /    DAILY",ink);
    date("dd",168,62,accent,{font:"Georgia"});
    date("{完整月份}",255,15,ink);
    date("{农历}   ·   {节气日}",395,21,ink,{weight:600});
    widget("card",20,463,320,167,{text:"",icon:"none",fill:white});
    field("宜   {宜}",44,478,15,ink,272,{h:43,wrap:true});
    field("忌   {忌}",44,530,15,accent,272,{h:43,wrap:true});
    field("{冲煞}",44,584,14,ink,272);
    widget("tabs",32,683,296,45,{text:"黄历|节日|月相",fill:"#f3d7e2"});
    date("yyyy / MM / dd    EEEE",752,12,accent);
  }
  return {...base,background:bg,accent,layers};
}

export function gallery(parent,kind,choose){
  parent.replaceChildren();
  const now=new Date();
  for(const [key,name,note] of catalog[kind]){
    const item=document.createElement("button");
    item.className="preset";item.type="button";item.dataset.preset=key;
    const canvas=document.createElement("canvas");
    canvas.width=324;canvas.height=720;
    const title=document.createElement("b"),desc=document.createElement("small");
    title.textContent=name;desc.textContent=note;
    item.append(canvas,title,desc);
    item.onclick=()=>choose(key,name);
    parent.append(item);
    const doc=starter(kind,key);
    draw(canvas.getContext("2d"),doc,{width:324,height:720,dpi:144},now,new Map());
  }
}
