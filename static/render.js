import {format, values, presets} from "./fields.js";

import {glass} from "./glass.js";
import {drawComponent} from "./material.js";

export const names = {
  material:"Material 组件",
  text:"文本", field:"自定义", analog:"表盘",month:"月历",week:"周历",progress:"日进度",
  rect:"矩形",ellipse:"椭圆",triangle:"三角形",diamond:"菱形",polygon:"多边形",star:"星形",
  line:"线条",arrow:"箭头",ring:"圆环",arc:"圆弧",heart:"心形",cross:"十字",tag:"标签",bubble:"气泡",wave:"波浪",
  path:"钢笔",image:"图片",video:"视频"
};
export const id = () => "L"+Math.random().toString(36).slice(2,12);
export const dims = s => [s.width*160/s.dpi,s.height*160/s.dpi];
export const fonts=["sans-serif","serif","monospace","Arial","Verdana","Georgia","Courier New","Microsoft YaHei","KaiTi","SimSun"];

export function template(kind) {
  const clock=kind==="clock", pro=kind==="pro", accent=clock?"#d5ff92":pro?"#ba4828":"#4d4aab";
  const ink=clock?"#ffffff":pro?"#452317":"#202047";
  const layers=[];
  function add(type,x,y,w,h,fill,extra={}) {
    layers.push({id:id(),kind:type,x,y,w,h,fill,name:names[type],...extra});
  }
  const label=(text,y,size,fill,extra={})=>add("text",20,y,320,size*1.5,fill,{text,size,name:text,...extra});
  const field=(pattern,y,size,fill,extra={})=>add("field",15,y,330,size*1.5,fill,{format:pattern,size,name:pattern,...extra});
  if(clock) {
    add("ellipse",46,88,268,268,"#31394b",{gradient:"#171b27",angle:65});
    add("analog",54,96,252,252,ink,{accent,seconds:true});
    label("O R B I T    /    0 1",39,11,accent,{weight:700});
    field("HH:mm",380,92,ink,{weight:600,spacing:-3});
    field("MM / dd     EEEE",525,18,accent,{weight:600});
    add("progress",99,596,162,4,"#393d53",{accent,radius:2});
    field("{农历}   ·   {节气日}",630,13,"#b6bdd0");
    field("ss",705,22,accent,{font:"monospace"});
  } else if(pro) {
    add("ellipse",64,64,232,232,"#ffcb85",{gradient:"#fff1d6",angle:90});
    field("{完整月份}",102,20,ink,{font:"serif"});
    field("dd",131,105,accent,{font:"Georgia"});
    add("wave",0,257,360,70,"#df7542",{gradient:"#fcb25b"});
    add("wave",0,290,360,60,"#7d2d20",{flipX:true});
    field("yyyy   ·   EEEE",382,18,ink,{weight:600});
    field("{干支年}年  {农历}  ·  {节气}",438,15,accent);
    add("line",56,503,248,1,"#d3ad8c");
    field("宜    {宜}",533,15,ink,{wrap:true,h:50});
    field("忌    {忌}",599,15,ink,{wrap:true,h:50});
    label("日  日  是  好  日",720,13,accent,{spacing:3});
  } else {
    label("C A L E N D A R",48,12,accent,{weight:700});
    field("MM / dd",93,56,ink,{weight:700});
    field("EEEE   ·   {农历}",190,16,accent);
    add("rect",18,260,324,311,"#ffffff",{radius:24,shadow:12});
    field("yyyy    {完整月份}",280,17,ink,{weight:700});
    add("month",36,327,288,219,ink,{size:14,accent,weekStart:1});
    add("rect",18,593,324,113,accent,{radius:24,gradient:"#7a73dd",angle:20});
    field("{节气日}  ·  {物候}",618,19,"#ffffff",{weight:600});
    field("{干支年}   {干支月}   {干支日}",662,13,"#eeeefe");
    field("HH:mm",742,16,ink);
  }
  return {schema:1,width:1080,height:2400,dpi:480,background:clock?"#171b27":pro?"#fff1d6":"#eceefe",
    accent,locale:"zh-CN",mode:"fit",layers,renderer:clock?"ultimate.orbit":pro?"illustration.v1":"calendar.agenda"};
}

