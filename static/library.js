import {gallery,starter} from "./templates.js";
import {t,translatePresets} from "./i18n.js";
import {draw} from "./render.js";

// Load project data only when the card approaches the viewport. Thumbnails never autoplay video.
const observer=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
    observer.unobserve(entry.target);
    paint(entry.target).catch(()=>entry.target.hidden=true);
  }
},{rootMargin:"120px"});
for(const card of document.querySelectorAll("[data-project]"))observer.observe(card);

async function paint(card){
  const base=card.dataset.project;
  const {doc}=await (await fetch(base+"/thumbnail")).json();
  const theme=doc.schema?doc:starter(card.dataset.kind,doc.preset);
  if(theme.landscape){
    const other=document.createElement("canvas");
    other.setAttribute("aria-label",t("横屏"));
    card.after(other);card.parentElement.classList.add("dual-tile");
    await Promise.all([renderCard(card,theme,base),renderCard(other,{...theme,...theme.landscape},base)]);
  }else await renderCard(card,theme,base);
}

async function renderCard(card,theme,base){
  const ratio=Math.min(420/theme.height,560/theme.width);
  card.width=Math.round(theme.width*ratio);card.height=Math.round(theme.height*ratio);
  const media=new Map();
  for(const l of theme.layers){
    if(l.kind!=="image"||l.hidden||media.has(l.asset))continue;
    const img=new Image();img.src=base+"/media/"+l.asset;media.set(l.asset,img);
    await img.decode().catch(()=>{});
  }
  draw(card.getContext("2d"),theme,{width:card.width,height:card.height,dpi:theme.dpi*ratio},new Date(),media);
}

const create=document.getElementById("new-project"), chooser=document.getElementById("chooser");
const kind=create.elements.kind;
function browse(type){
  const families=document.getElementById("families");
  families.replaceChildren();
  for(const opt of kind.options){
    const tab=document.createElement("button");
    tab.textContent=opt.text;tab.className=opt.value===type?"primary":"";
    tab.onclick=()=>browse(opt.value);
    families.append(tab);
  }
  gallery(document.getElementById("samples"),type,(key,name)=>{
    kind.value=type;
    create.elements.preset.value=key;
    if(!create.elements.title.value.trim())create.elements.title.value=t(name);
    chooser.close();create.requestSubmit();
  });
  translatePresets(document.getElementById("samples"));
}
kind.onchange=()=>{create.elements.preset.value=""};
document.getElementById("browse").onclick=()=>{browse(kind.value);chooser.showModal()};
