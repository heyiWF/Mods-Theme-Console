import {t,locale} from "./i18n.js";

// Keep the original form controls for validation, submission and app events.
// The offline Android player has no toolbar and does not load this module.
if(!document.querySelector('link[href$="/controls.css"]')){
  const sheet=document.createElement("link");
  sheet.rel="stylesheet";sheet.href=new URL("./controls.css",import.meta.url);
  document.head.append(sheet);
}
const selector='select,input[type="file"]:not([hidden]):not(#open),input[type="color"],input[type="datetime-local"]';
const triggers=new WeakMap();
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function node(parent,tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;
  if(text!==undefined)el.textContent=text;
  parent.append(el);
  return el;
}
function button(parent,label,action,cls=""){
  const b=node(parent,"button",cls,label);
  b.type="button";b.onclick=action;
  return b;
}
export function confirmAction(message){
  return new Promise(resolve=>{
    const box=node(document.body,"dialog","mods-confirm");
    box.setAttribute("aria-labelledby","mods-question");
    node(box,"p","",message).id="mods-question";
    const row=node(box,"div","");
    button(row,t("取消"),()=>box.close());
    button(row,t("确认"),()=>box.close("ok"),"mods-ok");
    box.onclose=()=>{box.remove();resolve(box.returnValue==="ok")};
    box.showModal();
  });
}
function emit(field,name){
  field.dispatchEvent(new Event(name,{bubbles:true}));
  refresh(field);
}
function refresh(field){
  const b=triggers.get(field);
  if(!b)return;
  const choice=field.tagName==="SELECT",color=field.type==="color";
  const label=field.getAttribute("aria-label")||field.labels?.[0]?.firstChild?.nodeValue?.trim();
  const value=choice?field.selectedOptions[0]?.label||t("无可用选项"):
    field.type==="file"?field.files[0]?.name||t("选择文件"):color?field.value.toUpperCase():field.value.replace("T"," ")||t("选择日期和时间");
  if(field.validity.valid)b.removeAttribute("aria-invalid");
  if(b.lastChild.textContent!==value)b.lastChild.textContent=value;
  if(color)b.firstChild.style.backgroundColor=field.value;
  b.setAttribute("aria-label",label?label+" · "+value:value);
  b.disabled=field.matches(":disabled");
  b.title=value;
}
let current;
function close(focus=true,cancel=false){
  if(!current)return;
  const {pop,trigger,finish}=current;
  current=null;
  trigger.setAttribute("aria-expanded","false");
  pop.remove();
  finish?.(cancel);
  if(focus&&trigger.isConnected)trigger.focus({preventScroll:true});
}
function position(){
  if(!current)return;
  const {pop,trigger}=current;
  if(!trigger.isConnected)return close(false);
  const r=trigger.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
  const side=trigger.closest("#inspector")?.getBoundingClientRect();
  if(side&&side.left>w+24){
    pop.style.left=side.left-w-10+"px";
    pop.style.top=clamp(r.top+(r.height-h)/2,8,innerHeight-h-8)+"px";
    return;
  }
  pop.style.left=clamp(r.left,8,innerWidth-w-8)+"px";
  const top=r.bottom+8+h<=innerHeight||r.top<h+8?r.bottom+8:r.top-h-8;
  pop.style.top=clamp(top,8,innerHeight-h-8)+"px";
}
function open(field,trigger){
  const same=current?.trigger===trigger;
  close();
  if(same||trigger.disabled)return;
  const pop=node(field.closest("dialog")||document.body,"div","mods-pop");
  pop.id="mods-menu";pop.setAttribute("role","dialog");
  pop.setAttribute("aria-label",trigger.getAttribute("aria-label"));
  current={pop,trigger};
  trigger.setAttribute("aria-expanded","true");
  const build=field.tagName==="SELECT"?choices:field.type==="color"?colors:dates;
  const focus=build(pop,field);
  if(pop.showPopover){pop.popover="manual";pop.showPopover()}
  position();
  (focus||pop.querySelector("button,input"))?.focus({preventScroll:true});
  pop.querySelector('[aria-selected="true"]')?.scrollIntoView({block:"nearest"});
}
document.addEventListener("pointerdown",e=>{
  if(current&&!current.pop.contains(e.target)&&!current.trigger.contains(e.target))close(false);
},true);
document.addEventListener("focusin",e=>{
  if(current&&!current.pop.contains(e.target)&&!current.trigger.contains(e.target))close(false);
});
document.addEventListener("keydown",e=>{
  if(!current)return;
  if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();close(true,true)}
  else if(e.key==="Tab"&&current.pop.contains(e.target)){
    const items=[...current.pop.querySelectorAll("button:not(:disabled),input,[tabindex='0']")];
    if(e.target===(e.shiftKey?items[0]:items.at(-1))){
      e.preventDefault();close();
    }
  }
},true);
window.addEventListener("resize",position);
document.addEventListener("scroll",e=>{if(current&&!current.pop.contains(e.target))position()},true);
document.addEventListener("close",e=>{if(current&&e.target.contains(current.trigger))close(false)},true);

