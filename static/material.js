// Material-inspired design elements. Preview interactions are ephemeral, never commands.
export const components = {
  button:["按钮",122,44,"开始",22], fab:["悬浮按钮",56,56,"",17],
  chip:["筛选标签",100,34,"今天",10], badge:["徽标",34,22,"3",12],
  switch:["开关",52,32,"",16], check:["复选框",28,28,"",5], radio:["单选框",28,28,"",14],
  slider:["滑杆",228,40,"",8], meter:["线性进度",232,12,"",6], spinner:["环形进度",64,64,"",32],
  tabs:["分段按钮",294,44,"日|周|月",23], nav:["导航栏",328,68,"时钟|日历|设置",24],
  card:["卡片",310,102,"下一件事\n09:30  ·  专注时段",24],
  list:["列表项",310,68,"提醒\n工作日",15], input:["输入框",275,52,"搜索日程",24],
  banner:["消息条",316,48,"已保存更改",9]
};
export const icons={none:"无",add:"加号",check:"勾选",time:"时钟",date:"日历",bell:"铃铛",search:"搜索",
  settings:"设置",right:"前进",play:"播放",pause:"暂停",heart:"爱心",sun:"太阳",moon:"月亮",star:"星星",menu:"菜单"};
const symbols={
  add:"M5 12H19 M12 5V19",check:"M4 12L10 18L20 6",
  time:"M12 3A9 9 0 1 1 11.99 3 M12 7V12L16 14",
  date:"M3 6H21V21H3Z M3 10H21 M7 3V7 M17 3V7 M8 14H10 M14 14H16 M8 17H10",
  bell:"M5 16H19L18 14V10A6 6 0 0 0 6 10V14Z M10 19Q12 22 14 19 M12 3V4",
  search:"M10 3A7 7 0 1 0 10.01 3 M15 15L21 21",right:"M9 5L16 12L9 19",
  settings:"M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21 M10 4A2 2 0 1 0 10.01 4 M16 10A2 2 0 1 0 16.01 10 M8 16A2 2 0 1 0 8.01 16",
  play:"M7 4L20 12L7 20Z",pause:"M8 5V19M16 5V19",heart:"M12 20C-8 7 6 -1 12 7C18 -1 32 7 12 20Z",
  sun:"M12 7A5 5 0 1 0 12.01 7 M12 1V3M12 21V23M1 12H3M21 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4",
  moon:"M20 15A9 9 0 0 1 9 4A9 9 0 1 0 20 15Z",star:"M12 2L15 9L22 9L17 14L18 21L12 17L6 21L7 14L2 9L9 9Z",
  menu:"M4 6H20M4 12H20M4 18H20"
};
const paths=new Map();
function symbol(c,key,x,y,size,ink) {
  if(!Object.hasOwn(symbols,key))return;
  if(!paths.has(key))paths.set(key,new Path2D(symbols[key]));
  c.save();c.translate(x-size/2,y-size/2);c.scale(size/24,size/24);
  c.strokeStyle=ink;c.lineWidth=2;c.lineJoin=c.lineCap="round";c.stroke(paths.get(key));c.restore();
}

export function component(type,accent="#6652c6"){
  const [name,w,h,text,radius]=components[type];
  const pale=["card","list","nav","tabs","input","slider","meter","spinner","switch","check","radio","chip"].includes(type);
  return {kind:"material",component:type,name,w,h,text,radius,accent,
    fill:pale?"#eae6f8":type==="banner"?"#302e38":accent,
    ink:pale?"#302a48":"#ffffff",onColor:"#ffffff",state:true,value:62,index:0,
    size:type==="badge"?12:type==="card"?20:14,weight:600,variant:"filled",
    icon:({fab:"add",input:"search",card:"time",list:"bell",chip:"check"})[type]||"none"};
}
export function labels(l){return (l.text||"").split("|").map(v=>v.trim()).filter(Boolean).slice(0,5)}

