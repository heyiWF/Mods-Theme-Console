import icons from "./qweather-paths.js";

// Field names are stable document tokens. A forecast index is one-based.
const common={
  天气:"condition.text",图标代码:"condition.code",湿度:"humidity",风向:"wind.direction.compass",
  风向角:"wind.direction.degree",风速:"wind.speed",风力:"wind.scale",降水量:"precipitation.amount",
  降水类型:"precipitation.type",云量:"cloudCover"
};
const current={...common,温度:"temperature",体感温度:"feelsLike",阵风:"windGust",气压:"pressure",
  能见度:"visibility",露点:"dewPoint",紫外线指数:"uvIndex",降水强度:"precipitation.intensity"};
const daily={日期:"forecastStartTime",最高温:"temperatureMax",最低温:"temperatureMin",平均温:"temperatureAvg",
  日出:"astro.sunrise",日落:"astro.sunset",月升:"astro.moonrise",月落:"astro.moonset",月相:"astro.moonPhase",
  开始时间:"forecastStartTime",结束时间:"forecastEndTime",太阳正午:"astro.solarNoon",太阳子夜:"astro.solarMidnight",
  天文晨光:"astro.astronomicalDawn",航海晨光:"astro.nauticalDawn",民用晨光:"astro.civilDawn",
  天文暮光:"astro.astronomicalDusk",航海暮光:"astro.nauticalDusk",民用暮光:"astro.civilDusk",
  月亮上中天:"astro.moonTransit",月亮下中天:"astro.moonUnderfoot",最大紫外线指数:"uvIndexMax"};
for(const [prefix,key] of [["白天","daytime"],["夜间","nighttime"]]){
  for(const [name,path] of Object.entries({...common,开始时间:"forecastStartTime",结束时间:"forecastEndTime",降水概率:"precipitation.probability",最大阵风:"windGustMax",
      最高温:"temperatureMax",最低温:"temperatureMin"}))daily[prefix+name]=key+"."+path;
}
export const forecasts={
  实况:{城市:"city",观测时间:"validTime",...current},
  逐日:daily,逐时:{预报时间:"forecastTime",...current,降水概率:"precipitation.probability"}
};
export const weatherGroups=Object.fromEntries(Object.entries(forecasts).map(([group,fields])=>
  ["天气 · "+group,Object.keys(fields).map(name=>group+(group==="实况"?"":"1")+"."+name)]));
