// Work in local civil days. Adding 86,400,000 ms skips or repeats dates at DST.
const pad=n=>String(n).padStart(2,"0");
export const civilKey=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");
export const inCalendar=d=>d.getFullYear()>=1901&&d.getFullYear()<=2099;
export function parseDay(value){
  if(!/^\d{4}-\d\d-\d\d$/.test(value))return null;
  const [y,m,d]=value.split("-").map(Number),date=new Date(y,m-1,d,12);
  return inCalendar(date)&&civilKey(date)===value?date:null;
}
export function pageDate(date,kind,step,preferred=date.getDate()){
  const y=date.getFullYear(),m=date.getMonth();
  const next=kind==="month"?
    new Date(y,m+step,Math.min(preferred,new Date(y,m+step+1,0).getDate()),12):
    new Date(y,m,date.getDate()+step*7,12);
  return inCalendar(next)?next:null;
}
export const calendarActive=l=>l.swipe||l.dateGroup||l.kind==="month"&&l.showTitle&&(l.showArrows||l.showJump);

export function titleGeometry(l){
  const height=l.kind==="month"&&l.showTitle?
    Math.min(l.h*.24,Math.max(38,(l.titleSize??19)*1.85)*Math.min(l.sx,l.sy)):0;
  const button=Math.min(height,l.w*.165);
  const left=l.showArrows?button:0,right=l.w-left-(l.showJump?button:0);
  return {height,button,left,right};
}
export function gridGeometry(l,date){
  const month=l.kind==="month",vertical=!month&&l.direction==="vertical";
  const first=l.weekStart??1,y=date.getFullYear(),m=date.getMonth(),day=date.getDate();
  const start=((month?new Date(y,m,1).getDay():date.getDay())+7-first)%7;
  const days=new Date(y,m+1,0).getDate(),rows=month?(l.compact?Math.ceil((start+days)/7):6):1;
  const title=titleGeometry(l).height,body=l.h-title;
  const header=(l.weekdays??true)?(vertical?l.w*.27:body/(rows+1)*(month?.86:.72)):0;
  return {month,vertical,first,y,m,days,rows,title,header,base:(month?1:day)-start,
    w:vertical?l.w-header:l.w/7,h:vertical?body/7:(body-header)/rows};
}
export function dayAt(l,anchor,x,y){
  const g=gridGeometry(l,anchor);
  const row=Math.floor((y-g.title-(g.vertical?0:g.header))/g.h);
  const col=Math.floor((x-(g.vertical?g.header:0))/g.w);
  if(row<0||row>=(g.vertical?7:g.rows)||col<0||col>=(g.vertical?1:7))return null;
  const day=g.base+(g.vertical?row:row*7+col);
  if(g.month&&!l.adjacent&&(day<1||day>g.days))return null;
  const date=new Date(g.y,g.m,day,12);
  return inCalendar(date)?date:null;
}
const formatters=new Map();
export function weekdayNames(locale,first){
  const key=locale+first;
  if(!formatters.has(key)){
    const format=new Intl.DateTimeFormat(locale,{weekday:locale.startsWith("zh")?"narrow":"short"});
    formatters.set(key,Array.from({length:7},(_,i)=>format.format(new Date(2024,8,1+first+i))));
  }
  return formatters.get(key);
}
const cn="一 二 三 四 五 六 七 八 九 十 十一 十二".split(" ");
export function monthTitle(pattern,date,locale){
  const year=date.getFullYear(),m=date.getMonth()+1;
  const name=style=>locale.startsWith("zh")?cn[m-1]:date.toLocaleDateString(locale,{month:style});
  return (pattern||"yyyy年M月").replace(/''|'(?:[^']|'')*'|\{完整月份\}|yyyy|yy|YYYY|YYY|MMMM|MMM|MM|M/g,token=>{
    switch(token){
      case "yyyy":return year;
      case "yy":return pad(year%100);
      case "YYYY":case "YYY":return String(year).replace(/\d/g,n=>n==="0"&&token==="YYY"?"〇":"零一二三四五六七八九"[n]);
      case "M":return m;
      case "MM":return pad(m);
      case "MMM":return name("short");
      case "MMMM":return name("long");
      case "{完整月份}":return name("long")+(locale.startsWith("zh")?"月":"");
      case "''":return "'";
      default:return token.slice(1,-1).replaceAll("''","'");
    }
  });
}

export function paintTitle(c,l,anchor,locale,family){
  const {height,button,left,right}=titleGeometry(l);
  if(!height)return;
  c.save();
  c.textAlign="center";c.textBaseline="middle";
  c.font=(l.weight||600)+" "+Math.min(height*.59,l.titleSize*Math.min(l.sx,l.sy))+"px "+family;
  c.fillStyle=l.fill;
  c.fillText(monthTitle(l.titleFormat,anchor,locale),(left+right)/2,height/2,(right-left)*.97);
  c.strokeStyle=c.fillStyle=l.accent;
  c.lineWidth=button*.056;
  if(l.showArrows){
    for(const sign of [-1,1]){
      const x=sign<0?button*.5:right+button*.5,y=height/2;
      c.beginPath();c.moveTo(x-sign*button*.06,y-button*.13);
      c.lineTo(x+sign*button*.07,y);c.lineTo(x-sign*button*.06,y+button*.13);c.stroke();
    }
  }
  if(l.showJump){
    const x=l.w-button*.5,y=height*.5,s=button*.2;
    c.lineWidth=button*.044;
    c.beginPath();c.roundRect(x-s,y-s*.85,s*2,s*1.85,s*.23);c.stroke();
    c.beginPath();c.moveTo(x-s,y-s*.25);c.lineTo(x+s,y-s*.25);
    for(const i of [-.5,.5]){c.moveTo(x+s*i,y-s*1.1);c.lineTo(x+s*i,y-s*.57)}
    c.stroke();c.fillRect(x-s*.55,y+s*.1,s*.56,s*.55);
  }
  c.restore();
}
