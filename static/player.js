import {draw,layoutFor,allLayers,outside,frameDue} from "./render.js";
import {Interactions,pageFor} from "./interactions.js";
import {usesDeviceStatus,weatherNeeds} from "./typography.js";
import {catalog,starter} from "./templates.js";
import {unpack} from "./pack.js";
import {withSettings} from "./theme-settings.js";

const $=id=>document.getElementById(id);
const canvas=$("screen"),ctx=canvas.getContext("2d"),choices=$("presets"),file=$("open");
const kind=new URLSearchParams(location.search).get("kind");
const embedded=location.hostname==="appassets.androidplatform.net";
const locale=(!embedded&&document.cookie.match(/(?:^|; )mods_lang=(zh-CN|zh-TW|en-US)\b/)?.[1])||navigator.language;
const lang=!locale.startsWith("zh")?1:/TW|HK|Hant|MO/i.test(locale)?2:0;
const traditional={"打开文件":"開啟檔案","原画板":"原始畫板","设备比例":"裝置比例","实时":"即時","定格":"定格","本地设计":"本機設計","校验素材…":"驗證素材…","文件损坏，请重新下载主题":"檔案損壞，請重新下載主題"};
const t=(zh,en)=>lang===1?en:lang===2?traditional[zh]||zh:zh;
document.documentElement.lang=["zh-CN","en-US","zh-TW"][lang];
choices.setAttribute("aria-label",t("模板","Template"));
if(!embedded)import("./controls.js");
$("pick").firstElementChild.textContent=t("打开文件","Open");
let doc,media=new Map(),screen,device=false,hold=null,stamp=0,busy=false;
const installed=new URLSearchParams(location.search).get("installed");
const flow=new Interactions(canvas,()=>{sync();paint()},embedded,!!installed);
const current=()=>pageFor(doc,flow.page);
flow.previous=id=>{
  const prior=document.createElement("canvas");
  prior.width=screen.width;prior.height=screen.height;prior.dataset.live="";
  const board=pageFor(doc,id);
  draw(prior.getContext("2d"),board,screen,hold||new Date(),media,false,snapshot(),flow.frame(id),!hold);
  return {board,canvas:prior};
};
if(embedded)window.studioBack=(phase,value,edge)=>{
  if(phase==="progress")flow.progress(value,edge);
  else if(phase==="cancel")flow.cancel();
  else if(phase==="commit")flow.back();
};
window.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&!flow.modal&&flow.back())event.preventDefault();
});
let cleanup=()=>{},notice="";
function resize(){
  const box=canvas.parentElement.parentElement;
  const w=Math.max(1,box.clientWidth),h=Math.max(1,box.clientHeight);
  // The controls reduce the available preview area, not the device aspect ratio.
  const original=layoutFor(doc,{width:w,height:h});
  const source=installed?{width:Math.round(w*devicePixelRatio),height:Math.round(h*devicePixelRatio),dpi:160*devicePixelRatio}:device?{
    width:Math.round((window.screen.width||w)*devicePixelRatio),
    height:Math.round((window.screen.height||h)*devicePixelRatio),
    dpi:160*devicePixelRatio
  }:original;
  const scale=Math.min(1,Math.sqrt(4200000/(source.width*source.height)),4096/Math.max(source.width,source.height));
  canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
  screen={width:canvas.width,height:canvas.height,dpi:source.dpi*scale};
  const fit=Math.min(w/canvas.width,h/canvas.height);
  canvas.style.width=canvas.width*fit+"px";canvas.style.height=canvas.height*fit+"px";
  Object.assign(canvas.parentElement.style,{width:canvas.style.width,height:canvas.style.height});
  $("layout").textContent=device?t("原画板","Artboard"):t("设备比例","Device");
  canvas.dataset.orientation=doc.landscape&&screen.width>screen.height?"landscape":"primary";
  sync();paint();
}
// Android answers this one local URL off the UI thread. Never poll for
// invisible themes, and never ask a web preview for device permissions.
let status=embedded?null:undefined,nextRead=0,reading=false,statusUrl=null;
async function refreshStatus(){
  if(!statusUrl||reading||performance.now()<nextRead||document.hidden||hold)return;
  const previous=status,requested=statusUrl;
  reading=true;
  try{
    const response=await fetch(requested,{cache:"no-store"});
    const snapshot=response.ok?await response.json():null;
    if(requested===statusUrl)status=snapshot;
  }catch{if(requested===statusUrl)status=null}
  finally{reading=false;nextRead=requested===statusUrl?performance.now()+2000:0}
  if(!hold&&!document.hidden&&doc&&JSON.stringify(previous)!==JSON.stringify(status))paint();
}
let weather,weatherUrl="",retry=0,requestId=0,pending=false;
function snapshot(){return embedded?{...status,weather}:undefined}
function invalidate(){
  requestId++;pending=false;weather=undefined;retry=0;
}
flow.cityChanged=()=>{invalidate();paint()};
async function refreshWeather(){
  if(!weatherUrl||pending||document.hidden||performance.now()<retry)return;
  const token=++requestId;
  pending=true;
  try{
    const response=await fetch(weatherUrl,{cache:"no-store"});
    const next=await response.json();
    if(token===requestId)weather=next;
  }catch{if(token===requestId)weather={error:t("天气不可用","Weather unavailable")}}
  finally{
    if(token===requestId){
      pending=false;retry=performance.now()+(weather?.error?60000:300000);
      if(doc&&!document.hidden)paint();
    }
  }
}
function paint(){
  refreshStatus();refreshWeather();
  delete canvas.dataset.engine;
  draw(ctx,current(),screen,hold||new Date(),media,false,snapshot(),flow.frame(),!hold);
  flow.sync(layoutFor(current(),screen),screen,true,weather);
  $("freeze").textContent=hold?t("实时","Live"):t("定格","Freeze");
  if(!busy)$("info").textContent=notice || screen.width+" × "+screen.height+" · "+(canvas.dataset.engine||"Canvas 2D");
}
function sync(){
  if(!doc)return;
  const board=layoutFor(current(),screen);
  if(embedded){
    const needs=[...new Set(board.layers.filter(l=>!l.hidden&&l.opacity!==0&&!outside(l,board)).flatMap(weatherNeeds))].sort();
    const next=needs.length?"./weather.json?lang="+board.locale+"&parts="+needs.join(","):"";
    if(next!==weatherUrl){weatherUrl=next;invalidate()}
    const indicators=board.layers.filter(l=>!l.hidden&&usesDeviceStatus(l)&&!outside(l,board));
    const url=!indicators.length?null:indicators.some(l=>usesDeviceStatus(l,true))?"./status.json":"./status.json?battery";
    if(url!==statusUrl){statusUrl=url;nextRead=0}
  }
  for(const item of media.values())if(item instanceof HTMLVideoElement){
    if(hold||document.hidden||!board.layers.some(l=>!l.hidden&&media.get(l.asset)===item&&!outside(l,board)))item.pause();
    else item.play().catch(()=>{});
  }
}
function show(next,items=new Map(),dispose=()=>{}){
  const previous=[doc,media,cleanup];
  flow.reset();doc=next;media=items;notice="";
  try{resize()}catch(error){
    [doc,media]=previous;
    if(doc)resize();
    throw error;
  }
  previous[2]();cleanup=dispose;
  sync();
}
function pick(){
  const [family,key]=choices.value.split(":");
  if(family){show(starter(family,key));imported.remove()}
}
const presetLabels={
  clock:[["Aurora","Tomato dial","Dusk coast","Orbit"],["極光軌道","番茄刻度","薄暮海岸","星環"]],
  calendar:[["Clear skies","Twilight week","Paper days","Blueberry"],["晴空日程","暮色週刊","紙上時光","藍莓月曆"]],
  pro:[["Mountain days","Moon tides","Blossom","Sunrise"],["山間日籤","月相潮汐","花事","朝陽"]]
};
for(const family of (Object.hasOwn(catalog,kind)?[kind]:Object.keys(catalog))){
  for(const [i,[id,name]] of catalog[family].entries())choices.add(new Option(lang?presetLabels[family][lang-1][i]:name,family+":"+id));
}
const imported=new Option(t("本地设计","Local"),"");imported.disabled=true;
choices.onchange=pick;
$("layout").onclick=()=>{device=!device;resize()};
$("freeze").onclick=()=>{hold=hold?null:new Date();sync();paint()};
document.addEventListener("visibilitychange",sync);

