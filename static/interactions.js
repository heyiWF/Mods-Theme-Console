import {MDCSnackbar,snackbarCss} from "./material-web.js";
import spec from "./interaction-spec.js";
import {adapt,dims,frame,layoutFor,outside} from "./render.js";
import {weatherNeeds} from "./typography.js";

const node=(parent,tag,text,css)=>{
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(css)el.style.cssText=css;
  parent.append(el);
  return el;
};
const motion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches?0:250;
const full="position:absolute;inset:0;pointer-events:none;";
const zh=()=>document.documentElement.lang.startsWith("zh");
const label=(cn,en)=>zh()?cn:en;
function contrast(color){
  const [r,g,b]=color.slice(1).match(/../g).map(v=>(parseInt(v,16)/255)**2.2);
  return r*.2126+g*.7152+b*.0722>.18?"#17151c":"#ffffff";
}
export function pageFor(doc,id){
  if(id==="home")return doc;
  const page=doc.pages?.find(p=>p.id===id);
  return page?{...doc,landscape:undefined,...page}:doc;
}

// One runtime per player. Only state changes and rectangles reach the local
// Android interceptor. No author strings are executed or used as URLs.
export class Interactions {
  constructor(canvas,redraw,embedded=false){
    this.canvas=canvas;
    canvas.dataset.live="";
    this.redraw=redraw;
    this.embedded=embedded;
    this.host=node(canvas.parentElement,"div",null,full+"overflow:hidden;");
    this.host.className="studio-interactions";
    this.surface=node(this.host,"div",null,full);
    this.overlay=node(this.host,"div",null,full);
    this.host.onpointerdown=e=>e.stopPropagation();
    canvas.parentElement.style.touchAction="none";
    this.stamp="";
    this.sequence=0;
    this.reset();
    if(!embedded)this.edgeGestures();
  }
  edgeGestures(){
    // Desktop and mobile browser previews can scrub from either canvas edge.
    // The embedded player leaves these regions to Android.
    let drag;
    const parent=this.canvas.parentElement;
    parent.addEventListener("pointerdown",e=>{
      if(!this.enabled||!this.canBack||this.modal||e.button!==0||!e.isPrimary||e.target.closest("[data-control]"))return;
      const box=this.canvas.getBoundingClientRect();
      const x=e.clientX-box.left,edge=x<box.width/2?0:1;
      if(Math.min(x,box.width-x)>Math.min(26,box.width*.1))return;
      e.stopPropagation();parent.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,edge,length:Math.min(box.width*.55,260),progress:0};
    });
    parent.addEventListener("pointermove",e=>{
      if(drag?.id!==e.pointerId)return;
      drag.progress=(e.clientX-drag.x)*(drag.edge?-1:1)/drag.length;
      this.progress(drag.progress,drag.edge);
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])parent.addEventListener(type,e=>{
      if(drag?.id!==e.pointerId)return;
      if(type==="pointerup"&&drag.progress>=.5)this.back();else this.cancel();
      drag=null;
    });
  }
  reset(page="home"){
    this.modal?.remove();this.modal=null;
    this.snack?.destroy();this.snack=null;this.overlay.replaceChildren();
    this.stack=page==="home"?[page]:["home",page];
    this.state=new Map();
    this.cancel();
    this.stamp="";
  }
  get page(){return this.stack.at(-1)}
  get canBack(){return !!this.modal||this.stack.length>1}
  navigate(target,replace=false){
    if(!target||target===this.page)return;
    if(target==="home")this.stack=["home"];
    else {
      if(replace&&this.stack.length>1)this.stack.pop();
      if(this.stack.length>=32)this.stack.splice(1,1);
      if(target!==this.page)this.stack.push(target);
    }
    this.transition(1);
  }
  transition(direction){
    this.cancel();
    this.snack?.close();
    this.redraw();
    for(const el of [this.canvas,this.surface])el.animate([
      {opacity:.2,transform:"translateX("+direction*8+"%)"},{opacity:1,transform:"none"}
    ],{duration:motion(),easing:"cubic-bezier(.2,0,0,1)"});
  }
  back(){
    if(this.modal){this.cancel();this.modal.close();return true}
    if(!this.canBack)return false;
    this.stack.pop();
    this.transition(-1);
    return true;
  }
  progress(value,edge){
    if(!this.canBack)return;
    const p=Math.max(0,Math.min(1,value));
    if(this.modal){
      const panel=this.modal.shadowRoot?.querySelector("dialog");
      if(panel)panel.style.scale=String(1-p*.1);
      return;
    }
    if(!this.under){
      const parent=this.canvas.parentElement;
      const prior=this.previous?.(this.stack.at(-2));
      if(!prior)return;
      this.under=node(parent,"div",null,full+"overflow:hidden;");
      parent.insertBefore(this.under,this.canvas);
      this.under.append(prior.canvas);
      prior.canvas.style.cssText=full+"width:100%;height:100%;max-width:none;max-height:none";
      const board=layoutFor(prior.board,this.screen);
      this.controls(node(this.under,"div",null,full),board,false,this.stack.at(-2));
    }
    for(const el of [this.canvas,this.surface]){
      el.style.transform="translateX("+((edge===1?-1:1)*p*22)+"%) scale("+(1-.1*p)+")";
      el.style.borderRadius=28*p+"px";
    }
  }
  cancel(){
    this.under?.remove();this.under=null;
    for(const el of [this.canvas,this.surface]){el.style.transform="";el.style.borderRadius=""}
    const panel=this.modal?.shadowRoot?.querySelector("dialog");
    if(panel)panel.style.scale="";
  }
  sync(board,screen,enabled,weather){
    this.screen=screen;this.locale=board.locale;this.enabled=enabled;
    const layers=board.layers.filter(l=>!l.hidden&&l.opacity!==0&&!outside(l,board));
    const hasWeather=layers.some(l=>weatherNeeds(l).length);
    const credits=hasWeather?[...new Set(["QWeather",...["current","daily","hourly"].flatMap(k=>weather?.[k]?.metadata?.attributions||[])])]:[];
    const stamp=JSON.stringify([enabled,this.page,board.width,board.height,board.mode,board.dpi,board.accent,screen.width,screen.height,screen.dpi,
      this.canvas.style.width,this.canvas.parentElement.clientWidth,this.canvas.parentElement.clientHeight,
      layers.filter(l=>l.kind==="control"),credits,weather?.city,weather?.error]);
    if(stamp===this.stamp)return;
    this.stamp=stamp;
    this.surface.replaceChildren();
    this.surface.inert=!enabled;
    this.controls(this.surface,board,enabled,this.page);
    if(hasWeather){
      const host=node(this.surface,"div",null,"position:absolute;inset:auto 6px 5px 6px;display:flex;justify-content:center");
      const name=!this.embedded?label("示例","Sample"):weather?.error||weather?.city||label("选择城市","Choose city");
      const button=node(host,"md-text-button",[name,...credits].join(" · "),
        "max-width:100%;background:#fffcfeef;border-radius:18px;--md-text-button-label-text-size:11px;--md-text-button-container-height:32px;--md-sys-color-primary:#393053;line-height:1.15;overflow-wrap:anywhere;");
      if(enabled&&this.embedded){
        button.style.pointerEvents="auto";
        button.onclick=()=>this.chooseCity();
      }
    }
    this.host.dataset.page=this.page;
    this.report();
  }
  controls(surface,board,enabled,page){
    const [w,h]=dims(this.screen),f=frame(board,this.screen);
    const z=parseFloat(getComputedStyle(this.canvas).width)/w;
    if(!z)return;
    const clip=node(surface,"div",null,full+"overflow:hidden;clip-path:inset("+[f.y,w-f.x-f.w,h-f.y-f.h,f.x].map(v=>Math.max(0,v*z)+"px").join(" ")+")");
    for(const raw of board.layers){
      if(raw.kind!=="control"||raw.hidden||raw.opacity===0||outside(raw,board))continue;
      const l=adapt(raw,board,this.screen),[tag,title,width,height]=spec.controls[l.control];
      const x=(l.x+l.w/2)*z,y=(l.y+l.h/2)*z;
      const color=l.fill||board.accent,ink=contrast(color);
      const wrapper=node(clip,"div",null,"position:absolute;display:grid;place-items:center;");
      Object.assign(wrapper.style,{left:x-width/2+"px",top:y-height/2+"px",width:width+"px",height:height+"px",
        transform:"rotate("+(l.rotation||0)+"deg) scale("+[l.w*z/width*(l.flipX?-1:1),l.h*z/height*(l.flipY?-1:1)]+")",
        opacity:l.opacity??1,pointerEvents:enabled?"auto":"none"});
      const el=node(wrapper,tag);
      wrapper.dataset.control=l.id;
      const key=page+"/"+l.id,initial=this.state.get(key)??l.initial??0;
      el.style.cssText="--md-sys-color-primary:"+color+";--md-sys-color-on-primary:"+ink+";--md-sys-color-secondary-container:"+color+";--md-sys-color-on-secondary-container:"+ink+";--md-sys-color-outline:"+color+";max-width:100%;font-family:system-ui";
      el.setAttribute("aria-label",l.text||l.name||title);
      if(tag.endsWith("-button")){
        el.style.width="100%";
        const span=node(el,"span",l.text||l.name||title,"overflow:hidden;white-space:nowrap;text-overflow:ellipsis");
        span.title=span.textContent;
      }else if(l.control==="chip"){el.label=l.text||l.name||title;el.selected=!!initial}
      else if(l.control==="switch")el.selected=!!initial;
      else if(l.control==="checkbox")el.checked=!!initial;
      else {el.min=0;el.max=100;el.value=initial;el.labeled=true;el.style.width="100%"}
      if(!enabled)continue;
      const event=tag.endsWith("-button")||l.control==="chip"?"click":"change";
      el.addEventListener(event,()=>queueMicrotask(()=>{
        if(!el.isConnected)return;
        this.state.set(key,l.control==="slider"?el.value:Number(el.checked??el.selected??0));
        this.act(l);
      }));
    }
  }
  act(l){
    switch(l.action){
      case "open":case "replace":this.navigate(l.target,l.action==="replace");break;
      case "home":this.navigate("home");break;
      case "back":this.back();break;
      case "dialog":this.dialog(l);break;
      case "snackbar":this.notify(l.message||l.text);break;
    }
  }
  notify(text){
    if(!this.snack){
      const root=node(this.overlay,"div",null,"position:absolute;inset:0;pointer-events:none").attachShadow({mode:"open"});
      node(root,"style",snackbarCss+" .mdc-snackbar{position:absolute;bottom:40px}.mdc-snackbar__surface{min-width:0!important;max-width:95%;overflow-wrap:anywhere}.mdc-snackbar__label{color:white;font-family:system-ui}");
      const bar=node(root,"div");bar.className="mdc-snackbar";
      const panel=node(bar,"div");panel.className="mdc-snackbar__surface";panel.setAttribute("role","status");
      const message=node(panel,"div");message.className="mdc-snackbar__label";message.setAttribute("aria-live","polite");
      this.snack=new MDCSnackbar(bar);
    }
    this.snack.labelText=text||label("已完成","Done");this.snack.open();
  }
  dialog(l,custom){
    if(this.modal)return;
    const d=this.modal=node(this.overlay,"md-dialog",null,"pointer-events:auto;color:#211e27;overflow-wrap:anywhere;font-family:system-ui;--md-sys-color-surface-container-high:#efedf5;--md-sys-color-primary:#5945a5");
    node(d,"div",l.headline||label("提示","Notice")).slot="headline";
    const body=node(d,"div",l.message,"white-space:pre-wrap;min-width:210px");body.slot="content";
    const actions=node(d,"div");actions.slot="actions";
    node(actions,"md-text-button",label("取消","Cancel")).onclick=()=>d.close();
    if(custom)custom(body,actions,d);
    else node(actions,"md-text-button",l.confirm||label("确定","OK")).onclick=()=>d.close("confirm");
    d.addEventListener("closed",()=>{
      if(this.modal!==d)return;
      d.remove();this.modal=null;this.report();
      if(d.returnValue==="confirm"&&l.target)this.navigate(l.target);
    });
    d.show();this.report();
  }
  chooseCity(){
    this.dialog({headline:label("天气城市","Weather city")},(body,actions,d)=>{
      const input=node(body,"md-outlined-text-field");
      input.label=label("输入城市或区县","City or district");input.maxLength=48;
      const results=node(body,"div",null,"display:grid;gap:8px;margin-top:12px");
      const search=node(actions,"md-text-button",label("搜索","Search"));
      search.onclick=async()=>{
        const q=input.value.trim();
        if(!q||search.disabled)return;
        search.disabled=true;results.textContent="…";
        try{
          const res=await fetch("./cities.json?q="+encodeURIComponent(q)+"&lang="+encodeURIComponent(this.locale),{cache:"no-store"});
          const {choices}=await res.json();
          results.textContent=choices?.length?"":label("未找到城市","No results");
          for(const {name,id} of choices){
            node(results,"md-outlined-button",name).onclick=async()=>{
              const res=await fetch("./cities.json?pick="+encodeURIComponent(id),{cache:"no-store"});
              if(res.ok){d.close();this.cityChanged()}else results.textContent=label("请重新搜索","Search again");
            };
          }
        }catch{results.textContent=label("请检查天气配置或网络","Check weather configuration or connection")}
        finally{search.disabled=false}
      };
      input.onkeydown=e=>{if(e.key==="Enter")search.click()};
    });
  }
  report(){
    if(!this.embedded)return;
    const seq=++this.sequence;
    requestAnimationFrame(()=>{
      if(seq!==this.sequence)return;
      const rects=[];
      // Both rectangles must include the same in-flight page translation and scale.
      const area=this.surface.getBoundingClientRect();
      if(!area.width||!area.height)return;
      for(const el of this.surface.querySelectorAll("[data-control],md-text-button")){
        if(el.tagName==="MD-TEXT-BUTTON"&&el.closest("[data-control]"))continue;
        const r=el.getBoundingClientRect();
        rects.push([(r.left-area.left)/area.width,(r.top-area.top)/area.height,
          (r.right-area.left)/area.width,(r.bottom-area.top)/area.height].map(v=>Math.round(v*10000)));
      }
      const data=[seq,this.canBack?1:0,this.modal?1:0,...rects.flat()];
      fetch("./interaction.json?"+data.join(","),{cache:"no-store"}).catch(()=>{});
    });
  }
}
