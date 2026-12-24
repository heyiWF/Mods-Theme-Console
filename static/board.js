import {Interactions,pageFor} from "./interactions.js";
import {withSettings,bindingIndex,canLinkDate,validGroup,dateActions,webAddress,wholeProps} from "./theme-settings.js";
import spec from "./interaction-spec.js";
import {authorBindings,testSettings} from "./binding-editor.js";
import {kitPalette} from "./interaction-kits.js";
import {tymePalette,tymeLabel,tymePicker} from "./tyme-picker.js";
import {tymeCatalog} from "./tyme-fields.js";
import {parseWeather} from "./weather.js";
import {allLayers,layoutFor,frameDue} from "./render.js";
import {textBounds,textSource,hasTimeSeparators,roles,motions,overflows,roleOf,selectionRange,styleSelection,rebase,fontRefs} from "./typography.js";
import {symbol,iconButton} from "./icons.js";
import {fieldGuide} from "./help.js";
import {devices} from "./devices.js";
import {savePayload} from "./changes.js";
import {pack} from "./pack.js";
import {t,translatePresets} from "./i18n.js";
import {confirmAction} from "./controls.js";
import {starter,gallery} from "./templates.js";
import {surfaces,advancedDefaults,finishes} from "./glass.js";
import {examples,paintElement,settings,fallback,materialShapes,isMaterialShape} from "./elements.js";
import {id, names, dims, fonts, draw, adapt, frame,outside,supportsSurface} from "./render.js";
import {values,groups, presets} from "./fields.js";

const $=s=>document.getElementById(s);
const cfg=JSON.parse($("config").textContent);
const canvas=$("canvas"), ctx=canvas.getContext("2d"), stage=$("stage"), sheet=$("sheet");
const overlay=$("overlay"), guides=overlay.getContext("2d"), panel=$("inspector");
const editable=cfg.canEdit;
function newDesign(preset){
  const design=starter(cfg.kind,preset);
  for(const layer of design.layers)if(layer.name)layer.name=t(layer.name);
  return design;
}
const flow=new Interactions(canvas,render);
let previewSettings=Object.create(null);
// Keep layer identity stable across frames so time transitions and
// scrolling text still work while testing an exposed setting.
let previewDoc;
const previewProject=()=>previewDoc??=withSettings(project(),previewSettings);
flow.previous=id=>{
  const prior=document.createElement("canvas");
  prior.width=screen.width;prior.height=screen.height;prior.dataset.live="";
  const board=pageFor(previewProject(),id);
  draw(prior.getContext("2d"),board,screen,previewTime(),media,false,undefined,flow.frame(id),!$("time").value);
  return {board,canvas:prior};
};
let doc,alternate,base,pages,activePage;
const layoutKeys=["width","height","dpi","mode","background","accent","layers"];
const layoutData=value=>Object.fromEntries(layoutKeys.map(k=>[k,value[k]]));
const horizontal=value=>value.width>value.height;
function project(){
  const current=!alternate?doc:horizontal(doc)?{...doc,...alternate,landscape:layoutData(doc)}:{...doc,landscape:alternate};
  const layout={...layoutData(current),...(alternate?{landscape:current.landscape}:{})};
  const home=activePage==="home"?current:{...current,...layoutData(base),landscape:base.landscape};
  if(!home.landscape)delete home.landscape;
  return pages.length?{...home,pages:pages.map(p=>p.id===activePage?{id:p.id,name:p.name,...layout}:p)}:home;
}
function visibleBoard(){
  if(preview)return layoutFor(pageFor(previewProject(),flow.page),screen);
  if(!alternate||horizontal(screen)===horizontal(doc))return doc;
  return {...doc,...alternate};
}
function restore(value,wide,page="home"){
  const {pages:list=[],...home}=value;
  pages=list;base=home;
  const current=pages.find(p=>p.id===page);
  activePage=current?.id||"home";
  doc=current?{...home,...layoutData(current)}:{...home};
  alternate=(current||home).landscape||null;
  delete doc.landscape;
  if(wide&&alternate)swapBoards();
}
restore(cfg.doc.schema?cfg.doc:newDesign(cfg.doc.preset));
function showPage(id,next=project(),change=false){
  if(preview||drag)return;
  restore(next,horizontal(doc),id);
  screen=doc;selection=[];side="page";$("device").selectedIndex=0;
  if(change)changed();else refreshUI();
  fit();
}
function pageName(id){
  return id==="home"?t("首页"):pages.find(p=>p.id===id)?.name||"";
}
function pageEditor(source,duplicate=false,rename=false,link){
  if(!canDraw()||(!rename&&pages.length>=15))return;
  const box=dialog(rename?t("重命名页面"):duplicate?t("复制页面"):t("新建页面"));
  const input=el("input",box);
  input.maxLength=48;input.value=rename?pageName(source):duplicate?pageName(source).slice(0,44)+" · 2":t("页面")+" "+(pages.length+2);
  input.id="page-name";
  const submit=btn(box,t("确定"),()=>{
    const name=input.value.trim();
    if(!name||name.length>48||["home",...pages.map(p=>p.id)].some(k=>k!== (rename?source:null)&&pageName(k)===name))
      return toast(t("请输入不重复的页面名称"));
    $("modal").close();
    const next=project();
    if(rename){
      pages.find(p=>p.id===source).name=name;changed();return;
    }
    const from=pageFor(next,source);
    const page={id:id(),name,...structuredClone(layoutData(from))};
    if(from.landscape)page.landscape=structuredClone(from.landscape);
    if(!duplicate){page.layers=[];if(page.landscape)page.landscape.layers=[]}
    for(const l of allLayers(page))if(l.target===source&&source!=="home")l.target=page.id;
    if(link){link.target=page.id;if(link.action!=="dialog")link.action="open"}
    (next.pages??=[]).push(page);showPage(page.id,next,true);
  },"primary");
  input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)submit.click()};
  input.select();
}
async function removePage(id){
  if(!canDraw()||id==="home")return;
  if(!await confirmAction(t("删除页面并解除指向它的链接？可撤销。")))return;
  const next=project();
  next.pages=next.pages.filter(p=>p.id!==id);
  for(const l of [...allLayers(next),...clipboard]){
    if(l.target===id){delete l.target;if(l.action!=="dialog")l.action="none"}
  }
  showPage(activePage===id?"home":activePage,next,true);
}
function pageList(){
  const box=$("page-list");box.replaceChildren();
  const heading=el("div",box,null,"row");
  el("strong",heading,t("页面")+" · "+(pages.length+1));
  if(canDraw()&&pages.length<15){
    btn(heading,"＋",()=>pageEditor(activePage),"",t("新建页面")).id="new-page";
    btn(heading,"⧉",()=>pageEditor(activePage,true),"",t("复制页面"));
  }
  const full=project();
  for(const key of ["home",...pages.map(p=>p.id)]){
    const row=el("div",box,null,"page-item"+(activePage===key?" active":""));
    const links=[...new Set(allLayers(key==="home"?{...full,pages:[]}:pages.find(p=>p.id===key)).map(l=>l.target).filter(Boolean))];
    const select=btn(row,(key==="home"?"⌂  ":"◇  ")+pageName(key),()=>showPage(key));
    select.dataset.pageId=key;
    if(links.length)el("small",select,"  → "+links.map(pageName).join(" · "));
    if(canDraw()&&key!=="home"&&key===activePage){
      btn(row,"✎",()=>pageEditor(key,false,true),"",t("重命名页面"));
      btn(row,"×",()=>removePage(key),"",t("删除页面"));
    }
  }
}
function swapBoards(){
  const old=layoutData(doc);
  doc={...doc,...alternate};
  alternate=old;
}
function flipArtboard(source){
  const width=source.height,height=source.width;
  const [w,h]=dims(source),sx=h/w,sy=w/h;
  const result=structuredClone(layoutData(source));
  result.width=width;result.height=height;
  for(const l of result.layers){
    const cx=(l.x+l.w/2)*sx,cy=(l.y+l.h/2)*sy;
    // Keep relative centres but scale foreground content with the compressed axis.
    // Otherwise a tall watch face overlaps the time on the first landscape frame.
    if(l.x<=0&&l.y<=0&&l.w+l.x>=w&&l.h+l.y>=h){
      l.x=rounded(l.x*sx);l.y=rounded(l.y*sy);
      l.w=rounded(l.w*sx);l.h=rounded(l.h*sy);
      continue;
    }
    const scale=Math.min(sx,sy);
    l.w=Math.max(1,rounded(l.w*scale));l.h=Math.max(1,rounded(l.h*scale));
    l.x=rounded(clamp(cx-l.w/2,-16384,16384));l.y=rounded(clamp(cy-l.h/2,-16384,16384));
    if(l.size)l.size=Math.max(1,rounded(l.size*scale));
    for(const run of l.runs||[])if(run.size)run.size=Math.max(1,rounded(run.size*scale));
  }
  return result;
}
function editOrientation(wide){
  if(preview||drag||!alternate)return;
  if(wide!==horizontal(doc))swapBoards();
  $("device").selectedIndex=0;simulate(null);
}
function boardTabs(){
  pageList();
  const pair=!!alternate;
  $("rotate").hidden=pair&&!preview;
  $("artboards").hidden=preview||(!editable&&!pair);
  $("split").hidden=pair;
  for(const key of ["portrait","landscape"]){
    $(key).hidden=!pair;
    $(key).setAttribute("aria-pressed",String((key==="landscape")===horizontal(doc)&&screen===doc));
  }
}
on("split",()=>{
  if(!canDraw())return toast(t("请先返回原始画板"));
  if(doc.width===doc.height)return toast(t("请先将画板调整为非正方形"));
  alternate=flipArtboard(doc);swapBoards();screen=doc;selection=[];
  side="page";changed();fit();
});
on("portrait",()=>editOrientation(false));
on("landscape",()=>editOrientation(true));
async function removeAlternate(){
  if(!canDraw()||!alternate||!await confirmAction(t("保留当前画板并删除另一方向的排版？可撤销。")))return;
  alternate=null;changed();fit();
}
// A landscape-only video may still be paused at HAVE_METADATA after reopening
// in portrait. Decode its first frame without playing it behind the editor.
async function prepareArtwork(layers){
  const used=new Set();
  for(const l of layers)if(!l.hidden){
    if(l.asset)used.add(l.asset);
    for(const ref of fontRefs(l))if(media.has(ref))used.add(ref);
  }
  const failed=t("部分素材无法解码，请替换后提交");
  let timeout;
  try{
    const ready=Array.from(used,async key=>{
      const obj=media.get(key);
      if(obj instanceof FontFace)return obj.load();
      if(obj instanceof HTMLImageElement)return obj.decode();
      if(!(obj instanceof HTMLVideoElement)||obj.error)throw Error(failed);
      if(obj.readyState>=2)return;
      obj.preload="auto";
      await new Promise((resolve,reject)=>{
        function finish(){
          clearTimeout(timer);
          obj.removeEventListener("loadeddata",finish);
          obj.removeEventListener("error",finish);
          if(obj.readyState>=2)resolve();
          else reject(Error(failed));
        }
        const timer=setTimeout(finish,20000);
        obj.addEventListener("loadeddata",finish);
        obj.addEventListener("error",finish);
      });
    });
    await Promise.race([Promise.all(ready),new Promise((_,reject)=>{
      timeout=setTimeout(()=>reject(Error(failed)),20000);
    })]);
  }catch{throw Error(failed)}
  finally{clearTimeout(timeout)}
}
async function thumbnails(){
  const result={},now=previewTime();
  await document.fonts.ready;
  for(const name of ["portrait","landscape"]){
    const wide=name==="landscape";
    const home=project(),board=wide&&home.landscape?home.landscape:home;
    const scale=Math.min(1,576/Math.max(board.width,board.height));
    const c=document.createElement("canvas");
    c.width=Math.max(1,Math.round((wide?Math.max:Math.min)(board.width,board.height)*scale));
    c.height=Math.max(1,Math.round((wide?Math.min:Math.max)(board.width,board.height)*scale));
    if(home.landscape&&c.width===c.height){if(wide)c.height--;else c.width--}
    draw(c.getContext("2d"),project(),{width:c.width,height:c.height,dpi:board.dpi*scale},now,media);
    for(const quality of [.9,.8,.65,.48]){
      result[name]=await new Promise(resolve=>c.toBlob(resolve,"image/jpeg",quality));
      if(result[name]&&result[name].size<=150000)break;
    }
    if(!result[name]||result[name].size>150000)throw Error(t("预览图无效"));
  }
  return result;
}
let screen=doc, zoom=1, offset=[0,0], preview=false, selection=[], tool=editable?"select":"pan", space=false;
let drag=null, snapLines=[], clipboard=[], side="props", history=[], future=[], toastTimer, saveTimer, saving, conflict=false;
const media=new Map(), failures=new Set();
const newDoc=!cfg.doc.schema, serialize=()=>JSON.stringify([$("title").value,project()]);
let current=serialize(), saved=newDoc&&editable?"":current;
const selected=()=>doc.layers.filter(l=>selection.includes(l.id));
const unlocked=()=>selected().filter(l=>!l.locked);
const canDraw=()=>editable&&!preview&&screen===doc;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const rounded=x=>Math.round(x*100)/100;
function el(tag,parent,text,cls) {
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  parent.append(node);
  return node;
}
function btn(parent,label,fn,cls,title=label) {
  const b=el("button",parent,label,cls);b.title=title;b.onclick=fn;return b;
}
function on(name,action) {if($(name))$(name).onclick=action}
function toast(text) {
  clearTimeout(toastTimer);$("toast").hidden=false;$("toast").textContent=text;
  toastTimer=setTimeout(()=>$("toast").hidden=true,3700);
}
function dialog(title,description) {
  $("heading").textContent=title;
  const body=$("content");body.replaceChildren();
  if(description)el("p",body,description);
  $("modal").showModal();return body;
}
function status(text,bad=false) {
  $("state").textContent=text;$("state").title=text;$("state").classList.toggle("bad",bad);
}
async function request(action,data) {
  const form=new FormData();
  form.set("csrf",document.querySelector("meta[name=csrf]").content);
  for(const [k,v] of Object.entries(data))form.set(k,v);
  const resp=await fetch(cfg.base+"/"+action,{method:"POST",body:form});
  if(resp.redirected)throw Error(t("登录已失效，请重新登录"));
  if(resp.status===409)conflict=true;
  const result=await resp.json().catch(()=>null);
  if(!resp.ok||!result)throw Error(result?.error||({403:t("只读或无权限"),404:t("访问已撤销"),409:t("存在新版本，点击此处处理"),413:t("文件过大")})[resp.status]||t("请求失败"));
  return result;
}
document.addEventListener("mods-language",e=>{
  if(current!==saved)e.detail.pending=save();
});
async function save() {
  if(!editable||conflict)return false;
  if(saving)return saving;
  clearTimeout(saveTimer);
  saving=(async()=>{
    try {
      while(current!==saved) {
        const snapshot=current,[title,body]=JSON.parse(snapshot);
        status(t("正在保存…"));
        const res=await request("save",{title,rev:cfg.rev,...savePayload(saved,body)});
        saved=snapshot;cfg.rev=res.rev;
      }
      status(t("已保存 · r")+cfg.rev);return true;
    } catch(e){status(e.message,true);toast(e.message);return false}
  })();
  try{return await saving}finally{saving=null}
}
function updateSave() {
  current=serialize();clearTimeout(saveTimer);
  if(!conflict) {
    status(current===saved?t("已保存 · r")+cfg.rev:t("有未保存修改"));
    if(current!==saved)saveTimer=setTimeout(save,900);
  }
}
function changed(refresh=true,affected=selection) {
  if(!editable)return;
  previewDoc=null;
  if(serialize()!==current){
    history.push({value:current,page:activePage,ids:affected.slice(),wide:horizontal(doc)});if(history.length>60)history.shift();future=[];updateSave();
  }
  if(refresh)refreshUI();else {layers();render()}
}
function travel(from,to) {
  if(!canDraw()||!from.length)return;
  const {value,ids,wide,page}=from.pop();
  to.push({value:current,ids,wide:horizontal(doc),page:activePage});
  const [title,body]=JSON.parse(value);$("title").value=title;
  restore(body,wide,page);screen=doc;$("device").selectedIndex=0;
  selection=ids.filter(id=>doc.layers.some(l=>l.id===id));
  if(selection.length)side="props";
  updateSave();layout();boardTabs();layers();inspect();
}
function download(blob,ext) {
  const a=el("a",document.body);a.download=$("title").value+"."+ext;
  a.href=URL.createObjectURL(blob);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function exportDesign(){
  const refs=new Set(allLayers(project()).flatMap(l=>[l.asset,...fontRefs(l)]));
  const resources=Object.fromEntries(Object.entries(cfg.files).filter(([key])=>refs.has(key)));
  download(new Blob([JSON.stringify({...project(),resources},null,2)],{type:"application/json"}),"json");
}
on("state",()=>{
  if(!conflict){save();return}
  const box=dialog(t("有人保存了更新"),t("为避免覆盖其他人的编辑，已暂停保存。可先导出本地设计，再重新载入最新版本。"));
  btn(box,t("导出 JSON"),exportDesign);btn(box,t("载入最新版本"),()=>{saved=current;location.reload()},"primary");
});
on("export",()=>{
  const box=dialog(t("导出设计"),t("PNG 按当前设备的物理像素导出，JSON 包含原始图层与素材索引。"));
  el("p",box,t("离线包包含完整设计和所有引用素材（含隐藏层）。在 Android 主题商店的「预览」中打开。"));
  const actions=el("div",box,null,"export-actions");
  const bundle=btn(actions,t("离线预览包 .mods"),async()=>{
    bundle.disabled=true;bundle.textContent=t("正在打包…");
    try{
      const data=await pack(structuredClone(project()),cfg.kind,cfg.files,async hash=>{
        const result=await fetch(cfg.base+"/media/"+hash);
        if(!result.ok||result.redirected)throw Error(t("无法读取素材"));
        return result.blob();
      });
      download(data,"mods");
    }catch(error){el("p",box,error.message)}
    finally{bundle.disabled=false;bundle.textContent=t("离线预览包 .mods")}
  },"secondary");
  bundle.id="bundle";
  btn(actions,t("导出 JSON"),exportDesign,"secondary");
  btn(actions,t("下载 PNG"),()=>{
    const flat=document.createElement("canvas");flat.width=screen.width;flat.height=screen.height;
    draw(flat.getContext("2d"),visibleBoard(),screen,previewTime(),media);
    flat.toBlob(blob=>blob&&download(blob,"png"));
  },"primary");
  for(const [hash,file] of Object.entries(cfg.files)){
    const link=el("a",el("p",box),file.label);link.download=file.label;link.href=cfg.base+"/media/"+hash;
  }
});
on("save",save);on("undo",()=>travel(history,future));on("redo",()=>travel(future,history));
$("title").oninput=()=>changed(false);
window.addEventListener("beforeunload",e=>{if(current!==saved){e.preventDefault();e.returnValue=true}});
if(!cfg.review)setInterval(async()=>{
  if(saving||conflict||document.hidden)return;
  const rev=cfg.rev;
  try{
    const resp=await fetch(cfg.base+"/revision");
    if(!resp.ok||resp.redirected){status(t("访问已失效"),true);return}
    const data=await resp.json();
    if(saving||rev!==cfg.rev)return;
    if(data.rev!==rev||data.editable!==editable||data.state!==cfg.status){
      if(current===saved&&!drag&&!layerDrag&&!$("modal").open&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)){location.reload();return}
      conflict=true;status(t("版本或权限已变化，点击处理"),true);
    }
  }catch{status(t("离线 · 点击重试"),true)}
},12000);
on("share",()=>{
  const box=dialog(t("共享给开发者"),t("可查看的成员可以预览和导出。可编辑的成员还可以修改、上传和复制。只有你能提交审核。"));
  const row=el("div",box,null,"row"),name=el("input",row),mode=el("select",row);
  name.placeholder=t("开发者账号");name.maxLength=32;
  mode.add(new Option(t("可编辑"),"edit"));mode.add(new Option(t("可查看"),"view"));
  async function grant(username,mode){
    try{
      const r=await request("share",{username,mode});
      if(mode==="delete")delete cfg.shares[r.name];else cfg.shares[r.name]=mode==="edit";
      name.value="";message.textContent=t("已更新");list();
    }catch(e){message.textContent=e.message}
  }
  btn(row,t("确认"),()=>grant(name.value,mode.value),"primary");
  const message=el("p",box),members=el("div",box);
  function list(){
    members.replaceChildren();
    for(const [n,edit] of Object.entries(cfg.shares)){
      const row=el("div",members,null,"row");el("b",row,n);
      btn(row,edit?t("可编辑"):t("可查看"),()=>grant(n,edit?"view":"edit"),"",t("切换权限"));
      btn(row,t("移除"),()=>grant(n,"delete"),"danger");
    }
  }
  list();
});
on("submit",()=>{
  const box=dialog(t("提交给运营人员"),t("提交后将锁定该版本，直至上架或驳回。完整画板和引用的素材将随审核版本发布。现有原生模板只读取兼容样式，请确认所有素材均可公开分发。"));
  const message=el("p",box);
  const summary=el("textarea",box);summary.value=doc.description||"";
  summary.maxLength=500;summary.placeholder=t("主题简介 · 介绍你的设计和推荐用法（最多 500 字）");
  summary.setAttribute("aria-label",t("主题简介"));
  const send=btn(box,t("确认提交"),async()=>{
    send.disabled=true;
    try {
      if(summary.value!==(doc.description||"")){doc.description=summary.value;changed(false)}
      if(!await save())throw Error($("state").textContent);
      const content=allLayers(project());
      message.textContent=t("正在准备预览图…");
      await prepareArtwork(content);
      if(!$("modal").open||!send.isConnected)return;
      if(failures.size&&content.some(l=>failures.has(l.asset)||fontRefs(l).some(f=>failures.has(f))))throw Error(t("部分素材无法解码，请替换后提交"));
      const {missing}=await request("font-check",{rev:cfg.rev});
      if(!$("modal").open||!send.isConnected)return;
      if(missing.length){
        const names=missing.map(f=>"• "+f.name+" ("+f.digest.slice(0,8)+")").join("\n");
        if(!await confirmAction(t("以下推荐字体尚未在本产品的云端字体商店上架：\n")+names+
           t("\n\n继续投稿会将字体文件随主题分发。请确认已获再分发许可。取消可返回编辑并更换字体。"))){
          message.textContent=t("已取消投稿，草稿已保存。");send.disabled=false;return;
        }
      }
      const rev=cfg.rev,pictures=await thumbnails();
      if(!$("modal").open||!send.isConnected)return;
      await request("submit",{rev,...pictures,confirmedFonts:missing.map(f=>f.digest).join(",")});location.assign("/studio?tab=pending");
    }catch(e){message.textContent=e.message;send.disabled=false}
  },"primary");
});
on("help",()=>{
  const box=dialog(t("快捷键与字段格式"));
  const field=selected().length===1&&selected()[0].kind==="field"?selected()[0]:null;
  fieldGuide(box,previewTime(),doc.locale,field?.format,field&&canDraw()&&!field.locked?value=>{
    rebase(field,value);field.format=value;$("modal").close();changed();
  }:null);
  const keys=el("details",box);el("summary",keys,t("工具与快捷键"));
  for(const line of [
    t("B 格式刷，Shift 连续套用，Esc 退出。Ctrl + X 剪切，Ctrl + Alt + C / V 复制或粘贴样式。右键可调整图层顺序。"),
    t("形状材质采样下方内容。选中填充形状后可设置模糊玻璃、亚克力或液态玻璃。"),
    t("预览为非交互展示。可在表盘、日历、时间进度和文字中分别选择推荐字体。"),
    t("V 选择　P 画笔　H 平移　空格拖动画布　滚轮缩放　0 适应"),
    t("按住 Shift 多选，拖动空白框选。Alt 暂停吸附。方向键微调，Shift 加速，Delete 删除。"),
    t("Ctrl / ⌘ + S 保存、C / V 复制粘贴、D 创建副本、Z 撤销、Shift Z 重做、A 全选。[ / ] 调整层级。"),
    t("日期 yyyy yy YYY YYYY M MM MMM MMMM d dd DD E EEEE。使用单引号包裹原文，两个单引号表示一个单引号。"),
    t("时间 HH H hh h mm m ss s SSS a。可组合任意字段，如 yyyy年M月d日 EEEE · {农历}  {宜}。非节日时节日字段为空。"),
    t("画板按 dp 排版，像素 = dp × DPI / 160。切换设备只模拟显示；回到原始画板可继续编辑。")
  ])el("p",keys,line);
});


