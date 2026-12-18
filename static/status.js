import paths from "./status-paths.js";

const cache=new Map();
export const sampleStatus={network:"wifi",battery:68,charging:false};

export function statusKey(l,state){
  if(l.indicator!=="battery"){
    return ["offline","weak","fair","wifi","mobile","ethernet","other"].includes(state?.network)?state.network:"unknown";
  }
  const level=state?.battery;
  if(!Number.isInteger(level)||level<0||level>100)return "missing";
  if(state.charging&&level<100)return "charging";
  const bars=l.iconSet==="lucide"?3:7;
  return String(Math.round(level*bars/100));
}
export function paintStatus(c,l,state){
  const family=l.iconSet||"material",key=statusKey(l,state);
  const data=paths[family][key],size=Math.min(l.w,l.h);
  c.save();
  c.translate((l.w-size)/2,(l.h-size)/2);
  c.scale(size/24,size/24);
  c.lineCap=c.lineJoin="round";
  c.strokeStyle=c.fillStyle;c.lineWidth=2;
  for(const d of data){
    if(!cache.has(d))cache.set(d,new Path2D(d));
    if(family==="lucide")c.stroke(cache.get(d));else c.fill(cache.get(d));
  }
  c.restore();
}