export function adapt(layer,doc,screen) {
  const [w,h]=dims(doc),[sw,sh]=dims(screen);
  const ax=sw/w,ay=sh/h;
  const scale=doc.mode==="adaptive"?1:doc.mode==="cover"?Math.max(ax,ay):Math.min(ax,ay);
  const sx=doc.mode==="stretch"?ax:scale, sy=doc.mode==="stretch"?ay:scale;
  const offset=(anchor,left)=>doc.mode!=="adaptive"?left/2:
    anchor==="start"||anchor==="stretch"?0:anchor==="end"?left:left/2;
  const dx=sw-w*sx,dy=sh-h*sy;
  return {...layer,x:layer.x*sx+offset(layer.anchorX,dx),y:layer.y*sy+offset(layer.anchorY,dy),
    w:Math.max(1,layer.w*sx+(doc.mode==="adaptive"&&layer.anchorX==="stretch"?dx:0)),
    h:Math.max(1,layer.h*sy+(doc.mode==="adaptive"&&layer.anchorY==="stretch"?dy:0)),sx,sy};
}

const tau=2*Math.PI;
function dial(c,l,t) {
  c.save();c.translate(l.w/2,l.h/2);c.scale(l.w/200,l.h/200);
  function hand(angle,from,to,width,color) {
    c.save();c.rotate(angle*tau);c.beginPath();c.moveTo(0,-from);c.lineTo(0,-to);
    c.lineWidth=width;c.strokeStyle=color;c.stroke();c.restore();
  }
  for(let i=0;i<60;i++)hand(i/60,i%5?92:83,95,i%5?1:3,c.fillStyle);
  const sec=t.getSeconds()+t.getMilliseconds()/1000, min=t.getMinutes()+sec/60;
  hand((t.getHours()+min/60)/12,-4,47,7,c.fillStyle);hand(min/60,-4,72,4,c.fillStyle);
  if(l.seconds!==false)hand(sec/60,-13,78,1.6,l.accent);
  c.beginPath();c.arc(0,0,4,0,tau);c.fillStyle=l.accent;c.fill();c.restore();
}

function calendar(c,l,t,locale) {
  const month=l.kind==="month", first=l.weekStart??1;
  const col=l.w/7,row=l.h/(month?7:2), today=t.getDate();
  const count=new Date(t.getFullYear(),t.getMonth()+1,0).getDate();
  const start=(new Date(t.getFullYear(),t.getMonth(),1).getDay()+7-first)%7;
  const ink=c.fillStyle;
  c.textAlign="center";
  for(let i=0;i<(month?49:14);i++) {
    const x=(i%7+.5)*col,y=(Math.floor(i/7)+.5)*row;
    let label;
    if(i<7) {
      label=new Date(2024,8,1+first+i).toLocaleDateString(locale,{weekday:locale.startsWith("zh")?"narrow":"short"});
    } else {
      const n=month?i-6-start:today+i-7-(t.getDay()+7-first)%7;
      if(month&&(n<1||n>count))continue;
      label=new Date(t.getFullYear(),t.getMonth(),n).getDate();
      if(n===today) {
        c.beginPath();c.arc(x,y,Math.min(col,row)*.47,0,tau);c.fillStyle=l.accent;c.fill();c.fillStyle="#ffffff";
      }
    }
    c.fillText(String(label),x,y,col*.92);c.fillStyle=ink;
  }
}

function shape(c,l) {
  const {kind:k,w,h}=l;
  const rad=Math.max(0,Math.min(w/2,h/2,l.radius||0));
  c.beginPath();
  if(k==="rect"||k==="progress"||k==="image"||k==="video")c.roundRect(0,0,w,h,rad);
  else if(k==="ellipse"||k==="arc"||k==="ring") {
    const a=(l.start??-90)*tau/360;
    c.ellipse(w/2,h/2,w/2,h/2,0,a,a+(k==="arc"?l.sweep??230:360)*tau/360);
  } else if(k==="heart"){
    c.moveTo(w/2,h);c.bezierCurveTo(-.55*w,.24*h,.28*w,-.31*h,w/2,.18*h);
    c.bezierCurveTo(.72*w,-.31*h,1.55*w,.24*h,w/2,h);
  } else if(k==="wave"){
    c.moveTo(0,h*.6);c.bezierCurveTo(.35*w,-.9*h,.68*w,1.5*h,w,.1*h);c.lineTo(w,h);c.lineTo(0,h);c.closePath();
  } else {
    const paths={
      line:[[0,.5],[1,.5]],arrow:[[0,.35],[.62,.35],[.62,0],[1,.5],[.62,1],[.62,.65],[0,.65]],
      bubble:[[0,0],[1,0],[1,.8],[.35,.8],[.18,1],[.2,.8],[0,.8]],tag:[[0,0],[.74,0],[1,.5],[.74,1],[0,1]],
      cross:[[0,.33],[.33,.33],[.33,0],[.67,0],[.67,.33],[1,.33],[1,.67],[.67,.67],[.67,1],[.33,1],[.33,.67],[0,.67]],
      triangle:[[.5,0],[1,1],[0,1]],diamond:[[.5,0],[1,.5],[.5,1],[0,.5]],path:l.points||[]
    };
    const n=Math.max(3,Math.round(l.sides||5))*(k==="star"?2:1);
    const points=paths[k]||Array.from({length:n},(_,i)=>{
      const r=k==="star"&&i%2?.22:.5;
      return [.5+r*Math.sin(tau*i/n),.5-r*Math.cos(tau*i/n)];
    });
    for(const [x,y] of points)c.lineTo(x*w,y*h);
    if(k!=="path"&&k!=="line")c.closePath();
  }
}

