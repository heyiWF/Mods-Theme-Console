import * as T from "./tyme.mjs";

// Token paths are registry keys. A theme cannot call methods or index
// arbitrary objects. Date conversions are shared only within a civil day.
export const tymeCatalog=new Map();
export const regions=T.HolidayCalendar.getRegions();
const days=new Map();
const join=xs=>[...new Set(xs.filter(v=>v!=null&&v!=="").map(String))].join(" · ");
const display=x=>x==null?"":Array.isArray(x)?join(x):String(x);
const mark=(test,label)=>test?label:"";
const keyOf=day=>[day.getYear(),day.getMonth(),day.getDay()].join("-");
function register(section,group,load,fields,region=""){
  const prefix=["Tyme",group,region].filter(Boolean).join(".");
  for(const [name,read] of Object.entries(fields)){
    const key=prefix+"."+name;
    tymeCatalog.set(key,{key,section,group,name,region,resolve:(day,memo)=>{
      if(!memo.has(prefix))memo.set(prefix,load(day));
      const value=memo.get(prefix);
      return value==null?"":display(read(value,day));
    }});
  }
}
export function tymeText(key,day){
  if(!key.startsWith("Tyme."))return;
  const item=tymeCatalog.get(key);
  if(!item||!day)return "";
  const date=keyOf(day);
  if(!days.has(date)){
    if(days.size>=16)days.delete(days.keys().next().value);
    days.set(date,new Map());
  }
  const cache=days.get(date);
  if(!cache.has(key)){
    // Some lunar tables and published calendars cover only specific years.
    // Never let one unsupported date blank the rest of a field or artboard.
    try{cache.set(key,item.resolve(day,cache))}catch{cache.set(key,"")}
  }
  return cache.get(key);
}

const leapYear=x=>mark(x.isLeapYear(),"闰年"),leapMonth=x=>mark(x.isLeapMonth(),"闰月");
const monthDays=x=>x.getDayCount(),monthName=x=>x.getMonthName();
function calendar(name,type,extra={},month=monthName){
  register("世界历法",name,typeof type==="function"&&type.fromSolarDay?d=>type.fromSolarDay(d):type,
    {全称:x=>x,年:x=>x.getYear(),月:x=>x.getMonth(),月名:month,日:x=>x.getDay(),...extra});
}
calendar("公历",d=>d,{
  星期:x=>"星期"+x.getWeek(),年内日序:x=>x.getIndexInYear()+1,本月天数:x=>x.getSolarMonth().getDayCount(),
  季度:x=>Math.ceil(x.getMonth()/3),儒略日:x=>x.getJulianDay().getDay(),
  月内周序:x=>x.getSolarWeek(1).getIndex()+1,年内周序:x=>x.getSolarWeek(1).getIndexInYear()+1,
  闰年:x=>mark(x.getSolarMonth().getSolarYear().isLeap(),"闰年")
},x=>x.getSolarMonth().getName());
calendar("农历",d=>d.getLunarDay(),{
  日名:x=>x.getName(),闰月:x=>mark(x.getLunarMonth().isLeap(),"闰月"),本月天数:x=>x.getLunarMonth().getDayCount(),
  干支年:x=>x.getYearSixtyCycle(),干支月:x=>x.getMonthSixtyCycle(),干支日:x=>x.getSixtyCycle(),
  生肖:x=>x.getYearSixtyCycle().getEarthBranch().getZodiac(),三柱:x=>x.getThreePillars()
},x=>x.getLunarMonth().getName());
calendar("藏历",d=>d.getRabByungDay(),{
  日名:x=>x.getName(),月别名:x=>x.getRabByungMonth().getAlias(),闰月:x=>mark(x.getRabByungMonth().isLeap(),"闰月"),
  闰日:x=>mark(x.isLeap(),"闰日"),本月天数:x=>x.getRabByungMonth().getDayCount(),
  年名:x=>x.getRabByungMonth().getRabByungYear().getName(),含闰日序:x=>x.getDayWithLeap()
},x=>x.getRabByungMonth().getName());
calendar("回历",d=>d.getHijriDay(),{英文月名:x=>x.getHijriMonth().getEnglishName(),
  本月天数:x=>x.getHijriMonth().getDayCount(),年内日序:x=>x.getIndexInYear()+1},x=>x.getHijriMonth().getName());
