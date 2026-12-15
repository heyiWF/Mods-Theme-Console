import "./icons.js";
import {t} from "./i18n.js";
import {confirmAction} from "./controls.js";
document.querySelectorAll("form[data-confirm]").forEach(form => {
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(await confirmAction(form.dataset.confirm))HTMLFormElement.prototype.submit.call(form);
  });
});
const el = id => document.getElementById(id);
const form = el("editor");
if (form) editor();

function editor() {
  const clock = form.dataset.product === "clockmods";
  const stored = JSON.parse(form.dataset.slots);
  const templates = clock ? {
    "ultimate.orbit":t("时钟 · 轨道"),"ultimate.dual_blocks":t("时钟 · 双块"),"ultimate.bubbles":t("时钟 · 气泡"),
    "ultimate.blend":t("时钟 · 混合"),"ultimate.ribbon":t("时钟 · 丝带"),
    "calendar.graphite":t("日历 · 石墨"),"calendar.carbon":t("日历 · 碳素"),"calendar.paper":t("日历 · 纸张"),
    "calendar.agenda":t("日历 · 周历"),"calendar.poster":t("日历 · 海报")
  } : {"illustration.v1":t("插画月历"),"photo.v1":t("照片台历"),"golden.v1":t("黄页台历"),
    "good-day.v1":t("字体日历"),"verse.v1":t("竖排文句"),"almanac.v1":t("复古黄历"),
    "hanging.v1":t("悬挂日历"),"traditional.v1":t("手撕通胜"),"canton.v1":t("岭南通胜"),
    "auspicious.v1":t("经典皇历"),"peitaiyi.v1":t("电子老黄历")};
  const initial = JSON.parse(form.dataset.theme);
  let manifest, dirty = false, nextFont = 0;
  const colors = clock ? {
    background:t("背景"),panel:t("面板"),accent:t("强调色"),backgroundStart:t("渐变起点"),backgroundEnd:t("渐变终点"),
    panelStroke:t("边框"),text:t("正文"),secondary:t("辅助文字"),day:t("日号"),weekday:t("星期"),weatherIcon:t("天气图标"),
    forecastIcon:t("预报图标"),today:t("今天"),todayFill:t("今天背景"),restBadge:t("休息日"),workBadge:t("工作日"),
    weekend:t("周末"),suitable:t("宜"),avoid:t("忌"),selectionFill:t("选中背景"),selectionStroke:t("选中边框")
  } : {backdrop:t("背景"),paper:t("纸张"),chrome:t("标题与控件")};
  const message = text => {
    el("error").hidden = !text;
    el("error").textContent = text;
    if (text) el("error").scrollIntoView({block:"center"});
  };
  const node = (tag, text, cls) => {
    const item = document.createElement(tag);
    if (text) item.textContent = t(text);
    if (cls) item.className = cls;
    return item;
  };
  function choice(list, value) {
    const select = node("select");
    Object.entries(list).forEach(([k,v]) => select.add(new Option(v,k)));
    select.value = String(value);
    return select;
  }
  function input(type, value) {
    const item = node("input");
    item.type = type;
    if (type === "checkbox") item.checked = !!value;
    else if (value != null) item.value = value;
    return item;
  }
  function addOption(group, key, title, kind, fallback, choices) {
    const label = node("div", null, "option");
    const enabled = input("checkbox", Object.hasOwn(manifest[group] || {}, key));
    const value = enabled.checked ? manifest[group][key] : fallback;
    const caption = node("label",title);
    caption.prepend(enabled);
    const field = kind === "bool" ? choice({true:t("开启"),false:t("不启用")},value) :
      kind === "select" ? choice(choices,value) : input(kind === "number" ? "number" : "text",value);
    field.setAttribute("aria-label",title);
    if (kind === "number") { field.min=0; field.max=key==="cornerRadiusDp" ? 48 : 100; }
    const controls = node("div",null,"row");
    const gate = () => {
      controls.querySelectorAll("input,select").forEach(n => n.disabled = !enabled.checked);
      field.required = enabled.checked;
    };
    if (kind === "color") {
      const sample = input("color","#"+value.slice(-6));
      sample.setAttribute("aria-label",title+t("取色"));
      field.pattern = "#[0-9a-fA-F]{8}";
      sample.oninput = () => {field.value = ("#" + field.value.slice(1,3) + sample.value.slice(1)).toUpperCase();};
      field.oninput = () => { if (/^#[0-9a-f]{8}$/i.test(field.value)) sample.value="#"+field.value.slice(-6); };
      controls.append(sample);
    }
    controls.append(field);
    label.append(caption,controls);
    label.read = result => {
      if (!enabled.checked) return;
      result[group] ??= {};
      result[group][key] = kind === "bool" ? field.value==="true" : kind==="number" ? +field.value : field.value;
    };
    enabled.onchange = gate;
    gate();
    el("styles").append(label);
  }
  function upload(slot, accept) {
    const file = input("file");
    file.accept = accept;
    file.name = slot;
    const block = node("label",stored.includes(slot) ? t("已保存素材，可重新上传替换") : t("选择文件"));
    block.append(file);
    return block;
  }
  function addFont(font = {}) {
    const box = el("fontList");
    if (box.children.length >= 8) return message(t("每个主题最多 8 个字体"));
    const row = node("div", null, "font");
    const id = input("text",font.id || "face-"+(++nextFont));
    const title = input("text",font.title || "");
    id.placeholder=t("字体 ID"); title.placeholder=t("显示名称");
    id.required=title.required=true;
    const file=upload("font."+id.value,".ttf,.otf");
    const remove=node("button",t("移除"),"link red");
    remove.type="button";
    remove.onclick=()=>{row.remove();refresh();};
    row.read=()=> {
      file.querySelector("input").name="font."+id.value;
      return {id:id.value,title:title.value};
    };
    row.append(id,title,file,remove);
    box.append(row);
  }
  function drawOptions() {
    el("styles").replaceChildren();
    el("image").replaceChildren();
    el("fonts").replaceChildren();
    const digital = manifest.renderer.startsWith("ultimate.");
    const schema = +el("schemaVersion").value;
    for (const [key,title] of Object.entries(colors)) {
      if (clock && (digital ? !["background","panel","accent"].includes(key) : key==="background")) continue;
      const base = {accent:"#FF7563EE",background:"#FF202442",panel:"#FF383A61",
        backdrop:"#FFEAE9FF",chrome:"#FF343455",text:"#FF21243C"}[key] || "#FFF7F7FA";
      addOption(clock ? "options" : "surfaces",key,title,"color",base);
    }
    if (clock) {
      if (digital) {
        for (const [key,title,kind,val] of [["blur",t("高斯模糊"),"bool",false],["cardShadow",t("卡片阴影"),"bool",true],
            ["blurStrength",t("模糊强度"),"number",50],["blurBrightness",t("模糊亮度"),"number",50]])
          addOption("options",key,title,kind,val);
      } else addOption("options","cornerRadiusDp",t("圆角 dp"),"number",12);
      return;
    }
    addOption("surfaces","darkSystemBarIcons",t("深色系统栏图标"),"bool",true);
    const hasImage=["photo.v1","illustration.v1"].includes(manifest.renderer);
    el("assets").hidden = !hasImage && schema < 2;
    if (hasImage) {
      addOption("defaults","fill",t("图片填充"),"select","crop",{crop:t("等比填充"),fit:t("完整显示"),stretch:t("拉伸")});
      const label=node("label",t("附带图片，最大 8 MiB"));
      const toggle=input("checkbox",manifest.imageAsset);
      toggle.id="withImage"; label.prepend(toggle);
      const block=upload("image","image/png,image/jpeg,image/webp");
      const gate=()=>{block.hidden=!toggle.checked; block.querySelector("input").disabled=!toggle.checked;};
      toggle.onchange=gate; gate();
      el("image").append(label,block);
    }
    if (schema>=2) {
      const label=node("label",t("默认字体 ID"));
      const field=input("text",manifest.defaults?.font || "template");
      field.id="defaultFont"; label.append(field);
      const box=node("div"); box.id="fontList";
      const button=node("button",t("＋ 添加字体")); button.type="button";button.onclick=()=>{addFont();refresh();};
      el("fonts").append(label,box,button);
      for (const font of manifest.fonts || []) addFont(font);
    }
    if (schema>=3) {
      addOption("defaults","page_animation",t("翻页动画"),"bool",true);
      addOption("defaults","interactive",t("交互日历"),"bool",false);
      if (["canton.v1","peitaiyi.v1","auspicious.v1","traditional.v1"].includes(manifest.renderer))
        addOption("defaults","festive",t("节日特别版式"),"bool",true);
    }
  }
  function read() {
    const m={};
    for (const key of ["id","title","author","version","renderer","schemaVersion"])
      m[key]=["version","schemaVersion"].includes(key) ? +el(key).value : el(key).value.trim();
    if (clock) m.options={};
    for (const option of el("styles").children) option.read(m);
    if (el("withImage")?.checked) m.imageAsset=true;
    if (el("fontList")) {
      m.fonts=[...el("fontList").children].map(row=>row.read());
      if (el("defaultFont").value && el("defaultFont").value!=="template") {
        m.defaults ??= {};
        m.defaults.font=el("defaultFont").value;
      }
    }
    return m;
  }
  function refresh() {
    const m=read();
    if (!dirty) el("json").value=JSON.stringify(m,null,2);
    const preview=el("preview");
    const opts=m.options || m.surfaces || {};
    const digital=m.renderer.startsWith("ultimate.");
    const rgb=(str,base)=>/^#[0-9a-f]{8}$/i.test(str) ? "#"+str.slice(-6) : base;
    preview.style.backgroundColor=rgb(opts.background||opts.backgroundStart||opts.backdrop,digital?"#202442":"#EAE9FF");
    preview.style.color=rgb(opts.accent||opts.chrome,digital?"#D7DCFF":"#343455");
    preview.textContent=digital?"10:08":"18";
    preview.dataset.label=digital?t("星期五 · 06 / 18"):t("六月  ·  星期五");
  }
  function load(m) {
    if (!m || !Object.hasOwn(templates,m.renderer) || !(clock?[1]:[1,2,3]).includes(m.schemaVersion))
      throw Error(t("模板或规范版本与当前应用不匹配"));
    if (form.elements.source.value && (m.id!==initial.id || m.renderer!==initial.renderer))
      throw Error(t("更新已有主题时不能更换 ID 或模板"));
    if (m.fonts && (!Array.isArray(m.fonts) || m.fonts.length>8)) throw Error(t("字体目录格式错误"));
    if (Object.keys(m).some(k => !["id","version","title","author","renderer","schemaVersion",...(clock?
      ["options"]:["surfaces","defaults","fonts","imageAsset"])].includes(k))) throw Error(t("含未知字段，请核对文件"));
    manifest=m;
    for (const key of ["id","title","author","version","renderer","schemaVersion"]) el(key).value=m[key]??"";
    drawOptions();
    dirty=false;
    refresh();
    const rendered=read();
    for (const group of ["defaults","surfaces","options"]) {
      const missing=Object.keys(m[group]||{}).filter(k=>!Object.hasOwn(rendered[group]||{},k) && !(k==="font" && m[group][k]==="template"));
      if (missing.length) throw Error(t("模板未支持这些字段 ")+missing.join(", "));
    }
    message("");
  }
  for (const [key,title] of Object.entries(templates)) el("renderer").add(new Option(title,key));
  for (const value of clock?[1]:[1,2,3]) el("schemaVersion").add(new Option("v"+value,value));
  load(initial || {id:clock?"remote.clock.":"remote.calendar.",schemaVersion:clock?1:3,version:1,
    renderer:clock?"ultimate.orbit":"illustration.v1",title:"",author:""});
  form.addEventListener("input",e=>{
    if (e.target===el("json")) {dirty=true;return;}
    if (e.target!==el("import")) refresh();
  });
  for (const key of ["renderer","schemaVersion"]) el(key).onchange=()=>{
    const m=read();
    if (clock) m.id=m.id.replace(/^remote\.(clock|calendar)\./,m.renderer.startsWith("ultimate.")?"remote.clock.":"remote.calendar.");
    if (form.querySelector("input[type=file][name]") && [...form.querySelectorAll("input[type=file][name]")].some(i=>i.files.length))
      message(t("切换模板或版本后请重新选择素材"));
    manifest=m; el("id").value=m.id; drawOptions();refresh();
  };
  function apply(text) {try { load(JSON.parse(text)); } catch (e) {dirty=true;el("json").value=text;message(e.message);}}
  el("apply").onclick=()=>apply(el("json").value);
  el("import").onchange=async e=>{
    const file=e.target.files[0];
    if (file) file.size>32768?message(t("JSON 超出 32 KiB")):apply(await file.text());
    e.target.value="";
  };
  el("export").onclick=()=>{
    const url=URL.createObjectURL(new Blob([el("json").value],{type:"application/json"}));
    const a=node("a");a.href=url;a.download="theme.json";a.click();URL.revokeObjectURL(url);
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if (dirty) return message(t("请先应用已编辑的 JSON"));
    const btn=form.querySelector(".primary");
    btn.disabled=true;
    try {
      const m=read(),body=new FormData(form);
      body.set("manifest",JSON.stringify(m));
      const response=await fetch(form.action,{method:"POST",body});
      if (response.redirected) {location.assign(response.url);return;}
      if (response.status===413) throw Error(t("文件超出上传限制"));
      if (!response.headers.get("Content-Type")?.includes("application/json")) throw Error(t("保存失败，请刷新页面后重试"));
      const result=await response.json();
      if (response.ok) location.assign(result.url);
      else message(result.error);
    } catch(error) { message(error.message); }
    finally {btn.disabled=false;}
  };
}
