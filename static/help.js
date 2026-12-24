import {values,format,groups,presets} from "./fields.js";
import {parseWeather} from "./weather.js";
import {t} from "./i18n.js";
import {tymePicker} from "./tyme-picker.js";

// The sandbox uses the exact formatter and date in the artboard, including Tyme.
export function fieldGuide(host,time,locale,initial,apply){
  function add(parent,tag,text,css){
    const n=document.createElement(tag);if(css)n.className=css;
    if(text)n.textContent=text;parent.append(n);return n;
  }
  function action(parent,text,fn){
    const b=add(parent,"button",text);b.type="button";b.onclick=fn;return b;
  }
  const panel=add(host,"div","","field-help");
  const fields=values(time,locale);
  add(panel,"strong",t("自定义字段试算"));
  const input=add(panel,"textarea");input.maxLength=200;
  input.setAttribute("aria-label",t("自定义格式"));
  input.value=initial??"yyyy-MM-dd EEEE · HH:mm:ss";
  const output=add(panel,"output");output.setAttribute("aria-live","polite");
  const result=add(panel,"small");
  function update(){
    output.textContent=format(input.value,fields)||t("当前日期没有内容");
    result.textContent=input.value.length+" / 200 · "+time.toLocaleString(locale)+" · "+locale;
  }
  input.oninput=update;update();
  function insert(text){
    const left=200-input.value.length+input.selectionEnd-input.selectionStart;
    if(text.length>left){result.textContent=t("格式最多 200 个字符");return}
    input.setRangeText(text,input.selectionStart,input.selectionEnd,"end");input.focus({preventScroll:true});update();
  }
  const actions=add(panel,"div","","actions");
  action(actions,t("清空"),()=>{input.value="";input.focus();update()});
  if(apply)action(actions,t("应用到选中字段"),()=>apply(input.value)).className="primary";
  add(panel,"small",t("点击代码插入到光标处，选中一段可替换。试算不会自动修改作品。"));
  function group(name,lines,open=false){
    const details=add(panel,"details");details.open=open;
    add(details,"summary",t(name));
    for(const text of lines)add(details,"p",t(text));
    return details;
  }
  const basic=group("格式代码与示例",[
    "H、HH 是 24 小时，h、hh 是 12 小时，a 表示上下午。m 是分钟，M 是月份。s 是秒，SSS 是三位毫秒。双写补零。",
    "yyyy 为四位年份，yy 取末两位。YYY 用〇，YYYY 用零。MMM、MMMM 显示当地月份，d、dd 为日，DD 为中文等本地写法。E 是短星期，EEEE 是完整星期。",
    "单引号包裹原文，连续两个单引号输出一个。花括号引用字段，名称保持中文。节日、当日节气等仅在有值时显示。"
  ],true);
  const samples=add(basic,"div","","tokens");
  for(const source of ["HH:mm:ss.SSS","hh:mm a","yyyy-MM-dd EEEE","YYY年MMM月DD日","{农历} · {生肖}","{宜} / {忌}","'Today' M/d · {月相}"]){
    action(samples,source,()=>{input.value=source;update()});
  }
  const common=add(basic,"div","","tokens");
  for(const token of "yyyy yy YYY YYYY M MM MMM MMMM d dd DD E EEEE H HH h hh a m mm s ss SSS".split(" "))
    action(common,token+" · "+format(token,fields),()=>insert(token));
  for(const [label,keys] of Object.entries(groups)){
    const list=add(group(label,[]),"div","","tokens");
    for(const key of keys){
      const source=presets[key]||"{"+key+"}";
      const value=format(source,fields);
      const b=action(list,t(parseWeather(key)?.name||key)+" · "+(value.slice(0,20)||"—")+(value.length>20?"…":""),()=>insert(source));
      b.title=source+" → "+value;
    }
  }
  const extension=group("Tyme-Enhanced",[]);
  extension.ontoggle=()=>{if(extension.open&&!extension.querySelector(".tyme-picker"))tymePicker(extension,time,key=>insert("{"+key+"}"))};
  group("排版与溢出",["字段值会随时间改变。选中格式片段可设置局部字形，时间、日期、辅助文字支持单独设置。内容过长时启用跑马灯，并检查滚动速度、停顿和间隔。"]);
  group("吸附、网格与标尺",["网格间距 8 dp。网格开启时吸附到格点，否则吸附到边缘或中心。按住 Alt 略过吸附。标尺显示画板像素，不随缩放改变单位。"]);
}
