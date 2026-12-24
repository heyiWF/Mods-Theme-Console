import {paintStatus,sampleStatus} from "./status.js";
import {outlines} from "./material-shapes.js";
import spec from "./element-spec.js";
import {SolarDay} from "./tyme.mjs";
import {civilKey,gridGeometry,paintTitle,titleGeometry,weekdayNames} from "./calendar.js";

export const settings = kind=>({...((kind==="month"||kind==="week")?spec["month week"]:{}),...spec[kind]});
export function fallback(rule,l) {
  const d=rule.at(-1);
  return d==="accent"?l.accent:d==="fill"?l.fill:d;
}
export function validElement(l){
  const rules=settings(l.kind);
  if(l.weekStart!==undefined&&![0,1,6].includes(l.weekStart))return false;
  if(["petals","interval","segments","agendaRows"].some(key=>key in l&&!Number.isInteger(l[key])))return false;
  for(const [k,x] of Object.entries(l)){
    if(!Object.values(spec).some(group=>Object.hasOwn(group,k)))continue;
    if(!Object.hasOwn(rules,k))return false;
    const [,type,upper]=rules[k];
    if(typeof type==="number"?!(Number.isFinite(x)&&x>=type&&x<=upper):
       type==="text"?typeof x!=="string"||x.length>upper:
       type==="color"?!/^#[a-fA-F0-9]{6}$/.test(x):type==="bool"?typeof x!=="boolean":
       typeof x!=="string"||!Object.hasOwn(type,x))return false;
  }
  return true;
}