calendar("希伯来历",T.HebrewDay,{闰年:leapYear,本月天数:x=>T.HebrewDay.getMonthDays(x.getYear(),x.getMonth())});
// This API exposes a lunar month and a tithi at 06:00 IST, without a year.
register("世界历法","印度阴阳历",d=>T.IndianDay.fromSolarDay(d),{
  全称:x=>x,月:x=>x.getMonth(),月名:monthName,日:x=>(x.getTithi()-1)%15+1,太阴日:x=>x.getTithi(),月分:x=>x.getPaksha()
});
calendar("乌姆库拉历",T.UmmAlQuraDay,{闰年:leapYear,本月天数:monthDays});
calendar("土耳其Diyanet历",T.DiyanetDay,{本月天数:monthDays});
for(const [name,type] of [["波斯历",T.PersianDay],["印度Saka历",T.SakaDay],["孟加拉历",T.BanglaDay],["埃塞俄比亚历",T.EthiopianDay]])
  calendar(name,type,{闰年:leapYear,本月天数:monthDays});
calendar("韩国阴历",T.KoreanLunarDay,{闰月:leapMonth,本月天数:monthDays});
calendar("缅甸历",T.MyanmarDay,{本月天数:x=>x.getMonthDays(),全年天数:x=>x.getYearDays(),
  月相:x=>x.getMoonPhaseName(),半月日序:x=>x.getFortnightDay(),闰年:x=>mark(x.isWatat(),"闰年"),
  年型:x=>x.getYearType(),大闰年:x=>mark(x.isBigWatat(),"大闰年")});
calendar("尼泊尔历",T.BikramSambatDay,{本月天数:x=>x.getMonthDays(),全年天数:x=>x.getYearDays(),已核验:x=>mark(x.isVerified(),"已核验")});
for(const [name,type] of [["不丹历",T.BhutaneseDay],["蒙古历",T.MongolianDay]])
  calendar(name,type,{闰月:leapMonth,闰日:x=>mark(x.isLeapDay(),"闰日"),饶迥:x=>x.getCycle(),周期年:x=>x.getYearOfCycle()});
calendar("泰国阴历",T.ThaiLunarDay,{年型:x=>x.getYearType(),原始月序:x=>x.getMonthRaw(),闰月:leapMonth,月相:x=>x.getMoonPhase(),半月日序:x=>x.getFortnightDay(),后月:x=>mark(x.isLateMonth(),"后月")});
calendar("越南农历",T.VietnameseLunarDay,{闰月:x=>mark(x.isLeap(),"闰月"),本月天数:monthDays});
register("世界历法","纪年",d=>d,{
  日本年号:d=>T.Era.of(d)?.getName(),年号年:d=>T.Era.of(d)?.getYearName(d),
  年号起始日:d=>T.Era.of(d)?.getStart(),年号年数:d=>T.Era.of(d)?.getYear(d),
  佛历年:d=>T.Era.getBuddhistYear(d.getYear()),民国年:d=>T.Era.getMinguoYear(d.getYear()),主体年:d=>T.Era.getJucheYear(d.getYear())
});