// Preserve explicit breaks and prefer word boundaries in lists. Bound the
// measured prefix to the frame and indicate overflow on the last visible line.
const segmenter=typeof Intl.Segmenter==="function"?new Intl.Segmenter():null;
export function wrapLines(c,text,w,limit){
  const out=[],paragraphs=text.split("\n");
  for(const [index,paragraph] of paragraphs.entries()){
    const chars=segmenter?Array.from(segmenter.segment(paragraph),part=>part.segment):Array.from(paragraph);
    let start=0;
    do{
      const last=out.length===limit-1;
      const overflow=last&&(c.measureText(chars.slice(start).join("")).width>w||index+1<paragraphs.length);
      const suffix=overflow?"…":"";
      let lo=start,hi=chars.length;
      while(lo<hi){
        const mid=Math.ceil((lo+hi)/2);
        if(c.measureText(chars.slice(start,mid).join("")+suffix).width<=w)lo=mid;
        else hi=mid-1;
      }
      let end=Math.max(start+1,lo);
      if(end<chars.length&&!/\s/.test(chars[end])){
        for(let i=end;i>start+(end-start)/2;i--)if(/\s/.test(chars[i-1])){end=i;break}
      }
      out.push((lo===start&&last?"":chars.slice(start,end).join("").trimEnd())+suffix);
      if(last)return out;
      start=end;
      while(start<chars.length&&/\s/.test(chars[start]))start++;
    }while(start<chars.length);
  }
  return out;
}

function boundValue(bind,now) {
  const second=now.getSeconds(),minute=now.getMinutes()+second/60,day=(now.getHours()+minute/60)/24;
  if(bind==="minute")return second*100/60;
  if(bind==="hour")return minute*100/60;
  if(bind==="month")return (now.getDate()-1+day)*100/new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
  return day*100;
}

// Keep objects deliberately drawn beyond the artboard (waves, flares) out
// of the letterbox when fitting a portrait theme to a landscape display.
export function frame(doc,screen){
  const [w,h]=dims(screen);
  if(doc.mode!=="fit")return {x:0,y:0,w,h};
  const [dw,dh]=dims(doc),factor=Math.min(w/dw,h/dh);
  return {x:(w-dw*factor)/2,y:(h-dh*factor)/2,w:dw*factor,h:dh*factor};
}

export function draw(c,doc,screen,now,media,states=new Map(),interactive=false) {
  c.save();
  try {
    c.resetTransform();
    c.fillStyle=doc.background;c.fillRect(0,0,screen.width,screen.height);
    c.scale(screen.dpi/160,screen.dpi/160);
    if(doc.mode==="fit"){
      const {x,y,w,h}=frame(doc,screen);
      c.beginPath();c.rect(x,y,w,h);c.clip();
    }
    paintLayers(c,doc,screen,now,media,states,interactive);
  } finally {c.restore()}
}

