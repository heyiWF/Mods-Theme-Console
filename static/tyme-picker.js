import {tymeCatalog,tymeText,officialYears,regions} from "./tyme-fields.js";
import {SolarDay} from "./tyme.mjs";
import {t,locale} from "./i18n.js";

const entries=[...tymeCatalog.values()];
const sections=[...new Set(entries.map(e=>e.section))];
const names=typeof Intl.DisplayNames==="function"?new Intl.DisplayNames([locale],{type:"region"}):null;
const parts={"US-CA":"加利福尼亚","US-NY":"纽约","US-TX":"得克萨斯","DE-BY":"巴伐利亚","GB-SCT":"苏格兰","GB-NIR":"北爱尔兰","AU-NSW":"新南威尔士","CA-ON":"安大略","ES-CT":"加泰罗尼亚","CN-GX":"广西","CN-XJ":"新疆","CN-NX":"宁夏","MY-JHR":"柔佛","MY-KDH":"吉打","MY-KTN":"吉兰丹","MY-MLK":"马六甲","MY-NSN":"森美兰","MY-PHG":"彭亨","MY-PNG":"槟城","MY-PRK":"霹雳","MY-PLS":"玻璃市","MY-SBH":"沙巴","MY-SWK":"砂拉越","MY-SGR":"雪兰莪","MY-TRG":"登嘉楼","MY-KUL":"吉隆坡"};
const regionNames=new Map(regions.map(code=>[code,[names?.of(code.slice(0,2)),t(parts[code]),code].filter(Boolean).join(" · ")]));
export const tymeLabel=item=>[t(item.group),item.region,t(item.name)].filter(Boolean).join(" · ");
const searchText=new Map(entries.map(item=>[item.key,
  [item.key,item.section,t(item.section),tymeLabel(item),regionNames.get(item.region)].join(" ").toLowerCase()]));
const matches=(entry,q)=>q.trim().toLowerCase().split(/\s+/).every(word=>searchText.get(entry.key).includes(word));

export function tymePalette(parent,q,api,add,drag){
  const {el,btn,dialog,clock}=api;
  const found=q?entries.filter(item=>matches(item,q)):[];
  if(q&&!found.length&&!("tyme-enhanced "+t("历法扩展")).includes(q))return;
  const b=btn(parent,"",()=>{
    const body=dialog("Tyme-Enhanced · "+t("历法扩展"),t("字段随画板日期变化。选择字段添加到画板，也可在属性中绑定日期组。"));
    tymePicker(body,clock(),field=>{body.closest("dialog").close();add({kind:"field",field})},found.length?q:"");
  },"kit-start tyme-start");
  b.dataset.key="tyme-extension";
  el("b",b,"Tyme-Enhanced  ›");
  el("small",b,t("历法、节日、地区假日与通胜"));
  if(found.length){
    const block=el("div",parent,null,"tyme-hits");
    for(const item of found.slice(0,10)){
      const data={kind:"field",field:item.key};
      const pick=btn(block,tymeLabel(item),()=>add(data),"",item.key);pick.dataset.key=item.key;
      drag(pick,data);
    }
  }
}

export function tymePicker(parent,time,select,query=""){
  function make(tag,target,text,cls){
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    if(cls)el.className=cls;
    target.append(el);
    return el;
  }
  const day=SolarDay.fromYmd(time.getFullYear(),time.getMonth()+1,time.getDate());
  const root=make("div",parent,null,"tyme-picker");
  const search=make("input",root);search.type="search";search.placeholder=t("搜索历法、节日、字段或地区代码…");search.value=query;
  search.setAttribute("aria-label",search.placeholder);
  const filters=make("div",root,null,"pair");
  const category=make("select",filters),group=make("select",filters);
  // The shared controls module adds a sibling trigger to a select.
  // Hide the entire row when a region is irrelevant.
  const regionRow=make("div",root,null,"tyme-region"),region=make("select",regionRow);
  category.setAttribute("aria-label",t("类别"));group.setAttribute("aria-label",t("字段分组"));region.setAttribute("aria-label",t("地区"));
  for(const value of sections)category.add(new Option(t(value),value));
  const info=make("small",root),results=make("div",root,null,"tyme-results");
  function refresh(){
    const q=search.value.trim();
    filters.hidden=!!q;
    regionRow.hidden=!!q||category.value!=="地区假日";
    const found=entries.filter(item=>q?matches(item,q):item.group===group.value&&(!item.region||item.region===region.value));
    const years=!regionRow.hidden&&group.value==="公告假日"?officialYears.get(region.value):null;
    const range=years?t("公告年份")+" "+years.join("、"):group.value==="宋韶光通胜"&&!q?"2005-01-01 – 2028-01-31":"";
    info.textContent=time.toLocaleDateString(locale)+" · "+found.length+t(" 个字段")+" · "+(range||t("无数据的字段留空"));
    results.replaceChildren();results.scrollTop=0;
    const limit=48;
    for(const item of found.slice(0,limit)){
      const b=make("button",results);b.type="button";b.dataset.tyme=item.key;
      const value=tymeText(item.key,day);
      make("b",b,q?tymeLabel(item):t(item.name));
      make("span",b,value||"—");make("code",b,"{"+item.key+"}");
      b.title="{"+item.key+"}"+(value?"\n"+value:"");b.onclick=()=>select(item.key);
    }
    if(found.length>limit)make("p",results,t("显示前 48 项，输入更多关键词可缩小范围。"));
    if(!found.length)make("p",results,t("当前分类没有匹配项，试试切换到全部。"));
  }
  function changeGroup(){
    const current=region.value;
    region.replaceChildren();
    if(category.value==="地区假日"){
      for(const code of group.value==="规则假日"?regions:officialYears.keys())
        region.add(new Option(regionNames.get(code),code));
      if([...region.options].some(o=>o.value===current))region.value=current;
    }
    refresh();
  }
  function changeCategory(){
    group.replaceChildren();
    for(const name of new Set(entries.filter(e=>e.section===category.value).map(e=>e.group)))group.add(new Option(t(name),name));
    changeGroup();
  }
  search.oninput=refresh;category.onchange=changeCategory;group.onchange=changeGroup;region.onchange=refresh;
  changeCategory();
}
