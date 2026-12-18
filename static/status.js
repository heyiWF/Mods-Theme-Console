import paths from "./status-paths.js";

const cache=new Map();
export const sampleStatus={network:"wifi",battery:68,charging:false};

const networkLabels={
  "zh-CN":{offline:"离线",mobile:"移动网络",ethernet:"以太网",other:"在线"},
  "zh-TW":{offline:"離線",mobile:"行動網路",ethernet:"乙太網路",other:"在線"},
  "en-US":{offline:"Offline",mobile:"Mobile",ethernet:"Ethernet",other:"Online"},
  "ja-JP":{offline:"オフライン",mobile:"モバイル",ethernet:"有線LAN",other:"オンライン"},
  "ko-KR":{offline:"오프라인",mobile:"모바일",ethernet:"이더넷",other:"온라인"}
};
function batteryLevel(state){
  const level=state?.battery;
  return Number.isInteger(level)&&level>=0&&level<=100?level:null;
}
function networkKey(state){
  return ["offline","weak","fair","wifi","mobile","ethernet","other"].includes(state?.network)?state.network:"unknown";
}
export function statusFields(locale,state=sampleStatus){
  const labels=networkLabels[locale]||networkLabels["zh-CN"];
  const key=networkKey(state);
  const network=key==="unknown"?labels.offline:labels[key]??"Wi-Fi";
  return {电量百分比:(batteryLevel(state)??"--")+"%",网络状态:network};
}

export function statusKey(l,state){
  if(l.indicator!=="battery")return networkKey(state);
  const level=batteryLevel(state);
  if(level===null)return "missing";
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