export function parseWeather(key){
  const m=/^(实况|逐日|逐时)(\d*)\.([\u4e00-\u9fff]+)$/.exec(key);
  if(!m||!Object.hasOwn(forecasts[m[1]],m[3]))return;
  const [,group,n,name]=m;
  if(group==="实况"?n!=="":!(/^[1-9]\d?$/.test(n)&&+n<=(group==="逐日"?7:24)))return;
  return {group,index:+n||1,name,path:forecasts[group][name]};
}
const sample=(n,night=false)=>({
  condition:n%3===1?{code:"305",text:"小雨"}:night?{code:"150",text:"晴"}:{code:"101",text:"多云"},
  temperature:{value:23-n%5,unit:"°C"},feelsLike:{value:24,unit:"°C"},humidity:.62,cloudCover:.31,
  wind:{direction:{compass:"se",degree:135},speed:{value:3.8,unit:"m/s"},scale:3},
  windGust:{value:6,unit:"m/s"},pressure:{value:1012,unit:"hPa"},visibility:{value:12000,unit:"m"},
  dewPoint:{value:15,unit:"°C"},uvIndex:4,precipitation:{amount:{value:0,unit:"mm"},probability:.32,type:"none",intensity:{value:0,unit:"mm/h"}}
});
let lastMinute,example;
export function sampleWeather(now){
  const minute=Math.floor(+now/60000);
  if(minute!==lastMinute){
    lastMinute=minute;
    const iso=(hours=0)=>new Date(+now-now.getTimezoneOffset()*60000+hours*3600000).toISOString();
    example={city:"杭州",current:{...sample(0),validTime:iso()},
      hourly:{hours:Array.from({length:24},(_,i)=>({...sample(i),forecastTime:iso(i).slice(0,13)+":00"}))},
      daily:{days:Array.from({length:7},(_,i)=>{
        const date=iso(24*i).slice(0,10),temps={temperatureMax:{value:26+i%4,unit:"°C"},temperatureMin:{value:16+i%3,unit:"°C"}};
        const next=iso(24*(i+1)).slice(0,10);
        const part=night=>({...sample(i,night),...temps,windGustMax:{value:7,unit:"m/s"},
          forecastStartTime:date+(night?"T19:00":"T07:00"),forecastEndTime:night?next+"T07:00":date+"T19:00"});
        return {forecastStartTime:date+"T00:00",forecastEndTime:next+"T00:00",...temps,temperatureAvg:{value:21,unit:"°C"},uvIndexMax:5,
          astro:{sunrise:date+"T06:12",sunset:date+"T18:17",moonrise:date+"T20:11",moonset:date+"T07:22",moonPhase:"full-moon",
            astronomicalDawn:date+"T04:50",nauticalDawn:date+"T05:20",civilDawn:date+"T05:49",
            astronomicalDusk:date+"T19:39",nauticalDusk:date+"T19:09",civilDusk:date+"T18:40",
            solarNoon:date+"T12:14",solarMidnight:date+"T00:14",moonTransit:date+"T01:47",moonUnderfoot:date+"T14:12"},
          daytime:part(false),nighttime:part(true)};
      })}};
  }
  return example;
}
// Keep the data keys language independent. QWeather supplies condition.text in
// the requested language, but compass, precipitation and moon phase are codes.
const compass={
  n:"北风",nne:"东北偏北风",ne:"东北风",ene:"东北偏东风",e:"东风",ese:"东南偏东风",se:"东南风",sse:"东南偏南风",
  s:"南风",ssw:"西南偏南风",sw:"西南风",wsw:"西南偏西风",w:"西风",wnw:"西北偏西风",nw:"西北风",nnw:"西北偏北风",
  none:"无持续风向",vrb:"风向不定"
};
const phase={
  "new-moon":["新月","New moon","新月","삭"],"waxing-crescent":["蛾眉月","Waxing crescent","三日月","초승달"],
  "first-quarter":["上弦月","First quarter","上弦の月","상현달"],"waxing-gibbous":["盈凸月","Waxing gibbous","満ちていく凸月","차가는 볼록달"],
  "full-moon":["满月","Full moon","満月","보름달"],"waning-gibbous":["亏凸月","Waning gibbous","欠けていく凸月","기우는 볼록달"],
  "last-quarter":["下弦月","Last quarter","下弦の月","하현달"],"waning-crescent":["残月","Waning crescent","有明月","그믐달"]
};
const precipitation={
  none:["无降水","No precipitation","降水なし","강수 없음"],rain:["雨","Rain","雨","비"],snow:["雪","Snow","雪","눈"],
  ice:["冰粒或冻雨","Ice or freezing rain","凍雨","얼음싸라기 또는 어는 비"],mixed:["混合降水","Mixed precipitation","混合降水","혼합 강수"],
  unknown:["未知","Unknown","不明","알 수 없음"]
};
function localized(code,values,locale){
  const index=locale?.startsWith("zh")?0:locale?.startsWith("ja")?2:locale?.startsWith("ko")?3:1;
  if(!Object.hasOwn(values,code))return String(code);
  const text=values===compass?(index===0?values[code]:code.toUpperCase()):values[code][index];
  return locale==="zh-TW"?text.replace(/[东风无续满亏残冻]/g,c=>({东:"東",风:"風",无:"無",续:"續",满:"滿",亏:"虧",残:"殘",冻:"凍"})[c]):text;
}
export const isWeatherTime=spec=>!!spec&&spec.name!=="日期"&&/Time$|^astro\.(?!moonPhase)/.test(spec.path);
export function weatherText(key,weather,locale){
  const spec=parseWeather(key);
  if(!spec)return;
  const {group,index,path}=spec;
  const record=group==="逐日"?weather?.daily?.days?.[index-1]:group==="逐时"?weather?.hourly?.hours?.[index-1]:weather?.current;
  const v=path==="city"?weather?.city:path.split(".").reduce((o,k)=>o?.[k],record);
  if(v==null||v==="")return "--";
  if(typeof v==="object")return Number.isFinite(v.value)?Math.round(v.value*10)/10+(v.unit||""):"--";
  if(spec.name==="日期")return String(v).slice(0,10);
  if(path==="astro.moonPhase")return localized(v,phase,locale);
  if(path.endsWith("precipitation.type"))return localized(v,precipitation,locale);
  if(isWeatherTime(spec))return String(v).slice(11,16)||"--";
  if(/humidity|cloudCover|probability/.test(path))return Math.round(v*100)+"%";
  if(path.endsWith("degree"))return v+"°";
  if(path.endsWith("compass"))return localized(String(v).toLowerCase(),compass,locale);
  return String(v);
}
// v1 reports a condition independent of daylight. Use the location's local
// timestamps and the same 07:00–19:00 daytime window as the native clock.
const nightIcons={100:"150",101:"151",102:"152",103:"153",300:"350",301:"351",406:"456",407:"457"};
export function weatherIconCode(source,row){
  const code=String(row?.condition?.code??"");
  if(!Object.hasOwn(icons,code))return "999";
  if(!Object.hasOwn(nightIcons,code))return code;
  if(source==="nighttime")return nightIcons[code];
  const local=source==="current"?row.validTime:source==="hourly"?row.forecastTime:null;
  const hour=/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d/.exec(local)?.[1];
  return hour&&(hour<"07"||hour>="19")?nightIcons[code]:code;
}
const cache=new Map();
export function weatherIcon(c,l,weather){
  const i=l.forecastIndex-1,source=l.weatherSource;
  const row=source==="current"?weather?.current:source==="hourly"?weather?.hourly?.hours?.[i]:weather?.daily?.days?.[i]?.[source];
  const key=weatherIconCode(source,row);
  if(!cache.has(key))cache.set(key,icons[key].map(path=>new Path2D(path)));
  const d=Math.min(l.w,l.h);
  c.translate((l.w-d)/2,(l.h-d)/2);c.scale(d/16,d/16);
  for(const path of cache.get(key))c.fill(path);
}
