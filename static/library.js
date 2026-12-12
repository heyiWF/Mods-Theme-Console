import {template,draw} from "./render.js";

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
  const theme=doc.schema?doc:template(card.dataset.kind);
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
