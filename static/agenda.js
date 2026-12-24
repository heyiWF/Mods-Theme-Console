import {civilKey,parseDay} from "./calendar.js";
import {node,field,label,localEdit} from "./player-ui.js";

const pad=n=>String(n).padStart(2,"0");
const displayTime=item=>item.range||(item.hour<0?label("全天","All day"):pad(item.hour)+":"+pad(item.minute));
const empty=()=>label("暂无日程","No events","暫無日程");
const failure=()=>label("日程暂不可用，请重试","Events unavailable. Try again.","日程暫不可用，請重試");
const addLabel=()=>label("添加日程","Add event","新增日程");
const rowsOf=l=>l.agendaRows??3;
const shown=(l,items)=>items.length>rowsOf(l)?items.slice(0,rowsOf(l)-1):items;

export function paintAgenda(c,l,family,items=[]){
  const rows=rowsOf(l),height=l.h/rows,scale=Math.min(l.sx,l.sy);
  const size=Math.min((l.size||15)*scale,height*.54);
  const inset=Math.min(l.w*.04,height*.27);
  c.beginPath();c.rect(0,0,l.w,l.h);c.clip();
  c.textAlign="left";c.textBaseline="middle";
  c.fillStyle=l.fill;c.font=(l.weight||500)+" "+size+"px "+family;
  if(!items?.length){
    c.globalAlpha*=.7;
    c.fillText(items===null?failure():l.agendaEmpty??empty(),inset,height/2,l.w-inset*2);return;
  }
  const list=shown(l,items),time=l.agendaTime??true;
  const timeWidth=time?Math.min(l.w*.39,Math.max(...list.map(item=>c.measureText(displayTime(item)).width),size*3)+inset):0;
  for(const [i,item] of list.entries()){
    const y=(i+.5)*height;
    c.save();
    c.fillStyle=l.accent;
    if(time)c.fillText(displayTime(item),inset,y,timeWidth-inset*.6);
    c.fillRect(inset+timeWidth,y-size*.46,Math.max(1,size*.14),size*.92);
    c.fillStyle=l.fill;
    const x=inset*2+timeWidth;
    c.fillText(item.title,x,y,Math.max(1,l.w-x-inset));
    if((l.agendaLines??true)&&i<items.length-1){
      c.globalAlpha*=.15;c.fillRect(inset,(i+1)*height,l.w-2*inset,Math.max(.5,scale*.7));
    }
    c.restore();
  }
  if(list.length<items.length){
    c.fillStyle=l.accent;
    c.fillText(label("全部日程","All events","全部日程")+" · "+items.length+"  ›",inset,(rows-.5)*height,l.w-2*inset);
  }
}