const categories=T.Festivals.getCategories();
register("节日与纪念日","节日",d=>T.Festivals.of(d,true),{
  全部:f=>f.getNames(),含届数:f=>f.getNames(true),首个:f=>f.getEntries()[0]?.getName(),
  数量:f=>f.getEntries().length,届数:f=>f.getEntries().map(e=>e.getOrdinal()),
  来源:f=>f.getEntries().map(e=>e.getSource()),说明:f=>f.getEntries().map(e=>e.getNote()),
  适用地区:f=>f.getEntries().flatMap(e=>e.getRegions()),类别:f=>f.getEntries().map(e=>T.Festivals.getCategoryName(e.getCategory())),
  届数说明:f=>f.getEntries().map(e=>e.getOrdinalInfo()?.scope),
  届数地区:f=>f.getEntries().map(e=>e.getOrdinalInfo()?.region),
  届数来源:f=>f.getEntries().flatMap(e=>e.getOrdinalInfo()?.sources||[]),
  核验日期:f=>f.getEntries().map(e=>e.getOrdinalInfo()?.verifiedOn),
  活动天数:f=>f.getPeriods().map(p=>p.getDayCount()),活动来源:f=>f.getPeriods().map(p=>p.getSource()),
  多日活动:f=>f.getPeriods().map(p=>p.getName()),活动起止:f=>f.getPeriods().map(p=>p.getStart()+" – "+p.getEnd()),
  ...Object.fromEntries(categories.flatMap(k=>{
    const key=T.Festivals.getCategoryName(k);
    return [[key,f=>f.getByCategory(k).map(e=>e.getName())],[key+"含届数",f=>f.getByCategory(k).map(e=>e.getOrdinalName())]];
  }))
});
register("节日与纪念日","节日来源",d=>d,{
  公历节日:d=>d.getFestival()?.getName(),农历节日:d=>d.getLunarDay().getFestival()?.getName(),
  民俗节日:d=>T.FolkFestival.of(d).getNames(),纪念日:d=>T.AnniversaryFestival.of(d).getNames(),
  佛历节日:d=>T.BuddhistFestival.of(d.getLunarDay()).getNames(),道历节日:d=>T.TaoistFestival.of(d.getLunarDay()).getNames(),
  神明诞辰:d=>T.DeityFestival.fromLunarDay(d.getLunarDay())?.getNames(),
  希伯来节日:d=>T.HebrewFestival.of(d).getNames(),印度节日:d=>T.IndianFestival.of(d).getNames(),
  伊斯兰节日:d=>T.IslamicFestival.of(d).getNames(),法定假日:d=>d.getLegalHoliday()
});

const holidays={
  名称:h=>h.getName(),含届数:h=>h.getOrdinalName(),届数:h=>h.getOrdinal(),休班:h=>h.isWork()?"班":"休",
  放假:h=>h.isWork()?"":h.getName(),补班:h=>h.isWork()?h.getName():"",
  地区:h=>h.getRegion(),届数说明:h=>h.getOrdinalInfo()?.scope,届数来源:h=>h.getOrdinalInfo()?.sources,核验日期:h=>h.getOrdinalInfo()?.verifiedOn
};
export const officialYears=new Map();
for(const code of regions){
  register("地区假日","规则假日",d=>T.HolidayCalendar.of(code).getHoliday(d),holidays,code);
  const years=T.OfficialHolidayCalendar.getAvailableYears(code);
  if(!years.length)continue;
  officialYears.set(code,years);
  register("地区假日","公告假日",d=>years.includes(d.getYear())?
    T.OfficialHolidayCalendar.create(code,d.getYear()).getHoliday(d):null,holidays,code);
}