function paintLayers(c,doc,screen,now,media,states,interactive) {
  let fields;
  try {fields=values(now,doc.locale)} catch {fields={}}
  // A cache key describes the actual pixels behind a lens, including loaded
  // fonts, image readiness, time-derived text and temporary component state.
  const lastLens=doc.layers.findLastIndex(l=>!l.hidden&&l.effect&&l.effect!=="none");
  let stamp=lastLens>=0?JSON.stringify([screen.width,screen.height,screen.dpi,doc.background,
    doc.accent,doc.locale,doc.mode,doc.width,doc.height,doc.dpi,interactive]):"";
  for(const [index,layer] of doc.layers.entries()) {
    if(layer.hidden)continue;
    const l=adapt(layer,doc,screen),{w,h,kind:k}=l;
    if(l.bind&&l.bind!=="manual")l.value=boundValue(l.bind,now);
    const value=k==="field"?format(l.format??presets[l.field]??"{"+l.field+"}",fields):l.text;
    if(stamp&&index<=lastLens){
      if(k==="video"||k==="analog")stamp="";
      else {
        const tick=k==="week"||k==="month"?now.toDateString():k==="progress"?Math.floor(+now/1000):null;
        stamp+=JSON.stringify([l,states.get(l.id),value,tick,media.get(l.asset)?.naturalWidth,media.get(l.font)?.status]);
      }
    }
    l.accent ||= doc.accent;
    c.save();
    try {
      c.translate(l.x+w/2,l.y+h/2);c.rotate((l.rotation||0)*tau/360);
      c.scale(l.flipX?-1:1,l.flipY?-1:1);c.translate(-w/2,-h/2);
      c.globalAlpha=l.opacity??1;c.lineJoin=c.lineCap="round";
      const scale=Math.min(l.sx,l.sy);
      if(l.shadow){c.shadowColor="#10173344";c.shadowBlur=Math.min(150,l.shadow*screen.dpi/160*scale);c.shadowOffsetY=c.shadowBlur*.35}
      if(l.blur)c.filter="blur("+Math.min(100,l.blur*screen.dpi/160*scale)+"px)";
      c.fillStyle=l.fill||doc.accent;
      if(l.gradient){
        const a=(l.angle||0)*tau/360,dx=Math.cos(a)*w/2,dy=Math.sin(a)*h/2;
        const grad=c.createLinearGradient(w/2-dx,h/2-dy,w/2+dx,h/2+dy);
        grad.addColorStop(0,l.fill||doc.accent);grad.addColorStop(1,l.gradient);c.fillStyle=grad;
      }
      c.strokeStyle=l.stroke||"#000000";c.lineWidth=Math.max(.1,(l.strokeWidth||1)*scale);
      if(k==="material"){drawComponent(c,l,states.get(l.id));continue}
      if(k==="analog"){dial(c,l,now);continue}
      if(["text","field","month","week"].includes(k)){
        const family=fonts.includes(l.font)?l.font:l.font?"asset"+l.font:"sans-serif";
        const size=(l.size||18)*l.sy;
        c.font=(l.italic?"italic ":"")+(l.weight||400)+" "+size+"px "+family+", sans-serif";
        c.textAlign=l.align||"center";c.textBaseline="middle";c.letterSpacing=(l.spacing||0)*l.sx+"px";
        if(k==="month"||k==="week"){calendar(c,l,now,doc.locale);continue}
        const val=String(value??""),leading=size*(l.lineHeight||1.25);
        const x=l.align==="left"?0:l.align==="right"?w:w/2;
        const lines=l.wrap?wrapLines(c,val,w,Math.max(1,Math.floor((h-size)/Math.max(leading,.01))+1)):val.split("\n");
        c.beginPath();c.rect(0,0,w,h);c.clip();
        lines.forEach((line,i)=>{
          const y=h/2+(i-(lines.length-1)/2)*leading;
          if(l.strokeWidth)c.strokeText(line,x,y,w);
          c.fillText(line,x,y,w);
        });
        continue;
      }
      l.radius=(l.radius||0)*scale;
      shape(c,l);
      if(["line","ring","arc","path"].includes(k)){
        c.strokeStyle=c.fillStyle;c.stroke();continue;
      }
      if(l.effect&&l.effect!=="none"&&(k==="rect"||k==="ellipse")){
        glass(c,l,layer,doc,stamp,interactive);
        if(l.strokeWidth)c.stroke();
        continue;
      }
      if(k==="image"||k==="video"){
        const asset=media.get(l.asset);
        if(asset && (asset.naturalWidth||asset.readyState>=2)){
          const iw=asset.naturalWidth||asset.videoWidth,ih=asset.naturalHeight||asset.videoHeight;
          const factor=(l.fit==="contain"?Math.min:Math.max)(w/iw,h/ih);
          const dw=l.fit==="stretch"?w:iw*factor,dh=l.fit==="stretch"?h:ih*factor;
          c.save();c.clip();c.drawImage(asset,(w-dw)/2,(h-dh)/2,dw,dh);c.restore();
        } else {c.fillStyle="#cccccc";c.fill()}
      } else {
        c.fill();
        if(k==="progress"){
          c.save();c.clip();c.fillStyle=l.accent;
          c.fillRect(0,0,w*(now.getHours()*3600+now.getMinutes()*60+now.getSeconds())/86400,h);c.restore();
        }
      }
      if(l.strokeWidth)c.stroke();
    } finally {c.restore()}
  }
}