const paths={
  text:"M4 7V4H20V7M12 4V20M8 20H16",field:"M9 4L5 20M19 4L15 20M4 9H21M3 15H20",
  analog:"M12 3A9 9 0 1 0 12.01 3M12 7V12L16 14",month:"M3 6H21V21H3ZM3 10H21M7 3V7M17 3V7M8 14H9M14 14H15M8 17H9",
  week:"M2 6H22V18H2ZM7 6V18M12 6V18M17 6V18",progress:"M2 9H22V15H2ZM4 12H14",
  rect:"M4 4H20V20H4Z",ellipse:"M12 4A10 8 0 1 0 12.01 4",triangle:"M12 3L22 20H2Z",
  diamond:"M12 2L22 12L12 22L2 12Z",polygon:"M12 2L22 9L18 21H6L2 9Z",
  star:"M12 2L15 9L22 9L17 14L18 21L12 17L6 21L7 14L2 9L9 9Z",line:"M3 21L21 3",
  arrow:"M3 9H13V5L22 12L13 19V15H3Z",ring:"M12 2A10 10 0 1 0 12.01 2M12 6A6 6 0 1 0 12.01 6",
  arc:"M4 18A10 10 0 1 1 20 18",heart:"M12 21C-9 6 7 -1 12 7C17 -1 33 6 12 21Z",
  cross:"M9 3H15V9H21V15H15V21H9V15H3V9H9Z",tag:"M3 5H16L22 12L16 19H3Z",
  bubble:"M3 4H21V17H10L5 21V17H3Z",wave:"M2 12Q7 2 12 12T22 12"
};
let insertion=null;
function clearInsertion(){
  if(!insertion)return;
  insertion=null;snapLines=[];scheduleRender();
}
function draggable(node,data) {
  // Capture mouse/pen movement so the real composited layer (including glass
  // and time fields) follows the pointer at display rate. Keep touch scrolling.
  if(!data.asset&&editable){
    node.onpointerdown=e=>{
      if(e.button!==0||e.pointerType==="touch"||!canDraw()||drag)return;
      node.setPointerCapture(e.pointerId);
      insertion={id:e.pointerId,x:e.clientX,y:e.clientY};
    };
    node.onpointermove=e=>{
      const d=insertion;
      if(!d||d.id!==e.pointerId)return;
      if(!d.layer&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;
      if(!d.layer)d.layer=makeLayer(data);
      if(d.layer)placeInsertion(e);
    };
    node.onpointerup=e=>{
      const d=insertion;
      if(!d||d.id!==e.pointerId)return;
      if(d.layer){
        placeInsertion(e);
        if(d.visible)insertLayer(d.layer);
        node.addEventListener("click",suppress,true);
        setTimeout(()=>node.removeEventListener("click",suppress,true),0);
      }
      clearInsertion();
    };
    const suppress=e=>{e.preventDefault();e.stopImmediatePropagation()};
    node.onlostpointercapture=node.onpointercancel=clearInsertion;
    return;
  }
  node.draggable=editable;
  node.ondragstart=e=>e.dataTransfer.setData("application/x-mods",JSON.stringify(data));
}

function kits(parent,q){
  for(const [kind,title] of Object.entries({status:t("系统状态"),analog:t("表盘"),month:t("月历"),week:t("周历"),progress:t("时间进度"),motif:t("Material 形状")})){
    const list=Object.entries(examples).filter(([id,l])=>l.kind===kind&&("material "+title+l.name+t(l.name)+id).toLowerCase().includes(q));
    if(!list.length||!["all",kind==="motif"?"shapes":"elements"].includes(category))continue;
    const group=el("details",parent,null,"showcase");
    group.open=!!q||category!=="all"||kind==="analog";
    el("summary",group,t(title)+" · "+list.length);
    const grid=el("div",group,null,kind==="motif"?"blocks examples shapes":"blocks examples");
    for(const [key,l] of list){
      const data={kind,example:key},b=btn(grid,"",()=>add(data),"",t(l.name));
      b.dataset.key=key;
      if(kind==="motif")b.title=t(l.name)+" · "+key;
      const canvas=el("canvas",b);canvas.width=172;canvas.height=142;
      const c=canvas.getContext("2d"),factor=Math.min(160/l.w,132/l.h);
      c.translate((172-l.w*factor)/2,(142-l.h*factor)/2);c.scale(factor,factor);
      c.lineCap="round";c.fillStyle=l.fill;
      paintElement(c,{...l,sx:1,sy:1},new Date(2026,7,7,10,8,37),"zh-CN","sans-serif");
      el("span",b,t(l.name));draggable(b,data);
    }
  }
}
// Both samples are rendered synchronously at the same time and device size.
// Crop around the rotated lens after compositing, so backdrop coordinates match.
function compareGlass(layer){
  const adapted=adapt(layer,doc,screen),rad=(layer.rotation||0)*Math.PI/180,k=screen.dpi/160;
  const co=Math.abs(Math.cos(rad)),si=Math.abs(Math.sin(rad));
  const cx=(adapted.x+adapted.w/2)*k,cy=(adapted.y+adapted.h/2)*k;
  const halfWidth=(co*adapted.w+si*adapted.h)*k*.59,halfHeight=(co*adapted.h+si*adapted.w)*k*.63;
  const x=Math.max(0,Math.floor(cx-halfWidth)),y=Math.max(0,Math.floor(cy-halfHeight));
  const w=Math.min(screen.width,Math.ceil(cx+halfWidth))-x,h=Math.min(screen.height,Math.ceil(cy+halfHeight))-y;
  if(w<1||h<1||layer.hidden)return toast(t("请先让材质出现在画板内"));
  const body=dialog(t("材质对照"));
  const row=el("div",body,null,"split-labels");
  const mode=el("select",row);mode.setAttribute("aria-label",t("对照内容"));
  mode.add(new Option(t("隐藏此层"),"off"));
  if(layer.optics===2)mode.add(new Option(t("经典折射"),"classic"));
  el("strong",row,layer.optics===2?t("增强折射"):t(surfaces[layer.effect].name));
  const stage=el("div",body,null,"comparison");
  const scale=Math.min(1,1700/w,1000/h);
  const scratch=document.createElement("canvas");
  scratch.width=screen.width;scratch.height=screen.height;
  const now=previewTime();
  const snapshot=patch=>{
    const theme={...doc,layers:doc.layers.map(item=>item===layer?{...item,...patch}:item)};
    draw(scratch.getContext("2d"),theme,screen,now,media);
    const c=el("canvas",stage);
    c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
    c.getContext("2d").drawImage(scratch,x,y,w,h,0,0,c.width,c.height);
    return c;
  };
  snapshot({hidden:true});
  const classic=layer.optics===2?snapshot({optics:1}):null;
  const current=snapshot({});
  scratch.width=scratch.height=1;
  stage.style.aspectRatio=current.width+"/"+current.height;
  stage.style.width="min(100%, "+(current.width/current.height*53)+"vh)";
  const divider=el("div",stage,null,"divider");
  const slider=el("input",body,null,"wipe");
  slider.type="range";slider.value=50;slider.setAttribute("aria-label",t("材质对照分隔线"));
  slider.oninput=()=>{
    current.style.clipPath="inset(0 0 0 "+slider.value+"%)";
    divider.style.left=slider.value+"%";
  };
  mode.onchange=()=>{if(classic)classic.hidden=mode.value!=="classic"};
  const move=e=>{
    const b=stage.getBoundingClientRect();slider.value=100*(e.clientX-b.left)/b.width;slider.oninput();
  };
  stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);move(e)};
  stage.onpointermove=e=>{if(stage.hasPointerCapture(e.pointerId))move(e)};
  mode.onchange();slider.oninput();
  el("small",body,w+" × "+h+t(" px · 拖动分隔线查看同一帧的材质变化。"));
  $("modal").addEventListener("close",()=>{for(const c of stage.querySelectorAll("canvas"))c.width=c.height=1},{once:true});
}