export const isMaterialShape=key=>Object.hasOwn(outlines,key);
export const materialShapes=Object.fromEntries(Object.entries(spec.motif.motif[1]).filter(([id])=>isMaterialShape(id)));
const lilac="#ded5ff",ink="#282048",violet="#624bb5",peach="#ffdbca",red="#ad4228",teal="#00675e",mint="#bcefe0";
const face={kind:"analog",w:228,h:228,fill:ink,accent:violet,plate:lilac,face:"round"};
const month={kind:"month",w:312,h:290,fill:ink,accent:violet,weekStart:1,size:15,detailSize:9};
const week={...month,kind:"week",h:82};
const meter={kind:"progress",w:250,h:18,fill:lilac,accent:violet,radius:12};
const presets=[
 ...["material","android","lucide"].flatMap((iconSet,i)=>
   ["network","battery"].map((indicator,j)=>[iconSet+indicator,
     [["网络 · Material","电池 · Material"],["网络 · Android","电池 · Android"],["网络 · Lucide","电池 · Lucide"]][i][j],
     {kind:"status",w:32,h:32,fill:violet},{iconSet,indicator}])),
 ["bloomClock","紫藤花盘",face,{face:"petal",ticks:"none",numerals:"quarters",numberSize:24,minuteHand:"needle",hourWidth:10,secondHand:"circle"}],
 ["pistachio","薄荷圆点",face,{plate:mint,accent:teal,fill:teal,ticks:"dots",numerals:"all",minuteHand:"arrow",secondInk:red}],
 ["rail","轨道罗马",face,{plate:"#fff3d9",ticks:"rail",numerals:"roman",hourHand:"kite",minuteHand:"kite",secondInk:red,numberSize:13}],
 ["four","杏色方盘",face,{plate:peach,accent:red,fill:red,ticks:"hours",face:"square",numerals:"quarters",numberSize:22,hourHand:"block",minuteHand:"block",seconds:false}],
 ["eclipse","午夜星环",face,{plate:"#191630",fill:lilac,accent:"#ffb889",numerals:"even",ticks:"bars",hourHand:"circle",minuteHand:"needle",hub:7}],
 ["han","十二时序",face,{plate:"#f3ebd2",fill:"#463528",accent:red,numerals:"han",ticks:"hours",hourHand:"needle",minuteHand:"needle",numberSize:16}],
 ["sunDial","日光齿轮",face,{face:"burst",plate:"#ffe083",fill:"#6a4008",accent:red,ticks:"none",numerals:"all",hourWidth:10,minuteWidth:7}],
 ["dotDial","极简点阵",face,{face:"plain",ticks:"dots",tickWidth:6,seconds:false,minuteHand:"circle",hub:6}],
 ["sport","运动秒表",face,{plate:"#212a23",fill:"#e0fbe3",accent:"#adf48a",numerals:"minutes",ticks:"lines",minuteHand:"arrow",secondWidth:3,tail:18}],
 ["dual","双圈时制",face,{numerals:"dual",ticks:"hours",numberRadius:76,minuteHand:"needle",hourHand:"arrow",plate:"#e2eafa"}],
 ["jade","青玉月历",month,{accent:teal,showLunar:true,detailInk:teal,adjacent:true,weekendInk:red}],
 ["dates","节日轮播",month,{todayMark:"squircle",showLunar:true,showFestival:true,showTerm:true,rotateFields:true,weekendInk:violet}],
 ["press","简印月历",month,{todayMark:"line",compact:true,accent:red,weekStart:0,font:"serif"}],
 ["moon","月相月历",month,{todayMark:"ring",showPhase:true,detailInk:violet,compact:true}],
 ["weekRow","圆点周历",week,{todayMark:"dot",weekendInk:red}],
 ["weekLunar","历法周刊",week,{showCycle:true,showLunar:true,rotateFields:true,todayMark:"squircle",h:91}],
 ["weekCol","纵向周历",week,{direction:"vertical",w:140,h:316,todayMark:"ring",showLunar:true,accent:teal,weekendInk:red}],
 ["weekCol2","节气长签",week,{direction:"vertical",w:112,h:336,todayMark:"line",showTerm:true,showLunar:true,showFestival:true,rotateFields:true}],
 ...["ring","wave","blocks","dots","arc","orbit","vertical","bar"].map((form,i)=>{
   const round=["ring","arc","orbit"].includes(form);
   return ["meter"+i,["年轮","分钟波浪","月度分段","一周七点","季度仪表","小时星轨","日光柱","本日进度"][i],meter,
     {meter:form,period:["year","minute","month","week","quarter","hour","day","day"][i],
      ...(round?{w:152,h:152,caption:"label"}:i===6?{w:20,h:172}:i===1?{h:30,band:4}:{}),
      segments:i===3?7:i===2?31:12,fill:[lilac,peach,mint][i%3],accent:[violet,red,teal][i%3]}];
 }),
 ...Object.entries(materialShapes).map(([motif,name],i)=>[motif,name,{kind:"motif",w:112,h:112},
   {motif,fill:[violet,teal,red,"#da8319"][i%4]}])
];
export const examples=Object.fromEntries(presets.map(([key,name,base,extra])=>[key,{...base,...extra,name}]));
const tau=2*Math.PI;
function circle(c,x,y,r,fill){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill();
}
export function motif(c,k,w,h,count=12,depth=18){
  c.beginPath?.();
  if(isMaterialShape(k)){
    const p=outlines[k],x=w/1e6,y=h/1e6;
    c.moveTo(p.at(-2)*x,p.at(-1)*y);
    for(let i=0;i<p.length;i+=6)
      c.bezierCurveTo(p[i]*x,p[i+1]*y,p[i+2]*x,p[i+3]*y,p[i+4]*x,p[i+5]*y);
    c.closePath();return;
  }
  if(k==="pill"||k==="square"){c.roundRect(0,0,w,h,Math.min(w,h)*(k==="pill"?.5:.27));return}
  if(k==="arch"){c.moveTo(0,h);c.lineTo(0,h*.5);c.ellipse(w/2,h*.5,w/2,h/2,Math.PI,0,Math.PI);c.lineTo(w,h);c.closePath();return}
  if(k==="round"){c.ellipse(w/2,h/2,w/2,h/2,0,0,tau);return}
  const n=({clover:4,spark:4,pebble:3,bun:5})[k]||Math.round(count);
  const steps=k==="gem"?n:k==="sun"||k==="burst"?n*2:Math.max(140,n*18);
  for(let i=0;i<steps;i++){
    const t=i*tau/steps,a=(1-Math.cos(n*t))*.5;
    const r=k==="spark"?1-.67*Math.sqrt(a):k==="clover"?1-.42*a*a:k==="gem"?1:
      k==="pebble"?.85+.1*Math.sin(t*2)+.05*Math.cos(t*3):
      1-depth*.01*(k==="cookie"||k==="bun"?a**3:k==="fan"?Math.sqrt(a):a);
    c.lineTo(w/2*(1+r*Math.sin(t)),h/2*(1-r*Math.cos(t)));
  }
  c.closePath();
}

