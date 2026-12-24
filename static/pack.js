import spec from "./interaction-spec.js";
import {bindingIndex,canLinkDate,validGroup,webAddress} from "./theme-settings.js";
import {validText,fontRefs} from "./typography.js";
import {validElement} from "./elements.js";
import {names,supportsSurface,allLayers} from "./render.js";
import {components} from "./material.js";

// A preview has no executable entries. Header followed by assets in digest order.
const magic="MODS/1\r\n", mib=1024*1024;
const digest=/^[a-f0-9]{64}$/;
const types=new Set(["image/png","image/jpeg","image/webp","font/ttf","font/otf","video/mp4","video/webm"]);
const inRange=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
function expect(test){if(!test)throw Error("设计文件损坏或超出预览限制")}
function checkDocument(doc){
  const pages=doc.pages??[];
  expect(!("pages" in doc)||Array.isArray(doc.pages)&&pages.length<=15);
  const ids=new Set(["home"]),fields=["width","height","dpi","mode","background","accent","layers"];
  for(const p of pages){
    expect(p&&typeof p.id==="string"&&/^[a-zA-Z0-9_-]{1,48}$/.test(p.id)&&!ids.has(p.id));
    expect(typeof p.name==="string"&&p.name.length>0&&p.name.length<=48);
    expect(fields.every(k=>Object.hasOwn(p,k))&&Object.keys(p).every(k=>[...fields,"id","name","landscape"].includes(k)));
    ids.add(p.id);
  }
  const needed=new Set();
  for(const page of [doc,...pages]){
    for(const hash of checkBoard({...doc,...page},ids))needed.add(hash);
    if("landscape" in page){
      const wide=page.landscape;
      expect(wide&&page.width<page.height&&wide.width>wide.height);
      expect(Object.keys(wide).length===fields.length&&fields.every(k=>Object.hasOwn(wide,k)));
      for(const hash of checkBoard({...doc,...wide},ids))needed.add(hash);
    }
  }
  bindingIndex(doc);
  return needed;
}
function checkBoard(doc,targets){
  expect(doc && !("typography" in doc));
  expect(doc?.schema===1&&["fit","cover","stretch","adaptive"].includes(doc.mode));
  expect([doc.width,doc.height,doc.dpi].every(Number.isInteger)&&inRange(doc.dpi,72,960)
    &&inRange(doc.width,100,8192)&&inRange(doc.height,100,8192)&&doc.width*doc.height<=20000000);
  expect(["zh-CN","zh-TW","en-US","ja-JP","ko-KR"].includes(doc.locale));
  expect(Array.isArray(doc.layers)&&doc.layers.length<=160);
  const validColor=v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v);
  expect(validColor(doc.background)&&validColor(doc.accent));
  const needed=new Set(),ids=new Set();
  let lenses=0,videos=0;
  for(const l of doc.layers){
    expect(l&&typeof l.kind==="string"&&typeof l.id==="string"&&!ids.has(l.id));
    expect(Object.hasOwn(names,l.kind)&&/^[a-zA-Z0-9_-]{1,48}$/.test(l.id));
    expect(validElement(l)&&validText(l));
    if("dateGroup" in l)expect(canLinkDate(l)&&validGroup(l.dateGroup));
    if(l.kind==="control"&&l.action==="url")expect(webAddress(l.url));
    else expect(!("url" in l));
    if(l.kind==="control"){
      expect(Object.hasOwn(spec.controls,l.control)&&Object.hasOwn(spec.actions,l.action));
      expect(Number.isInteger(l.initial??0)&&inRange(l.initial??0,0,l.control==="slider"?100:1));
      for(const [k,max] of [["text",80],["message",200],["headline",80],["confirm",32]])
        if(k in l)expect(typeof l[k]==="string"&&l[k].length<=max);
      if(["open","replace"].includes(l.action))expect(targets.has(l.target));
      else if("target" in l)expect(l.action==="dialog"&&targets.has(l.target));
    }else expect(!["action","control","target","headline","confirm","initial","message"].some(k=>k in l));
    if(l.kind==="weather")expect(Object.hasOwn(spec.sources,l.weatherSource)&&Number.isInteger(l.forecastIndex)
      &&inRange(l.forecastIndex,1,l.weatherSource==="hourly"?24:l.weatherSource==="current"?1:7));
    else expect(!("weatherSource" in l||"forecastIndex" in l));
    if(l.kind==="material")expect(Object.hasOwn(components,l.component));
    for(const key of ["text","field","font","format","name"])if(key in l)expect(typeof l[key]==="string");
    for(const key of ["fill","stroke","gradient","ink","onColor","accent"])if(key in l)expect(validColor(l[key]));
    if("asset" in l)expect(l.kind==="image"||l.kind==="video");
    if("optics" in l)expect(l.effect==="liquid"&&l.optics===2);
    for(const key of ["depth","magnify","dispersion","fresnel","refIndex","specular","sharpness","innerShade","edgeCurve"])if(key in l)expect(l.optics===2);
    ids.add(l.id);
    expect(inRange(l.x,-16384,16384)&&inRange(l.y,-16384,16384)&&inRange(l.w,1,16384)&&inRange(l.h,1,16384));
    for(const [key,value] of Object.entries(l)){
      if(key==="runs"||key==="bindings"||key==="url")continue;
      if(key==="stops"){
        expect(validColor(l.gradient)&&Array.isArray(value)&&value.length<=14);
        let last=0;
        for(const s of value){
          expect(s&&Object.keys(s).length===2&&validColor(s.color)&&Number.isInteger(s.at)&&last<s.at&&s.at<100);
          last=s.at;
        }
      }else if(key==="points"){
        expect(Array.isArray(value)&&value.length<=2000&&value.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>inRange(n,-2,2))));
      }else expect(typeof value==="boolean"||inRange(value,-16384,16384)||typeof value==="string"&&value.length<=(key==="text"?2000:200));
    }
    for(const [key,lo,hi] of [["sides",3,64],["radius",0,16384],["blur",0,64],["size",0,1200],
      ["refIndex",100,300],["specular",0,200],["sharpness",1,64],["innerShade",0,100],["edgeCurve",25,300],
      ["backdrop",0,64],["depth",0,100],["magnify",100,135],["fresnel",0,100],["dispersion",0,100],
      ["thickness",1,80],["bend",0,48],["tint",0,100],["vibrancy",0,240],["rim",0,100],["light",-180,180]]){
      if(key in l)expect(inRange(l[key],lo,hi));
    }
    if(["noise","luminosity","autoLuminosity","acrylicColor"].some(key=>key in l)){
      expect(l.effect==="acrylic"&&(!("acrylicColor" in l)||validColor(l.acrylicColor))
        &&(!("autoLuminosity" in l)||typeof l.autoLuminosity==="boolean")
        &&(!("noise" in l)||inRange(l.noise,0,20))&&(!("luminosity" in l)||inRange(l.luminosity,0,100)));
    }
    if(["effect","backdrop","tint","vibrancy","rim","bend","thickness","light"].some(key=>key in l)){
      expect(supportsSurface(l.kind)&&["none","blur","frost","liquid","acrylic"].includes(l.effect));
      if(l.effect!=="none")expect(++lenses<=12);
    }
    if(l.kind==="video")expect(++videos<=3);
    if(l.kind==="image"||l.kind==="video"){
      expect(typeof l.asset==="string"&&digest.test(l.asset));
      needed.add(l.asset);
    }
    for(const font of fontRefs(l))if(digest.test(font))needed.add(font);
  }
  return needed;
}