function previewTime(){
  const time=new Date($("time").value);
  return !Number.isNaN(+time)&&$("time").validity.valid?time:new Date();
}
function clearOptics(item){
  for(const key of Object.keys(advancedDefaults))delete item[key];
}
function setEffect(item,effect){
  if((item.effect||"none")===effect)return;
  clearOptics(item);
  for(const key of ["effect","bend","thickness","light","tint","backdrop","vibrancy","rim","noise","luminosity","autoLuminosity","acrylicColor"])delete item[key];
  if(effect==="none")return;
  item.effect=effect;
  const {name,...params}=surfaces[effect];
  Object.assign(item,params);
}
on("templates",()=>{
  if(!canDraw())return toast(t("请先返回原始画板"));
  const box=dialog(t("选择画板模板"),t("替换当前图层与配色，保留项目名称、简介、原生模板和素材库。可用撤销恢复当前设计。"));
  const grid=el("div",box,null,"preset-grid");
  gallery(grid,cfg.kind,key=>{
    if(!canDraw()||conflict)return toast(t("请先处理版本冲突"));
    const next=newDesign(key);
    if(alternate&&horizontal(doc)!==horizontal(next))Object.assign(next,flipArtboard(next));
    doc={...next,renderer:doc.renderer,locale:doc.locale,description:doc.description||""};
    screen=doc;selection=[];side="props";$("modal").close();
    setTool("select");changed();fit();
  });
  translatePresets(grid);
});