function choices(pop,field){
  pop.style.minWidth=Math.min(innerWidth-16,Math.max(185,current.trigger.offsetWidth))+"px";
  const filter=field.options.length>8?node(pop,"input","mods-search"):null;
  const list=node(pop,"div","mods-list");
  list.setAttribute("role","listbox");
  list.setAttribute("aria-label",t("选项"));
  let rows=[],cursor=-1;
  function highlight(i){
    rows[cursor]?.classList.remove("pointed");
    cursor=i;
    rows[i]?.classList.add("pointed");
    rows[i]?.scrollIntoView({block:"nearest"});
  }
  function fill(){
    list.replaceChildren();rows=[];cursor=-1;
    const q=filter?.value.toLocaleLowerCase().trim()||"";
    for(const option of field.options){
      if(option.hidden||!option.label.toLocaleLowerCase().includes(q))continue;
      const b=button(list,option.label,()=>{
        close();
        if(field.selectedIndex===option.index)return;
        field.selectedIndex=option.index;
        emit(field,"input");emit(field,"change");
      });
      b.dataset.value=option.value;
      b.setAttribute("role","option");b.setAttribute("aria-selected",String(option.selected));
      b.disabled=option.matches(":disabled");
      if(b.disabled)continue;
      if(option.selected)cursor=rows.length;
      rows.push(b);
      b.onfocus=()=>highlight(rows.indexOf(b));
    }
    if(!list.children.length)node(list,"small","",t("无可用选项"));
    if(rows.length)highlight(Math.max(cursor,0));
  }
  if(filter){
    filter.placeholder=t("搜索选项");filter.setAttribute("aria-label",filter.placeholder);
    filter.oninput=fill;
  }
  pop.onkeydown=e=>{
    const dir={ArrowDown:1,ArrowUp:-1}[e.key];
    if(dir&&rows.length){
      e.preventDefault();highlight((cursor+dir+rows.length)%rows.length);
      if(e.target!==filter)rows[cursor].focus({preventScroll:true});
    }else if(e.key==="Enter"&&e.target===filter){
      e.preventDefault();rows[cursor]?.click();
    }
  };
  fill();
  return filter||rows[cursor];
}

