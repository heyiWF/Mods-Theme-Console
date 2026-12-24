// Ranges use UTF-16 offsets, like selectionStart. Field tokens expand as a unit.
import {parseWeather,isWeatherTime} from "./weather.js";
import {format, tokens, presets} from "./fields.js";

export const fonts=["sans-serif","serif","monospace","Arial","Verdana","Georgia","Courier New","Microsoft YaHei","KaiTi","SimSun"];
export const roles={auto:"自动识别",time:"时间文字",date:"日期文字",supporting:"辅助文字"};
export const motions={inherit:"跟随客户端",none:"无",fade:"淡入淡出",slide_up:"上滑",slide_down:"下滑",slide_right:"右滑",scale:"缩放",flip:"翻转",scan:"扫描"};
export const overflows={auto:"自动 · 长字段滚动",marquee:"溢出时滚动",wrap:"自动换行",shrink:"压缩至框内",ellipsis:"省略号"};
export const textSource=l=>l.kind==="field"?l.format??presets[l.field]??"{"+l.field+"}":l.text||"";
export function weatherNeeds(l){
  if(l.kind==="weather")return [l.weatherSource==="current"?"current":l.weatherSource==="hourly"?"hourly":"daily"];
  const needed=[];
  if(l.kind==="field")for(const [token] of textSource(l).matchAll(tokens)){
    if(!token.startsWith("{"))continue;
    const spec=parseWeather(token.slice(1,-1));
    if(spec)needed.push(({实况:"current",逐日:"daily",逐时:"hourly"})[spec.group]);
  }
  return needed;
}
export function usesDeviceStatus(l,networkOnly=false){
  if(l.kind==="status")return !networkOnly||l.indicator!=="battery";
  if(l.kind!=="field")return false;
  // Use the format tokenizer to skip quoted literals, including escaped quotes.
  for(const [token] of textSource(l).matchAll(tokens)){
    if(token==="{网络状态}"||(!networkOnly&&token==="{电量百分比}"))return true;
  }
  return false;
}
export const fontRefs=l=>[l.font,...(l.runs||[]).map(r=>r.font)].filter(Boolean);
export const graphemes=typeof Intl.Segmenter==="function"?new Intl.Segmenter():null;
const hasTime=/(?:^|[^\d])([0-5]?\d[:：][0-5]\d(?:[:：][0-5]\d)?)(?!\d)/;
export function roleOf(l){
  if(l.role&&l.role!=="auto")return l.role;
  const s=textSource(l);
  if(l.kind==="field"){
    for(const [t] of s.matchAll(tokens)){
      if(t.startsWith("'"))continue;
      if(/^(?:[Hhmsa]|SSS|\{(?:时辰|时间|上午下午)\})/.test(t))return "time";
      if(t.startsWith("{Tyme.")||/^(?:[yYMdDE]|\{(?:完整月份|日期|星期|农历|农历全称|农月|农日|干支[年月日]|节气|节气日|回历|藏历|年内日序)\})/.test(t))return "date";
    }
  }
  if(hasTime.test(s)||/^(?:[Hh]{1,2}|mm)[:：]m{1,2}/.test(s))return "time";
  return /(?:\d{4}[-/.年]\d{1,2}|[0-9一二三四五六七八九十]+月\d{1,2}日|星期[一二三四五六日天])/.test(s)?"date":"supporting";
}
const range=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
export function validText(l){
  if(!["text","field"].includes(l.kind))return !["runs","motion","role","overflow","speed","pause","gap"].some(k=>k in l);
  for(const [key,options] of [["role",roles],["motion",motions],["overflow",overflows]])
    if(key in l&&(typeof l[key]!=="string"||!Object.hasOwn(options,l[key])))return false;
  for(const [k,lo,hi] of [["speed",10,120],["pause",0,5000],["gap",8,96]])if(k in l&&!range(l[k],lo,hi))return false;
  if(!("runs" in l))return true;
  if(!Array.isArray(l.runs)||l.runs.length>256)return false;
  const s=textSource(l);
  let end=0;
  for(const r of l.runs){
    if(!r||!Number.isInteger(r.from)||!Number.isInteger(r.to)||r.from<end||r.to<=r.from||r.to>s.length)return false;
    if([r.from,r.to].some(i=>/[\uDC00-\uDFFF]/.test(s[i]||"")))return false;
    if(Object.keys(r).some(k=>!["from","to","font","size","fill","italic","weight"].includes(k)))return false;
    if("size" in r&&!range(r.size,1,1200)||"italic" in r&&typeof r.italic!=="boolean"||
       "weight" in r&&(!Number.isInteger(r.weight)||!range(r.weight,100,900))||
       "fill" in r&&(typeof r.fill!=="string"||!/^#[\da-f]{6}$/i.test(r.fill))||
       "font" in r&&(typeof r.font!=="string"||!(fonts.includes(r.font)||/^[a-f0-9]{64}$/.test(r.font))))return false;
    end=r.to;
  }
  return true;
}
function pieces(s,field){
  const segments=[];
  let index=0;
  if(field)for(const m of s.matchAll(tokens)){
    if(m.index>index)segments.push([index,m.index]);
    index=m.index+m[0].length;
    segments.push([m.index,index,true]);
  }
  if(index<s.length)segments.push([index,s.length]);
  return segments;
}
export function selectionRange(l,start,end){
  const s=textSource(l);
  if(start===end)return [start,end];
  function expand(a,b){
    if(start>a&&start<b)start=a;
    if(end>a&&end<b)end=b;
  }
  if(graphemes)for(const {segment,index} of graphemes.segment(s))expand(index,index+segment.length);
  else {let i=0;for(const cp of s){expand(i,i+cp.length);i+=cp.length}}
  if(l.kind==="field")for(const [a,b,token] of pieces(s,true))if(token)expand(a,b);
  return [start,end];
}
function append(out,from,to,style){
  if(!style||from>=to)return;
  const {from:a,to:b,...attrs}=style;
  if(!Object.keys(attrs).length)return;
  const prev=out.at(-1);
  if(prev&&prev.to===from&&Object.keys(prev).length===Object.keys(attrs).length+2&&
      Object.keys(attrs).every(k=>prev[k]===attrs[k]))prev.to=to;
  else out.push({from,to,...attrs});
}
export function styleSelection(l,start,end,change){
  const edges=[...new Set([start,end,...(l.runs||[]).flatMap(r=>[r.from,r.to])])].sort((a,b)=>a-b);
  const out=[];
  for(let i=1;i<edges.length;i++){
    const a=edges[i-1],b=edges[i],old=l.runs?.find(r=>r.from<=a&&r.to>=b);
    append(out,a,b,a>=start&&b<=end?(change?{...old,...change}:null):old);
  }
  if(out.length>256)return false;
  l.runs=out;return true;
}
// Preserve unaffected ranges through typing, IME commits, replacement and deletion.
export function rebase(l,next){
  if(!l.runs?.length)return;
  const old=textSource(l),delta=next.length-old.length;
  let a=0,b=old.length;
  while(a<old.length&&old[a]===next[a])a++;
  if(/[\uDC00-\uDFFF]/.test(old[a]||""))a--;
  while(b>a&&b+delta>a&&old[b-1]===next[b-1+delta])b--;
  if(/[\uDC00-\uDFFF]/.test(old[b]||""))b++;
  const out=[];
  for(const r of l.runs)append(out,r.from,Math.min(r.to,a),r);
  append(out,a,b+delta,l.runs.find(r=>r.from<=a&&r.to>=b));
  for(const r of l.runs)append(out,Math.max(r.from,b)+delta,r.to+delta,r);
  l.runs=out;
}
// A numeric substring alone cannot distinguish a clock from a ratio, a
// quoted example or a label. Mark separators in the original field format,
// before digit counts, localized spacing and styled runs change the offsets.
function clockMarks(source){
  const marks=new Set();
  let previous;
  for(const match of source.matchAll(tokens)){
    const raw=match[0];
    if(raw.startsWith("'"))continue;
    const key=raw.startsWith("{")?raw.slice(1,-1):raw;
    const unit=/^(HH?|hh?)$/.test(key)?"hour":/^mm?$/.test(key)?"minute":/^ss?$/.test(key)?"second":null;
    if(previous&&(previous.unit==="hour"&&unit==="minute"||previous.unit==="minute"&&unit==="second")){
      const gap=source.slice(previous.end,match.index);
      if(/^\s*(?:[:：]|'\s*[:：]\s*')\s*$/.test(gap))marks.add(previous.end+gap.search(/[':：]/));
    }
    // These tokens themselves expand to a complete time, sometimes with a date.
    if(raw.startsWith("{")&&(isWeatherTime(parseWeather(key))||/^Tyme\.天象\.(?:下次)?交节时间$/.test(key)))
      marks.add(match.index);
    previous=unit?{unit,end:match.index+raw.length}:null;
  }
  return marks;
}
export const hasTimeSeparators=l=>l.kind==="field"&&clockMarks(textSource(l)).size>0;

export function styledParts(l,fields){
  const s=textSource(l),out=[],runs=l.runs||[];
  const marks=l.kind==="field"?clockMarks(s):null;
  let i=0,last="";
  for(const [a,b,token] of pieces(s,l.kind==="field")){
    for(let x=a;x<b;){
      while(runs[i]?.to<=x)i++;
      const style=runs[i]?.from<=x?runs[i]:null;
      const y=token?b:Math.min(b,style?.to??runs[i]?.from??b);
      let text=s.slice(x,y);
      if(token)text=format(text,fields);
      if(text&&l.kind==="field"&&fields.locale!=="ja-JP"&&/(?:[一-龥][a-zA-Z0-9]|[a-zA-Z0-9][一-龥])/.test(last+text[0]))text=" "+text;
      if(text){
        if(!out.length||out.at(-1).style!==style)out.push({text:"",style});
        const part=out.at(-1);
        if(marks?.size)for(const sep of text.matchAll(/[:：]/g)){
          if(marks.has(token?x:x+sep.index))(part.clock??=[]).push(part.text.length+sep.index);
        }
        part.text+=text;
        last=text.at(-1);
      }
      x=y;
    }
  }
  return out;
}

// Each inline face places its alphabetic baseline 0.35 em below the
// centre of its own line box. Extra leading is split above and below.
// The separator moves relative to that baseline, never to the tallest
// run in the row. In particular a small :ss stays aligned beside large HH:mm.
const baselineFromCentre=size=>size*.35;
export function colonOffset(c,colon=":",size=parseFloat(/([\d.]+)px/.exec(c.font)?.[1])){
  const {actualBoundingBoxAscent:a,actualBoundingBoxDescent:d}=c.measureText(colon);
  return Number.isFinite(size)&&size>0&&Number.isFinite(a+d)&&a+d>0?(a-d)/2-baselineFromCentre(size):0;
}
export function marqueeOffset(ms,width,size,scale,l){
  const distance=width+Math.max((l.gap??24)*scale,size*1.5);
  const pause=l.pause??1000,duration=Math.ceil(distance*1000/((l.speed??40)*scale));
  return [Math.max(0,ms%(duration+pause)-pause)*distance/duration,distance];
}
const memory=new WeakMap();
function historyFor(c,layer){
  if(!memory.has(c))memory.set(c,new WeakMap());
  const states=memory.get(c);
  if(!states.has(layer))states.set(layer,{});
  return states.get(layer);
}
function style(l,r,rule){
  const font=rule.font||r?.font||l.font||"sans-serif";
  const family=font==="StudioOverride"||fonts.includes(font)||/^Role(time|date|supporting)$/.test(font)?font:"asset"+font;
  const size=(r?.size||l.size||18)*l.sy*(rule.scale||1);
  return {size,ink:r?.fill,font:((r?.italic??l.italic)?"italic ":"")+(r?.weight||l.weight||400)+" "+size+"px "+family+", sans-serif"};
}
function layout(c,l,parts,rule,overflow,measure=false){
  const width=l.w,wrap=overflow==="wrap",trim=overflow==="ellipsis",rows=[];
  const base=style(l,null,rule);
  let row,offset=0;
  function newline(){rows.push(row={width:0,size:0,spans:[]})}
  newline();
  const value=parts.map(p=>p.text).join(""),colons=new Set();
  for(const hit of value.matchAll(new RegExp(hasTime,"g"))){
    // In "时间：12:34" the first colon is punctuation in the label.
    const start=hit.index+hit[0].length-hit[1].length;
    for(const colon of hit[1].matchAll(/[:：]/g))colons.add(start+colon.index);
  }
  function place(text,face,colon=false,clock=false){
    if(!text)return;
    c.font=face.font;
    const w=c.measureText(text).width;
    row.spans.push({text,x:row.width,face,clock,baseline:colon?colonOffset(c,text,face.size):0});
    row.width+=w;row.size=Math.max(row.size,face.size);
  }
  for(const part of parts){
    for(const pos of part.clock||[])colons.add(offset+pos);
    const face=style(l,part.style,rule);
    c.font=face.font;
    for(let i=0;i<part.text.length;){
      const start=i;
      while(i<part.text.length&&part.text[i]!=="\n"&&!colons.has(i+offset))i++;
      const s=part.text.slice(start,i);
      if(wrap&&s&&row.width+c.measureText(s).width>width){
        const chars=graphemes?Array.from(graphemes.segment(s),x=>x.segment):Array.from(s);
        let run="",used=0;
        for(const ch of chars){
          const cw=c.measureText(ch).width;
          if(used+cw+row.width>width&&(run||row.spans.length)){
            place(run,face);newline();run="";used=0;
          }
          run+=ch;used+=cw;
        }
        place(run,face);
      } else place(s,face);
      if(i<part.text.length){
        const ch=part.text[i++];
        if(ch==="\n")newline();
        else place(ch,face,true,part.clock?.includes(i-1));
      }
    }
    offset+=part.text.length;
  }
  const leading=l.lineHeight||1.25;
  let y=0;
  for(const [i,r] of rows.entries()){
    r.size||=base.size;
    y+=i?(r.size+rows[i-1].size)*leading/2:r.size/2;
    r.y=y;
  }
  const total=()=>rows.at(-1).y+rows.at(-1).size/2;
  let truncated=false;
  if(wrap&&!measure)while(rows.length>1&&total()>l.h){rows.pop();truncated=true}
  for(const r of rows)if((trim&&r.width>width)||(truncated&&r===rows.at(-1))){
    row=r;
    let face=r.spans.at(-1)?.face||base;
    while(r.spans.length){
      const end=r.spans.at(-1);face=end.face;c.font=face.font;
      if(r.width+c.measureText("…").width<=width)break;
      const glyphs=graphemes?Array.from(graphemes.segment(end.text),x=>x.segment):Array.from(end.text);
      let lo=0,hi=glyphs.length;
      while(lo<hi){
        const m=Math.ceil((lo+hi)/2);
        if(end.x+c.measureText(glyphs.slice(0,m).join("")+"…").width<=width)lo=m;else hi=m-1;
      }
      r.spans.pop();r.width=end.x;
      if(lo){place(glyphs.slice(0,lo).join(""),face);break}
    }
    place("…",face);
  }
  const top=((measure?0:l.h)-total())/2;
  for(const r of rows){
    r.y+=top;
    // Apply the common baseline once, after the independent ink correction.
    for(const span of r.spans)span.baseline+=baselineFromCentre(r.size);
  }
  return rows;
}

// Use the renderer's token expansion, fonts, kerning and colon baselines.
// Include overhanging ink, and measure all rows before truncation or scaling.
export function textBounds(c,layer,fields,width=Infinity){
  const l={...layer,sx:1,sy:1,w:width};
  const wrap=l.overflow==="wrap"||(!l.overflow||l.overflow==="auto")&&l.wrap;
  c.save();
  try{
    c.textAlign="left";c.textBaseline="alphabetic";c.letterSpacing=(l.spacing||0)+"px";
    const rows=layout(c,l,styledParts(l,fields),{},wrap?"wrap":"shrink",true);
    let w=1,h=1;
    const stroke=(l.strokeWidth||0)/2;
    for(const row of rows){
      w=Math.max(w,row.width);h=Math.max(h,2*Math.abs(row.y)+row.size);
      for(const span of row.spans){
        c.font=span.face.font;
        const m=c.measureText(span.text),x=span.x-row.width/2,y=row.y+span.baseline;
        w=Math.max(w,2*(stroke+Math.max(m.actualBoundingBoxLeft-x,x+m.actualBoundingBoxRight)));
        h=Math.max(h,2*(stroke+Math.max(m.actualBoundingBoxAscent-y,y+m.actualBoundingBoxDescent)));
      }
    }
    const bound=v=>Math.min(16384,Math.ceil(v*100)/100);
    return {w:bound(w),h:bound(h)};
  }finally{c.restore()}
}

export function paintText(c,layer,l,fields,now,rule={},live=true){
  c.beginPath();c.rect(0,0,l.w,l.h);c.clip();
  c.textAlign="left";c.textBaseline="alphabetic";c.letterSpacing=(l.spacing||0)*l.sx+"px";
  const raw=styledParts(l,fields),value=raw.map(p=>p.text).join("");
  const overflow=l.overflow&&l.overflow!=="auto"?l.overflow:l.wrap?"wrap":l.kind==="field"?"marquee":"shrink";
  const motion=rule.motion||(l.motion&&l.motion!=="inherit"?l.motion:rule.defaultMotion)||"none";
  const ms=+now,history=historyFor(c,layer),ink=c.fillStyle;
  const key=JSON.stringify([raw,l.w,l.h,l.sx,l.sy,l.size,l.font,l.weight,l.italic,l.spacing,l.lineHeight,rule,overflow,document.fonts.size,document.fonts.status]);
  if(key!==history.key||history.start>ms){
    const updated=history.key&&history.value!==value&&history.start<=ms;
    // Preserve scroll phase when a live time token changes every second.
    if(!updated||history.source!==textSource(l)||!/(?:[Hhms]|SSS)/.test(textSource(l)))history.scrollStart=ms;
    history.source=textSource(l);
    history.previous=updated?history.rows:null;
    history.rows=layout(c,l,raw,rule,overflow);
    history.clock=history.rows.some(row=>row.spans.some(span=>span.clock));
    history.start=ms;history.key=key;history.value=value;
  }
  const age=ms-history.start;
  const anim=history.previous&&motion!=="inherit"&&motion!=="none"&&age<300&&!textSource(l).includes("SSS");
  const u=anim?1-(1-age/300)**3:1;
  if(anim||overflow==="marquee"&&history.rows.some(r=>r.width>l.w+.1))c.canvas.dataset.textMoving="1";
  // Leave layout, advances, scrolling and transition history untouched.
  // Both separators and both frames of a transition share one wall clock.
  let hideClock=false;
  if(live&&l.blinkColon&&history.clock){
    const step=l.colonBlinkRate==="one_second"?1000:500;
    const phase=Math.floor(ms/step),next=(phase+1)*step;
    hideClock=!!(phase&1);
    const data=c.canvas.dataset;
    if(!data.nextBlink||next<+data.nextBlink)data.nextBlink=String(next);
  }
  function drawRows(rows,progress,old){
    c.save();
    const delta=old?-progress:1-progress;
    if(anim){
      if(motion==="scan"){
        c.beginPath();c.rect(old?progress*l.w:0,0,l.w*(old?1-progress:progress),l.h);c.clip();
      }else{
        c.globalAlpha*=old?1-progress:progress;
        if(motion==="slide_up"||motion==="slide_down")c.translate(0,delta*l.h*(motion==="slide_up"?1:-1));
        if(motion==="slide_right")c.translate(-delta*l.w,0);
        if(motion==="scale"||motion==="flip"){
          const k=1-Math.abs(delta)*(motion==="flip"?1:.26);
          c.translate(l.w/2,l.h/2);c.scale(motion==="flip"?1:k,k);c.translate(-l.w/2,-l.h/2);
        }
      }
    }
    for(const row of rows){
      c.save();
      const scroll=overflow==="marquee"&&row.width>l.w+.1;
      const [shift,distance]=scroll?marqueeOffset(ms-history.scrollStart,row.width,row.size,l.sx,l):[0,0];
      const factor=scroll?1:Math.min(1,l.w/Math.max(.01,row.width));
      const left=scroll?-shift:(l.w-row.width*factor)*(l.align==="left"?0:l.align==="right"?1:.5);
      c.translate(left,row.y);c.scale(factor,1);
      for(let i=0;i<(scroll?2:1);i++)for(const span of row.spans){
        if(hideClock&&span.clock)continue;
        const {face,text}=span;
        c.font=face.font;c.fillStyle=face.ink||ink;
        const x=span.x+i*distance;
        const y=span.baseline;
        if(l.strokeWidth)c.strokeText(text,x,y);
        c.fillText(text,x,y);
      }
      c.restore();
    }
    c.restore();
  }
  if(anim)drawRows(history.previous,u,true);else history.previous=null;
  drawRows(history.rows,u,false);
}
