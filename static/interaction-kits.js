import {t} from "./i18n.js";
import {draw,dims,id} from "./render.js";
import {webAddress,validGroup} from "./theme-settings.js";

const kits={month:"月历与日程",week:"一周安排",day:"当日日程",web:"网页入口"};
const rounding=value=>Math.round(value*100)/100;
const contrast=color=>{
  const [r,g,b]=color.slice(1).match(/../g).map(v=>parseInt(v,16));
  return r*.299+g*.587+b*.114<145?"#f5f3ff":"#222239";
};

// Every part is an ordinary layer. The group name is the only link between
// independently positioned calendars, fields, action buttons and the list.
export function kitLayers({kind,group,rows,dark,accent,width,x,y,layout,title,url,panel,format,empty,buttonText}){
  const web=kind==="web",calendar=kind==="month"||kind==="week";
  const split=calendar&&layout==="split",baseWidth=split?688:344;
  const gridHeight=kind==="month"?294:kind==="week"?84:0;
  const dateHeight=kind==="week"?108:kind==="month"?318:0;
  const contentHeight=web?92:134+rows*42;
  const height=split?Math.max(dateHeight+20,contentHeight):contentHeight+dateHeight;
  const scale=width/baseWidth;
  const background=dark?"#1c1d29":"#faf9ff",ink=contrast(background);
  const layers=[];
  function add(kind,name,left,top,w,h,props){
    const layer={id:id(),kind,name,x:rounding(x+left*scale),y:rounding(y+top*scale),w:Math.max(1,rounding(w*scale)),h:Math.max(1,rounding(h*scale)),fill:ink,...props};
    for(const key of ["size","radius","titleSize","detailSize"])if(layer[key])layer[key]=Math.max(key==="titleSize"?6:key==="detailSize"?4:1,rounding(layer[key]*scale));
    if(layer.titleSize)layer.titleSize=Math.min(120,layer.titleSize);
    if(layer.detailSize)layer.detailSize=Math.min(40,layer.detailSize);
    layers.push(layer);
  }
  const button=(action,control,text,left,top,w,h)=>add("control",text,left,top,w,h,
    {control,text,action,fill:accent,...(action==="url"?{url}:{dateGroup:group})});
  if(panel)add("rect",t("卡片底板"),0,0,baseWidth,height,{fill:background,radius:24});
  if(web){
    add("text",t("标题"),20,22,168,48,{text:title,size:19,weight:600,align:"left"});
    button("url","filled",buttonText,198,22,126,48);
  }else{
    if(calendar){
      const top=split?(height-gridHeight)/2:14;
      add(kind,t(kind==="month"?"月历":"周历"),14,top,316,gridHeight,{
        dateGroup:group,swipe:true,accent,size:15,weekStart:1,detailSize:9,showLunar:true,
        ...(kind==="month"?{showTitle:true,showArrows:true,showJump:true,titleFormat:"yyyy年M月",titleSize:19,adjacent:true}:{})});
    }
    const left=split?344:0,top=split?(height-contentHeight)/2:dateHeight;
    add("field",t("选中日期"),left+20,top+12,190,44,{format,size:17,weight:600,align:"left",dateGroup:group,overflow:"shrink"});
    button("pickDate","text",t("选日期"),left+210,top+12,64,44);
    button("today","text",t("今天"),left+276,top+12,54,44);
    add("agenda",t("日程列表"),left+12,top+58,320,rows*42,{dateGroup:group,size:15,accent,agendaRows:rows,agendaEmpty:empty});
    button("manageEvents","outlined",t("管理日程"),left+18,top+70+rows*42,142,48);
    button("addEvent","filled",buttonText,left+174,top+70+rows*42,152,48);
  }
  return {layers,height:height*scale};
}

export function kitPalette(parent,q,api){
  const {el,btn}=api;
  if(!Object.values(kits).some(name=>(name+t(name)+" 交互模板 日程 calendar agenda events link url "+t("交互模板")).toLowerCase().includes(q)))return;
  const button=btn(parent,"",()=>wizard(api),"kit-start");
  button.dataset.key="interaction-kit";
  el("b",button,t("交互模板")+"  ›");
  el("small",button,t("月历、周历、日程与网页"));
}