let category="all";
for(const b of document.querySelectorAll("[data-section]"))b.onclick=()=>{
  category=b.dataset.section;
  for(const tab of document.querySelectorAll("[data-section]"))tab.setAttribute("aria-pressed",tab===b);
  palette();
};
const studioTools={el,btn,dialog,project,changed,canDraw,toast,clock:previewTime,board:()=>doc,insert:layers=>{
  doc.layers.push(...layers);selection=layers.map(l=>l.id);side="props";changed();
}};
function palette(){
  const parent=$("palette"),q=$("search").value.trim().toLowerCase();parent.replaceChildren();
  $("left").scrollTop=0;
  if(category==="all"||category==="interactive"){
    if(editable)kitPalette(parent,q,studioTools);
    if(("日程列表 agenda list "+t("日程列表")).toLowerCase().includes(q)){
      const data={kind:"agenda"};
      const b=btn(parent,"＋ "+t("日程列表"),()=>add(data),"secondary agenda-add");
      b.dataset.key="agenda";draggable(b,data);
    }
    const controls=Object.entries(spec.controls).filter(([key,[tag,name]])=>("material "+tag+key+name+t(name)).toLowerCase().includes(q));
    if(controls.length){
      el("h3",parent,"Material · "+t("交互控件"));
      const grid=el("div",parent,null,"blocks interactive-blocks");
      for(const [key,[tag,name]] of controls){
        const data={kind:"control",control:key},b=btn(grid,"",()=>add(data),"",t(name));
        b.dataset.key="control-"+key;
        const sample=el("div",b,null,"sample");sample.inert=true;
        const item=el(tag,sample);
        if(tag.endsWith("button"))item.textContent=t("确定");
        if(key==="chip")item.label=t("今天");
        if(key==="slider"){item.style.width="80px";item.value=55}
        if(key==="checkbox")item.checked=true;
        if(key==="switch")item.selected=true;
        el("span",b,t(name));draggable(b,data);
      }
    }
  }
  if(["all","fields"].includes(category))tymePalette(parent,q,studioTools,add,draggable);
  if(["all","fields"].includes(category)&&("天气图标 weather qweather "+t("天气图标")).toLowerCase().includes(q)){
    const data={kind:"weather"};
    const b=btn(parent,"☀  "+t("天气图标")+" · QWeather",()=>add(data),"secondary");
    b.dataset.key="weather";draggable(b,data);
  }
  if(category!=="shapes")kits(parent,q);
  for(const [title,items] of Object.entries({"常用组件":Object.keys(paths).slice(0,6),"形状":Object.keys(paths).slice(6),...groups})){
    const section=groups[title]?"fields":title==="形状"?"shapes":"elements";
    if(category!=="all"&&category!==section)continue;
    const arr=items.filter(key=>((names[key]||"")+key+title+t(parseWeather(key)?.name||names[key]||key)+t(title)).toLowerCase().includes(q));
    if(!arr.length)continue;
    el("h3",parent,t(title));
    const box=el("div",parent,null,"blocks"+(groups[title]?" fields":""));
    for(const key of arr){
      const data=paths[key]?{kind:key}:{kind:"field",field:key};
      const b=btn(box,"",()=>add(data));b.dataset.key=key;
      if(paths[key]){
        const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");
        const path=document.createElementNS(svg.namespaceURI,"path");path.setAttribute("d",paths[key]);svg.append(path);b.append(svg);
      }
      el("span",b,t(parseWeather(key)?.name||names[key]||key));draggable(b,data);
    }
  }
  if(category==="shapes")kits(parent,q);
  if(!parent.children.length)el("p",parent,/模糊|玻璃|材质|liquid|frost|blur/.test(q)?
    t("选中一个填充形状，在右侧「形状材质」中设置。"):t("当前分类没有匹配项，试试切换到全部。"));
}
$("search").oninput=palette;
function tab(active){
  for(const b of document.querySelectorAll("[data-tab]")){
    const show=b.dataset.tab===active;b.classList.toggle("active",show);$(b.dataset.tab).hidden=!show;
  }
}
for(const b of document.querySelectorAll("[data-tab]"))b.onclick=()=>tab(b.dataset.tab);
function placeInsertion(e){
  const d=insertion,l=d.layer,r=stage.getBoundingClientRect();
  d.visible=e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom;
  snapLines=[];
  const [x,y]=coords(e),[w,h]=dims(doc);
  const snapTo=$("snap").checked&&!e.altKey;
  l.x=rounded(snapTo?snap("x","w",x-l.w/2-l.x,w,l)+l.x:x-l.w/2);
  l.y=rounded(snapTo?snap("y","h",y-l.h/2-l.y,h,l)+l.y:y-l.h/2);
  scheduleRender();
}
function insertLayer(l){
  doc.layers.push(l);selection=[l.id];side="props";changed();
}
function add(data,point){
  const layer=makeLayer(data,point);
  if(layer)insertLayer(layer);
}
function measureTextLayer(layer,width){
  let fields;
  try{fields=values(previewTime(),doc.locale)}catch{fields={}}
  return textBounds(ctx,layer,fields,width);
}
function makeLayer(data,point) {
  if(!canDraw())return toast(t("请在可编辑的原始画板上添加组件"));
  if(doc.layers.length>=160)return toast(t("图层数已达上限"));
  const {kind:k,field,asset}=data;
  if(!Object.hasOwn(names,k)||asset&&!Object.hasOwn(cfg.files,asset))return;
  if(k==="material"||data.example&&(!Object.hasOwn(examples,data.example)||examples[data.example].kind!==k))return;
  if(data.effect||k==="motif"&&!data.example)return;
  if(k==="video"&&doc.layers.filter(l=>l.kind==="video").length>=3)return toast(t("视频上限 3 层"));
  const [w,h]=dims(doc),[x,y]=point||[w/2,h/2];
  const size=Math.min(w,h)*.28;
  const l={id:id(),kind:k,name:t(field||names[k]),w:size,h:size,fill:doc.accent};

  if(["text","field","week","month"].includes(k)){
    Object.assign(l,{w:w*.78,h:k==="month"?size*2:k==="week"?size*.8:size*.62,size:k==="month"||k==="week"?14:24,
      fill:parseInt(doc.background.slice(1,3),16)*.299+parseInt(doc.background.slice(3,5),16)*.587+parseInt(doc.background.slice(5),16)*.114<135?"#ffffff":"#25263a",font:"sans-serif"});
    if(k==="text")l.text=t("双击编辑文字");
    if(k==="field"){l.field=field||"自定义";l.format=presets[l.field]||"{"+l.field+"}"}
  }
  if(k==="control"){
    if(!Object.hasOwn(spec.controls,data.control))return;
    const [,name,w,h]=spec.controls[data.control];
    Object.assign(l,{w,h,name:t(name),control:data.control,text:t(name),action:"none",initial:data.control==="slider"?50:0});
  }
  if(k==="agenda")Object.assign(l,{w:Math.min(320,w*.88),h:148,agendaRows:3,agendaEmpty:t("暂无日程"),size:15,accent:doc.accent,
    fill:parseInt(doc.background.slice(1,3),16)>145?"#282638":"#ffffff"});
  if(k==="weather")Object.assign(l,{w:64,h:64,weatherSource:"current",forecastIndex:1});
  if(k==="field"){
    if(groups["系统状态"].includes(field))l.overflow="shrink";
    if(tymeCatalog.has(field)){
      l.name=tymeLabel(tymeCatalog.get(field));
      l.role="date";l.size=18;
      Object.assign(l,{w:Math.min(320,w*.8),h:38,overflow:"marquee"});
      const measured=measureTextLayer(l);l.h=Math.max(l.h,measured.h);
    }else Object.assign(l,measureTextLayer(l));
  }
  if(k==="progress"||k==="line")Object.assign(l,{w:w*.55,h:6,fill:k==="progress"?"#9699a9":l.fill});
  if(k==="arc"||k==="ring"||k==="line")l.strokeWidth=4;
  if(data.example)Object.assign(l,examples[data.example],{name:t(examples[data.example].name)});
  if(k==="status"){
    const [r,g,b]=doc.background.slice(1).match(/../g).map(v=>parseInt(v,16));
    l.fill=r*.299+g*.587+b*.114>135?"#202335":"#ffffff";
  }
  if(asset){
    const file=cfg.files[asset];
    if(file.mime.startsWith("font/")){
      const targets=unlocked().filter(l=>["text","field","month","week","analog","progress","agenda"].includes(l.kind));
      if(targets.length){
        if(targets.length===1&&activeRun?.layer===targets[0]){
          if(!styleSelection(targets[0],activeRun.start,activeRun.end,{font:asset}))return toast(t("最多 256 段样式"));
        }else for(const item of targets)item.font=asset;
        changed();return;
      }
      Object.assign(l,{kind:"text",font:asset,text:t("时间的形状"),size:28,w:w*.8,h:64});
    }else Object.assign(l,{asset,w:w*.65,h:w*.45});
    l.name=file.label;
  }
  l.x=rounded(x-l.w/2);l.y=rounded(y-l.h/2);
  if($("snap").checked&&$("grid").checked){l.x=Math.round(l.x/8)*8;l.y=Math.round(l.y/8)*8}
  return l;
}
function loadAsset(file) {
  const {digest,mime}=file,src=cfg.base+"/media/"+digest;
  if(media.has(digest))return;
  const failed=()=>{failures.add(digest);toast(t("素材解码失败 · ")+file.label)};
  if(mime.startsWith("font/")){
    const font=new FontFace("asset"+digest,"url("+src+")");
    media.set(digest,font);font.load().then(f=>{document.fonts.add(f);render()}).catch(failed);
  }else{
    const video=mime.startsWith("video/");
    const obj=video?document.createElement("video"):new Image();
    if(video)Object.assign(obj,{muted:true,loop:true,preload:"metadata",playsInline:true});
    media.set(digest,obj);obj.onerror=failed;obj.onload=render;obj.src=src;
  }
}
// Off-DOM video elements do not meet Chromium’s viewport autoplay heuristic.
const playing = new Set();
function syncVideos(){
  const board=visibleBoard();
  const visible = document.hidden ? new Set() :
    new Set(board.layers.filter(l=>l.kind==="video"&&!l.hidden&&!outside(l,board)).map(l=>l.asset));
  for(const [hash,video] of media){
    if(!(video instanceof HTMLVideoElement))continue;
    if(!visible.has(hash)){
      playing.delete(hash);
      if(!video.paused)video.pause();
    }else if(!playing.has(hash)){
      playing.add(hash);
      video.play().catch(err=>{
        if(err.name==="AbortError")return;
        if(err.name==="NotAllowedError"){
          toast(t("点一下画板开始播放视频"));
          document.addEventListener("pointerdown",()=>{playing.delete(hash);syncVideos()},{once:true});
        }else failures.add(hash);
      });
    }
  }
}
document.addEventListener("visibilitychange",syncVideos);
function assets() {
  const box=$("assets");box.replaceChildren();
  for(const f of Object.values(cfg.files)){
    const {mime,digest}=f;
    const data={kind:mime.startsWith("font/")?"text":mime.split("/")[0],asset:digest};
    const row=el("div",box,null,"asset");
    if(data.kind==="image")el("img",row).src=cfg.base+"/media/"+digest;
    else el("strong",row,data.kind==="text"?"Aa":"▷");
    draggable(btn(row,f.label,()=>add(data),"",f.mime+" · "+Math.ceil(f.size/1024)+" KiB"),data);
    if(cfg.owner&&editable)btn(row,"×",async()=>{
      if(!await confirmAction(t("移除未被引用的素材？此操作不可撤销。")))return;
      try{
        if(!await save())return;
        const r=await request("remove-media",{digest,rev:cfg.rev});
        cfg.rev=r.rev;delete cfg.files[digest];failures.delete(digest);
        const obj=media.get(digest);
        if(obj instanceof HTMLVideoElement)obj.pause();
        if(obj instanceof FontFace)document.fonts.delete(obj);
        playing.delete(digest);media.delete(digest);
        history=[];future=[];clipboard=[];paintSource=null;assets();inspect();updateSave();
      }catch(e){toast(e.message)}
    },"danger",t("删除未引用素材"));
    loadAsset(f);
  }
}
async function upload(files,point) {
  if(!canDraw())return;
  tab("media");
  for(const file of files){
    try{
      if(file.size>24*1024*1024)throw Error(t("素材不能超过 24 MiB"));
      toast(t("上传中 · ")+file.name);
      const f=await request("upload",{file});cfg.files[f.digest]=f;assets();
      const type=f.mime.split("/")[0];
      add({kind:type==="font"?"text":type,asset:f.digest},point);toast(t("已添加 · ")+f.label);
    }catch(e){toast(e.message)}
  }
}
on("local-font",async()=>{
  if(!window.queryLocalFonts)return toast(t("请用支持本机字体访问的桌面浏览器和 HTTPS 或 localhost，也可上传 TTF / OTF。"));
  try{
    const faces=await window.queryLocalFonts();
    const box=dialog(t("本机字体"),t("列表只在本机展示。确认导入后，所选字体文件会上传到项目，分享或发布时随作品分发。"));
    const search=el("input",box);search.placeholder=t("搜索字体名称");
    const list=el("div",box,null,"face-list");
    list.setAttribute("role","listbox");list.setAttribute("aria-label",t("本机字体"));
    search.setAttribute("aria-label",search.placeholder);
    let choice=null;
    function select(item,focus=false){
      if(choice){choice.tabIndex=-1;choice.setAttribute("aria-selected","false")}
      choice=item;
      if(!choice)return;
      item.tabIndex=0;item.setAttribute("aria-selected","true");
      if(focus){item.focus({preventScroll:true});item.scrollIntoView({block:"nearest"})}
    }
    function filter(){
      const query=search.value.trim().toLowerCase(),rows=document.createDocumentFragment();
      faces.forEach((face,i)=>{
        if(!(face.fullName+" "+face.family+" "+face.postscriptName).toLowerCase().includes(query))return;
        const row=el("div",rows,null,"face-row");
        row.setAttribute("role","option");row.setAttribute("aria-selected","false");row.tabIndex=-1;
        row.dataset.index=i;
        el("span",row,face.fullName);
        const sample=el("span",row,"Aa 12:34");
        sample.setAttribute("aria-hidden","true");sample.style.fontFamily=JSON.stringify(face.fullName)+","+JSON.stringify(face.family)+", sans-serif";
        row.onclick=()=>select(row,true);
      });
      list.replaceChildren(rows);list.scrollTop=0;
      select(list.firstElementChild);
      if(!choice)el("small",list,t("无匹配项"));
    }
    list.onkeydown=e=>{
      if(!choice)return;
      const next={ArrowDown:choice.nextElementSibling,ArrowUp:choice.previousElementSibling,
                  Home:list.firstElementChild,End:list.lastElementChild};
      if(Object.hasOwn(next,e.key)){e.preventDefault();select(next[e.key]||choice,true)}
    };
    search.onkeydown=e=>{if(e.key==="ArrowDown"&&choice){e.preventDefault();select(choice,true)}};
    filter();search.oninput=filter;
    const actions=el("div",box,null,"font-confirm");
    const label=el("label",actions),ok=el("input",label);ok.type="checkbox";
    label.append(t(" 我有权上传并重新分发此字体"));
    btn(actions,t("导入选中字体"),async()=>{
      if(!ok.checked||!choice)return toast(t("请选中字体并确认授权"));
      try{
        const face=faces[Number(choice.dataset.index)],blob=await face.blob();
        $("content").closest("dialog").close();
        await upload([new File([blob],face.fullName,{type:blob.type})]);
      }catch{toast(t("无法读取该字体，可手动上传独立字体文件"))}
    },"primary");
  }catch{toast(t("未获得字体访问权限。可手动上传有分发许可的 TTF 或 OTF。"))}
});
on("shop-font",async()=>{
  try{
    const {items}=await request("fonts",{});
    const box=dialog(t("商店字体"),t("选择一款字体导入项目。选中文字、表盘、进度或日历图层时，会将它设为该图层的推荐字体。"));
    if(!items.length)el("p",box,t("当前产品还没有上架字体。"));
    for(const f of items){
      const row=el("div",box,null,"font-entry");el("strong",row,f.title);
      el("small",row,f.author+" · "+f.license+" · "+Math.ceil(f.size/1024)+" KiB");
      btn(row,t("使用"),async()=>{
        try{
          const file=await request("use-font",{digest:f.sha256});
          cfg.files[file.digest]=file;assets();$("content").closest("dialog").close();
          add({kind:"text",asset:file.digest});toast(t("已导入 ")+file.label);
        }catch(e){toast(e.message)}
      });
    }
  }catch(e){toast(e.message)}
});
on("upload",()=>$("files").click());
if($("files"))$("files").onchange=e=>{upload(Array.from(e.target.files));e.target.value=""};
let layerDrag=null,layerDragged=false;
const layerAnims=new WeakMap();
function layers(){
  const box=$("layers");box.replaceChildren();
  if(canDraw()){
    const row=el("div",box,null,"row");
    btn(row,t("上移"),()=>reorder(1));btn(row,t("下移"),()=>reorder(-1));btn(row,t("删除"),remove,"danger");
  }
  for(const l of doc.layers.slice().reverse()){
    const row=el("div",box,null,"layer"+(selection.includes(l.id)?" active":""));
    row.dataset.layer=l.id;
    row.classList.toggle("outside",outside(l,doc));
    const name=btn(row,l.name||t(names[l.kind]),e=>{
      if(layerDragged){layerDragged=false;e.preventDefault();return}
      choose(l,e.shiftKey);
    });
    if(canDraw()){
      name.onpointerdown=e=>startLayerPress(e,l,row);
      row.oncontextmenu=e=>openMenu(e,l);
      iconButton(btn(row,"",()=>{l.hidden=!l.hidden;changed(true,[l.id])}),l.hidden?"visibility_off":"visibility",t(l.hidden?"显示":"隐藏"));
      iconButton(btn(row,"",()=>{l.locked=!l.locked;changed(true,[l.id])}),l.locked?"lock":"lock_open",t(l.locked?"解锁":"锁定"));
    }
  }
}
function startLayerPress(e,l,row){
  if(e.button!==0||e.pointerType==="touch"||l.locked||!canDraw()||layerDrag)return;
  layerDragged=false;
  layerDrag={id:l.id,row,pointerId:e.pointerId,x:e.clientX,y:e.clientY,lastY:e.clientY,started:false,ghost:null,raf:0};
}
window.addEventListener("pointermove",e=>{if(layerDrag&&e.pointerId===layerDrag.pointerId)moveLayerPress(e)});
window.addEventListener("pointerup",e=>{if(layerDrag&&e.pointerId===layerDrag.pointerId)endLayerPress(e,true)});
window.addEventListener("pointercancel",e=>{if(layerDrag&&e.pointerId===layerDrag.pointerId)endLayerPress(e,false)});
function moveLayerPress(e){
  const d=layerDrag;
  if(!d||e.pointerId!==d.pointerId)return;
  if(!d.started){
    if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;
    beginLayerDrag(d);
  }
  d.lastY=e.clientY;d.moved=true;
}
function beginLayerDrag(d){
  d.started=true;layerDragged=true;
  const box=$("layers"),rect=d.row.getBoundingClientRect();
  box.setPointerCapture?.(d.pointerId);
  d.ghostTop=rect.top;
  d.original=[...box.querySelectorAll(".layer")].map(row=>row.dataset.layer);
  const ghost=d.row.cloneNode(true);
  ghost.classList.remove("active","layer-placeholder");
  ghost.classList.add("layer-ghost");
  ghost.removeAttribute("data-layer");
  ghost.setAttribute("aria-hidden","true");
  ghost.inert=true;
  Object.assign(ghost.style,{left:rect.left+"px",top:rect.top+"px",width:rect.width+"px",height:rect.height+"px"});
  document.body.append(ghost);
  d.ghost=ghost;
  d.row.classList.add("layer-placeholder");
  document.body.classList.add("layer-dragging");
  const tick=()=>{
    if(layerDrag!==d||!d.started)return;
    const aside=$("left"),r=aside.getBoundingClientRect(),y=d.lastY;
    let delta=0;
    if(y<r.top+48)delta=Math.max(-14,Math.round((y-r.top-48)/3));
    else if(y>r.bottom-48)delta=Math.min(14,Math.round((y-r.bottom+48)/3));
    const previous=aside.scrollTop;
    if(delta)aside.scrollTop+=delta;
    if(d.moved||aside.scrollTop!==previous){
      d.moved=false;
      d.ghost.style.transform="translateY("+(d.lastY-d.y)+"px)";
      reorderLayerDrag(d);
    }
    d.raf=requestAnimationFrame(tick);
  };
  d.raf=requestAnimationFrame(tick);
}
function reorderLayerDrag(d){
  const box=$("layers"),placeholder=d.row,rows=[...box.querySelectorAll(".layer")];
  if(rows.length<2)return;
  // Locate the row under the ghost's centre in layout coordinates. Animations
  // affect client rects, but not offsetTop. Only the intervening rows move.
  const y=d.lastY-d.y+d.ghostTop+placeholder.offsetHeight/2-box.getBoundingClientRect().top;
  let lo=0,hi=rows.length;
  while(lo<hi){
    const mid=(lo+hi)>>1;
    if(rows[mid].offsetTop+rows[mid].offsetHeight<=y)lo=mid+1;else hi=mid;
  }
  const start=rows.indexOf(placeholder),end=Math.min(lo,rows.length-1);
  if(start===end||start<0)return;
  const before=end<start?rows[end]:rows[end+1];
  const others=end<start?rows.slice(end,start):rows.slice(start+1,end+1);
  const first=new Map(others.map(row=>[row,row.getBoundingClientRect().top]));
  for(const row of others){const anim=layerAnims.get(row);if(anim){anim.cancel();layerAnims.delete(row)}}
  if(before)box.insertBefore(placeholder,before);else box.append(placeholder);
  for(const row of others){
    const delta=first.get(row)-row.getBoundingClientRect().top;
    if(Math.abs(delta)<.5)continue;
    const anim=row.animate([{transform:"translateY("+delta+"px)"},{transform:"none"}],{duration:170,easing:"cubic-bezier(.2,.7,.2,1)"});
    layerAnims.set(row,anim);
    anim.onfinish=()=>{if(layerAnims.get(row)===anim)layerAnims.delete(row)};
  }
}
function endLayerPress(e,commit){
  const d=layerDrag;
  if(!d||(e&&e.pointerId!==undefined&&e.pointerId!==d.pointerId))return;
  layerDrag=null;
  const box=$("layers");
  if(box.hasPointerCapture?.(d.pointerId))box.releasePointerCapture(d.pointerId);
  if(!d.started)return;
  cancelAnimationFrame(d.raf);
  setTimeout(()=>{layerDragged=false},0);
  if(commit){d.lastY=e.clientY;reorderLayerDrag(d)}
  document.body.classList.remove("layer-dragging");
  d.row.classList.remove("layer-placeholder");
  const ghost=d.ghost;
  if(commit){
    const target=d.row.getBoundingClientRect();
    const map=new Map(doc.layers.map(l=>[l.id,l]));
    const order=[...$("layers").querySelectorAll(".layer")].map(row=>row.dataset.layer).reverse();
    const next=order.map(id=>map.get(id)).filter(Boolean);
    if(next.length===doc.layers.length)doc.layers=next;
    changed(true,[d.id]);
    ghost.style.transform="translateY("+(target.top-d.ghostTop)+"px)";
  }else{
    const rows=[...box.querySelectorAll(".layer")],map=new Map(rows.map(row=>[row.dataset.layer,row]));
    for(const row of rows){const anim=layerAnims.get(row);if(anim){anim.cancel();layerAnims.delete(row)}}
    for(const id of d.original){const row=map.get(id);if(row)box.append(row)}
    ghost.style.transform="translateY("+(d.row.getBoundingClientRect().top-d.ghostTop)+"px)";
  }
  ghost.style.transition="transform .16s cubic-bezier(.2,.7,.2,1),opacity .12s .06s";
  ghost.style.opacity="0";
  setTimeout(()=>ghost.remove(),190);
}
function choose(l,multi=false){
  selection=multi?(selection.includes(l.id)?selection.filter(i=>i!==l.id):[...selection,l.id]):[l.id];
  if(!multi&&outside(l,doc)&&screen===doc){
    offset=[stage.clientWidth/2-(l.x+l.w/2)*ratio(),stage.clientHeight/2-(l.y+l.h/2)*ratio()];
    layout();
  }
  side="props";refreshUI();
}
function reorder(step){
  if(!canDraw())return;
  const items=unlocked();if(step>0)items.reverse();
  for(const l of items){
    const i=doc.layers.indexOf(l),j=i+step;
    if(doc.layers[j]&&!items.includes(doc.layers[j]))[doc.layers[j],doc.layers[i]]=[l,doc.layers[j]];
  }
  changed();
}
const alignChoices=[
  ["left","align_horizontal_left","左对齐"],
  ["hcenter","align_horizontal_center","水平居中"],
  ["right","align_horizontal_right","右对齐"],
  ["top","align_vertical_top","顶对齐"],
  ["vcenter","align_vertical_center","垂直居中"],
  ["bottom","align_vertical_bottom","底对齐"]
];
const arrangeChoices=[
  ["x","horizontal_distribute","水平等距"],
  ["y","vertical_distribute","垂直等距"]
];
function alignSelection(kind){
  if(!canDraw())return;
  const list=unlocked();if(!list.length)return;
  const [w,h]=dims(doc);
  const group=selection.length===1?{x:0,y:0,w,h}:bounds(selected());
  const horizontal=["left","hcenter","right"].includes(kind);
  const axis=horizontal?"x":"y",len=horizontal?"w":"h";
  const ratio=kind==="left"||kind==="top"?0:kind==="right"||kind==="bottom"?1:.5;
  for(const obj of list)obj[axis]=group[axis]+(group[len]-obj[len])*ratio;
  changed();
}
function distribute(axis){
  if(!canDraw())return;
  const list=unlocked();
  if(list.length<3)return toast(t("至少选择 3 个图层"));
  const pos=axis==="x"?"x":"y",len=axis==="x"?"w":"h";
  const sorted=[...list].sort((a,b)=>(a[pos]+a[len]/2)-(b[pos]+b[len]/2));
  const first=sorted[0],last=sorted.at(-1);
  const gap=((last[pos]+last[len])-first[pos]-sorted.reduce((sum,l)=>sum+l[len],0))/(sorted.length-1);
  let cursor=first[pos];
  for(const l of sorted){if(l!==first&&l!==last)l[pos]=rounded(cursor);cursor+=l[len]+gap}
  changed();
}
function alignControls(parent,run,multi,inMenu=false){
  const grid=el("div",parent,null,"align-grid full");
  const add=(attr,values,disabled=false)=>{
    for(const [key,icon,label] of values){
      const b=btn(grid,"",()=>run(()=>attr==="align"?alignSelection(key):distribute(key)),"",t(label));
      b.dataset[attr]=key;
      b.setAttribute("aria-label",t(label));
      if(inMenu)b.setAttribute("role","menuitem");
      if(disabled){b.disabled=true;if(attr==="arrange")b.title=t("至少选择 3 个图层")}
      b.append(symbol(icon),el("span",b,t(label)));
    }
  };
  add("align",alignChoices,!unlocked().length);
  if(multi)add("arrange",arrangeChoices,unlocked().length<3);
  return grid;
}
function remove(){
  if(!canDraw())return;
  const items=unlocked();doc.layers=doc.layers.filter(l=>!items.includes(l));selection=[];changed(true,items.map(l=>l.id));
}
let paintSource,menu;
const labelsText=["text","field","analog","progress","month","week"];
function copyStyle(){
  if(!selected().length)return toast(t("请先选择源图层"));
  paintSource=structuredClone(selected().at(-1));
}
function applyStyle(targets=unlocked()){
  if(!paintSource||!targets.length||!canDraw())return;
  const source=paintSource;
  const samples=targets.filter(item=>!item.locked);
  if(source.effect&&source.effect!=="none"&&doc.layers.filter(l=>
     (samples.includes(l)&&supportsSurface(l.kind))||(l.effect&&l.effect!=="none")).length>12)
    return toast(t("背景材质上限 12 层"));
  for(const dest of samples){
    const keys=["opacity","shadow","blur","stroke","strokeWidth"];
    if(!["image","video"].includes(source.kind)&&!["image","video"].includes(dest.kind))
      keys.push("fill","gradient","angle","stops");
    if(labelsText.includes(source.kind)&&labelsText.includes(dest.kind))
      keys.push("font","size","spacing","italic","weight","align","lineHeight","accent");
    if(supportsSurface(source.kind)&&supportsSurface(dest.kind))
      keys.push("effect","tint","backdrop","rim","vibrancy","bend","thickness","light","acrylicColor","autoLuminosity","luminosity","noise",...Object.keys(advancedDefaults));
    if(source.kind===dest.kind){
      keys.push("radius","fit",...Object.keys(settings(dest.kind)).filter(k=>!["motif","period","direction","meter","indicator"].includes(k)));
    }
    for(const key of keys){
      if(Object.hasOwn(source,key))dest[key]=structuredClone(source[key]);
      else delete dest[key];
    }
  }
  changed();
}
function brush(){
  if(tool==="brush"){setTool("select");return}
  if(!canDraw()||!selected().length)return toast(t("请先选择源图层"));
  copyStyle();setTool("brush");toast(t("点击图层套用样式，按住 Shift 连续刷取"));
}
on("brush",brush);
function extreme(top){
  const group=unlocked(),rest=doc.layers.filter(l=>!group.includes(l));
  doc.layers=top?[...rest,...group]:[...group,...rest];changed();
}
function cut(){
  clipboard=structuredClone(unlocked());remove();
}
function closeMenu(){
  menu?.remove();menu=null;
}
function openMenu(e,layer){
  if(!canDraw())return;
  e.preventDefault();closeMenu();
  if(layer&&!selection.includes(layer.id))choose(layer);
  if(!layer){selection=[];refreshUI()}
  menu=el("div",document.body,null,"layer-menu");
  menu.setAttribute("role","menu");
  const action=(icon,key,fn,hint="",enabled=true)=>{
    const b=btn(menu,"",()=>{closeMenu();fn()},"",t(key));
    b.disabled=!enabled;b.setAttribute("role","menuitem");
    b.append(symbol(icon));el("span",b,t(key));el("small",b,hint);
  };
  if(layer){
    action("content_copy","复制",()=>{clipboard=structuredClone(selected())},"Ctrl C");
    action("content_cut","剪切",cut,"Ctrl X",!!unlocked().length);
  }
  action("content_paste","粘贴",paste,"Ctrl V",!!clipboard.length);
  if(layer&&selected().length>1){
    el("hr",menu);
    const title=el("div",menu,t("对齐与排列"),"menu-title");
    title.setAttribute("aria-hidden","true");
    alignControls(menu,fn=>{closeMenu();fn()},true,true);
  }
  if(layer){
    el("hr",menu);
    action("format_paint","格式刷",brush,"B");
    action("content_copy","复制样式",copyStyle,"Ctrl Alt C");
    action("content_paste_go","粘贴样式",()=>applyStyle(),"Ctrl Alt V",!!paintSource&&!!unlocked().length);
    if(!layer.locked&&["field","text"].includes(layer.kind))
      action("edit",layer.kind==="field"?"编辑格式":"编辑文字",()=>panel.querySelector("textarea")?.focus());
    if(!layer.locked&&supportsSurface(layer.kind))
      action("palette","形状材质",()=>panel.querySelector(".surface-picker button")?.focus());
    if(!layer.locked&&["month","week","progress","analog"].includes(layer.kind))
      action("tune","样式设置",()=>panel.querySelector("[data-prop=accent] + button")?.focus());
    if(!layer.locked){
      el("hr",menu);
      action("arrow_upward","上移一层",()=>reorder(1),"]");
      action("arrow_downward","下移一层",()=>reorder(-1),"[");
      action("flip_to_front","置于顶层",()=>extreme(true),"Ctrl ]");
      action("flip_to_back","置于底层",()=>extreme(false),"Ctrl [");
    }
    el("hr",menu);
    action(layer.hidden?"visibility":"visibility_off",layer.hidden?"显示":"隐藏",()=>{layer.hidden=!layer.hidden;changed(true,[layer.id])});
    action(layer.locked?"lock_open":"lock",layer.locked?"解锁":"锁定",()=>{layer.locked=!layer.locked;changed(true,[layer.id])});
    if(!layer.locked)action("delete","删除",remove,"Del");
  }else action("select_all","全选",()=>{selection=unlockedAll();refreshUI()},"Ctrl A");
  const left=clamp(e.clientX,6,innerWidth-menu.offsetWidth-6),top=clamp(e.clientY,6,innerHeight-menu.offsetHeight-6);
  menu.style.left=left+"px";menu.style.top=top+"px";
  const options=[...menu.querySelectorAll("button:not(:disabled)")];
  options[0]?.focus({preventScroll:true});
  menu.onkeydown=e=>{
    e.stopPropagation();
    if(["Tab","Escape"].includes(e.key)){closeMenu();return}
    if(!["ArrowUp","ArrowDown"].includes(e.key))return;
    e.preventDefault();
    options[(options.indexOf(document.activeElement)+(e.key==="ArrowUp"?-1:1)+options.length)%options.length]?.focus();
  };
}
const unlockedAll=()=>doc.layers.filter(l=>!l.hidden&&!l.locked).map(l=>l.id);
document.addEventListener("pointerdown",e=>{if(menu&&!menu.contains(e.target))closeMenu()},true);
window.addEventListener("resize",closeMenu);
stage.oncontextmenu=e=>{
  const [x,y]=coords(e);
  openMenu(e,doc.layers.slice().reverse().find(l=>hit({...l,locked:false},x,y)));
};
function paste(){
  if(!canDraw()||!clipboard.length)return;
  const copies=clipboard.slice(0,160-doc.layers.length).map(l=>({...structuredClone(l),id:id(),locked:false,x:l.x+10,y:l.y+10}));
  const all=doc.layers.concat(copies);
  if(all.filter(l=>l.effect&&l.effect!=="none").length>12)return toast(t("背景材质上限 12 层"));
  if(all.filter(l=>l.kind==="video").length>3)return toast(t("视频上限 3 层"));
  const bindings=bindingIndex(project());
  for(const l of copies){
    if(l.target&&!pageName(l.target)){delete l.target;if(l.action!=="dialog")l.action="none"}
    for(const binding of Object.values(l.bindings||{}))binding.label=bindings.get(binding.id)?.label||binding.label;
  }
  try{bindingIndex({...project(),layers:[...project().layers,...copies]})}catch{return toast(t("最多 64 项主题设置"))}
  doc.layers.push(...copies);selection=copies.map(l=>l.id);clipboard=copies;changed();
}


