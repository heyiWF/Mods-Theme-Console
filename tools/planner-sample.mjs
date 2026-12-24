// Build deterministic, asset-free examples with the editor's real wizard
// and packer. Run with Node 22.12+ from the console checkout.
import {readFileSync,writeFileSync} from "node:fs";
const [mode]=process.argv.slice(2);
if(!["--check","--write"].includes(mode))throw Error("Use --write or --check");
globalThis.document={documentElement:{lang:"zh-CN"}};
const {kitLayers}=await import("../static/interaction-kits.js");
const {pack,unpack}=await import("../static/pack.js");
const {template}=await import("../static/render.js");

const background="#0d1622",accent="#7ce0cc",text="#f3f6fa",muted="#abc1d7",dateGroup="planner";
const binding=(id,label)=>({id,label});
function board(week,wide){
  const layers=[],w=wide?800:360,h=wide?400:800;
  function add(kind,id,name,x,y,w,h,props){
    const layer={kind,id,name,x,y,w,h,...props};
    layers.push(layer);
    return layer;
  }
  add("rect","wash","背景",0,0,w,h,{fill:"#1d3447",gradient:background,angle:72});
  const clockSize=wide?26:43;
  add("field","clock","时间",wide?61:22,wide?5:17,wide?155:205,wide?44:58,{
    fill:text,weight:600,size:clockSize,align:"left",format:"HH:mm:ss",overflow:"shrink",
    runs:[{from:5,to:6,size:wide?18:28,fill:accent},{from:6,to:8,size:wide?18:28,fill:accent,weight:400}],
    blinkColon:true,colonBlinkRate:"half_second",
    bindings:{fill:binding("clockInk","时间颜色"),blinkColon:binding("clockBlink","时间冒号闪烁"),
      colonBlinkRate:binding("clockRate","冒号闪烁频率")}
  });
  add("field","moon","农历与节气",wide?217:23,wide?6:78,wide?302:318,wide?42:26,{
    dateGroup,fill:muted,size:wide?13:14,format:"{Tyme.农历.全称}  ·  {Tyme.天象.节气日}",align:"left",overflow:"shrink"
  });
  add("control","switch",week?"月历":"周历",wide?641:236,wide?7:27,wide?104:103,wide?38:43,{
    control:"outlined",text:week?"返回月历":"查看周历",fill:accent,...(week?{action:"back"}:{action:"open",target:"weekly"})
  });
  const box=kitLayers({kind:week?"week":"month",group:dateGroup,rows:week?5:3,dark:true,accent,
    width:wide?688:332,x:wide?56:14,y:wide?51:119,layout:wide?"split":"stack",panel:true,
    format:"M月d日 EEEE",empty:"这一天还没有日程",buttonText:"添加日程"});
  box.layers.forEach((l,i)=>{
    l.id="planner"+i;
    if(l.kind==="rect")Object.assign(l,{fill:"#203242",radius:22,strokeWidth:1,stroke:"#314858"});
    if(l.kind==="agenda"||l.kind==="month"||l.kind==="week"){
      l.fill=text;
      l.bindings={accent:binding("marker","日历和日程强调色")};
    }
    if(l.kind==="agenda")l.bindings.agendaEmpty=binding("empty","无日程时显示");
    if(l.kind==="month"||l.kind==="week"){
      l.weekendInk="#b4cae0";l.todayInk=background;l.todayMark="squircle";l.detailInk="#9ab3ca";
      l.bindings.showLunar=binding("lunar","显示农历");
      l.bindings.swipe=binding("swipe","横滑切换月份或周");
      if(l.kind==="month")Object.assign(l.bindings,{
        showTitle:binding("header","显示月份标题"),titleFormat:binding("pattern","标题格式"),
        titleSize:binding("scale","标题字号"),showArrows:binding("arrows","显示月份箭头"),
        showJump:binding("jump","显示日期跳转")
      });
    }
    if(l.kind==="control")l.bindings={fill:binding("buttons","按钮颜色")};
    layers.push(l);
  });
  if(week){
    if(wide){
      add("field","weekTitle","本周所选月份",79,75,288,51,{dateGroup,format:"yyyy年M月",fill:text,size:29,weight:600,align:"left"});
      add("field","weekPhase","月相和日柱",80,126,288,30,{dateGroup,format:"{Tyme.天象.月相}  ·  {Tyme.农历.干支日}日",fill:accent,size:15,align:"left"});
    }
    const lines=[["希伯来历","{Tyme.希伯来历.全称}"],["波斯历","{Tyme.波斯历.全称}"],
      ["印度阴阳历","{Tyme.印度阴阳历.全称}"]];
    for(const [i,[name,format]] of lines.entries()){
      const x=wide?79:25,y=(wide?280:584)+(wide?25:32)*i;
      add("text","label"+i,name,x,y,86,24,{text:name,fill:muted,size:12,align:"left"});
      add("field","date"+i,name+"日期",x+87,y,wide?205:224,24,{format,dateGroup,fill:text,size:14,align:"right",overflow:"shrink"});
    }
  }
  if(!wide){
    add("field","phase","日期与月相",24,693,213,42,{dateGroup,format:"yyyy / MM / dd  ·  {Tyme.天象.月相}",fill:muted,size:14,align:"left",overflow:"shrink"});
    add("field","festivals","节日",24,739,310,41,{dateGroup,format:"{Tyme.节日.含届数}",fill:accent,size:15,align:"left",overflow:"marquee"});
  }
  add("control","link","历法资料",wide?526:236,wide?7:692,wide?104:103,wide?38:44,{
    control:"text",action:"url",text:"历法资料 ↗",url:"https://heyiwf.github.io/Tyme-Enhanced/",fill:accent
  });
  return {width:w*2,height:h*2,dpi:320,mode:"fit",background,accent,layers};
}
for(const kind of ["calendar","clock","pro"]){
  const doc={...template(kind),...board(false,false),landscape:board(false,true),
    description:"月历与周历可左右滑动。点日期查看日程，点日程编辑。在主题样式设置中调整配色和标题。",
    pages:[{id:"weekly",name:"周历",...board(true,false),landscape:board(true,true)}]};
  const file=await pack(doc,kind,{},null);
  const target=new URL("../docs/planner-"+kind+".mods",import.meta.url);
  const bytes=Buffer.from(await file.arrayBuffer());
  const reopened=await unpack(file);
  if(JSON.stringify(reopened.doc)!==JSON.stringify(doc))throw Error("Round trip failed");
  if(mode==="--write")writeFileSync(target,bytes);
  else if(!readFileSync(target).equals(bytes))throw Error("Example drift: "+kind);
  console.log(kind,bytes.length);
}