function wizard(api){
  const {el,btn,dialog,canDraw,toast,board,insert}=api;
  if(!canDraw())return toast(t("请在可编辑的原始画板上添加组件"));
  const doc=board(),[w,h]=dims(doc);
  const groups=new Set(doc.layers.map(l=>l.dateGroup));
  let n=1;while(groups.has("day"+n))n++;
  const body=dialog(t("交互模板"),t("选择组合并调整参数。插入后各图层仍可单独移动、缩放和修改。"));
  const grid=el("div",body,null,"kit-wizard");
  const form=el("div",grid,null,"pair"),sample=el("div",grid,null,"kit-preview");
  const canvas=el("canvas",sample),caption=el("small",sample);
  const fields={};
  function input(key,label,type,value,full=false){
    const row=el("label",form,t(label),full?"full":"");
    const select=typeof type==="object";
    const f=fields[key]=el(select?"select":"input",row);f.dataset.kit=key;
    if(select)for(const [id,name] of Object.entries(type))f.add(new Option(t(name),id));
    else f.type=type;
    f.value=value;if(type==="checkbox")f.checked=value;
    if(type==="text")f.maxLength=80;
    return f;
  }
  const kind=input("kind","模板",kits,"month",true);
  const layout=input("layout","布局",{stack:"上下排列",split:"左右排列"},w>h?"split":"stack");
  const rows=input("rows","可见日程行数","number",3);rows.min=1;rows.max=12;
  const group=input("group","日期组","text","day"+n);group.maxLength=32;
  const format=input("format","日期格式","text","M月d日 EEEE");
  const empty=input("empty","无日程时显示","text",t("暂无日程"),true);
  const title=input("title","标题","text",t("了解更多"),true);
  const url=input("url","网页地址","text","",true);url.maxLength=2048;url.placeholder="https://example.com/";
  const text=input("button","按钮文字","text",t("添加日程"),true);
  const mode=input("mode","卡片配色",{light:"浅色",dark:"深色"},contrast(doc.background)==="#f5f3ff"?"dark":"light");
  const color=input("accent","强调色","color","#6551c8");
  const width=input("width","宽 dp","number",Math.round(w*.92));
  const panel=input("panel","卡片底板","checkbox",true);
  const x=input("x","X","number",0),y=input("y","Y","number",0);
  const status=el("p",body,null,"kit-note");status.setAttribute("role","status");
  const actions=el("div",body,null,"row");
  const center=btn(actions,t("适合画板"),()=>refresh(true),"secondary");
  let kit;
  const submit=btn(actions,t("插入画板"),()=>{
    refresh();
    if(submit.disabled||!canDraw())return;
    body.closest("dialog").close();
    insert(kit.layers);
  },"primary");
  submit.dataset.insertKit="";
  function read(){
    return {kind:kind.value,layout:layout.value,rows:+rows.value,group:group.value.trim(),format:format.value,
      dark:mode.value==="dark",empty:empty.value,title:title.value,url:url.value.trim(),buttonText:text.value,
      accent:color.value,width:+width.value,x:+x.value,y:+y.value,panel:panel.checked};
  }
  function refresh(centered=false){
    const web=kind.value==="web";
    for(const key of ["group","rows","format","empty"])fields[key].parentElement.hidden=web;
    layout.parentElement.hidden=web||kind.value==="day";
    title.parentElement.hidden=url.parentElement.hidden=!web;
    const options=read(),columns=layout.value==="split"&&!web&&kind.value!=="day";
    let error="";
    if(!web&&(!Number.isInteger(options.rows)||options.rows<1||options.rows>12))error=t("请输入 1 至 12 的整数");
    else if(!web&&!validGroup(options.group))error=t("仅限英文字母、数字、短横线和下划线");
    else if(!options.buttonText.trim())error=t("请填写按钮文字");
    else if(web&&!webAddress(options.url))error=t("请输入有效的 HTTP 或 HTTPS 网址");
    if(centered){
      const max=Math.min(w*.94,columns?760:404);
      const desired=kitLayers({...options,width:max}).height;
      options.width=+ (width.value=String(rounding(max*Math.min(1,h*.95/desired))));
      options.x=+ (x.value=String(rounding((w-options.width)/2)));
      options.y=+ (y.value=String(rounding((h-kitLayers(options).height)/2)));
    }
    if(options.width<12||options.width>4096||!x.value||!y.value)error=t("请检查模板位置和宽度");
    kit=kitLayers({...options,width:Math.min(4096,Math.max(12,options.width)),rows:Math.max(1,Math.min(12,Math.round(options.rows)))});
    if(kit.layers.some(l=>Math.abs(l.x)>16384||Math.abs(l.y)>16384||l.h>16384))error=t("请检查模板位置和宽度");
    if(doc.layers.length+kit.layers.length>160)error=t("图层数已达上限");
    const overflow=options.x<0||options.y<0||options.x+options.width>w+.01||options.y+kit.height>h+.01;
    status.textContent=error||(overflow?t("部分图层在画板外，可点「适合画板」重新居中。"):web?t("网页只在用户确认后打开。"):t("预览日程仅在当前会话保留。客户端使用本机日程。"));
    status.classList.toggle("bad",!!error);submit.disabled=!!error;
    const scene={...doc,layers:kit.layers,mode:"fit"};
    const scale=Math.min(600/w,740/h);
    canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
    draw(canvas.getContext("2d"),scene,{width:canvas.width,height:canvas.height,dpi:scale*160},new Date(),new Map());
    caption.textContent=kit.layers.length+t(" 个图层")+" · "+Math.round(options.width)+" × "+Math.round(kit.height)+" dp";
  }
  form.oninput=e=>{
    if(e.target===kind)text.value=t(kind.value==="web"?"打开网页":"添加日程");
    refresh([kind,layout,rows].includes(e.target));
  };
  form.onchange=e=>{if(e.target.type==="color")refresh()};
  refresh(true);
}