const renderers={
  clock:"ultimate.orbit ultimate.dual_blocks ultimate.bubbles ultimate.blend ultimate.ribbon",
  calendar:"calendar.agenda calendar.paper calendar.graphite calendar.carbon calendar.poster",
  pro:"illustration.v1 photo.v1 traditional.v1 canton.v1 auspicious.v1 peitaiyi.v1 golden.v1 good-day.v1 verse.v1 almanac.v1 hanging.v1"
};
for(const key of Object.keys(devices))$("device").add(new Option(t(key),key));
function simulate(next){
  screen=next||doc;
  side=next?"simulation":"props";selection=[];
  if(next)setTool("pan");else if(editable)setTool("select");
  refreshUI();fit();
}
$("device").onchange=e=>{
  const d=devices[e.target.value];simulate(d?{width:d[0],height:d[1],dpi:d[2]}:null);
};
on("rotate",()=>{
  const next={width:screen.height,height:screen.width,dpi:screen.dpi};
  $("device").value="自定义";simulate(next);
});
on("now",()=>{$("time").value="";render()});
on("flow-back",()=>flow.back());
on("theme-settings",()=>testSettings(project(),previewSettings,()=>{previewDoc=null;render()},studioTools));
on("preview",()=>{
  preview=!preview;flow.reset(preview?activePage:"home");previewSettings=Object.create(null);previewDoc=null;
  $("theme-settings").hidden=!preview||!bindingIndex(project()).size;
  document.body.classList.toggle("preview",preview);$("preview").textContent=preview?t("结束预览"):t("▷ 预览");
  if(alternate&&!preview){$("device").selectedIndex=0;simulate(null)}
  else{fit();refreshUI()}
});
for(const key of ["props","page","simulation"])on(key,()=>{side=key;inspect()});
// Selection tools are separate from layer defaults. Keyboard focus can move
// into a control without losing the textarea's last non-empty selection.
let activeRun=null;
function runEditor(box,l,input,choices,editable){
  const hint=el("small",box,t("选中文字可单独设置字体、字号、字重、颜色与斜体。格式标记会整体选中。"),"full");
  const group=el("div",box,null,"run-editor pair full");
  const state=el("strong",group,"","full");
  const controls={};
  for(const [key,name,type] of [["font",t("选区字体"),choices],["size",t("选区字号 dp"),"number"],
      ["weight",t("选区字重"),[100,200,300,400,500,600,700,800,900]],["fill",t("选区颜色"),"color"],["italic",t("选区斜体"),"checkbox"]]){
    const label=el("label",group,name,key==="font"?"full":"");
    const field=el(typeof type==="string"?"input":"select",label);
    field.dataset.run=key;controls[key]=field;
    if(typeof type==="string")field.type=type;
    else for(const [value,name] of Array.isArray(type)?type.map(v=>[v,v]):Object.entries(type))field.add(new Option(key==="font"?name:t(name),value));
    if(key==="size"){field.min=1;field.max=1200;field.step=.5}
    field.onchange=()=>{
      const v=key==="italic"?field.checked:key==="weight"||key==="size"?clamp(Number(field.value),1,1200):field.value;
      apply({[key]:v});
    };
  }
  function apply(change){
    if(!activeRun||activeRun.layer!==l||!editable)return;
    const {start,end}=activeRun;
    if(!styleSelection(l,start,end,change))return toast(t("最多 256 段样式"));
    changed(false);display();
  }
  btn(group,t("清除选区样式"),()=>apply(null),"secondary full");
  const saved=el("div",box,null,"run-tags full");
  function display(){
    saved.replaceChildren();
    for(const r of l.runs||[]){
      const b=btn(saved,input.value.slice(r.from,r.to),null,"secondary");
      b.title=t("选中第 ")+(r.from+1)+t(" 至 ")+r.to+t(" 位");
      b.onclick=()=>{input.focus();input.setSelectionRange(r.from,r.to);select()};
    }
    group.hidden=!activeRun;hint.hidden=!!activeRun;
    if(!activeRun)return;
    const {start,end}=activeRun;
    const run=l.runs?.find(r=>r.from<=start&&r.to>start);
    state.textContent=t("选区 · ")+input.value.slice(start,end);
    const props={font:"sans-serif",size:18,weight:400,fill:doc.accent,italic:false,...l,...run};
    for(const [k,control] of Object.entries(controls)){
      if(k==="italic")control.checked=props[k];else control.value=props[k];
    }
  }
  function select(){
    if(!editable||!input.isConnected)return;
    const [start,end]=selectionRange(l,input.selectionStart,input.selectionEnd);
    if(activeRun&&activeRun.layer===l&&activeRun.start===start&&activeRun.end===end)return;
    activeRun=end>start?{layer:l,start,end}:null;
    display();
  }
  input.onselect=input.onkeyup=input.onmouseup=select;
  input.addEventListener("selectionchange",select);
  input.addEventListener("input",()=>{activeRun=null;display()});
  display();
}

let inspected;
function gradientEditor(parent,l,allowed){
  const all=[{at:0,color:l.fill||doc.accent},...(l.stops||[]),{at:100,color:l.gradient}];
  const wrap=el("div",parent,null,"full gradients"),track=el("div",wrap,null,"gradient-track");
  const update=()=>{
    track.style.background="linear-gradient(to right,"+all.map(s=>s.color+" "+s.at+"%").join(",")+")";
    l.fill=all[0].color;l.gradient=all.at(-1).color;l.stops=all.slice(1,-1);
  };
  const redraw=()=>{update();changed(false)};
  let gap=0;
  for(const [i,stop] of all.entries()){
    const interior=i>0&&i<all.length-1;
    if(i>0&&stop.at-all[i-1].at>all[gap+1].at-all[gap].at)gap=i-1;
    const row=el("div",wrap,null,"stop-row");
    const color=el("input",row);
    color.type="color";color.value=stop.color;color.disabled=!allowed;
    color.setAttribute("aria-label",t("色标颜色"));
    color.oninput=()=>{stop.color=color.value;redraw()};
    const marker=el("input",row),value=el("input",row);
    marker.type="range";value.type="number";
    for(const input of [marker,value]){
      input.min=0;input.max=100;input.value=stop.at;input.disabled=!allowed||!interior;
      input.setAttribute("aria-label",t("色标位置"));
    }
    function move(x){
      stop.at=clamp(Math.round(x),all[i-1].at+1,all[i+1].at-1);
      value.value=marker.value=stop.at;update();render();
    }
    marker.oninput=()=>move(marker.valueAsNumber);
    marker.onchange=()=>changed(false);
    value.onchange=()=>{move(Number.isFinite(value.valueAsNumber)?value.valueAsNumber:stop.at);changed(false)};
    el("span",row,"%");
    if(interior&&allowed)btn(row,"×",()=>{all.splice(i,1);update();changed()},"danger",t("删除色标"));
  }
  track.style.background="linear-gradient(to right,"+all.map(s=>s.color+" "+s.at+"%").join(",")+")";
  if(!allowed)return;
  const actions=el("div",wrap,null,"row");
  btn(actions,t("＋ 色标"),()=>{
    const a=all[gap],b=all[gap+1],at=Math.floor((a.at+b.at)/2);
    const color="#"+[1,3,5].map(j=>{
      const x=parseInt(a.color.slice(j,j+2),16),y=parseInt(b.color.slice(j,j+2),16);
      return Math.round(x+(y-x)*(at-a.at)/(b.at-a.at)).toString(16).padStart(2,"0");
    }).join("");
    all.splice(gap+1,0,{at,color});update();changed();
  }).disabled=all.length>=16;
  btn(actions,t("反转渐变"),()=>{all.reverse();for(const s of all)s.at=100-s.at;update();changed()});
}