function dial(c,l,date,family){
  c.scale(l.w/200,l.h/200);
  if(l.face!=="plain"){motif(c,l.face,200,200,l.face==="burst"?24:12,8);c.fillStyle=l.plate;c.fill()}
  c.translate(100,100);
  const outer=["petal","burst"].includes(l.face)?89:95;
  if(l.ticks==="rail"){
    c.strokeStyle=l.tickColor;c.lineWidth=.8;
    for(const r of [outer,outer-l.tickLength]){c.beginPath();c.arc(0,0,r,0,tau);c.stroke()}
  }
  if(l.ticks!=="none")for(let i=0;i<60;i++){
    const minor=i%5!==0;
    if(minor&&l.ticks==="hours")continue;
    const width=l.tickWidth*(minor?.37:1);
    c.save();c.rotate(i*tau/60);
    c.strokeStyle=l.tickColor;c.lineWidth=width;
    if(l.ticks==="dots")circle(c,0,-outer+width,width*.72,l.tickColor);
    else{
      c.lineCap=l.ticks==="bars"?"round":"butt";
      c.beginPath();c.moveTo(0,-outer);
      c.lineTo(0,-outer+(minor?l.minorLength:l.tickLength));c.stroke();
    }
    c.restore();
  }
  if(l.numerals!=="none"){
    c.textAlign="center";c.textBaseline="middle";c.fillStyle=l.numberColor;
    for(let i=1;i<=12;i++){
      if(l.numerals==="quarters"&&i%3||l.numerals==="even"&&i%2)continue;
      const v=l.numerals==="roman"?"I II III IV V VI VII VIII IX X XI XII".split(" ")[i-1]:
        l.numerals==="han"?"一 二 三 四 五 六 七 八 九 十 十一 十二".split(" ")[i-1]:
        l.numerals==="minutes"?String(i%12*5).padStart(2,"0"):i;
      function number(value,r,size){
        c.font=(l.weight||600)+" "+size+"px "+family;
        c.fillText(value,Math.sin(i*tau/12)*r,-Math.cos(i*tau/12)*r,Math.min(65,r*.56));
      }
      number(v,l.numberRadius,l.numberSize);
      if(l.numerals==="dual")number(i+12,l.numberRadius*.73,l.numberSize*.68);
    }
  }
  function hand(k,time){
    c.save();c.rotate(time*tau);
    const type=l[k+"Hand"],w=l[k+"Width"],len=l[k+"Length"];
    c.strokeStyle=c.fillStyle=l[k+"Ink"];c.lineWidth=w;
    c.lineCap=type==="block"?"butt":"round";
    if(type==="needle"||type==="kite"){
      const mid=type==="kite"?len*.65:len*.18;
      c.beginPath();c.moveTo(0,l.tail);c.lineTo(w,-mid);c.lineTo(0,-len);c.lineTo(-w,-mid);c.closePath();c.fill();
    }else{
      const r=Math.max(3,w*1.4);
      c.beginPath();c.moveTo(0,l.tail);c.lineTo(0,-len+(type==="circle"?r*2:0));c.stroke();
      if(type==="circle"){c.lineWidth=w*.66;c.beginPath();c.arc(0,-len+r,r,0,tau);c.stroke()}
      if(type==="arrow"){
        c.beginPath();c.moveTo(-r,-len+r*1.4);c.lineTo(0,-len);c.lineTo(r,-len+r*1.4);c.stroke();
      }
    }
    c.restore();
  }
  const s=date.getSeconds()+(l.sweepHand?date.getMilliseconds()/1000:0),m=date.getMinutes()+s/60;
  hand("hour",(date.getHours()+m/60)/12);hand("minute",m/60);
  if(l.seconds)hand("second",s/60);
  circle(c,0,0,l.hub,l.accent);
}
const dates=new Map();
function details(d,l,t){
  const flags=["showFestival","showTerm","showLunar","showCycle","showPhase","showAnimal"];
  if(!flags.some(key=>l[key]))return "";
  const key=d.toDateString();
  if(!dates.has(key)){
    if(dates.size>=128)dates.clear();
    try{
      const day=SolarDay.fromYmd(d.getFullYear(),d.getMonth()+1,d.getDate()),lunar=day.getLunarDay();
      dates.set(key,[[day.getFestival(),lunar.getFestival()].filter(Boolean).map(x=>x.getName()).join("·"),
        day.getTermDay().getDayIndex()===0?String(day.getTerm()):"",
        lunar.getName()==="初一"?lunar.getLunarMonth().getName():lunar.getName(),
        String(lunar.getSixtyCycle()),String(day.getPhase()),String(lunar.getSixtyCycle().getEarthBranch().getZodiac())]);
    }catch{dates.set(key,[])}
  }
  const lines=dates.get(key).filter((v,i)=>v&&l[flags[i]]);
  return lines.length?lines[l.rotateFields?Math.floor(t.getTime()/1000/l.interval)%lines.length:0]:"";
}