function rgb(h,s,v){
  const channel=n=>{
    const k=(n+h/60)%6;
    return Math.round(255*v*(1-s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,"0");
  };
  return "#"+channel(5)+channel(3)+channel(1);
}
function colors(pop,field){
  pop.classList.add("mods-colors");
  const original=field.value;
  const plane=node(pop,"div","mods-sv"),knob=node(plane,"i","");
  plane.tabIndex=0;plane.setAttribute("role","group");plane.setAttribute("aria-label",t("饱和度与明度"));
  const hue=node(pop,"input","mods-hue");
  hue.type="range";hue.min=0;hue.max=360;hue.setAttribute("aria-label",t("色相"));
  const row=node(pop,"div","mods-inline"),chip=node(row,"i","mods-chip"),hex=node(row,"input","mods-hex");
  hex.maxLength=7;hex.spellcheck=false;hex.setAttribute("aria-label","HEX");
  button(row,t("确定"),()=>close(),"mods-ok");
  let h=0,s,v;
  function paint(preview=true){
    const value=rgb(h,s,v);
    chip.style.backgroundColor=hex.value=value.toUpperCase();
    hex.removeAttribute("aria-invalid");
    hue.value=h;plane.style.backgroundColor=rgb(h,1,1);
    knob.style.left=s*100+"%";knob.style.top=(1-v)*100+"%";
    plane.title=Math.round(s*100)+"% / "+Math.round(v*100)+"%";
    if(preview&&field.value!==value){field.value=value;emit(field,"input")}
  }
  function from(value,preview=true){
    const [r,g,b]=value.slice(1).match(/../g).map(n=>parseInt(n,16)/255);
    v=Math.max(r,g,b);
    const d=v-Math.min(r,g,b);
    s=v?d/v:0;
    if(d)h=60*((v===r?(g-b)/d+6:v===g?(b-r)/d+2:(r-g)/d+4)%6);
    paint(preview);
  }
  function move(e){
    const r=plane.getBoundingClientRect();
    s=clamp((e.clientX-r.left)/r.width,0,1);v=1-clamp((e.clientY-r.top)/r.height,0,1);
    paint();
  }
  plane.onpointerdown=e=>{plane.setPointerCapture(e.pointerId);move(e)};
  plane.onpointermove=e=>{if(plane.hasPointerCapture(e.pointerId))move(e)};
  plane.onkeydown=e=>{
    if(!e.key.startsWith("Arrow"))return;
    e.preventDefault();
    const step=e.shiftKey ? .1 : .01;
    s=clamp(s+step*({ArrowLeft:-1,ArrowRight:1}[e.key]||0),0,1);
    v=clamp(v+step*({ArrowDown:-1,ArrowUp:1}[e.key]||0),0,1);
    paint();
  };
  hue.oninput=()=>{h=+hue.value;paint()};
  hex.oninput=()=>{
    const valid=/^#?[a-f\d]{6}$/i.test(hex.value);
    hex.setAttribute("aria-invalid",String(!valid));
    if(valid)from("#"+hex.value.slice(-6));
  };
  hex.onkeydown=e=>{if(e.key==="Enter"&&hex.getAttribute("aria-invalid")!=="true")close()};
  const palette=node(pop,"div","mods-swatches");
  for(const color of [original,"#ffffff","#262841","#6956ee","#3485fa","#1db999","#f8b345","#f36870"]){
    const b=button(palette,"",()=>from(color));
    b.title=color;b.setAttribute("aria-label",color);b.style.backgroundColor=color;
  }
  current.finish=cancel=>{
    if(field.value===original)return;
    if(cancel){field.value=original;emit(field,"input")}
    else emit(field,"change");
  };
  from(original,false);
  return hex;
}

const pad=n=>String(n).padStart(2,"0");
function dates(pop,field){
  pop.classList.add("mods-dates");
  const dateKey=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");
  const today=new Date(),min=field.min.slice(0,10),max=field.max.slice(0,10);
  let selected=field.value?new Date(field.value):today;
  let month=new Date(selected.getFullYear(),selected.getMonth(),1);
  const header=node(pop,"div","mods-inline");
  function shift(n){month.setMonth(month.getMonth()+n);draw()}
  const prev=button(header,"‹",()=>shift(-1)),year=node(header,"input","mods-year"),title=node(header,"strong",""),
    next=button(header,"›",()=>shift(1));
  prev.setAttribute("aria-label",t("上个月"));next.setAttribute("aria-label",t("下个月"));
  year.type="number";year.min=min.slice(0,4);year.max=max.slice(0,4);year.setAttribute("aria-label",t("年份"));
  year.onchange=()=>{month.setFullYear(clamp(Math.round(+year.value),+year.min,+year.max));draw()};
  const grid=node(pop,"div","mods-month");
  const inline=node(pop,"div","mods-inline mods-clock");
  const inputs=["时","分","秒"].map((name,i)=>{
    if(i)node(inline,"span","",":");
    const part=node(inline,"input","");
    part.type="number";part.min=0;part.max=i?59:23;
    part.setAttribute("aria-label",t(name));
    part.onchange=()=>{part.value=pad(clamp(Math.round(+part.value),0,+part.max))};
    return part;
  });
  function time(){inputs.forEach((n,i)=>n.value=pad([selected.getHours(),selected.getMinutes(),selected.getSeconds()][i]))}
  function draw(){
    grid.replaceChildren();
    year.value=month.getFullYear();
    title.textContent=month.toLocaleString(locale,{month:"long"});
    prev.disabled=dateKey(month)<=min;
    next.disabled=dateKey(new Date(month.getFullYear(),month.getMonth()+1,1))>max;
    for(let i=0;i<7;i++)node(grid,"span","",new Date(2024,0,7+i).toLocaleString(locale,{weekday:"narrow"}));
    for(let i=0;i<42;i++){
      const day=new Date(month.getFullYear(),month.getMonth(),i+1-month.getDay()),key=dateKey(day);
      const b=button(grid,day.getDate(),()=>{
        selected=day;month=new Date(day.getFullYear(),day.getMonth(),1);draw();
        grid.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
      });
      b.title=key;b.setAttribute("aria-label",key);
      b.setAttribute("aria-pressed",String(key===dateKey(selected)));
      b.disabled=key<min||key>max;
      b.tabIndex=key===dateKey(selected)?0:-1;
      if(day.getMonth()!==month.getMonth())b.classList.add("other");
      if(key===dateKey(today))b.classList.add("today");
      b.onkeydown=e=>{
        const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
        if(!step)return;
        e.preventDefault();
        const target=new Date(day.getFullYear(),day.getMonth(),day.getDate()+step);
        if(dateKey(target)<min||dateKey(target)>max)return;
        selected=target;month=new Date(target.getFullYear(),target.getMonth(),1);draw();
        grid.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
      };
    }
    if(!grid.querySelector('[tabindex="0"]'))grid.querySelector("button:not(:disabled)").tabIndex=0;
  }
  function apply(value){
    field.value=value;
    if(!field.validity.valid)field.value=field.validity.rangeUnderflow?field.min:field.max;
    close();emit(field,"input");emit(field,"change");
  }
  const footer=node(pop,"div","mods-inline");
  button(footer,t("清除"),()=>apply(""));
  button(footer,t("现在"),()=>{
    selected=new Date();month=new Date(selected.getFullYear(),selected.getMonth(),1);time();draw();
  });
  button(footer,t("确定"),()=>{inputs.forEach(n=>n.onchange());apply(dateKey(selected)+"T"+inputs.map(n=>n.value).join(":"))},"mods-ok");
  time();draw();
  return grid.querySelector('[tabindex="0"]');
}

function mount(field){
  if(!field.isConnected||field.hidden)return;
  let b=triggers.get(field);
  if(!b){
    b=document.createElement("button");
    b.type="button";b.className="mods-trigger mods-"+(field.tagName==="SELECT"?"select":field.type);
    if(field.classList.contains("full"))b.classList.add("full");
    b.setAttribute("aria-haspopup","dialog");
    b.setAttribute("aria-expanded","false");
    b.onclick=e=>{e.preventDefault();if(field.type==="file")field.click();else open(field,b)};
    b.onkeydown=e=>{if(field.type!=="file"&&(e.key==="ArrowDown"||e.key==="ArrowUp")){e.preventDefault();open(field,b)}};
    if(field.type==="color")node(b,"i","mods-chip");
    node(b,"span","");
    field.classList.add("mods-anchor");
    field.tabIndex=-1;field.setAttribute("aria-hidden","true");
    if(field.type!=="file")field.addEventListener("click",e=>{e.preventDefault();if(!field.disabled)b.click()});
    field.oninvalid=e=>{e.preventDefault();b.focus();b.setAttribute("aria-invalid","true")};
    triggers.set(field,b);
  }
  if(field.nextElementSibling!==b)field.after(b);
  refresh(field);
}
function scan(root){
  if(root.matches?.(selector))mount(root);
  root.querySelectorAll?.(selector).forEach(mount);
}
scan(document);
new MutationObserver(records=>{
  const changed=new Set();
  for(const record of records){
    if(record.target.matches?.(selector))changed.add(record.target);
    record.addedNodes.forEach(scan);
    for(const old of record.removedNodes){
      if(triggers.has(old)&&!old.isConnected)triggers.get(old).remove();
    }
  }
  changed.forEach(mount);
  if(current&&!current.trigger.isConnected)close(false);
}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["disabled","hidden"]});
function sync(){document.querySelectorAll(selector).forEach(refresh)}
// Programmatic assignments (e.g. reset, real time and selection changes) don't fire input.
let pending=false;
for(const type of ["change","reset","input","click","selectionchange","keyup"])document.addEventListener(type,()=>{
  if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;sync()})}
},true);
const appearance=document.getElementById("appearance");
if(appearance)appearance.onclick=()=>{
  const root=document.documentElement;
  const dark=root.dataset.theme!=="dark";
  root.dataset.theme=dark?"dark":"light";
  appearance.setAttribute("aria-pressed",String(dark));
  document.cookie="mods_theme="+root.dataset.theme+";Path=/;SameSite=Strict;Max-Age=31536000";
  document.dispatchEvent(new Event("appearancechange"));
};
const language=document.querySelector("[data-language]");
if(language){
  let dirty=false;
  document.addEventListener("input",e=>{if(e.target.form&&e.target!==language)dirty=true});
  language.addEventListener("change",async()=>{
    const detail={pending:true};
    document.dispatchEvent(new CustomEvent("mods-language",{detail}));
    if(!await detail.pending||dirty&&!await confirmAction(t("切换语言将清除未提交的表单内容，继续吗？"))){
      language.value=locale;refresh(language);return;
    }
    document.cookie="mods_lang="+language.value+";Path=/;SameSite=Strict;Max-Age=31536000";
    location.replace(location.href);
  });
}