function entries(resources,needed){
  const keys=Object.keys(resources).sort();
  expect(keys.length===needed.size&&keys.length<=80);
  let total=0;
  for(const key of keys){
    const meta=resources[key];
    expect(needed.has(key)&&digest.test(key)&&types.has(meta?.mime));
    const limit=meta.mime.startsWith("image/")?8:meta.mime.startsWith("font/")?16:24;
    expect(Number.isInteger(meta.size)&&inRange(meta.size,1,limit*mib));
    total+=meta.size;
  }
  expect(total<=80*mib);
  return keys;
}

export async function pack(doc,kind,files,load){
  const needed=checkDocument(doc),resources={};
  for(const key of needed){
    const {mime,size}=files[key];
    resources[key]={mime,size};
  }
  const keys=entries(resources,needed);
  const bytes=new TextEncoder().encode(JSON.stringify({doc,kind,resources}));
  expect(bytes.length<=mib);
  const length=new DataView(new ArrayBuffer(4));length.setUint32(0,bytes.length,true);
  const chunks=[magic,length,bytes];
  for(const key of keys){
    const blob=await load(key);
    expect(blob.size===files[key].size);
    chunks.push(blob);
  }
  return new Blob(chunks,{type:"application/octet-stream"});
}

export async function unpack(blob){
  expect(inRange(blob.size,12,82*mib));
  const decoder=new TextDecoder("utf-8",{fatal:true});
  const bytes=await blob.slice(0,12).arrayBuffer();
  if(decoder.decode(bytes.slice(0,8))!==magic){
    expect(blob.size<=mib);
    const doc=JSON.parse(await blob.text());
    if(checkDocument(doc).size)throw Error("此设计引用了素材，请从编辑器导出 .mods 预览包");
    return {doc,assets:new Map()};
  }
  const len=new DataView(bytes).getUint32(8,true);
  expect(len<=mib&&len+12<=blob.size);
  let offset=len+12;
  const {doc,kind,resources}=JSON.parse(decoder.decode(await blob.slice(12,offset).arrayBuffer()));
  expect(["clock","calendar","pro"].includes(kind));
  const assets=new Map();
  for(const key of entries(resources,checkDocument(doc))){
    const {mime,size}=resources[key];
    const data=blob.slice(offset,offset+size,mime);
    offset+=size;
    expect(data.size===size);
    if(!crypto.subtle)throw Error("校验素材需要 HTTPS 或本机环境");
    const hash=await crypto.subtle.digest("SHA-256",await data.arrayBuffer());
    if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")!==key)
      throw Error("素材摘要不匹配");
    assets.set(key,data);
  }
  expect(offset===blob.size);
  for(const l of allLayers(doc)){
    if(l.asset)expect(assets.get(l.asset)?.type.startsWith(l.kind+"/"));
    for(const font of fontRefs(l))if(digest.test(font))expect(assets.get(font)?.type.startsWith("font/"));
  }
  return {doc,kind,assets};
}
