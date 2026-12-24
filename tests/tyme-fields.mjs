// Node 22.12+ — run node tests/tyme-fields.mjs
import assert from "node:assert/strict";
import * as T from "../static/tyme.mjs";
import {tymeCatalog,regions,officialYears,tymeText} from "../static/tyme-fields.js";
import {values,format} from "../static/fields.js";
import {pageDate,civilKey,parseDay,gridGeometry,dayAt,monthTitle} from "../static/calendar.js";

const day=T.SolarDay.fromYmd(2026,12,23);
const sample=values(new Date(2026,11,23,11,30),"zh-CN");
const caches=new Map();
for(const {key,resolve} of tymeCatalog.values()){
  // Iterate the resolver without the runtime's unsupported-date guard, so
  // misspelled APIs cannot silently become missing fields in the editor.
  const raw=resolve(day,caches);
  assert.equal(typeof raw,"string",key);
  assert.doesNotMatch(raw,/\[object Object\]|NaN|undefined/,key);
  assert.equal(raw,tymeText(key,day),key);
  assert.ok(!format("{"+key+"}",sample).includes("{Tyme."),key);
}
const calendars=[day,day.getLunarDay(),day.getRabByungDay(),day.getHijriDay(),
  ...[T.HebrewDay,T.IndianDay,T.UmmAlQuraDay,T.DiyanetDay,T.PersianDay,T.SakaDay,T.BanglaDay,T.EthiopianDay,
    T.KoreanLunarDay,T.MyanmarDay,T.BikramSambatDay,T.BhutaneseDay,T.MongolianDay,T.ThaiLunarDay,T.VietnameseLunarDay].map(c=>c.fromSolarDay(day))];
const actual=[...tymeCatalog.values()].filter(item=>item.section==="世界历法"&&item.name==="全称");
assert.equal(actual.length,calendars.length);
for(const [index,item] of actual.entries())assert.equal(tymeText(item.key,day),String(calendars[index]),item.group);
const newYear=T.SolarDay.fromYmd(2026,2,17);
assert.match(tymeText("Tyme.节日.全部",newYear),/春节/);
assert.match(tymeText("Tyme.节日.含届数",T.SolarDay.fromYmd(2026,11,9)),/第35个全国消防日/);
assert.equal(tymeText("Tyme.公告假日.CN.名称",newYear),"");
assert.equal(tymeText("Tyme.宋韶光通胜.等第",T.SolarDay.fromYmd(2026,12,12)),"中吉");
assert.equal(tymeText("Tyme.宋韶光通胜.等第",T.SolarDay.fromYmd(2015,4,15)),"");
assert.equal(tymeText("Tyme.农历.闰月",T.SolarDay.fromYmd(2025,7,25)),"闰月");
assert.equal(tymeText("Tyme.未知.名称",day),"");
const almanac=T.DayAlmanac.fromSolarDay(day);
assert.equal(tymeText("Tyme.黄历.时辰吉凶",day),almanac.getHourFortunes().map(String).join(" · "));
for(const row of almanac.getZodiacFortunes()){
  assert.equal(tymeText("Tyme.生肖流月."+row.getZodiac(),day),row.getText());
}
assert.match(tymeText("Tyme.节日.届数说明",T.SolarDay.fromYmd(2026,11,9)),/举办序号/);
assert.equal(tymeText("Tyme.九星盘.日盘",day),String(almanac.getDayNineStarChart()));
let holidays=0,work=0;
for(const [region,years] of officialYears)for(const year of years){
  const data=T.OfficialHolidayCalendar.create(region,year).getDays(true);
  for(const holiday of data.filter((h,i)=>i===0||h.isWork())){
    const date=holiday.getDay();
    assert.equal(tymeText("Tyme.公告假日."+region+".名称",date),holiday.getName());
    assert.equal(tymeText("Tyme.公告假日."+region+".休班",date),holiday.isWork()?"班":"休");
    for(const name of ["地区","届数说明","届数来源","核验日期"]){
      const field=tymeCatalog.get("Tyme.公告假日."+region+"."+name);
      assert.equal(field.resolve(date,new Map()),tymeText(field.key,date));
    }
    holidays++;if(holiday.isWork())work++;
  }
}
assert.ok(holidays&&work);
for(const region of regions){
  const h=T.HolidayCalendar.of(region).getDays(2026,true)[0];
  if(h)assert.equal(tymeText("Tyme.规则假日."+region+".名称",h.getDay()),h.getName());
}
for(const y of [1901,1940,1950,2051,2099]){
  const v=values(new Date(y,0,1),"zh-CN");
  assert.equal(format("yyyy-MM-dd",v),y+"-01-01");
  assert.ok(format("{Tyme.农历.全称}",v).includes("农历"));
}
const leap=parseDay("2028-02-29");
assert.equal(monthTitle("yyyy年M月",new Date(2026,11,1),"zh-CN"),"2026年12月");
assert.equal(pageDate(parseDay("2099-12-31"),"month",1),null);
assert.equal(pageDate(parseDay("1901-01-01"),"week",-1),null);
for(const kind of ["week","month"])for(const direction of ["horizontal","vertical"])
  for(const weekStart of [0,1,6])for(const weekdays of [true,false])for(const compact of [true,false]){
    const l={kind,weekStart,direction,weekdays,compact,showTitle:true,w:350,h:310,sx:1,sy:1,adjacent:true};
    const g=gridGeometry(l,leap);
    for(let i=0;i<7*g.rows;i++){
      const x=g.vertical?g.header+g.w/2:g.w*(i%7+.5);
      const y=g.title+(g.vertical?g.h*(i+.5):g.header+g.h*(Math.floor(i/7)+.5));
      assert.equal(civilKey(dayAt(l,leap,x,y)),civilKey(new Date(g.y,g.m,g.base+i)));
    }
  }
console.log({fields:tymeCatalog.size,calendars:calendars.length,regions:regions.length,officialRegions:officialYears.size,holidays,work});