async function openDesign(blob){
  const {doc:next,assets}=await unpack(blob);
  const items=new Map(),urls=[];
  function dispose(){
    for(const item of items.values()){
      if(item instanceof FontFace)document.fonts.delete(item);
      if(item instanceof HTMLVideoElement){item.pause();item.removeAttribute("src");item.load()}
    }
    for(const url of urls)URL.revokeObjectURL(url);
  }
  try{
    let pixels=0;
    for(const [digest,data] of assets){
      if(data.type.startsWith("font/")){
        const face=new FontFace("asset"+digest,await data.arrayBuffer());
        items.set(digest,face);document.fonts.add(await face.load());
      }else{
        const video=data.type.startsWith("video/");
        const url=URL.createObjectURL(data);urls.push(url);
        const item=video?document.createElement("video"):new Image();
        items.set(digest,item);
        if(video){
          Object.assign(item,{muted:true,loop:true,playsInline:true,preload:"auto"});
          await new Promise((resolve,reject)=>{
            const timer=setTimeout(reject,12000);
            item.onloadeddata=()=>{clearTimeout(timer);resolve()};
            item.onerror=()=>{clearTimeout(timer);reject()};
            item.src=url;
          });
        }else{item.src=url;await item.decode()}
        pixels+=(item.videoWidth||item.naturalWidth)*(item.videoHeight||item.naturalHeight);
        if(pixels>32000000)throw Error("媒体总像素超出预览限制");
      }
    }
    if(installed?.startsWith("manual"))for(const l of allLayers(next)){
      l.font="StudioOverride";
      for(const run of l.runs||[])delete run.font;
    }
    if(installed)next.typography=typography;
    show(installed?withSettings(next,settings):next,items,dispose);
    if(!imported.parentElement)choices.add(imported);
    imported.text=blob.name;choices.value="";
  }catch(err){dispose();throw err}
}
file.onchange=async()=>{
  const blob=file.files[0];file.value="";
  if(!blob||busy)return;
  file.disabled=choices.disabled=busy=true;
  $("info").textContent=t("校验素材…","Verifying…");
  try{
    await openDesign(blob);busy=false;paint();
  }catch(err){
    const note=err?.message;
    $("info").textContent=notice=lang===2?"無法開啟這份預覽":lang?"Cannot open this preview":/^[\u4e00-\u9fff]/.test(note)?note:"文件或素材无法读取";
  }finally{file.disabled=choices.disabled=busy=false}
};