function inspect(){
  activeRun=null;
  const view=side+":"+selection.join(",");
  const old=view===inspected?panel.parentNode.scrollTop:0;
  inspected=view;
  panel.replaceChildren();
  for(const key of ["props","page","simulation"])$(key).classList.toggle("active",key===side);
  const items=selected(), layer=items.at(-1);
  let box,sec,target,canEdit;
  function section(title,obj=layer,allowed=canDraw()&&!obj?.locked){
    sec=el("section",panel);el("h3",sec,title);box=el("div",sec,null,"pair");target=obj;canEdit=allowed;
  }
  const wholeNumbers=wholeProps;
  function prop(key,label,type="number",fallback=0,min=-8192,max=8192,full=false){
    const obj=target,allowed=canEdit,value=obj[key]??fallback;
    const row=el("label",box,label,full?"full":""),choices=typeof type==="object";
    const input=el(choices?"select":type==="textarea"?"textarea":"input",row);
    input.dataset.prop=key;input.disabled=!allowed;
    if(choices){
      for(const [v,name] of (Array.isArray(type)?type.map(v=>[v,v]):Object.entries(type)))input.add(new Option(key==="font"?name:t(name),v));
    }else if(type==="textarea"){input.rows=3;input.maxLength=key==="format"?200:2000}
    else {input.type=type;if(type==="text")input.maxLength=200}
    if(type==="checkbox")input.checked=!!value;else input.value=typeof value==="number"?rounded(value):value;
    if(type==="number"){input.min=min;input.max=max;input.step="any"}
    const resize=["width","height","dpi"].includes(key);
    function update(){
      if(!allowed)return;
      let v=type==="checkbox"?input.checked:type==="number"||key==="weekStart"||key==="weight"?
        clamp(Number(input.value),min,max):input.value;
      if(wholeNumbers.includes(key))input.value=v=Math.round(v);
      const reshape=key==="direction"||key==="meter";
      if(resize){
        const next={width:screen.width,height:screen.height,dpi:screen.dpi,[key]:Math.round(v)};
        if(next.width*next.height>20000000){toast(t("设备上限 2000 万像素"));inspect();return}
        if(side==="simulation"){
          $("device").value="自定义";simulate(next);return;
        }
        if(alternate&&(next.width===next.height||horizontal(next)!==horizontal(doc))){
          toast(t("请检查横竖画板方向"));inspect();return;
        }
        obj[key]=next[key];changed();fit();return;
      }
      for(const l of obj===layer?unlocked():[obj]){
        if(l.kind!==layer?.kind&&Object.hasOwn(settings(layer?.kind),key))continue;
        if((key==="blinkColon"||key==="colonBlinkRate")&&!hasTimeSeparators(l))continue;
        if(key==="font"&&!["text","field","analog","week","month","progress","agenda"].includes(l.kind))continue;
        if(reshape){
          // Keep the centre fixed, including on rotated layers.
          const shape=x=>["ring","arc","orbit"].includes(x)?"round":x==="vertical"?"vertical":"horizontal";
          const before=shape(l[key]),after=shape(v);
          if(before!==after){
            const long=Math.max(l.w,l.h),short=before==="round"?Math.min(long,Math.max(4,long/8)):Math.min(l.w,l.h);
            const w=after==="vertical"?short:long,h=after==="horizontal"?short:long;
            l.x=rounded(l.x+(l.w-w)/2);l.y=rounded(l.y+(l.h-h)/2);
            l.w=rounded(w);l.h=rounded(h);
          }
        }
        if(["role","motion","overflow","speed","pause","gap","wrap"].includes(key)&&!["field","text"].includes(l.kind))continue;
        if((key==="text"||key==="format")&&l.kind!=="control"){
          if(l.kind!==layer.kind)continue;
          rebase(l,v);
        }
        if(key==="overflow")l.wrap=v==="wrap";
        if((key==="acrylicColor"||key==="autoLuminosity")&&l.effect!=="acrylic")continue;
        if(key==="motif"){
          if(l.name===t(settings("motif").motif[1][l.motif]))l.name=t(materialShapes[v])||l.name;
          if(isMaterialShape(v)){delete l.petals;delete l.roundness}
        }
        l[key]=v;
      }
      changed(reshape||key==="showTitle"||key==="overflow"||key==="motif"||key==="autoLuminosity");
    }
    if(type==="text"||type==="textarea"||type==="color")input.oninput=update;else input.onchange=update;
    return input;
  }

  function range(key,label,fallback,min,max,unit){
    const row=el("div",box,null,"full slider-row"),caption=el("div",row);
    el("span",caption,label);
    const readout=el("input",caption),input=el("input",row);
    readout.type="number";input.type="range";input.dataset.prop=key;
    for(const control of [readout,input]){
      control.min=min;control.max=max;control.disabled=!canEdit;
      control.setAttribute("aria-label",label+(control===readout?t("数值"):""));
      control.value=layer[key]??fallback;
    }
    el("span",caption,unit.trim());
    function apply(value){
      for(const l of unlocked()){
        if(key!=="blur"){
          if(!l.effect||l.effect==="none")continue;
          if(["noise","luminosity"].includes(key)&&l.effect!=="acrylic")continue;
          if(Object.hasOwn(advancedDefaults,key)&&l.optics!==2)continue;
          if(["bend","thickness","light"].includes(key)&&l.effect!=="liquid")continue;
        }
        l[key]=value;
      }
    }
    input.oninput=()=>{
      readout.value=input.value;apply(Number(input.value));scheduleRender();
    };
    input.onchange=()=>changed(false);
    readout.onchange=()=>{
      if(Number.isNaN(readout.valueAsNumber)){readout.value=input.value;return}
      input.value=readout.value;readout.value=input.value;
      apply(Number(input.value));changed(false);
    };
  }

  function dimensions(o,allow){
    section(side==="simulation"?t("自定义预览设备"):t("画板尺寸"),o,allow);
    prop("width",t("宽度 px"),"number",1080,100,8192);
    prop("height",t("高度 px"),"number",2400,100,8192);
    prop("dpi",t("屏幕 DPI"),"number",480,72,960);
    el("small",box,dims(o).map(rounded).join(" × ")+" dp","full");
  }
  if(side==="simulation"){
    section(t("设备预设"),screen,true);
    const presets=el("div",box,null,"full devices");
    for(const [name,values] of Object.entries(devices)){
      if(!values||name==="自定义")continue;
      const [width,height,dpi]=values;
      const b=btn(presets,t(name),()=>{
        $("device").value=name;simulate({width,height,dpi});
      });
      b.dataset.device=name;
      b.setAttribute("aria-pressed",String($("device").value===name));
      el("small",b,width+" × "+height+" · "+dpi+" dpi");
    }
    el("small",box,t("DPI 为模拟逻辑密度，可调整。像素尺寸使用屏幕原生分辨率。"),"full");
    dimensions(screen,true);
    el("p",sec,t("模拟设备不改变文档。点击适应可完整查看，点击缩放百分比按实际像素检查。"));
    btn(sec,t("返回原始画板"),()=>{$("device").selectedIndex=0;simulate(null)},"secondary");
  }else if(side==="page"||!layer){
    section(t("商店资料"),doc,canDraw());
    prop("description",t("主题简介"),"textarea","",0,0,true).maxLength=500;
    dimensions(doc,canDraw());
    if(alternate&&canDraw())btn(sec,t("仅保留当前画板"),removeAlternate,"danger");
    prop("mode",t("屏幕适配"),{fit:t("等比完整"),cover:t("等比裁切"),stretch:t("拉伸铺满"),adaptive:t("锚点布局")},"fit",0,0,true);
    prop("locale",t("语言"),{"zh-CN":"简体中文","zh-TW":"繁體中文","en-US":"English","ja-JP":"日本語","ko-KR":"한국어"},"zh-CN",0,0,true);
    section(t("主题样式"),doc,canDraw());
    prop("background",t("背景"),"color");prop("accent",t("强调色"),"color");
    prop("renderer",t("原生兼容模板"),renderers[cfg.kind].split(" "),doc.renderer,0,0,true);
    el("p",sec,t("完整图层随审核快照保存。原生模板读取背景和强调色，CalendarMods 还可使用字体和支持的底图。已上架主题需保留模板。"));
    section(t("作品信息"),doc,false);
    el("p",sec,(cfg.product==="clockmods"?"ClockMods":"CalendarMods")+" · "+({clock:t("时钟"),calendar:t("日历"),pro:t("日历 Pro")})[cfg.kind]+" · "+doc.layers.length+t(" 个图层"));
    if(cfg.note)el("p",sec,t("审核意见 · ")+cfg.note);
    if(canDraw())btn(sec,t("清空画板"),async()=>{if(await confirmAction(t("移除全部图层？可撤销。"))){const ids=doc.layers.map(l=>l.id);doc.layers=[];selection=[];changed(true,ids)}},"danger");
  }else{
    const l=layer,k=l.kind;
    section(items.length>1?t("已选 ")+items.length+t(" 个图层"):t(names[k])+t(" · 图层"));
    if(items.length===1)prop("name",t("名称"),"text",names[k],0,0,true);
    for(const [key,label] of [["x","X"],["y","Y"],["w",t("宽 dp")],["h",t("高 dp")]])prop(key,t(label),"number",0,key==="w"||key==="h"?1:-16384,16384);
    prop("rotation",t("旋转 °"),"number",0,-360,360);prop("opacity",t("不透明度"),"number",1,0,1).step=.05;
    prop("flipX",t("水平翻转"),"checkbox");prop("flipY",t("垂直翻转"),"checkbox");
    if(canDraw()){
      section(items.length>1?t("对齐与排列"):t("对齐"));
      alignControls(box,run=>run(),items.length>1);
      if(items.length>1)el("small",box,t("多选对齐到所选范围，等距排列至少需要 3 个未锁定图层。"),"full");
    }
    if(items.length===1){
      section(t("主题专属设置"));
      authorBindings(box,l,canEdit,studioTools);
    }
    if(items.length===1&&["control","weather"].includes(k)){
      const control=k==="control";
      section(control?"Material · "+t(spec.controls[l.control][1]):t("天气图标"));
      function choice(key,title,values,value,update){
        const select=el("select",el("label",box,t(title),"full"));
        select.dataset.prop=key;select.disabled=!canEdit;
        for(const [code,name] of Object.entries(values))select.add(new Option(name,code));
        select.value=value;
        select.onchange=()=>{if(update(select.value)!==false)changed();else inspect()};
      }
      const translate=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,t(v)]));
      if(control){
        prop("text",t("控件标签"),"text","",0,0,true).maxLength=80;
        if(["switch","checkbox","slider","chip"].includes(l.control)){
          const slider=l.control==="slider";
          const input=prop("initial",t(slider?"初始值":"初始选中"),slider?"number":"checkbox",0,0,100);
          input.onchange=()=>{l.initial=slider?clamp(Math.round(+input.value),0,100):Number(input.checked);changed()};
        }
        function setAction(value){
          l.action=value;delete l.target;
          if(!dateActions.includes(value))delete l.dateGroup;
          if(value!=="url")delete l.url;
          if(["open","replace"].includes(value))l.target=pages.find(p=>p.id!==activePage)?.id||"home";
          if(["dialog","snackbar"].includes(value))l.message??=t("已完成");
          if(value==="dialog"){l.headline??=t("提示");l.confirm??=t("确定")}
        }
        choice("action","触发动作",translate(spec.actions),l.action,value=>{
          if(value!=="url"||l.url)return setAction(value);
          // An action without a destination is invalid. Keep the original
          // action and autosave history intact until the author confirms.
          const body=dialog(t("打开网页"),t("仅支持 HTTP 和 HTTPS。点击后先确认地址，再由浏览器打开。"));
          const input=el("input",el("label",body,t("网页地址")));
          input.dataset.link="address";input.type="url";input.maxLength=2048;input.placeholder="https://example.com/";
          const note=el("small",body);
          const commit=btn(body,t("保存"),()=>{
            if(!webAddress(input.value.trim()))return;
            l.url=input.value.trim();setAction("url");
            body.closest("dialog").close();changed();
          },"primary");
          commit.dataset.link="save";commit.disabled=true;
          input.oninput=()=>{
            const destination=webAddress(input.value.trim());
            commit.disabled=!destination;
            note.textContent=destination?.host||t("请输入有效的 HTTP 或 HTTPS 网址");
          };
          input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();commit.click()}};
          input.focus();
          return false;
        });
        if(l.action==="url"){
          const input=prop("url",t("网页地址"),"text","",0,0,true);
          input.maxLength=2048;input.placeholder="https://example.com/";
          const note=el("small",box,t("仅支持 HTTP 和 HTTPS。点击后先确认地址，再由浏览器打开。"),"full");
          input.oninput=()=>{
            const valid=webAddress(input.value.trim());
            input.setCustomValidity(valid?"":t("请输入有效的 HTTP 或 HTTPS 网址"));
            note.textContent=valid?valid.host:t("请输入有效的 HTTP 或 HTTPS 网址");
          };
          input.onchange=()=>{
            const candidate=input.value.trim();
            if(canEdit&&webAddress(candidate)){l.url=candidate;changed(false)}
          };
          input.onblur=()=>{
            input.value=l.url;input.setCustomValidity("");note.textContent=webAddress(l.url)?.host||"";
          };
        }
        if(l.action==="dialog")prop("headline",t("弹窗标题"),"text","",0,0,true).maxLength=80;
        if(["snackbar","dialog"].includes(l.action))prop("message",t("消息内容"),"textarea","",0,0,true).maxLength=200;
        if(l.action==="dialog")prop("confirm",t("确认按钮"),"text","",0,0,true).maxLength=32;
        if(["open","replace","dialog"].includes(l.action)){
          const targets=Object.fromEntries(["home",...pages.map(p=>p.id)].map(key=>[key,pageName(key)]));
          const dialog=l.action==="dialog";
          choice("target",dialog?"确认后前往":"目标页面",dialog?{"":t("仅关闭"),...targets}:targets,l.target||"",
            value=>{if(value)l.target=value;else delete l.target});
          if(canEdit&&pages.length<15)btn(box,t("新建并链接页面"),()=>pageEditor(activePage,false,false,l),"secondary full");
          if(l.target===activePage)el("small",box,t("请链接到其他页面。"),"full");
        }
        el("small",box,t("预览中可操作。交互控件始终显示在普通图层之上。"),"full");
      }else{
        choice("weatherSource","预报类型",translate(spec.sources),l.weatherSource,v=>{l.weatherSource=v;l.forecastIndex=1});
        if(l.weatherSource!=="current"){
          const hourly=l.weatherSource==="hourly";
          choice("forecastIndex",hourly?"小时序号":"预报日序",Object.fromEntries(Array.from({length:hourly?24:7},(_,i)=>[i+1,i+1])),
            l.forecastIndex,v=>l.forecastIndex=+v);
        }
      }
    }
    if(items.length===1&&canLinkDate(l)){
      section(t("日期联动"));
      const input=prop("dateGroup",t("日期组"),"text","",0,0,true);
      input.maxLength=32;
      input.placeholder=["agenda","control"].includes(k)?"default":t("独立");
      input.oninput=()=>{
        if(!canEdit)return;
        const value=input.value.trim(),valid=!value||validGroup(value);
        input.setCustomValidity(valid?"":t("仅限英文字母、数字、短横线和下划线"));
        if(!valid){input.reportValidity();return}
        if(value)l.dateGroup=value;else delete l.dateGroup;
        changed(false);
      };
      input.onblur=()=>{input.value=l.dateGroup||"";input.setCustomValidity("")};
      const existing=[...new Set(doc.layers.map(a=>a.dateGroup).filter(Boolean))];
      if(existing.length){
        const select=el("select",box,null,"full");select.disabled=!canEdit;
        select.add(new Option(t("使用已有日期组…"),""));
        for(const name of existing)select.add(new Option(name,name));
        select.onchange=()=>{if(select.value){l.dateGroup=select.value;changed()}};
      }
      el("small",box,t("同页同组的日历、字段、日程和按钮共用所选日期。留空时日历独立，日程用 default 组。"),"full");
    }
    if(k==="month"||k==="week"){
      section(t("日历交互"));
      prop("swipe",t("允许横滑翻页"),"checkbox",false,0,0,true);
      if(k==="month"){
        prop("showTitle",t("显示月份标题"),"checkbox",false,0,0,true);
        if(l.showTitle){
          const input=prop("titleFormat",t("标题格式"),"text","yyyy年M月",0,0,true);
          input.maxLength=80;
          const formats=el("select",box,null,"full");formats.disabled=!canEdit;
          formats.add(new Option(t("选择标题格式…"),""));
          for(const value of ["yyyy年M月","yyyy年MM月","yyyy / MM","yyyy年{完整月份}","MMMM yyyy","MMM yyyy","MM · yyyy"])
            formats.add(new Option(value,value));
          formats.onchange=()=>{if(formats.value){input.value=formats.value;input.oninput();formats.selectedIndex=0}};
          prop("titleSize",t("标题字号"),"number",19,6,120);
          prop("showArrows",t("切换月份箭头"),"checkbox",false,0,0,true);
          prop("showJump",t("跳转日期按钮"),"checkbox",false,0,0,true);
        }
      }
      el("small",box,t("预览时可横滑翻页。月份标题支持 yyyy、MM、M、MMMM 和 {完整月份}。"),"full");
    }
    if(["text","field","month","week","analog","progress","agenda"].includes(k)){
      section(t("文字与字段"));
      let source;
      if(k==="text")source=prop("text",t("文本内容"),"textarea","",0,0,true);
      if(k==="field"){
        source=prop("format",t("自定义格式"),"textarea",textSource(l),0,0,true);
        const {blinkColon,colonBlinkRate}=settings(k);
        const blink=prop("blinkColon",t(blinkColon[0]),"checkbox",blinkColon[2],0,0,true);
        const rate=prop("colonBlinkRate",t(colonBlinkRate[0]),colonBlinkRate[1],colonBlinkRate[2],0,0,true);
        const hint=el("small",box,t("仅时分、分秒之间的冒号闪烁。定格和图片导出时保持常亮。"),"full");
        function refreshBlink(){
          const show=hasTimeSeparators(l);
          blink.parentElement.hidden=!show;
          rate.parentElement.hidden=hint.hidden=!show||!blink.checked;
        }
        refreshBlink();
        source.addEventListener("input",refreshBlink);
        blink.addEventListener("change",refreshBlink);
        const weather=/^\{(逐日|逐时)(\d+)\.([^}]+)\}$/.exec(l.format||"");
        if(weather&&parseWeather(l.format.slice(1,-1))){
          const hourly=weather[1]==="逐时";
          const seq=el("select",el("label",box,t(hourly?"小时序号":"预报日序"),"full"));
          seq.disabled=!canEdit;seq.dataset.prop="forecastIndex";
          for(let i=1;i<=(hourly?24:7);i++)seq.add(new Option(String(i),String(i)));
          seq.value=weather[2];
          seq.onchange=()=>{
            const field=weather[1]+seq.value+"."+weather[3],value="{"+field+"}";
            rebase(l,value);l.format=value;l.field=field;l.name=field;changed();
          };
        }
        if(canEdit&&items.length===1)btn(box,t("插入 Tyme-Enhanced 字段"),()=>{
          const from=source.selectionStart,to=source.selectionEnd;
          const body=dialog("Tyme-Enhanced",t("点击字段插入到光标处，选区将被替换。"));
          tymePicker(body,previewTime(),key=>{
            const token="{"+key+"}";
            if(source.value.length-(to-from)+token.length>200)return toast(t("格式最多 200 个字符"));
            const next=source.value.slice(0,from)+token+source.value.slice(to);
            rebase(l,next);l.format=next;
            if(next===token){l.field=key;l.name=tymeLabel(tymeCatalog.get(key))}
            body.closest("dialog").close();changed();
          });
        },"secondary full").dataset.insertTyme="";
        const pick=el("select",box,null,"full");pick.add(new Option(t("插入动态字段…"),""));pick.disabled=!canEdit;
        for(const [group,list] of Object.entries(groups))for(const n of list)
          pick.add(new Option(parseWeather(n)?t(group)+" · "+t(parseWeather(n).name):t(n),n));
        pick.onchange=()=>{if(pick.value){l.format=((l.format||"")+(presets[pick.value]||"{"+pick.value+"}")).slice(0,200);changed()}};
        el("small",box,t("示例 HH:mm:ss · M月d日 EEEE · {宜}。点 ? 查看语法。"),"full");
      }
      const choices=Object.fromEntries(fonts.map(f=>[f,f]));
      for(const f of Object.values(cfg.files))if(f.mime.startsWith("font/"))choices[f.digest]=f.label;
      if(source&&items.length===1&&canEdit)runEditor(box,l,source,choices,canEdit);
      if(source){
        const role=prop("role",t("文字类别"),{...roles,auto:t("自动识别 · ")+t(roles[roleOf({...l,role:"auto"})])},"auto",0,0,true);
        source.addEventListener("input",()=>{role.options[0].text=t("自动识别 · ")+t(roles[roleOf({...l,role:"auto"})])});
        prop("motion",t("切换动画"),motions,"inherit");
        prop("overflow",t("内容溢出"),overflows,l.wrap?"wrap":"auto");
        if(l.overflow==="marquee"||k==="field"&&!l.wrap&&(!l.overflow||l.overflow==="auto")){
          prop("speed",t("速度 dp/s"),"number",40,10,120);
          prop("pause",t("停顿 ms"),"number",1000,0,5000);
          prop("gap",t("间隔 dp"),"number",24,8,96);
        }
      }
      prop("font",t("本图层推荐字体"),choices,"sans-serif",0,0,true);
      if(canEdit){
        btn(box,t("商店字体"),()=>$("shop-font").click(),"secondary");
        btn(box,t("本机字体"),()=>$("local-font").click(),"secondary");
      }
      if(["text","field"].includes(k)){
      prop("size",t("字号 dp"),"number",18,1,1200);prop("weight",t("字重"),[100,200,300,400,500,600,700,800,900],400);
      prop("spacing",t("字距"),"number",0,-30,100);prop("lineHeight",t("行高"),"number",1.25,.2,5).step=.05;
      prop("align",t("对齐"),{left:t("左对齐"),center:t("居中"),right:t("右对齐")},"center");prop("italic",t("斜体"),"checkbox");

      }else{
        const calendar=k==="month"||k==="week";
        if(calendar)prop("weekStart",t("每周起始"),{"0":t("周日"),"1":t("周一"),"6":t("周六")},1);
        if(calendar||k==="agenda")prop("size",t("字号 dp"),"number",calendar?14:15,1,1200);
        prop("weight",t("字重"),[100,200,300,400,500,600,700,800,900],calendar||k==="agenda"?500:600);
      }
    }

    if(k==="motif"){
      section(t("Material 形状"));
      const legacy=!isMaterialShape(l.motif);
      const choices=legacy?{...materialShapes,[l.motif||"bloom"]:t("旧版 · ")+t(settings(k).motif[1][l.motif||"bloom"])}:materialShapes;
      prop("motif",t("轮廓"),choices,"bloom",0,0,true);
      if(legacy){
        prop("petals",t("瓣数"),"number",12,3,36).step=1;
        prop("roundness",t("起伏 %"),"number",18,0,75);
      }
    }
    if(supportsSurface(k)){
      section(t("形状材质"));
      const picker=el("div",box,null,"surface-picker full");
      picker.setAttribute("role","group");picker.setAttribute("aria-label",t("形状材质"));
      const batch=unlocked().filter(item=>supportsSurface(item.kind));
      for(const [code,p] of Object.entries({none:{name:t("普通填充")},...surfaces})){
        if(code==="blur")continue;
        const choice=btn(picker,"",()=>{
          if(code!=="none"&&doc.layers.filter(item=>batch.includes(item)||(item.effect&&item.effect!=="none")).length>12)
            return toast(t("背景材质上限 12 层"));
          for(const item of batch)setEffect(item,code);
          changed();
        },"",t(p.name));
        choice.dataset.effect=code;choice.disabled=!canEdit;
        choice.setAttribute("aria-pressed",items.filter(item=>supportsSurface(item.kind)).every(item=>(item.effect==="blur"?"frost":item.effect||"none")===code));
        const chip=el("span",choice,"","swatch "+code);
        if(code==="none")chip.style.background=l.fill||doc.accent;
        el("span",choice,t(p.name));
      }
      if(l.effect&&l.effect!=="none"){
        if(["blur","frost"].includes(l.effect)){
          const recipes=el("div",box,null,"full recipes");
          for(const [key,label] of [["blur",t("高斯模糊")],["frost",t("毛玻璃")]]){
            const preset=btn(recipes,label,()=>{
              const {name,...params}=surfaces[key];
              for(const item of batch)if(["blur","frost"].includes(item.effect))
                Object.assign(item,{effect:"frost"},params);
              changed();
            },"secondary");
            preset.disabled=!canEdit;preset.dataset.recipe=key;
          }
        }
        if(l.effect==="acrylic"){
          prop("acrylicColor",t("亚克力颜色"),"color","#f3f3f3");
          prop("autoLuminosity",t("自动亮度"),"checkbox",true);
          if(l.autoLuminosity===false)range("luminosity",t("亮度混合"),72,0,100,"%");
          range("noise",t("颗粒强度"),2,0,20,"%");
        }
        btn(box,t("◐　材质对照"),()=>compareGlass(l),"secondary full").id="compare-glass";
        range("backdrop",t("背景高斯模糊"),12,0,64," dp");
        range("tint",t("着色强度"),15,0,100,"%");
        range("vibrancy",t("饱和度"),100,0,240,"%");
        range("rim",t("边缘高光"),50,0,100,"%");
        if(l.effect==="liquid"){
          range("bend",t("折射位移"),14,0,48," dp");
          range("thickness",t("边缘厚度"),12,1,80," dp");
          range("light",t("光线角度"),-55,-180,180,"°");
          const advanced=l.optics===2;
          if(canEdit){
            const change=btn(box,advanced?t("切回经典折射"):t("启用增强折射"),()=>{
              for(const item of unlocked().filter(a=>a.effect==="liquid")){
                if(advanced)clearOptics(item);
                else Object.assign(item,advancedDefaults);
              }
              changed();
            },"secondary full");
            change.dataset.action="toggle-optics";
          }
          if(advanced){
            if(canEdit){
              const choices=el("div",box,null,"full finishes");
              for(const [label,opts] of finishes){
                const button=btn(choices,t(label),()=>{
                  for(const item of unlocked().filter(a=>a.effect==="liquid"))
                    Object.assign(item,{optics:2},opts);
                  changed();
                },"",t(label)+" · "+t("光学参数，保留着色与光线方向"));
                button.dataset.finish=label;
              }
            }
            range("dispersion",t("色散"),20,0,100,"%");
            range("fresnel",t("菲涅尔反射"),40,0,100,"%");
            range("depth",t("径向深度"),30,0,100,"%");
            range("refIndex",t("折射率 × 100"),150,100,300,"");
            range("edgeCurve",t("边缘曲线"),100,25,300,"%");
            range("specular",t("镜面高光"),l.rim??85,0,200,"%");
            range("sharpness",t("高光锐度"),4,1,64,"");
            range("innerShade",t("内阴影"),Math.round((l.rim??85)*.14),0,100,"%");
            range("magnify",t("中心放大"),100,100,135,"%");
            el("small",box,t("色散沿折射方向分离色边。文字放在玻璃上层更清晰。"),"full");
          }
        }
        el("small",box,t("材质只采样下方图层。将面板叠在有颜色或纹理的区域，文字放在它上方。"),"full");
      }
    }
    if(k==="material"){
      section(t("旧版静态图层"));
      el("small",box,t("仅保留旧设计外观。可用新元素替换。"),"full");
    }
    if(["status","analog","month","week","progress","agenda"].includes(k)){
      section(t(names[k])+" · "+t("样式"));
      if(k==="progress")prop("weekStart",t("每周起始"),{"0":t("周日"),"1":t("周一"),"6":t("周六")},1);
      for(const [key,rule] of Object.entries(settings(k))){
        const [label,type,upper]=rule,v=fallback(rule,{accent:doc.accent,fill:doc.accent,...l});
        if(["swipe","showTitle","titleFormat","titleSize","showArrows","showJump"].includes(key))continue;
        if(type==="text"){prop(key,t(label),"text",t(v),0,0,true).maxLength=upper;continue}
        if(key==="hourHand")section(t("指针 · 以表盘半径为 100"));
        if(key==="showLunar")section(t("副行字段 · 按优先级或轮播"));
        if(key==="ticks")section(t("刻度"));
        if(key==="numerals")section(t("数字"));
        if(typeof type==="number")prop(key,t(label),"number",v,type,upper).step=wholeNumbers.includes(key)?1:.5;
        else prop(key,t(label),type==="bool"?"checkbox":type,v,0,0,k==="status");
      }
      if(k==="month"||k==="week")el("small",box,t("不轮播时优先显示节日、节气，再依次使用农历、干支、月相、生肖。空字段自动跳过。"),"full");
    }
    section(t("外观"));
    if(k==="control"){
      prop("fill",t("主题色"),"color",doc.accent);
    }else if(["image","video"].includes(k)){
      prop("fit",t("缩放"),{cover:t("裁切"),contain:t("完整"),stretch:t("拉伸")},"cover",0,0,true);
      if(k==="image"&&canEdit)btn(box,t("恢复原始尺寸和比例"),()=>{
        const img=media.get(l.asset);
        if(!img?.naturalWidth)return toast(t("素材解码失败 · ")+l.name);
        const scale=160/doc.dpi,w=rounded(img.naturalWidth*scale),h=rounded(img.naturalHeight*scale);
        if(w>16384||h>16384)return toast(t("原图超出尺寸限制"));
        l.x=clamp(rounded(l.x+(l.w-w)/2),-16384,16384);
        l.y=clamp(rounded(l.y+(l.h-h)/2),-16384,16384);
        Object.assign(l,{w:Math.max(1,w),h:Math.max(1,h),fit:"contain"});
        changed(true,[l.id]);
      },"secondary full");
    }
    else {
      if(l.effect==="acrylic")el("small",box,t("亚克力使用独立着色。切换材质后恢复原填充和渐变。"),"full");
      else if(l.gradient)gradientEditor(box,l,canEdit);
      else prop("fill",t("填充"),"color",doc.accent);
      if(canEdit&&l.effect!=="acrylic")btn(box,l.gradient?t("移除渐变"):t("＋ 渐变"),()=>{
        if(l.gradient){delete l.gradient;delete l.stops}else l.gradient="#ffffff";
        changed();
      },"secondary");
      if(l.gradient&&l.effect!=="acrylic")prop("angle",t("渐变角度"),"number",0,-360,360);
    }
    if(k!=="control"){
    if(["week","month","analog","progress","agenda"].includes(k))prop("accent",t("强调色"),"color",doc.accent);

    if(k==="polygon"||k==="star")prop("sides",t("边 / 角数"),"number",5,3,64);
    if(k==="arc"){prop("start",t("起始角"),"number",-90,-360,360);prop("sweep",t("扫过角度"),"number",230,1,360)}
    if(["rect","image","video","progress","material"].includes(k))prop("radius",t("圆角"),"number",0,0,4096);
    if(!["line","arc","ring","path","material","status"].includes(k))prop("stroke",t("描边"),"color","#000000");
    if(k!=="material"&&k!=="status")prop("strokeWidth",t("线宽"),"number",0,0,128);
    prop("shadow",t("阴影"),"number",0,0,80);range("blur",t("图层高斯模糊"),0,0,64," dp");
    }
    section(t("约束 · 画板选择锚点布局后生效"));
    prop("anchorX",t("水平"),{start:t("左"),center:t("居中"),end:t("右"),stretch:t("左右拉伸")},"center");
    prop("anchorY",t("垂直"),{start:t("顶"),center:t("居中"),end:t("底"),stretch:t("上下拉伸")},"center");
  }
  panel.parentNode.scrollTop=old;
}


