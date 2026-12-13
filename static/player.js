import {draw,adapt,dims,frame} from "./render.js";
import {catalog,starter} from "./templates.js";
import {controlState} from "./material.js";
import {unpack} from "./pack.js";

const $=id=>document.getElementById(id);
const canvas=$("screen"),ctx=canvas.getContext("2d"),choices=$("presets"),file=$("open");
const kind=new URLSearchParams(location.search).get("kind");
const lang=navigator.language.startsWith("zh")?0:1;
const t=(zh,en)=>lang?en:zh;
$("pick").firstElementChild.textContent=t("打开文件","Open");
const states=new Map();
let doc,media=new Map(),screen,device=false,hold=null,stamp=0,busy=false,slider=null;
let cleanup=()=>{},notice="";
function resize(){
  const box=canvas.parentElement;
  const w=Math.max(1,box.clientWidth),h=Math.max(1,box.clientHeight);
  // The controls reduce the available preview area, not the device aspect ratio.
  const source=device?{
    width:Math.round((window.screen.width||w)*devicePixelRatio),
    height:Math.round((window.screen.height||h)*devicePixelRatio),
    dpi:160*devicePixelRatio
  }:doc;
  const scale=Math.min(1,Math.sqrt(4200000/(source.width*source.height)),4096/Math.max(source.width,source.height));
  canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
  screen={width:canvas.width,height:canvas.height,dpi:source.dpi*scale};
  const fit=Math.min(w/canvas.width,h/canvas.height);
  canvas.style.width=canvas.width*fit+"px";canvas.style.height=canvas.height*fit+"px";
  $("layout").textContent=device?t("原画板","Artboard"):t("设备比例","Device");
  paint();
}
function paint(){
  delete canvas.dataset.engine;
  draw(ctx,doc,screen,hold||new Date(),media,states);
  $("freeze").textContent=hold?t("实时","Live"):t("定格","Freeze");
  if(!busy)$("info").textContent=notice || screen.width+" × "+screen.height+" · "+(canvas.dataset.engine||"Canvas 2D");
}
function sync(){
  for(const item of media.values())if(item instanceof HTMLVideoElement){
    if(hold||document.hidden||!doc.layers.some(l=>!l.hidden&&media.get(l.asset)===item))item.pause();
    else item.play().catch(()=>{});
  }
}
function show(next,items=new Map(),dispose=()=>{}){
  const previous=[doc,media,cleanup];
  doc=next;media=items;states.clear();slider=null;notice="";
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
for(const family of (Object.hasOwn(catalog,kind)?[kind]:Object.keys(catalog))){
  for(const [id,name] of catalog[family])choices.add(new Option(name,family+":"+id));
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
    show(next,items,dispose);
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
    $("info").textContent=notice=lang?"Cannot open this preview":/^[\u4e00-\u9fff]/.test(note)?note:"文件或素材无法读取";
  }finally{file.disabled=choices.disabled=busy=false}
};

function activate(event,dragging){
  const box=canvas.getBoundingClientRect(),[w,h]=dims(screen),bounds=frame(doc,screen);
  const x=(event.clientX-box.left)*w/box.width,y=(event.clientY-box.top)*h/box.height;
  if(!dragging&&(x<bounds.x||x>bounds.x+bounds.w||y<bounds.y||y>bounds.y+bounds.h))return;
  for(const item of dragging?[slider]:doc.layers.slice().reverse()){
    if(item.hidden)continue;
    const l=adapt(item,doc,screen),a=(l.rotation||0)*Math.PI/180;
    const dx=x-l.x-l.w/2,dy=y-l.y-l.h/2;
    const u=(dx*Math.cos(a)+dy*Math.sin(a))/l.w,v=(dy*Math.cos(a)-dx*Math.sin(a))/l.h;
    if(!dragging&&(Math.abs(u)>.5||Math.abs(v)>.5))continue;
    if(l.kind!=="material")return;
    const state=controlState(l,states.get(l.id),.5+(l.flipX?-u:u));
    states.set(l.id,state);
    if(l.component==="slider"){slider=item;canvas.setPointerCapture(event.pointerId)}
    if(state.pressed)setTimeout(()=>{if(states.get(l.id)===state){states.delete(l.id);paint()}},230);
    paint();return;
  }
}
canvas.onpointerdown=e=>{sync();activate(e,false)};
canvas.onpointermove=e=>{if(slider)activate(e,true)};
canvas.onpointerup=canvas.onpointercancel=()=>{slider=null};
pick();
new ResizeObserver(resize).observe(canvas.parentElement);
function tick(now){
  if(!hold&&!busy&&!document.hidden){
    const moving=doc.layers.some(l=>!l.hidden&&(l.kind==="video"||l.kind==="analog"||l.format?.includes("SSS")));
    if(now-stamp>(moving?50:500)){
      paint();stamp=now;
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