const typography={};
let settings={};
async function displayInstalled(){
  document.body.classList.add("installed");
  try{
    const response=await fetch("./installed.mods");
    if(!response.ok)throw Error("Missing local theme");
    if(installed.startsWith("manual")){
      // unicode-range applies within a mixed string, including time + Han characters.
      for(const [key,ranges] of [
        ["zh","U+2E80-303F,U+31C0-31EF,U+3400-4DBF,U+4E00-9FFF,U+F900-FAFF,U+FF01-FF60,U+20000-323AF"],
        ["other","U+0-2E7F,U+3040-31BF,U+31F0-33FF,U+4DC0-4DFF,U+A000-F8FF,U+FB00-FF00,U+FF61-1FFFF,U+323B0-10FFFF"]
      ]){
        if(!installed.includes(key))continue;
        const source=await fetch("./"+key+".font");
        if(!source.ok)throw Error("Missing local typeface");
        const face=new FontFace("StudioOverride",await source.arrayBuffer(),{unicodeRange:ranges});
        document.fonts.add(await face.load());
      }
    }
    const style=await fetch("./settings.json",{cache:"no-store"});
    if(style.ok)settings=await style.json();
    const rules=await fetch("./typography.json");
    if(rules.ok){
      const settings=await rules.json();
      for(const key of ["time","date","supporting"]){
        const rule=settings[key];if(!rule)continue;
        if(rule.font){
          const response=await fetch("./"+key+".font");
          if(!response.ok)throw Error("Missing role font");
          const face=new FontFace("Role"+key,await response.arrayBuffer());
          document.fonts.add(await face.load());rule.font="Role"+key;
        }
        typography[key]=rule;
      }
    }
    device=true;
    await openDesign(await response.blob());
    document.body.dataset.ready="true";
  }catch{
    document.body.classList.remove("installed");
    $("info").textContent=notice=t("文件损坏，请重新下载主题","Download the theme again");
  }
}
if(installed)displayInstalled();
else pick();
// The viewport is explicitly sized by resize(). Observe its available
// space so rotation and split-screen changes can switch artboards.
new ResizeObserver(()=>{if(doc)resize()}).observe(canvas.parentElement.parentElement);
function tick(now){
  if(doc&&!hold&&!busy&&!document.hidden){
    const board=layoutFor(current(),screen);
    const moving=canvas.dataset.textMoving||board.layers.some(l=>!l.hidden&&(l.kind==="video"||l.kind==="analog"||l.format?.includes("SSS"))&&!outside(l,board));
    if(frameDue(canvas,now,stamp,moving)){
      paint();stamp=now;
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