function bounds(list){
  const x=Math.min(...list.map(l=>l.x)),y=Math.min(...list.map(l=>l.y));
  return {x,y,w:Math.max(...list.map(l=>l.x+l.w))-x,h:Math.max(...list.map(l=>l.y+l.h))-y};
}
const ratio=()=>screen.dpi/160*zoom;
function layout(){
  const {width:w,height:h,dpi}=screen;
  if(canvas.width!==w||canvas.height!==h){
    canvas.width=w;canvas.height=h;
  }
  Object.assign(sheet.style,{width:w*zoom+"px",height:h*zoom+"px",left:offset[0]+"px",top:offset[1]+"px"});
  $("zoom").textContent=Math.round(zoom*devicePixelRatio*100)+"%";
  $("caption").textContent=w+" × "+h+" px   ·   "+dpi+" dpi   ·   "+dims(screen).map(rounded).join(" × ")+" dp";
  render();
}
function fit(){
  zoom=Math.max(.02,Math.min((stage.clientWidth-80)/screen.width,(stage.clientHeight-95)/screen.height));
  offset=[(stage.clientWidth-screen.width*zoom)/2,(stage.clientHeight-screen.height*zoom)/2+7];layout();
}
function scale(z,x=stage.clientWidth/2,y=stage.clientHeight/2){
  z=clamp(z,.015,6);
  offset=[x-(x-offset[0])*z/zoom,y-(y-offset[1])*z/zoom];zoom=z;layout();
}
on("fit",fit);on("in",()=>scale(zoom*1.2));on("out",()=>scale(zoom/1.2));on("zoom",()=>scale(1/devicePixelRatio));
new ResizeObserver(fit).observe(stage);
stage.onwheel=e=>{
  e.preventDefault();
  const r=stage.getBoundingClientRect();scale(zoom*(e.deltaY>0?.88:1.14),e.clientX-r.left,e.clientY-r.top);
};
const coords=e=>{const r=sheet.getBoundingClientRect();return [(e.clientX-r.left)/ratio(),(e.clientY-r.top)/ratio()]};
let scheduled;
function scheduleRender(){
  scheduled??=requestAnimationFrame(render);
}
// Ticks use artboard pixels. Pan and zoom affect positions, never the labels.
let rulerStamp="";
document.addEventListener("appearancechange",render);
function drawRulers(){
  const show=$("ruler").checked&&!preview;
  const axes=[$("rulerX"),$("rulerY")];
  for(const axis of axes)axis.hidden=!show;
  if(!show)return;
  const span=[stage.clientWidth,stage.clientHeight];
  const dark=document.documentElement.dataset.theme==="dark";
  const stamp=[dark,zoom,...offset,screen.width,screen.height,...span,devicePixelRatio].join();
  if(stamp===rulerStamp)return;
  rulerStamp=stamp;
  const target=58/zoom,scale=10**Math.floor(Math.log10(target));
  const major=[1,2,5,10].find(f=>scale*f>=target)*scale,minor=major/5;
  axes.forEach((node,i)=>{
    const size=i?[21,span[1]]:[span[0],21];
    node.width=size[0]*devicePixelRatio;node.height=size[1]*devicePixelRatio;
    node.style.width=size[0]+"px";node.style.height=size[1]+"px";
    const c=node.getContext("2d");
    c.scale(devicePixelRatio,devicePixelRatio);
    c.fillStyle=dark?"#242738":"#fafbffff";c.fillRect(0,0,...size);
    c.font="10px system-ui";
    const origin=offset[i],end=i?screen.height:screen.width;
    const first=Math.floor(-origin/zoom/minor);
    for(let k=first;k*minor*zoom+origin<span[i];k++){
      const value=k*minor,u=Math.round(value*zoom+origin);
      if(u<21)continue;
      const tick=k%5?4:8;
      c.fillStyle=value>=0&&value<=end?(dark?"#eaebff":"#575c77"):(dark?"#a7aec9":"#70768d");
      if(i)c.fillRect(21-tick,u,tick,1);else c.fillRect(u,21-tick,1,tick);
      if(k%5===0){
        c.save();
        if(i){c.translate(10,u-3);c.rotate(-Math.PI/2)}
        else c.translate(u+3,11);
        c.fillText(String(Math.round(value)),0,0);c.restore();
      }
    }
    if(i){c.fillStyle=dark?"#cac0ff":"#6151ce";c.fillText("px",4,13)}
  });
}
function render(){
  cancelAnimationFrame(scheduled);scheduled=null;
  syncVideos();
  delete canvas.dataset.engine;
  const board=visibleBoard();
  const ghost=insertion?.visible?insertion.layer:null;
  draw(ctx,ghost?{...board,layers:[...board.layers,ghost]}:board,screen,previewTime(),media,
    !!ghost||drag?.type==="move"||drag?.type==="resize",undefined,preview?flow.frame():null,!$("time").value);
  flow.sync(ghost?{...board,layers:[...board.layers,ghost]}:board,screen,preview);
  $("flow-back").hidden=!preview||!flow.canBack;
  $("engine").textContent=canvas.dataset.engine?t("增强折射 · ")+canvas.dataset.engine:"";
  // Keep editing marks in viewport pixels, independent of the export canvas.
  const density=Math.min(2,devicePixelRatio);
  const ow=Math.round(stage.clientWidth*density),oh=Math.round(stage.clientHeight*density);
  if(overlay.width!==ow||overlay.height!==oh){overlay.width=ow;overlay.height=oh}
  guides.resetTransform();guides.clearRect(0,0,overlay.width,overlay.height);
  drawRulers();
  if(preview)return;
  const [w,h]=dims(screen),unit=1/ratio(),c=guides;
  c.setTransform(density*ratio(),0,0,density*ratio(),density*offset[0],density*offset[1]);
  const line=(x,y,a,b)=>{c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()};
  c.lineWidth=unit;
  if($("grid").checked&&8*ratio()>=3){
    c.strokeStyle="#8586a644";for(let x=0;x<w;x+=8)line(x,0,x,h);for(let y=0;y<h;y+=8)line(0,y,w,y);
  }
  c.strokeStyle="#815bff";c.fillStyle="#fff";c.lineWidth=unit*1.5;
  const list=ghost?[ghost]:selected().filter(l=>!l.hidden||outside(l,doc)).map(l=>adapt(l,doc,screen));
  for(const l of list){
    c.save();c.translate(l.x+l.w/2,l.y+l.h/2);c.rotate((l.rotation||0)*Math.PI/180);
    c.strokeRect(-l.w/2,-l.h/2,l.w,l.h);c.restore();
  }
  const handles=list.filter(l=>!l.locked&&!l.hidden);
  if(handles.length&&canDraw()&&!ghost){
    const b=bounds(handles);
    c.save();c.translate(b.x+b.w/2,b.y+b.h/2);
    if(handles.length===1)c.rotate((handles[0].rotation||0)*Math.PI/180);
    else c.strokeRect(-b.w/2,-b.h/2,b.w,b.h);
    for(const [u,v] of anchors){
      const x=b.w*(u-.5),y=b.h*(v-.5);
      c.fillRect(x-3*unit,y-3*unit,6*unit,6*unit);
      c.strokeRect(x-3*unit,y-3*unit,6*unit,6*unit);
    }
    c.restore();
  }
  if(drag?.type==="marquee")c.strokeRect(drag.x,drag.y,drag.dx||0,drag.dy||0);
  if(drag?.type==="pen"){
    c.beginPath();for(const p of drag.points)c.lineTo(...p);c.stroke();
  }
  c.strokeStyle="#ff407a";c.lineWidth=unit;
  for(const [axis,v] of snapLines)axis==="x"?line(v,0,v,h):line(0,v,w,v);
  if(drag?.matches?.length){
    c.lineWidth=2*unit;
    const box=bounds(handles);
    for(const {other} of drag.matches)if(other)c.strokeRect(other.x,other.y,other.w,other.h);
    c.strokeRect(box.x,box.y,box.w,box.h);
    const label=drag.matches.map(({len,value,other})=>(other?"= ":t("适合文字")+" ")+len.toUpperCase()+" "+rounded(value)).join(" · ");
    c.font=12*unit+"px system-ui";
    const width=c.measureText(label).width+14*unit;
    const x=clamp(box.x,(6-offset[0])*unit,(stage.clientWidth-6-offset[0])*unit-width);
    const y=clamp(box.y-30*unit,(6-offset[1])*unit,(stage.clientHeight-28-offset[1])*unit);
    c.fillStyle="#a41650";c.fillRect(x,y,width,22*unit);
    c.fillStyle="#fff";c.fillText(label,x+7*unit,y+15*unit);
  }
}
function refreshUI(){boardTabs();layers();inspect();render()}
function setTool(t){
  tool=t;
  for(const b of document.querySelectorAll("#tools button"))b.classList.toggle("active",b.id===tool);
  stage.style.cursor=tool==="pan"||space?"grab":tool==="pen"||tool==="brush"?"crosshair":"default";
}
for(const name of ["select","pen","pan"])on(name,()=>setTool(name));
function payload(e){try{return JSON.parse(e.dataTransfer.getData("application/x-mods"))}catch{return null}}
stage.ondragover=e=>e.preventDefault();
stage.ondrop=e=>{
  e.preventDefault();const d=payload(e);
  if(e.dataTransfer.files.length)upload(Array.from(e.dataTransfer.files),coords(e));
  else if(d?.kind)add(d,coords(e));
};
stage.ondblclick=()=>{const input=panel.querySelector("textarea");if(input){input.focus();input.select()}};
function hit(l,x,y){
  const a=(l.rotation||0)*Math.PI/180,dx=x-l.x-l.w/2,dy=y-l.y-l.h/2;
  return !l.hidden&&!l.locked&&(!outside(l,doc)||selection.includes(l.id))&&Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<=l.w/2+1&&
    Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<=l.h/2+1;
}