register("天象与通胜","天象",d=>d,{
  节气:d=>d.getTerm(),节气日:d=>d.getTermDay(),当日节气:d=>d.getTermDay().getDayIndex()===0?d.getTerm():"",
  交节时间:d=>d.getTerm().getJulianDay().getSolarTime(),下个节气:d=>d.getTerm().next(1),
  下次交节时间:d=>d.getTerm().next(1).getJulianDay().getSolarTime(),
  距下个节气:d=>d.getTerm().next(1).getSolarDay().subtract(d),
  物候:d=>d.getPhenology(),物候日:d=>d.getPhenologyDay(),月相:d=>d.getPhase(),月相日:d=>d.getPhaseDay(),
  星座:d=>d.getConstellation(),月将:d=>d.getMonthGeneral(),三伏:d=>d.getDogDay(),数九:d=>d.getNineDay(),梅雨:d=>d.getPlumRainDay()
});
register("天象与通胜","黄历",d=>T.DayAlmanac.fromSolarDay(d),{
  农月大小:a=>a.getLunarMonthSize(),值日:a=>a.getDuty(),值日说明:a=>a.getDutyAdvice().getDescription(),
  建除宜:a=>a.getDutyAdvice().getRecommends(),建除忌:a=>a.getDutyAdvice().getAvoids(),
  冲煞:a=>a.getClash(),武侯出行:a=>a.getWuHouDay(),出行吉凶:a=>a.getWuHouDay().getLuck(),出行说明:a=>a.getWuHouDay().getDescription(),空亡:a=>a.getVoidBranches(),
  贵人时:a=>a.getNobleHours().map(h=>h.getName()),吉时:a=>a.getLuckyHours().map(h=>h.getName()),
  时辰吉凶:a=>a.getHourFortunes(),今日吉数:a=>a.getDailyNumbers(),本年生肖数:a=>a.getYearZodiacNumbers(),
  三合生肖:a=>a.getTriangleZodiacNumbers().map(n=>n.getZodiac()),六合生肖:a=>a.getCombineZodiacNumbers().getZodiac(),
  岁破:a=>mark(a.isYearBreak(),"岁破"),月破:a=>mark(a.isMonthBreak(),"月破"),天赦:a=>mark(a.isHeavenlyPardon(),"天赦"),
  四离:a=>mark(a.isFourDeparture(),"四离"),四绝:a=>mark(a.isFourSeverance(),"四绝"),
  风水常识:a=>a.getFengShuiTip(),解梦:a=>a.getDreamOracle()
});
register("天象与通胜","九星盘",d=>T.DayAlmanac.fromSolarDay(d),{
  年盘:a=>a.getYearNineStarChart(),月盘:a=>a.getMonthNineStarChart(),日盘:a=>a.getDayNineStarChart(),
  年盘中星:a=>a.getYearNineStarChart().getCenterStar(),月盘中星:a=>a.getMonthNineStarChart().getCenterStar(),
  日盘中星:a=>a.getDayNineStarChart().getCenterStar()
});
register("天象与通胜","生肖流月",d=>T.DayAlmanac.fromSolarDay(d).getZodiacFortunes(),{
  全部:rows=>rows,
  ...Object.fromEntries([..."鼠牛虎兔龙蛇马羊猴鸡狗猪"].map((name,i)=>[name,rows=>rows[i]?.getText()]))
});
for(const [id,name] of [["tyme","Tyme通胜"],["cnlunar","cnlunar通胜"],["folk","民间建除"],["weighted","港式加权"],["mastersung","宋韶光通胜"]]){
  register("天象与通胜",name,d=>T.DayAlmanac.fromSolarDay(d).getTungShing(id),{
    宜:r=>r.recommends,忌:r=>r.avoids,冲:r=>r.clash,吉时:r=>r.luckyHours,
    喜神:r=>r.directions.joy,财神:r=>r.directions.wealth,依据:r=>r.reason,
    ...(id==="mastersung"?{等第:r=>r.grade,贵神:r=>r.directions.noble,备注:r=>r.note,原载农历:r=>r.sourceLunar,资料差异:r=>r.discrepancies}:
      {福神:r=>r.directions.fortune,阳贵:r=>r.directions.yang,阴贵:r=>r.directions.yin,吉神:r=>r.goodGods,凶神:r=>r.badGods}),
    ...(["tyme","cnlunar"].includes(id)?{}:{注意:r=>r.caution})
  });
}