function calendar(c,l,t,locale,family,view){
  const anchor=view?.date||t,offset=(view?.offset||0)*l.w,top=titleGeometry(l).height;
  paintTitle(c,l,anchor,locale,family);
  c.translate(0,top);c.beginPath();c.rect(0,0,l.w,l.h-top);c.clip();
  c.translate(offset,0);
  grid(c,l,anchor,t,locale,family,view?.selected);
  if(offset&&view.neighbour){
    c.translate(-Math.sign(offset)*l.w,0);
    grid(c,l,view.neighbour,t,locale,family,true);
  }
}

function grid(c,l,anchor,t,locale,family,selected){
  const {month,vertical,first,y,m,days,rows,header,w,h,base}=gridGeometry(l,anchor);
  const today=civilKey(t),chosen=selected?civilKey(anchor):today;
  const scale=Math.min(l.sx,l.sy);
  const size=Math.min((l.size||14)*scale,h*.73),detail=Math.min(l.detailSize*scale,h*.37);
  const font=px=>(l.weight||500)+" "+px+"px "+family;
  c.textAlign="center";c.textBaseline="middle";
  if(header){
    c.font=font(Math.min(size*.83,header*.76));c.fillStyle=l.fill;
    for(let i=0;i<7;i++){
      const label=weekdayNames(locale,first)[i];
      c.fillText(label,vertical?header/2:(i+.5)*w,vertical?(i+.5)*h:header/2,vertical?header*.9:w*.9);
    }
  }
  for(let i=0;i<rows*7;i++){
    const day=base+i,adjacent=month&&(day<1||day>days);
    if(adjacent&&!l.adjacent)continue;
    const d=new Date(y,m,day),key=civilKey(d),active=key===today,sub=details(d,l,t);
    const x=vertical?header+w/2:(i%7+.5)*w,cy=vertical?(i+.5)*h:header+(Math.floor(i/7)+.5)*h;
    const gap=Math.min(Math.min(w,h)*.36,l.cellGap*scale),r=Math.max(.1,Math.min(w,h)/2-gap);
    const solid=active&&["squircle","circle"].includes(l.todayMark);
    c.save();
    if(adjacent)c.globalAlpha*=.34;
    if(!active&&key===chosen){
      c.lineWidth=Math.max(1,r*.08);c.strokeStyle=l.accent;
      c.beginPath();c.roundRect(x-w/2+gap,cy-h/2+gap,w-gap*2,h-gap*2,r*.55);c.stroke();
    }
    if(active){
      c.strokeStyle=c.fillStyle=l.accent;c.lineWidth=Math.max(1,r*.09);
      if(l.todayMark==="squircle"){c.beginPath();c.roundRect(x-w/2+gap,cy-h/2+gap,w-gap*2,h-gap*2,r*.57);c.fill()}
      if(l.todayMark==="circle")circle(c,x,cy,r,l.accent);
      if(l.todayMark==="ring"){c.beginPath();c.arc(x,cy,r,0,tau);c.stroke()}
      if(l.todayMark==="dot")circle(c,x,cy+r,r*.12,l.accent);
      if(l.todayMark==="line")c.fillRect(x-r*.65,cy+r-1,1.3*r,Math.max(1,scale*2));
    }
    c.fillStyle=solid?l.todayInk:active&&l.todayMark!=="none"?l.accent:[0,6].includes(d.getDay())?l.weekendInk:l.fill;
    const primary=sub?Math.min(size,h*.47):size;
    c.font=font(primary);
    c.fillText(d.getDate(),x,cy-(sub?detail*.58:0),w*.86);
    if(sub){
      c.font=font(detail);c.fillStyle=solid?l.todayInk:l.detailInk;
      c.fillText(sub,x,cy+primary*.55,w*.83);
    }
    c.restore();
  }
}