// A standalone preview never sends personal data to the server or device.
// An installed player gets a fresh, per-day snapshot from the host.
export class Agenda {
  constructor(host){
    this.host=host;
    this.reset();
  }
  reset(){
    this.days=new Map();this.count=0;
    this.pending=new Map();
  }
  read(day){
    const cached=this.days.get(day);
    if(this.host.installed&&(!cached||Date.now()-cached.ts>15000))this.load(day);
    return cached?cached.items:[];
  }
  async load(day){
    if(!this.host.installed)return this.read(day);
    if(this.pending.has(day))return this.pending.get(day);
    const days=this.days,pending=this.pending;
    const task=(async()=>{
      let items=null;
      try{
        const res=await fetch("./agenda.json?day="+day,{cache:"no-store"});
        if(res.ok){
          const data=await res.json();
          if(Array.isArray(data.items))items=data.items;
        }
      }catch{/* The error state has a retry action. */}
      if(this.days===days&&pending.get(day)===task){
        pending.delete(day);
        if(days.size>=64)days.delete(days.keys().next().value);
        days.set(day,{items,ts:Date.now()});
        this.host.redraw();
      }
      return items;
    })();
    pending.set(day,task);
    return task;
  }
  async write(edit){
    const {day,id,title,hour,minute,op}=edit,days=this.days;
    let result;
    if(this.host.installed){
      result=await localEdit("agenda",edit);
    }else{
      const items=[...this.read(day)],index=items.findIndex(item=>item.id===id);
      if(id&&index<0)return "missing";
      if(op==="delete")items.splice(index,1);
      else if(index<0&&items.length>=24)return "full";
      else items.splice(index<0?items.length:index,1,{id:id||"local-"+(++this.count),title,hour,minute});
      items.sort((a,b)=>a.hour-b.hour||a.minute-b.minute);
      result={items};
    }
    if(this.days!==days)return "cancel";
    if(!Array.isArray(result.items))return result.error||"failed";
    this.pending.delete(day);
    days.set(day,{items:result.items,ts:Date.now()});
    return "";
  }
  attach(wrapper,l){
    wrapper.tabIndex=0;wrapper.setAttribute("role","button");
    wrapper.setAttribute("aria-label",l.name||label("管理日程","Manage events"));
    wrapper.style.cursor="pointer";
    wrapper.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();this.manage(l)}};
    wrapper.onclick=e=>{
      const day=civilKey(this.host.dates.anchor(l)),items=this.read(day);
      if(!items)return this.manage(l);
      const row=Math.floor(e.offsetY/wrapper.clientHeight*rowsOf(l));
      const entry=shown(l,items)[row];
      if(entry)this.edit(l,entry);
      else if(items.length)this.manage(l);
      else this.edit(l);
    };
  }
  manage(l){
    const host=this.host;
    host.dialog({headline:label("管理日程","Manage events")},(body,actions,d)=>{
      const input=field(body,label("日期","Date"),"date",civilKey(host.dates.anchor(l)));
      input.required=true;
      const list=node(body,"div",null,"display:grid;gap:6px;max-height:42vh;overflow:auto;overscroll-behavior:contain");
      const next=item=>{d.next=()=>this.edit(l,item,true);d.close()};
      const refresh=async()=>{
        const day=input.value;
        if(!parseDay(day)){input.reportValidity();return}
        list.textContent="…";
        const items=await this.load(day);
        if(host.modal!==d||day!==input.value)return;
        list.replaceChildren();
        if(!items){node(list,"md-text-button",failure()).onclick=refresh;return}
        if(!items.length)node(list,"div",l.agendaEmpty??empty(),"padding:12px 0;color:#635c72");
        for(const item of items){
          const row=node(list,"button",null,"display:grid;text-align:left;gap:3px;padding:10px 12px;border:none;border-radius:12px;background:#fff;color:#211e27;cursor:pointer;white-space:normal;height:auto;overflow-wrap:anywhere;");
          row.type="button";row.dataset.event=item.id;
          node(row,"small",displayTime(item)+(item.readonly?" · "+label("导入 · 只读","Imported · read only","匯入 · 唯讀"):""),"color:#6552a0");
          node(row,"span",item.title,"font:500 15px system-ui");
          row.onclick=()=>next(item);
        }
      };
      input.onchange=()=>{const date=parseDay(input.value);if(date)host.dates.choose(l,date);refresh()};
      refresh();
      node(actions,"md-filled-button",addLabel()).onclick=()=>{
        const date=parseDay(input.value);
        if(!date){input.reportValidity();return}
        host.dates.choose(l,date);next();
      };
    });
  }
  edit(l,item,returnToList=false){
    const host=this.host,day=civilKey(host.dates.anchor(l));
    const headline=item?.readonly?label("导入日程","Imported event","匯入日程"):
      item?label("编辑日程","Edit event","編輯日程"):addLabel();
    host.dialog({headline},(body,actions,d)=>{
      if(returnToList)d.next=()=>this.manage(l);
      if(item?.readonly){
        node(body,"strong",item.title);node(body,"p",day+" · "+displayTime(item));node(body,"p",item.details);return;
      }
      if(item)node(body,"div",day,"font-weight:600;margin-bottom:10px");
      const date=item?null:field(body,label("日期","Date"),"date",day);
      if(date)date.required=true;
      const title=field(body,label("日程名称","Event title","日程名稱"),"text",item?.title||"");
      title.maxLength=120;title.required=true;title.autocomplete="off";
      const toggle=node(body,"label",null,"display:flex;align-items:center;gap:8px;font-size:15px;cursor:pointer");
      const allDay=node(toggle,"input",null,"width:20px;height:20px;accent-color:#5945a5");
      allDay.type="checkbox";allDay.checked=!item||item.hour<0;
      node(toggle,"span",label("全天","All day"));
      const time=field(body,label("开始时间","Start time","開始時間"),"time",allDay.checked?"09:00":pad(item.hour)+":"+pad(item.minute));
      allDay.onchange=()=>{time.parentElement.style.display=allDay.checked?"none":"grid";time.required=!allDay.checked};
      allDay.onchange();
      const message=node(body,"div",null,"color:#ac2337;font:14px system-ui;max-width:270px");message.setAttribute("role","alert");
      const save=node(actions,"md-filled-button",label("保存","Save","儲存"));
      let busy=false;
      const apply=async remove=>{
        if(busy)return;
        const chosen=date?.value??day;
        if(!remove){
          if(!parseDay(chosen)){date?.reportValidity();return}
          if(!title.value.trim()){title.focus();message.textContent=label("请填写日程名称","Enter a title","請填寫日程名稱");return}
          if(!allDay.checked&&!time.reportValidity())return;
        }
        const [hour,minute]=allDay.checked?[-1,-1]:time.value.split(":").map(Number);
        busy=true;save.disabled=true;
        try{
          const error=await this.write({op:remove?"delete":"save",day:chosen,id:item?.id||"",title:title.value.trim(),hour,minute});
          if(error){
            message.textContent=error==="full"?label("每天最多 24 条日程","Limit of 24 events per day","每天最多 24 筆日程"):
              error==="missing"?label("日程已变更，请重新打开","Event changed. Reopen it.","日程已變更，請重新開啟"):failure();
            return;
          }
          if(host.modal!==d){host.redraw();return}
          host.dates.choose(l,parseDay(chosen));
          d.close();
          host.notify(remove?label("已删除","Deleted","已刪除"):label("已保存","Saved","已儲存"));
        }catch{message.textContent=failure()}
        finally{busy=false;save.disabled=false}
      };
      save.onclick=()=>apply(false);
      title.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing)save.click()};
      if(item){
        const del=node(actions,"md-text-button",label("删除","Delete","刪除"),"--md-sys-color-primary:#ac2337");
        actions.insertBefore(del,actions.firstElementChild);
        del.onclick=()=>{
          if(busy)return;
          message.textContent=label("确定删除这条日程？","Delete this event?","確定刪除這筆日程？");
          save.style.display="none";save.onclick=null;del.textContent=label("确认删除","Confirm delete","確認刪除");
          del.onclick=()=>apply(true);
        };
      }
    });
  }
}
