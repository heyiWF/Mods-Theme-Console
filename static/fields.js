import {SolarDay, SolarTime} from "./tyme.mjs";
import {tymeText} from "./tyme-fields.js";
import {weatherGroups,weatherText,sampleWeather} from "./weather.js";
import {statusFields} from "./status.js";

export const presets = {
  时间:"HH:mm", 秒钟:"HH:mm:ss", 毫秒:"ss.SSS", 十二小时:"hh:mm a", 上午下午:"a",
  日期:"yyyy 年 M 月 d 日", 星期:"EEEE", 月份:"MMMM", 完整月份:"{完整月份}", 年月:"yyyy / MM", 日:"dd",
  中文日期:"YYY年MMM月DD日", 自定义:"M月d日 E · {农历}"
};
export const groups = {
  "日期与时间":Object.keys(presets),
  "系统状态":["电量百分比","网络状态"],
  ...weatherGroups,
  "农历与节气":"农历 农历全称 农月 农日 生肖 干支年 干支月 干支日 时辰 八字 节气 当日节气 节气日 物候 月相 节日 假日 星座".split(" "),
  "黄历与天象":"宜 忌 时宜 时忌 值日 十二神 九星 月将 吉神凶煞 二十八宿 六曜 小六壬 胎神 彭祖百忌 纳音 喜神 财神 福神 冲煞".split(" "),
  "更多历法":"回历 藏历 三伏 数九 梅雨 儒略日 年内日序 今日进度".split(" ")
};
// A live clock and one or more selected dates can share the same frame.
const dayValues=new Map(),hourValues=new Map();
function remember(map,key,value){
  if(map.size>=16)map.delete(map.keys().next().value);
  map.set(key,value);
}
const text = x => x == null ? "" : Array.isArray(x) ? x.map(text).join("  ") : String(x);
const digits = "零一二三四五六七八九";
const cn = n => n<10 ? digits[n] : (n<20?"":digits[Math.floor(n/10)])+"十"+(n%10?digits[n%10]:"");
const pad = n => String(n).padStart(2,"0");

export function values(date, locale, status) {
  const y=date.getFullYear(), m=date.getMonth()+1, d=date.getDate(), h=date.getHours();
  const hour=h%12||12, min=date.getMinutes(), sec=date.getSeconds();
  const key=[y,m,d,locale].join("-");
  const hourKey=key+"-"+h;
  let daily=dayValues.get(key),hourly=hourValues.get(hourKey);
  if(!daily) {
    const s=SolarDay.fromYmd(y,m,d), l=s.getLunarDay(), cycle=l.getSixtyCycle();
    const month=l.getLunarMonth().getName(), en=locale==="en-US", ko=locale==="ko-KR";
    const local=(type,style)=>date.toLocaleDateString(locale,{[type]:style});
    const year=zero=>en||ko?y:String(y).replace(/\d/g,n=>n==="0"?zero:digits[n]);
    const branch=cycle.getEarthBranch(), stem=cycle.getHeavenStem();
    daily={
      tymeDay:s,yyyy:y,yy:pad(y%100),YYY:year("〇"),YYYY:year("零"),M:m,MM:pad(m),
      MMM:locale.startsWith("zh")?cn(m):local("month","short"),
      MMMM:locale.startsWith("zh")?cn(m):local("month","long"),
      完整月份:locale.startsWith("zh")?cn(m)+"月":local("month","long"),
      d,dd:pad(d),DD:en||ko?d:cn(d),E:local("weekday","short"),EEEE:local("weekday","long"),
      农历:month+l.getName(),农历全称:text(l),农月:month,农日:l.getName(),
      生肖:text(l.getYearSixtyCycle().getEarthBranch().getZodiac()),
      干支年:text(l.getYearSixtyCycle()),干支月:text(l.getMonthSixtyCycle()),干支日:text(cycle),
      节气:text(s.getTerm()),当日节气:s.getTermDay().getDayIndex()===0?text(s.getTerm()):"",
      节气日:text(s.getTermDay()),物候:text(s.getPhenology()),月相:text(s.getPhase()),
      节日:[s.getFestival(),l.getFestival()].filter(Boolean).map(f=>f.getName()).join(" · "),
      假日:text(s.getLegalHoliday()),星座:text(s.getConstellation()),
      宜:text(l.getRecommends()),忌:text(l.getAvoids()),值日:text(l.getDuty()),十二神:text(l.getTwelveStar()),
      九星:text(l.getNineStar()),月将:text(s.getMonthGeneral()),吉神凶煞:text(l.getGods()),
      二十八宿:text(l.getTwentyEightStar()),六曜:text(l.getSixStar()),小六壬:text(l.getMinorRen()),胎神:text(l.getFetusDay()),
      彭祖百忌:text(cycle.getPengZu()),纳音:text(cycle.getSound()),喜神:text(stem.getJoyDirection()),
      财神:text(stem.getWealthDirection()),福神:text(stem.getMascotDirection()),
      冲煞:"冲"+branch.getOpposite().getZodiac()+" 煞"+branch.getOminous(),
      回历:text(s.getHijriDay()),藏历:tymeText("Tyme.藏历.全称",s),三伏:text(s.getDogDay()),数九:text(s.getNineDay()),
      梅雨:text(s.getPlumRainDay()),儒略日:text(s.getJulianDay()),年内日序:s.getIndexInYear()+1
    };
    remember(dayValues,key,daily);
  }
  if(!hourly) {
    const t=SolarTime.fromYmdHms(y,m,d,h,min,sec).getLunarHour();
    hourly={时辰:t.getName(),八字:text(t.getEightChar()),时宜:text(t.getRecommends()),时忌:text(t.getAvoids())};
    remember(hourValues,hourKey,hourly);
  }
  return {weather:status===undefined?sampleWeather(date):status?.weather,...daily,...hourly,...statusFields(locale,status),locale,H:h,HH:pad(h),h:hour,hh:pad(hour),m:min,mm:pad(min),s:sec,ss:pad(sec),
    SSS:String(date.getMilliseconds()).padStart(3,"0"),
    a:date.toLocaleTimeString(locale,{hour:"numeric",hour12:true}).replace(/[0-9:\s时時시]/g,""),
    今日进度:((h*3600+min*60+sec)/864).toFixed(1)+"%"};
}

export const tokens=/''|'(?:[^']|'')*'|\{[^{}]+\}|y+|Y+|M+|d+|D+|E+|HH|H|hh|h|mm|m|ss|s|SSS|a/g;
export function format(pattern, fields) {
  const rendered=pattern.slice(0,200).replace(tokens,
    token=>token==="''"?"'":token.startsWith("'")?token.slice(1,-1).replaceAll("''","'"):
      (token.startsWith("{Tyme.")?tymeText(token.slice(1,-1),fields.tymeDay):
       token.startsWith("{")?weatherText(token.slice(1,-1),fields.weather,fields.locale):undefined)??
      fields[token.startsWith("{")?token.slice(1,-1):
        token[0]==="y"?(token.length===2?"yy":"yyyy"):
        token[0]==="Y"?(token.length===3?"YYY":"YYYY"):
        token[0]==="M"?token.slice(0,4):
        token[0]==="d"?token.slice(0,2):
        token[0]==="D"?"DD":
        token[0]==="E"?(token.length>=4?"EEEE":"E"):token]??token);
  return fields.locale==="ja-JP"?rendered:rendered
    .replace(/([一-龥])([a-zA-Z0-9])/g,"$1 $2").replace(/([a-zA-Z0-9])([一-龥])/g,"$1 $2");
}