export function proportion(date,period,first=1){
  const y=date.getFullYear(),m=date.getMonth(),d=date.getDate(),s=date.getSeconds()+date.getMilliseconds()/1000;
  const minute=date.getMinutes()+s/60,hour=date.getHours()+minute/60;
  // Use civil days, including across daylight saving changes.
  if(period==="minute")return [s,60,"分"];
  if(period==="hour")return [minute,60,"时"];
  if(period==="day")return [hour,24,"日"];
  if(period==="week")return [(date.getDay()+7-first)%7+hour/24,7,"周"];
  const start=period==="year"?0:period==="quarter"?m-m%3:m;
  const count=period==="year"?12:period==="quarter"?3:1;
  const base=Date.UTC(y,start,1);
  return [(Date.UTC(y,m,d)-base)/86400000+hour/24,(Date.UTC(y,start+count,1)-base)/86400000,
    count===12?"年":count===3?"季":"月"];
}
function progress(c,l,t,family){
  const {w,h,accent,fill,meter:k}=l,scale=Math.min(l.sx,l.sy);
  const [n,count,label]=proportion(t,l.period,l.weekStart);
  const f=l.invert?1-n/count:n/count;
  const width=Math.min(Math.min(w,h)*.32,l.band*scale),r=Math.min(w,h)*.47-width/2;
  const box=(x,y,a,b,rad)=>{c.beginPath();c.roundRect(x,y,a,b,rad)};
  if(["ring","arc","orbit"].includes(k)){
    const start=k==="arc"?tau*.375:-tau/4,end=k==="arc"?tau*.75:tau;
    c.lineWidth=width;
    for(const [to,color] of [[1,fill],[f,accent]]){
      if(!to)continue;
      c.strokeStyle=color;c.beginPath();c.arc(w/2,h/2,r,start,start+end*to);c.stroke();
    }
    if(k==="orbit")circle(c,w/2+Math.cos(start+end*f)*r,h/2+Math.sin(start+end*f)*r,width*.85,accent);
  }else if(k==="wave"){
    c.lineWidth=width;
    for(const [to,color] of [[1,fill],[f,accent]]){
      c.strokeStyle=color;c.beginPath();
      const steps=Math.ceil(w/scale);
      for(let i=0;i<=Math.min(2048,steps)*to;i++){
        const u=i/Math.min(2048,steps);
        c.lineTo(width/2+(w-width)*u,h*(.5+.29*Math.sin(u*tau*5)));
      }
      c.stroke();
    }
  }else{
    const vertical=k==="vertical";
    function track(color){
      c.fillStyle=color;
      if(k==="dots"||k==="blocks"){
        const total=Math.round(l.segments),step=w/total;
        for(let i=0;i<total;i++){
          if(k==="dots")circle(c,(i+.5)*step,h/2,Math.min(h/2,step*.39),color);
          else {box((i+.085)*step,0,.83*step,h,step*.21);c.fill()}
        }
      }else{box(0,0,w,h,(l.radius||0)*scale);c.fill()}
    }
    track(fill);c.save();c.beginPath();
    if(vertical)c.rect(0,h*(1-f),w,h*f);else c.rect(0,0,w*f,h);
    c.clip();track(accent);c.restore();
  }
  if(l.caption!=="none"){
    c.fillStyle=l.textInk;c.font=(l.weight||600)+" "+Math.min(h*.76,l.labelSize*scale)+"px "+family;
    c.textAlign="center";c.textBaseline="middle";
    c.fillText(l.caption==="fraction"?Math.floor(f*count)+" / "+count:
      (l.caption==="label"?(l.invert?"剩余":"本")+label+" ":"")+Math.floor(f*100)+"%",w/2,h/2,w*.8);
  }
}

export function paintElement(c,l,now,locale,family,status=sampleStatus,view){
  for(const [key,rule] of Object.entries(settings(l.kind)))l[key]??=fallback(rule,l);
  c.save();c.beginPath();c.rect(0,0,l.w,l.h);c.clip();
  if(l.kind==="status")paintStatus(c,l,status);
  else if(l.kind==="analog")dial(c,l,now,family);
  else if(l.kind==="month"||l.kind==="week")calendar(c,l,now,locale,family,view);
  else if(l.kind==="progress")progress(c,l,now,family);
  else{
    const ripples=l.motif==="ripple";
    motif(c,l.motif,l.w,l.h,l.petals,l.roundness);
    c.fill();if(l.strokeWidth)c.stroke();
    if(ripples)for(let i=1;i<5;i++){
      c.translate(l.w*.07,l.h*.07);c.scale(.86,.86);
      c.strokeStyle="#ffffffaa";c.lineWidth=1.4;
      motif(c,l.motif,l.w,l.h,l.petals,l.roundness);c.stroke();
    }
  }
  c.restore();
}
