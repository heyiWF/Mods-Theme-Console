import {civilKey,dayAt,pageDate,parseDay,titleGeometry} from "./calendar.js";
import {node,reduced,label,field} from "./player-ui.js";

// Each calendar keeps its own anchor unless the author explicitly joins it
// to a named group. Controls and lists with no group share the page's day.
const keyOf=(l,page)=>page+"/"+(l.dateGroup||(["month","week"].includes(l.kind)?"@"+l.id:"default"));
const clamp=v=>Math.max(-1,Math.min(1,v));
export class CalendarFlow {
  constructor(host){
    this.host=host;
    this.days=new Map();
    this.now=new Date();
  }
  cancel(){
    cancelAnimationFrame(this.raf);
    if(this.turn)this.busy(false);
    this.turn=null;
  }
  busy(locked){
    const wrapper=this.host.surface.querySelector('[data-control="'+this.turn.id+'"]');
    if(!wrapper)return;
    wrapper.setAttribute("aria-busy",String(locked));
    for(const button of wrapper.querySelectorAll("button"))button.disabled=locked;
  }
  reset(){
    this.cancel();this.days.clear();
  }
  state(l,page=this.host.page){
    return this.days.get(keyOf(l,page));
  }
  anchor(l,page){
    return this.state(l,page)?.date||this.now;
  }
  choose(l,date,preferred){
    this.cancel();
    const key=keyOf(l,this.host.page);
    if(date)this.days.set(key,{date,preferred:preferred??date.getDate()});
    else this.days.delete(key);
    this.host.redraw();
  }
  view(l,now,page){
    if(!["month","week","agenda"].includes(l.kind)&&!(l.kind==="field"&&l.dateGroup))return;
    const state=this.state(l,page);
    const date=state?new Date(state.date.getFullYear(),state.date.getMonth(),state.date.getDate(),
      now.getHours(),now.getMinutes(),now.getSeconds(),now.getMilliseconds()):now;
    if(l.kind==="agenda")return {date,items:this.host.agenda.read(civilKey(date))};
    const turn=this.turn?.id===l.id&&this.turn.page===page?this.turn:null;
    return {date,selected:!!state,offset:turn?.offset,neighbour:turn?.neighbour};
  }
  picker(l){
    this.host.dialog({headline:label("跳转日期","Go to date","跳轉日期")},(body,actions,d)=>{
      const input=field(body,label("日期","Date"),"date",civilKey(this.anchor(l)));
      input.required=true;
      node(actions,"md-text-button",label("今天","Today")).onclick=()=>{this.choose(l,null);d.close()};
      const ok=node(actions,"md-filled-button",label("确定","Go","確定"));
      ok.onclick=()=>{
        const date=parseDay(input.value);
        if(!date){input.reportValidity();return}
        this.choose(l,date);d.close();
      };
      input.onkeydown=e=>{if(e.key==="Enter")ok.click()};
    });
  }
  move(l,offset){
    const direction=-Math.sign(offset),page=this.host.page;
    if(this.turn?.id!==l.id||this.turn.direction!==direction){
      const state=this.state(l),anchor=this.anchor(l);
      const preferred=l.kind==="month"?state?.preferred??anchor.getDate():undefined;
      const neighbour=direction?pageDate(anchor,l.kind,direction,preferred):null;
      this.turn={page,id:l.id,direction,neighbour,preferred,offset:0};
    }
    this.turn.offset=this.turn.neighbour?clamp(offset):0;
  }
  settle(l,direction){
    if(this.turn?.settling)return;
    if(direction&&!this.turn)this.move(l,-direction*.000001);
    const turn=this.turn;
    if(!turn||turn.id!==l.id)return;
    if(!turn.neighbour||direction!==turn.direction)direction=0;
    turn.settling=true;this.busy(true);
    const from=turn.offset,start=performance.now(),duration=reduced()||!turn.neighbour?0:direction?210:180;
    const frame=ts=>{
      if(turn!==this.turn)return;
      const progress=duration?Math.min(1,Math.max(0,(ts-start)/duration)):1;
      if(progress===1){
        if(direction)this.choose(l,turn.neighbour,turn.preferred);
        else{this.cancel();this.host.redraw()}
        return;
      }
      turn.offset=from+(-direction-from)*(1-(1-progress)**2);
      this.host.redraw();
      this.raf=requestAnimationFrame(frame);
    };
    frame(start);
  }
  attach(wrapper,l,z){
    const header=titleGeometry(l);
    const body=!!(l.swipe||l.dateGroup);
    if(!body)wrapper.style.pointerEvents="none";
    const jump=()=>this.picker(l);
    const button=(name,caption,x,w,click)=>{
      const el=node(wrapper,"button",null,"position:absolute;top:0;pointer-events:auto;cursor:pointer;background:transparent;border:0;padding:0;margin:0;min-width:0;min-height:0;box-shadow:none;border-radius:8px;");
      Object.assign(el.style,{left:x*z+"px",width:w*z+"px",height:header.height*z+"px"});
      el.dataset.calendar=name;el.title=caption;el.type="button";el.setAttribute("aria-label",caption);
      el.onclick=()=>{if(!this.turn)click()};
    };
    if(header.height){
      if(l.showArrows){
        button("prev",label("上个月","Previous month","上個月"),0,header.button,()=>this.settle(l,-1));
        button("next",label("下个月","Next month","下個月"),header.right,header.button,()=>this.settle(l,1));
      }
      if(l.showJump){
        button("jump",label("跳转日期","Go to date","跳轉日期"),l.w-header.button,header.button,jump);
        button("title",label("选择日期","Select date","選擇日期"),header.left,header.right-header.left,jump);
      }
    }
    if(!body){
      // Report only enabled header actions to the native touch dispatcher.
      wrapper.dataset.headerOnly="";
      return;
    }
    wrapper.tabIndex=0;wrapper.setAttribute("role","group");
    wrapper.setAttribute("aria-label",l.name||label("日历","Calendar","日曆"));
    wrapper.onkeydown=e=>{
      if(e.target!==wrapper||this.turn)return;
      if(l.swipe&&(e.key==="ArrowLeft"||e.key==="ArrowRight")){e.preventDefault();this.settle(l,e.key==="ArrowLeft"?-1:1)}
      else if(l.dateGroup&&e.key==="Enter"){e.preventDefault();jump()}
    };
    const angle=(l.rotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    const point=e=>{
      const box=wrapper.getBoundingClientRect(),dx=e.clientX-box.left-box.width/2,dy=e.clientY-box.top-box.height/2;
      return [l.w/2+(dx*cos+dy*sin)/z*(l.flipX?-1:1),l.h/2+(dy*cos-dx*sin)/z*(l.flipY?-1:1)];
    };
    let drag;
    wrapper.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary||this.turn||e.target!==wrapper)return;
      const [x,y]=point(e);
      drag={x,y,id:e.pointerId,ts:e.timeStamp,last:x,velocity:0};
      wrapper.setPointerCapture(e.pointerId);
    };
    wrapper.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId||drag.axis==="y")return;
      const [x,y]=point(e),dx=x-drag.x,dy=y-drag.y;
      if(!drag.axis){
        if(Math.max(Math.abs(dx),Math.abs(dy))*z<7)return;
        drag.axis=l.swipe&&Math.abs(dx)>Math.abs(dy)*1.2?"x":"y";
      }
      if(drag.axis!=="x")return;
      const dt=e.timeStamp-drag.ts;
      if(dt>0)drag.velocity=(x-drag.last)*z/dt;
      drag.ts=e.timeStamp;drag.last=x;
      this.move(l,dx/l.w);
      if(!this.pending)this.pending=requestAnimationFrame(()=>{this.pending=null;if(this.turn)this.host.redraw()});
    };
    const finish=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const start=drag;drag=null;
      const up=e.type==="pointerup",[x,y]=point(e),dx=x-start.x;
      if(start.axis==="x"){
        const fling=e.timeStamp-start.ts<90&&Math.abs(start.velocity)>.42&&dx*start.velocity>0&&Math.abs(dx*z)>14;
        this.settle(l,up&&(Math.abs(dx)>l.w*.25||fling)?-Math.sign(dx):0);
      }else if(up&&!start.axis&&Math.hypot(dx,y-start.y)*z<8&&(l.dateGroup||l.swipe)){
        const date=dayAt(l,this.anchor(l),x,y);
        if(date)this.choose(l,date);
      }
    };
    wrapper.onpointerup=wrapper.onpointercancel=wrapper.onlostpointercapture=finish;
  }
}