export function drawComponent(c,l,temporary) {
  const {w,h,component:type,accent,ink="#222222",onColor="#ffffff"}=l;
  const scale=Math.min(l.sx,l.sy),font=(l.size||14)*scale,r=Math.max(0,l.radius||0)*scale;
  const active=temporary?.state??l.state, pct=(temporary?.value??l.value??50)/100;
  const raised=!!temporary?.pressed, variant=l.variant||"filled";
  const fill=c.fillStyle;
  const box=(x,y,a,b,rad,color,line=false)=>{
    if(a<=0||b<=0)return;
    c.beginPath();c.roundRect(x,y,a,b,Math.min(rad,a/2,b/2));
    if(line){c.strokeStyle=color;c.lineWidth=1.4*scale;c.stroke()}
    else {c.fillStyle=color;c.fill()}
  };
  const disk=(x,y,r,color)=>{c.beginPath();c.arc(x,y,Math.max(0,r),0,Math.PI*2);c.fillStyle=color;c.fill()};
  function label(text,x,y,max,color,size=font,weight=l.weight||600,align="center"){
    if(max<=0)return;
    c.textAlign=align;c.textBaseline="middle";c.fillStyle=color;
    c.font=weight+" "+size+"px system-ui,sans-serif";c.fillText(text,x,y,max);
  }
  if(type==="switch"){
    const size=Math.min(w,h);
    box(0,0,w,h,h/2,active?accent:fill);
    disk(active?w-size/2:size/2,h/2,size*.37,active?onColor:ink);
  }else if(type==="radio"||type==="check"){
    const size=Math.min(w,h)*.78;
    if(type==="check"){
      box((w-size)/2,(h-size)/2,size,size,r,active?accent:ink,!active);
      if(active)symbol(c,"check",w/2,h/2,size,onColor);
    }else{
      box((w-size)/2,(h-size)/2,size,size,size/2,active?accent:ink,true);
      if(active)disk(w/2,h/2,size*.3,accent);
    }
  }else if(type==="slider"||type==="meter"){
    const height=type==="meter"?h:Math.min(h*.46,14*scale);
    box(0,(h-height)/2,w,height,r,fill);
    box(0,(h-height)/2,w*pct,height,r,accent);
    if(type==="slider"){
      const thumb=Math.min(w,4*scale);
      box(Math.min(w-thumb,Math.max(0,w*pct-thumb/2)),0,thumb,h,thumb/2,accent);
    }
  }else if(type==="spinner"){
    const rad=Math.min(w,h)*.42;
    for(const [span,col] of [[1,fill],[pct,accent]]){
      if(span===0)continue;
      c.beginPath();c.arc(w/2,h/2,rad,-Math.PI/2,Math.PI*(2*span-.5));
      c.lineWidth=rad*.26;c.strokeStyle=col;c.stroke();
    }
  }else if(type==="tabs"||type==="nav"){
    const nav=type==="nav",options=labels(l),unit=w/Math.max(1,options.length);
    const current=Math.min(options.length-1,temporary?.index??l.index??0);
    box(0,0,w,h,r,fill);
    options.forEach((text,i)=>{
      const x=(i+.5)*unit, y=nav?h*.35:h*.5;
      const chosen=current===i;
      if(chosen){
        const sw=nav?Math.min(unit*.8,62*scale):unit-6*scale,sh=nav?h*.46:h-6*scale;
        box(x-sw/2,y-sh/2,sw,sh,Math.min(r,sh/2),accent);
      }
      if(nav)symbol(c,["time","date","settings","bell","heart"][i],x,y,h*.31,chosen?onColor:ink);
      label(text,x,nav?h*.78:y,unit*.79,chosen&&!nav?onColor:ink,nav?font*.84:font);
    });
  }else {
    const border=variant==="outlined", color=variant==="filled"?ink:accent;
    if(variant!=="text")box(0,0,w,h,r,border?accent:fill,border);
    c.shadowColor="transparent";
    const pad=Math.min(w*.12,18*scale);
    if(type==="fab"){
      symbol(c,l.icon,w/2,h/2,Math.min(w,h)*.52,color);
    }else if(type==="card"||type==="list"||type==="input"){
      const left=l.icon!=="none"?pad+34*scale:pad,lines=(l.text||"").split("\n");
      const width=w-left-pad-(type==="list"?18*scale:0);
      symbol(c,l.icon,pad+10*scale,h/2,22*scale,variant==="filled"?accent:color);
      label(lines[0],left,lines[1]?h*.38:h/2,width,color,font,l.weight,"left");
      if(lines[1])label(lines[1],left,h*.68,width,color,Math.min(font*.86,14*scale),400,"left");
      if(type==="list")symbol(c,"right",w-pad,h/2,18*scale,color);
    }else{
      const has=l.icon!=="none"&&(type!=="chip"||active);
      const gap=has?Math.min(w*.3,24*scale):0;
      if(has)symbol(c,l.icon,pad+gap*.4,h/2,gap*.8,color);
      label(l.text||"",(w+gap)/2,h/2,w-pad*2-gap,color);
      if(type==="chip"&&active)box(0,0,w,h,r,accent,true);
    }
    if(raised){c.globalAlpha*=.22;box(0,0,w,h,r,color)}
  }
}

export function controlState(layer,previous,ratio){
  const x=Math.max(0,Math.min(1,ratio));
  switch(layer.component){
    case "tabs":case "nav":{
      const n=labels(layer).length;
      return {index:Math.max(0,Math.min(n-1,Math.floor(x*n)))};
    }
    case "check":case "radio":case "switch":case "chip":return {state:!(previous?.state??layer.state)};
    case "slider":return {value:Math.round(x*100)};
    default:return {pressed:true};
  }
}