const anchors=[[0,0],[1,0],[0,1],[1,1],[.5,0],[.5,1],[0,.5],[1,.5]];
function resizeHandle(items,x,y){
  if(!items.length)return;
  const b=bounds(items),a=items.length===1?(items[0].rotation||0)*Math.PI/180:0;
  const cos=Math.cos(a),sin=Math.sin(a),dx=x-b.x-b.w/2,dy=y-b.y-b.h/2;
  const px=dx*cos+dy*sin+b.w/2,py=dy*cos-dx*sin+b.h/2;
  const pad=6/ratio();
  let best=Infinity,result;
  for(const [u,v] of anchors){
    const ex=Math.abs(px-b.w*u),ey=Math.abs(py-b.h*v);
    const distance=Math.hypot(ex,ey);
    if(distance<best&&distance<pad){best=distance;result={u,v}}
  }
  if(!result&&px>=0&&px<=b.w&&Math.min(py,b.h-py)>=-pad&&Math.min(py,b.h-py)<Math.min(pad,b.h/4))
    result={u:.5,v:py<b.h/2?0:1};
  if(!result&&py>=0&&py<=b.h&&Math.min(px,b.w-px)>=-pad&&Math.min(px,b.w-px)<Math.min(pad,b.w/4))
    result={u:px<b.w/2?0:1,v:.5};
  if(result)return {...result,b,cos,sin};
}
stage.onpointerdown=e=>{
  if(e.button===2||drag||flow.host.contains(e.target))return;
  stage.setPointerCapture(e.pointerId);
  const [x,y]=coords(e),items=unlocked().filter(l=>!l.hidden);
  const area=frame(doc,screen);
  const inside=x>=area.x&&y>=area.y&&x<=area.x+area.w&&y<=area.y+area.h;
  if(inside&&!editable&&!preview&&e.button===0&&!space){
    const l=doc.layers.slice().reverse().find(l=>hit({...adapt(l,doc,screen),locked:false},x,y));
    if(l){choose(l);return}
  }
  if(space||e.button===1||tool==="pan"||!canDraw()){
    drag={type:"pan",x:e.clientX,y:e.clientY,offset};return;
  }
  if(tool==="brush"){
    const target=doc.layers.slice().reverse().find(l=>hit(l,x,y));
    if(target){selection=[target.id];applyStyle([target]);if(!e.shiftKey)setTool("select")}
    return;
  }
  if(tool==="pen"){drag={type:"pen",points:[[x,y]]};return}
  const handle=resizeHandle(items,x,y);
  if(handle){
    const l=items[0];
    drag={type:"resize",x,y,...handle,items,orig:structuredClone(items),
      candidates:doc.layers.filter(other=>!other.hidden&&!items.includes(other)&&!outside(other,doc))};
    if(items.length===1&&["text","field"].includes(l.kind)){
      drag.text=measureTextLayer(l);
      if(handle.u===.5)drag.text.h=measureTextLayer(l,l.w).h;
    }
    return;
  }
  const l=doc.layers.slice().reverse().find(l=>hit(l,x,y));
  if(!l){
    if(!e.shiftKey)selection=[];
    drag={type:"marquee",x,y,initial:selection.slice()};refreshUI();return;
  }
  if(!selection.includes(l.id)||e.shiftKey)choose(l,e.shiftKey);
  const list=unlocked().filter(l=>!l.hidden);
  if(list.length)drag={type:"move",x,y,b:bounds(list),items:list,orig:structuredClone(list)};
};
function snap(axis,len,delta,size,b=drag.b){
  if($("grid").checked){
    const mark=Math.round((b[axis]+delta)/8)*8;
    snapLines.push([axis,mark]);return mark-b[axis];
  }
  const marks=[0,size/2,size];
  for(const l of doc.layers)if(!l.hidden&&(insertion||!selection.includes(l.id))&&!outside(l,doc))marks.push(l[axis],l[axis]+l[len]/2,l[axis]+l[len]);
  const pos=b[axis]+delta;
  let diff=5/ratio(),guide;
  for(const v of [pos,pos+b[len]/2,pos+b[len]]){
    for(const mark of marks)if(Math.abs(mark-v)<Math.abs(diff)){diff=mark-v;guide=mark}
  }
  if(guide==null)return delta;
  snapLines.push([axis,guide]);return delta+diff;
}
function snapSize(d,len,value,forward){
  const axis=len==="w"?"x":"y";
  let best=Math.min(12,6/ratio()),match;
  function consider(size,other){
    const distance=Math.abs(value-size);
    if(distance<best){best=distance;match={len,value:size,other}}
  }
  if(d.text)consider(d.text[len]);
  for(const l of d.candidates)consider(l[len],l);
  if(match){d.matches.push(match);return match.value}
  if(!$("grid").checked||d.sin)return value;
  const start=d.b[axis]+(forward?0:d.b[len]);
  const sign=forward?1:-1;
  return Math.max(1,sign*(Math.round((start+sign*value)/8)*8-start));
}
stage.onpointermove=e=>{
  const d=drag;
  if(!d){
    if(canDraw()&&tool==="select"&&!space){
      const handle=resizeHandle(unlocked().filter(l=>!l.hidden),...coords(e));
      if(!handle)stage.style.cursor="default";
      else{
        const angle=Math.atan2(handle.v-.5,handle.u-.5)+Math.atan2(handle.sin,handle.cos);
        stage.style.cursor=["ew","nwse","ns","nesw"][(Math.round(angle*4/Math.PI)+8)%4]+"-resize";
      }
    }
    return;
  }
  if(d.type==="pan"){
    offset=[d.offset[0]+e.clientX-d.x,d.offset[1]+e.clientY-d.y];layout();return;
  }
  const [x,y]=coords(e);let dx=x-d.x,dy=y-d.y;snapLines=[];
  if(d.type==="pen"){if(d.points.length<2000)d.points.push([x,y])}
  if(d.type==="marquee"){
    d.dx=dx;d.dy=dy;
    selection=[...new Set([...d.initial,...doc.layers.filter(l=>!l.hidden&&!l.locked&&l.x>=Math.min(d.x,x)&&
      l.y>=Math.min(d.y,y)&&l.x+l.w<=Math.max(d.x,x)&&l.y+l.h<=Math.max(d.y,y)).map(l=>l.id)])];
  }
  if(d.type==="move"){
    if($("snap").checked&&!e.altKey){
      const [w,h]=dims(doc);dx=snap("x","w",dx,w);dy=snap("y","h",dy,h);
    }
    d.items.forEach((l,i)=>{l.x=rounded(d.orig[i].x+dx);l.y=rounded(d.orig[i].y+dy)});
  }
  if(d.type==="resize"){
    const {b,u,v,cos,sin}=d;
    const sx=2*u-1,sy=2*v-1;
    let w=clamp(b.w+sx*(dx*cos+dy*sin),1,16384),h=clamp(b.h+sy*(dy*cos-dx*sin),1,16384);
    d.matches=[];
    if($("snap").checked&&!e.altKey){
      if(sx)w=snapSize(d,"w",w,u);
      if(sy&&!(e.shiftKey&&sx))h=snapSize(d,"h",h,v);
    }
    if(e.shiftKey&&sx&&sy)h=clamp(w*b.h/b.w,1,16384);
    // Rotate the centre displacement to keep the opposite edge stationary.
    const cx=(w-b.w)*sx/2,cy=(h-b.h)*sy/2;
    const left=b.x+(b.w-w)/2+cos*cx-sin*cy,top=b.y+(b.h-h)/2+sin*cx+cos*cy;
    d.items.forEach((l,i)=>{
      const o=d.orig[i];
      l.x=clamp(rounded(left+(o.x-b.x)*w/b.w),-16384,16384);
      l.y=clamp(rounded(top+(o.y-b.y)*h/b.h),-16384,16384);
      if(sx)l.w=clamp(rounded(o.w*w/b.w),1,16384);
      if(sy)l.h=clamp(rounded(o.h*h/b.h),1,16384);
    });
  }
  scheduleRender();
};
stage.onpointercancel=cancelGesture;
function cancelGesture(){
  if(!drag)return;
  drag.items?.forEach((l,i)=>Object.assign(l,drag.orig[i]));
  if(drag.type==="marquee")selection=drag.initial;
  drag=null;snapLines=[];refreshUI();
}
stage.onpointerup=()=>{
  const d=drag;if(!d)return;
  drag=null;snapLines=[];
  if(d.type==="pen"&&d.points.length>1&&doc.layers.length<160){
    const b=bounds(d.points.map(([x,y])=>({x,y,w:1,h:1})));
    doc.layers.push({...b,kind:"path",id:id(),fill:doc.accent,strokeWidth:3,
      points:d.points.map(([x,y])=>[(x-b.x)/b.w,(y-b.y)/b.h])});selection=[doc.layers.at(-1).id];
  }
  if(d.type!=="pan")changed();
};
window.onkeydown=e=>{
  if(flow.modal)return;
  if(preview&&e.key==="Escape"&&flow.back()){e.preventDefault();return}
  if(preview&&flow.host.contains(e.target)&&e.key!=="Escape")return;
  if(insertion){if(e.key==="Escape")clearInsertion();return}
  if(drag){
    if(e.key==="Escape")cancelGesture();
    return;
  }
  if(layerDrag){
    if(e.key==="Escape"){e.preventDefault();endLayerPress(null,false)}
    return;
  }
  if($("modal").open||e.target.closest?.(".mods-trigger,.mods-pop,.mods-confirm"))return;
  const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
  if(ctrl&&key==="s"){e.preventDefault();save();return}
  if(/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;
  if(key==="escape"){if(preview)$("preview").click();else {selection=[];setTool(canDraw()?"select":"pan");refreshUI()}return}
  if(key===" "){space=true;setTool(tool);e.preventDefault();return}
  if(key==="0"){fit();return}
  if(!canDraw())return;
  if(ctrl){
    if(key==="z")e.shiftKey?travel(future,history):travel(history,future);
    else if(key==="y")travel(future,history);
    else if(key==="a"){selection=doc.layers.filter(l=>!l.hidden&&!l.locked).map(l=>l.id);refreshUI()}
    else if(key==="x")cut();
    else if(key==="["||key==="]")extreme(key==="]");
    else if((e.altKey||e.shiftKey)&&key==="c")copyStyle();
    else if((e.altKey||e.shiftKey)&&key==="v")applyStyle();
    else if(key==="c"||key==="d"){clipboard=structuredClone(selected());if(key==="d")paste()}
    else if(key==="v")paste();
    else return;
  }else if(key==="b")brush();
  else if(["v","p","h"].includes(key))setTool(({v:"select",p:"pen",h:"pan"})[key]);
  else if(key==="delete"||key==="backspace")remove();
  else if(key==="["||key==="]")reorder(key==="]"?1:-1);
  else if(key.startsWith("arrow")){
    const n=e.shiftKey?10:1;
    for(const l of unlocked()){l.x+=key==="arrowleft"?-n:key==="arrowright"?n:0;l.y+=key==="arrowup"?-n:key==="arrowdown"?n:0}
    changed();
  }else return;
  e.preventDefault();
};
window.onkeyup=e=>{if(e.key===" "){space=false;setTool(tool)}};
window.onblur=()=>{cancelGesture();clearInsertion();space=false;setTool(tool);if(layerDrag)endLayerPress(null,false)};
$("ruler").onchange=$("grid").onchange=$("time").oninput=render;
palette();tab(editable?"insert":"layers");assets();setTool(tool);fit();refreshUI();
if(editable)updateSave();
if(!("filter" in ctx))toast(t("此浏览器不支持画布高斯模糊，建议改用新版 Chrome 或 Edge 预览和导出。"));
let last=0;
function tick(now){
  const live=!$("time").value;
  const board=visibleBoard();
  const active=live&&canvas.dataset.textMoving||board.layers.some(l=>!l.hidden&&(l.kind==="video"||(live&&(l.kind==="analog"||l.format?.includes("SSS"))))&&!outside(l,board));
  if(!document.hidden&&!drag&&(active||live)&&frameDue(canvas,now,last,active)){render();last=now}
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
