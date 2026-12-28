(async()=>{
  const {draw,layoutFor}=await import(new URL("./render.js",document.baseURI).href);
  const {starter}=await import(new URL("./templates.js",document.baseURI).href);
  const {pack,unpack}=await import(new URL("./pack.js",document.baseURI).href);
  const typography=await import(new URL("./typography.js",document.baseURI).href);
  const {roleOf,selectionRange,styleSelection,styledParts,rebase,validText,marqueeOffset,colonOffset}=typography;
  const expectText=(ok,message)=>{if(!ok)throw Error("Typography: "+message)};
  const rich={kind:"field",format:"HH:mm:ss",w:330,h:100,x:0,y:0,id:"rich",fill:"#292640",size:30};
  expectText(roleOf(rich)==="time"&&roleOf({kind:"field",format:"yyyy年M月"})==="date"&&
    roleOf({kind:"field",format:"{宜}"})==="supporting"&&roleOf({...rich,role:"date"})==="date","role");
  styleSelection(rich,...selectionRange(rich,0,1),{font:"Georgia",size:46});
  styleSelection(rich,3,5,{font:"monospace",size:28});
  const parts=styledParts(rich,{HH:"23",mm:"04",ss:"56"});
  expectText(parts.map(p=>p.text).join("")==="23:04:56"&&parts[0].style.size===46&&parts[2].style.size===28,"field ranges");
  const emoji={kind:"text",text:"A🌙B"};
  styleSelection(emoji,...selectionRange(emoji,1,2),{size:33});
  rebase(emoji,"周 A🌙B");emoji.text="周 A🌙B";
  expectText(validText(emoji)&&emoji.runs[0].from===3&&emoji.runs[0].to===5,"UTF-16 offsets");
  const sample=document.createElement("canvas");sample.width=360;sample.height=200;
  const paint=sample.getContext("2d"),log=[],write=paint.fillText.bind(paint);
  paint.fillText=(text,x,y)=>{log.push([text,x+paint.getTransform().e,y,paint.font]);write(text,x,y)};
  const base={...starter("clock","mono"),layers:[rich],width:360,height:200,dpi:160};
  const instant=new Date(2028,1,29,12,34,56);
  const deviceField={...rich,format:"{电量百分比} · {网络状态}",runs:[],overflow:"shrink"};
  const readStatus=(state,locale="zh-CN")=>{
    const panel={...base,locale,layers:[deviceField]};
    log.length=0;
    draw(paint,panel,panel,instant,new Map(),false,state);
    return log.map(row=>row[0]).join("");
  };
  expectText(readStatus()==="68% · Wi-Fi","web status sample");
  expectText(readStatus(null)==="--% · 离线","missing status");
  expectText(readStatus({battery:68,network:"other"})==="68% · 在线","reachable, no network type");
  expectText(readStatus({battery:68,network:"unknown"})==="68% · 离线","unreachable, no network type");
  expectText(readStatus({battery:68,network:"other"},"en-US")==="68% · Online","online translation");
  expectText(readStatus({battery:0,network:"offline"})==="0% · 离线","empty battery and offline");
  expectText(readStatus({battery:100,network:"mobile"},"zh-TW")==="100% · 行動網路","full battery");
  expectText(readStatus({battery:53,charging:true,network:"ethernet"},"en-US")==="53% · Ethernet","charging");
  expectText(readStatus({battery:-1,network:"fair"},"ko-KR")==="--% · Wi-Fi","weak signal");
  expectText(readStatus({battery:101,network:"other"},"ja-JP")==="--% · オンライン","other network");
  const uses=typography.usesDeviceStatus;
  expectText(uses(deviceField,true)&&uses({kind:"status",indicator:"network"},true)&&
    !uses({kind:"status",indicator:"battery"},true)&&!uses({...rich,format:"{电量百分比} '{网络状态}'"},true),
    "battery-only themes must not request connectivity checks");
  expectText(uses(deviceField)&&uses({kind:"field",field:"电量百分比"})&&uses({...rich,format:"HH:mm {网络状态}"})&&
    !uses({...rich,format:"'{电量百分比}' HH:mm"})&&!uses({kind:"text",text:"{网络状态}"})&&!uses(rich),"status dependencies");
  const redraw=ms=>{log.length=0;draw(paint,base,base,new Date(+instant+ms),new Map())};
  redraw(0);
  expectText(log[0][0]==="12"&&log[0][3].includes("46px")&&log[2][3].includes("28px"),"mixed type sizes");
  paint.font=log[1][3];paint.textBaseline="alphabetic";
  expectText(log[1][0]===":"&&Math.abs(log[1][2]-log[0][2]-colonOffset(paint,":",rich.size))<.01,"optical colon");
  // Exercise the real layout and rasterizer. Isolate separator ink so that
  // bounds can be checked without using the metric formula under test.
  function checkColons(families){
    const bitmap=document.createElement("canvas");
    bitmap.width=680;bitmap.height=220;
    const pen=bitmap.getContext("2d",{willReadFrequently:true}),fill=pen.fillText.bind(pen);
    let drawn,baseline,checks=0,maxError=0;
    pen.fillText=(s,x,y)=>{
      if(s!==":"&&s!=="："){baseline=y+pen.getTransform().f;return}
      if(drawn)throw Error("extra separator");
      drawn={baseline:y+pen.getTransform().f,font:pen.font};
      fill(s,x,y);
    };
    for(const font of families)for(const sep of [":","："]){
      for(const [size,weight,italic] of [[24,300,false],[59,700,true],[96,900,false]]){
        let reference;
        for(const [left,right,lineHeight] of [[18,22,1],[138,46,1.2],[36,167,2]]){
          const kind=left===138?"field":"text";
          const l={kind,format:"HH"+sep+"mm",text:"12"+sep+"34",lineHeight,
            w:bitmap.width,h:bitmap.height,sx:1,sy:1,size:42,overflow:"shrink",runs:[
              {from:0,to:2,font:"serif",size:left,weight:left===138?900:300},
              {from:2,to:3,font,size,weight,italic},
              {from:3,to:5,font:"monospace",size:right,italic:left===36}]};
          baseline=undefined;drawn=null;pen.clearRect(0,0,l.w,l.h);pen.save();
          typography.paintText(pen,l,l,{HH:"12",mm:"34"},0);
          pen.restore();
          const desc=[font,sep,size,weight,italic,left,right].join(" ");
          expectText(drawn&&drawn.font.includes(size+"px"),"separator face "+desc);
          const lift=drawn.baseline-baseline;
          reference??={font:drawn.font,lift};
          expectText(drawn.font===reference.font&&Math.abs(lift-reference.lift)<.01,"mixed runs "+desc);
          const data=pen.getImageData(0,0,l.w,l.h).data;
          let first=l.h,last=-1;
          for(let i=3;i<data.length;i+=4)if(data[i]>10){
            const y=Math.floor(i/4/l.w);
            first=Math.min(first,y);last=Math.max(last,y);
          }
          // With equal sizes the inline box is centred on the row. When
          // sizes differ the common baseline moves, but the lift must not.
          const inlineCentre=baseline-size*.35;
          const error=Math.abs((first+last+1)/2-inlineCentre);
          expectText(first<last&&error<=1.5,"separator ink "+desc+" error "+error);
          maxError=Math.max(maxError,error);checks++;
        }
      }
    }
    for(const text of ["Note: text","注：文字","A:12","12:99"]){
      const l={kind:"text",text,size:52,sx:1,sy:1,w:600,h:180};
      drawn=null;pen.save();typography.paintText(pen,l,l,{},0);pen.restore();
      expectText(!drawn,"ordinary punctuation "+text);
    }
    for(const text of ["时间：12:34","Start:12：34"]){
      const l={kind:"text",text,size:52,sx:1,sy:1,w:600,h:180};
      drawn=null;pen.save();typography.paintText(pen,l,l,{},0);pen.restore();
      expectText(drawn,"time after label "+text);
    }
    return {checks,maxError};
  }
  window.studioColonTests=checkColons;
  const colonReport=checkColons(["sans-serif","serif","monospace","Georgia","Courier New","Microsoft YaHei","KaiTi"]);
  // Sample the exact boundaries. Paint through the full draw path, including
  // number expansion, style runs, stroke and the next repaint deadline.
  const clock={...rich,blinkColon:true,strokeWidth:1,overflow:"shrink"};
  const clockBoard={...base};
  const strokes=[],outline=paint.strokeText.bind(paint);
  paint.strokeText=(s,x,y)=>{strokes.push(s);outline(s,x,y)};
  const at=(layer,ms,live=true)=>{
    strokes.length=log.length=0;
    draw(paint,{...clockBoard,layers:[layer]},clockBoard,new Date(+instant+ms),new Map(),false,undefined,null,live);
    return log.map(row=>row[0]).join("");
  };
  for(const [rate,step] of [["half_second",500],["one_second",1000]]){
    clock.colonBlinkRate=rate;
    for(const [ms,lit] of [[0,true],[499,true],[500,step===1000],[999,step===1000],
      [1000,step===500],[1499,step===500],[1500,false],[1999,false],[2000,true]]){
      const value=at(clock,ms),n=lit?2:0;
      expectText(value.split(":").length===n+1&&strokes.filter(s=>s===":").length===n,"fill and stroke "+rate+" "+ms);
      expectText(+sample.dataset.nextBlink===+instant+ms+step-ms%step,"next blink "+ms);
    }
    const stable={...clock,format:"HH:mm",runs:[],font:"monospace"};
    at(stable,0);
    const digits=log.filter(row=>row[0]!==":");
    at(stable,step);
    expectText(JSON.stringify(log)===JSON.stringify(digits),"stable digit positions "+rate);
    expectText(at(clock,step,false).split(":").length===3&&!sample.dataset.nextBlink,"still export "+rate);
  }
  paint.strokeText=outline;
  expectText(at(rich,500)==="12:34:56"&&!sample.dataset.nextBlink,"old fields stay lit");
  const mixed={...clock,colonBlinkRate:"half_second",runs:[],format:"时间：HH:mm：ss 12:34 'HH:mm' MM:dd"};
  expectText(at(mixed,500)==="时间：123456 12:34 HH:mm 02:29","only clock separators blink");
  for(const [format,lit,dark] of [["hh:mm","12:34","1234"],["mm：ss","34：56","3456"],
    ["h:m:s","12:34:56","123456"],["H':'mm'：'ss","12:34：56","123456"],
    ["{HH} : {mm}","12 : 34","12  34"],["HH:mm / mm:ss","12:34 / 34:56","1234 / 3456"]]){
    const l={...mixed,format};
    expectText(typography.hasTimeSeparators(l)&&at(l,0)===lit&&at(l,500)===dark,"time pattern "+format);
  }
  for(const format of ["yyyy:MM:dd","'12:34'","'HH:mm:ss'","H:ss","ss:mm","12:34","{逐日1.日期}","{Tyme.天象.节气}"]){
    const l={...mixed,format};
    expectText(!typography.hasTimeSeparators(l)&&at(l,0)===at(l,500)&&!sample.dataset.nextBlink,"non-time "+format);
  }
  for(const format of ["{逐日1.民用晨光}","{Tyme.天象.交节时间}"]){
    const l={...mixed,format},lit=at(l,0);
    expectText(lit.includes(":")&&at(l,500)===lit.replaceAll(":",""),"time-valued field "+format);
  }
  const clipped={...mixed,w:16,overflow:"ellipsis",format:"HH:mm"};
  at(clipped,0);
  expectText(!sample.dataset.nextBlink,"truncated separator must not schedule a repaint");
  const animated={...clock,motion:"slide_up"};
  at(animated,900);at(animated,1000);
  expectText(at(animated,1150)==="123456123457","both moving frames blink together");
  const ticker={...rich,kind:"text",runs:[],text:"A: a long label with ordinary punctuation",overflow:"marquee",w:90};
  base.layers=[ticker];redraw(0);
  expectText(log.length===2&&log[0][1]===0,"marquee head");
  redraw(800);expectText(log[0][1]===0,"marquee pause");
  redraw(2000);expectText(Math.abs(log[0][1]+40)<.1&&marqueeOffset(0,120,10,1,ticker)[1]===144,"speed and gap");
  ticker.text="ok";redraw(2500);
  expectText(log.length===1&&log[0][1]>0&&!sample.dataset.textMoving,"short text");
  base.layers=[rich];base.typography={time:{scale:1.5,motion:"slide_up"}};
  redraw(3000);redraw(3150);
  expectText(log.length===10&&log[0][3].includes("46px")&&log[5][3].includes("69px"),"role scale and transition");
  const doc=starter("clock","aurora");
  doc.layers=doc.layers.filter(l=>["rect","ellipse","ring"].includes(l.kind));
  const bundle=await pack(doc,"clock",{},null);
  const saved=await unpack(bundle);
  const dual={...doc,landscape:{width:800,height:360,dpi:160,mode:"fit",background:"#4c739d",accent:"#ffdd99",layers:[]}};
  const weather=await import(new URL("./weather.js",document.baseURI).href);
  const samples=weather.sampleWeather(instant);
  expectText(weather.weatherText("实况.湿度",samples)==="62%"&&
    weather.weatherText("逐日7.最高温",samples)==="28°C"&&weather.weatherText("逐时24.温度",samples)==="20°C"&&
    weather.weatherText("逐日2.白天天气",samples)==="小雨"&&weather.weatherText("实况.天气",null)==="--","weather fields");
  expectText(weather.weatherText("实况.风向",samples,"zh-CN")==="东南风"&&
    weather.weatherText("逐日7.月相",samples,"zh-TW")==="滿月"&&
    weather.weatherText("逐日4.夜间降水类型",samples,"zh-CN")==="无降水"&&
    weather.weatherText("逐日1.民用晨光",samples)==="05:49"&&
    weather.weatherText("逐日3.夜间结束时间",samples)==="07:00"&&
    /^\d{4}-\d{2}-\d{2}$/.test(weather.weatherText("逐日1.日期",samples)),"weather labels");
  const clear={condition:{code:"100"},validTime:"2026-12-27T19:00+08:00",forecastTime:"2026-12-28T07:00+08:00"};
  const iconCode=weather.weatherIconCode;
  expectText(iconCode("current",clear)==="150"&&iconCode("hourly",clear)==="100"&&
    iconCode("current",{...clear,validTime:"2026-12-27T18:59-05:00"})==="100"&&
    iconCode("hourly",{...clear,forecastTime:"2026-12-28T06:59-05:00"})==="150"&&
    iconCode("nighttime",clear)==="150"&&iconCode("daytime",clear)==="100"&&
    weather.weatherText("实况.图标代码",{current:clear})==="100","local day and night icons");
  expectText(iconCode("current",{condition:{code:"100"}})==="100"&&
    iconCode("nighttime",{condition:{code:"300"}})==="350"&&
    iconCode("nighttime",{condition:{code:"305"}})==="305"&&
    iconCode("nighttime",{condition:{code:"150"}})==="150"&&
    iconCode("current",null)==="999","weather icon fallbacks");
  const weatherLayer={kind:"field",format:"'{实况.天气}' {逐日7.最高温} {逐时24.温度}"};
  expectText(typography.weatherNeeds(weatherLayer).join()==="daily,hourly","weather dependencies");
  const icon={id:"sun",kind:"weather",weatherSource:"hourly",forecastIndex:24,x:0,y:0,w:56,h:56};
  const {Interactions}=await import(new URL("./interactions.js",document.baseURI).href);
  for(const embedded of [false,true]){
    const parent=document.createElement("div"),preview=document.createElement("canvas");
    parent.append(preview);
    const flow=new Interactions(preview,()=>{},embedded);
    const data={city:"北京",hourly:{metadata:{attributions:["QWeather"]}}};
    flow.sync({...doc,layers:[icon]},doc,true,data);
    const city=flow.surface.querySelector("md-text-button");
    expectText(embedded?city?.textContent==="北京"&&typeof city.onclick==="function":!city,
      "weather keeps only the embedded city selector");
    flow.sync({...doc,layers:[]},doc,true,data);
    expectText(!flow.surface.querySelector("md-text-button"),"city selector follows visible weather layers");
  }
  const button={id:"go",kind:"control",control:"filled",action:"dialog",target:"detail",x:20,y:12,w:96,h:48};
  const design={...dual,layers:[button],pages:[{...dual.landscape,id:"detail",name:"Forecast",layers:[icon]}]};
  // The same assertions run in Chromium and Android WebView, even offline.
  const dates=await import(new URL("./calendar.js",document.baseURI).href);
  const styles=await import(new URL("./theme-settings.js",document.baseURI).href);
  const blinking={...clock,bindings:{blinkColon:{id:"blink",label:"Blink"},colonBlinkRate:{id:"rate",label:"Rate"}}};
  const exported=(await unpack(await pack({...doc,layers:[blinking]},"clock",{},null))).doc;
  const slower=styles.withSettings(exported,{blink:true,rate:"one_second"});
  expectText(at(slower.layers[0],500)==="12:34:56"&&at(slower.layers[0],1000)==="123457"&&
    at(styles.withSettings(exported,{blink:false}).layers[0],1000)==="12:34:57","blink binding round trip");
  const extension=await import(new URL("./tyme-fields.js",document.baseURI).href);
  const fieldsApi=await import(new URL("./fields.js",document.baseURI).href);
  const leap=dates.parseDay("2028-02-29");
  expectText(dates.monthTitle("yyyy年M月",leap,"zh-CN")==="2028年2月"&&dates.parseDay("2027-02-29")===null,"title and leap day");
  expectText(dates.civilKey(dates.pageDate(dates.parseDay("2027-12-30"),"week",1))==="2028-01-06"&&
    dates.civilKey(dates.pageDate(dates.parseDay("2028-01-31"),"month",1))==="2028-02-29"&&
    dates.civilKey(dates.pageDate(leap,"month",1,31))==="2028-03-31","calendar transitions");
  const bound={id:"themeInk",label:"Calendar ink"};
  const month={id:"month",kind:"month",x:0,y:0,w:320,h:300,fill:"#000000",showTitle:true,showJump:true,showArrows:true,
    titleFormat:"yyyy年M月",swipe:true,dateGroup:"planner",bindings:{fill:bound}};
  const agenda={id:"agenda",kind:"agenda",x:0,y:320,w:320,h:144,dateGroup:"planner",agendaRows:3,bindings:{fill:bound}};
  const link={id:"link",kind:"control",x:0,y:480,w:132,h:48,control:"filled",action:"url",url:"https://example.org/"};
  const data={...dual,layers:[month,agenda,link],landscape:{...dual.landscape,layers:[{...month,showTitle:false}]}};
  const planner=(await unpack(await pack(data,"clock",{},null))).doc;
  const options=styles.bindingIndex(planner);
  const custom=styles.withSettings(planner,{themeInk:"#123456"});
  expectText(options.size===1&&options.get("themeInk").layers.length===3&&custom.landscape.layers[0].fill==="#123456"&&
    custom.layers[1].fill==="#123456"&&planner.layers[0].fill==="#000000"&&
    styles.withSettings(planner,{themeInk:5}).layers[0].fill==="#000000","bound properties");
  for(const bad of [{...month,blinkColon:true},{...clock,blinkColon:1},{...clock,colonBlinkRate:"invalid"},
    {...month,swipe:1},{...month,titleFormat:5},{...agenda,agendaRows:3.4},{...agenda,showTitle:true},
    {...link,url:"javascript:alert(1)"},{...link,url:"http://user@example.org/"},{...link,bindings:{url:bound}},
    {...agenda,dateGroup:"../day"},{...month,bindings:{fill:{...bound,label:"Conflict"}}}]){
    if(await pack({...planner,layers:[bad]},"clock",{},null).then(()=>true,()=>false))throw Error("invalid extension");
  }
  const holiday=fieldsApi.values(new Date(2026,1,17,12),"zh-CN");
  expectText(extension.regions.length===78&&extension.tymeCatalog.size>800,"Tyme catalog");
  expectText(extension.tymeText("Tyme.节日.传统",holiday.tymeDay).includes("春节")&&
    extension.tymeText("Tyme.规则假日.CN.名称",holiday.tymeDay)==="春节"&&
    extension.tymeText("Tyme.公告假日.CN.名称",holiday.tymeDay)===""&&
    fieldsApi.format("{Tyme.希伯来历.年}",holiday)==="5786","Tyme festival and calendar tokens");
  const boundary=fieldsApi.values(new Date(2099,11,31),"zh-CN");
  expectText(boundary.藏历===""&&fieldsApi.format("yyyy{Tyme.藏历.全称}",boundary)==="2099","missing table");
  const interactive=(await unpack(await pack(design,"clock",{},null))).doc;
  expectText(interactive.pages[0].layers[0].forecastIndex===24,"forecast icon");
  for(const patch of [{action:"javascript"},{control:"iframe"},{target:"missing"},{target:"https://invalid"}]){
    const bad={...design,layers:[{...button,...patch}]};
    if(await pack(bad,"clock",{},null).then(()=>true,()=>false))throw Error("unsafe action");
  }
  for(const patch of [{forecastIndex:25},{forecastIndex:0},{weatherSource:"daily"},{weatherSource:"current"}]){
    const bad={...design,layers:[{...icon,...patch}]};
    if(await pack(bad,"clock",{},null).then(()=>true,()=>false))throw Error("invalid forecast");
  }
  const pair=(await unpack(await pack(dual,"clock",{},null))).doc;
  const wideCanvas=document.createElement("canvas");wideCanvas.width=800;wideCanvas.height=360;
  const wc=wideCanvas.getContext("2d");
  draw(wc,pair,{width:800,height:360,dpi:160},new Date(),new Map());
  if(wc.getImageData(0,0,1,1).data[0]!==76||layoutFor(pair,{width:300,height:600}).layers.length!==doc.layers.length)
    throw Error("wrong artboard");
  pair.landscape.layers=[{kind:"unknown"}];
  if(await pack(pair,"clock",{},null).then(()=>true,()=>false))throw Error("invalid landscape");
  for(const patch of [{refIndex:301},{specular:-1},{sharpness:0},{innerShade:101},{edgeCurve:301},{optics:3},{effect:"none",optics:2},{dispersion:101},{format:77},{kind:"unknown"}]){
    const invalid=structuredClone(doc);
    Object.assign(invalid.layers.find(l=>l.optics===2),patch);
    const rejected=await unpack(new Blob([JSON.stringify(invalid)])).then(()=>false,()=>true);
    if(!rejected)throw Error("malformed layer accepted");
  }
  const canvas=document.createElement("canvas");
  canvas.width=360;canvas.height=800;
  const ctx=canvas.getContext("2d");
  draw(ctx,saved.doc,{width:360,height:800,dpi:160},new Date(2026,7,7,10,8),new Map());
  const pixels=ctx.getImageData(0,0,360,800).data;
  const values=[];
  for(const y of [172,184,194,270,349,362,374]){
    for(const x of [79,119,179,249,279]){
      const offset=(y*360+x)*4;
      values.push(...pixels.subarray(offset,offset+3));
    }
  }
  // Fixed non-text sRGB samples from the 360 x 800 Aurora render in Chrome.
  // Allow small driver/blur differences, but catch missing or shifted backdrops.
  const expected=[
    60,72,100,95,139,160,92,153,183,82,138,185,94,133,186,
    36,51,85,70,129,156,68,146,183,55,127,185,63,114,186,
    45,78,108,74,149,172,66,145,183,53,125,186,52,115,187,
    72,158,181,66,146,183,55,129,186,42,110,188,38,101,188,
    62,140,185,54,129,186,44,112,188,31,92,188,28,84,188,
    59,135,179,53,123,183,43,108,184,30,89,184,31,81,184,
    92,145,179,82,135,181,74,123,182,66,109,182,58,100,182
  ];
  const deviations=values.map((value,i)=>Math.abs(value-expected[i]));
  if(Math.max(...deviations)>12||deviations.reduce((a,b)=>a+b,0)>3*values.length)
    throw Error("Aurora reference mismatch, max error "+Math.max(...deviations));
  const {refractV2}=await import(new URL("./optics.js",document.baseURI).href);
  const {materialShapes,motif,examples}=await import(new URL("./elements.js",document.baseURI).href);
  const {contour}=await import(new URL("./contour.js",document.baseURI).href);
  if(Object.keys(materialShapes).length!==35)throw Error("Material shape count");
  const panel={...doc,width:128,height:128,dpi:160,background:"#000000",layers:[]};
  const swatch=document.createElement("canvas");
  swatch.width=swatch.height=128;
  const brush=swatch.getContext("2d",{willReadFrequently:true});
  const paintPanel=()=>draw(brush,panel,panel,new Date(),new Map());
  const {statusKey}=await import(new URL("./status.js",document.baseURI).href);
  const {outside}=await import(new URL("./render.js",document.baseURI).href);
  for(const l of Object.values(examples).filter(l=>l.kind==="status")){
    const layer={...l,id:"status",x:0,y:0,w:128,h:128,fill:"#ffffff"};
    if(statusKey(layer,null)!==(l.indicator==="battery"?"missing":"unknown"))throw Error("No status fallback");
    panel.layers=[layer];
    const images=new Set();
    for(const status of [null,{battery:5,network:"offline"},{battery:97,network:"wifi"},{battery:57,charging:true,network:"mobile"}]){
      draw(brush,panel,panel,new Date(),new Map(),false,status);
      if(!brush.getImageData(0,0,128,128).data.some((n,i)=>i%4===0&&n>127))throw Error("Blank "+l.name);
      images.add(swatch.toDataURL());
    }
    if(images.size!==4)throw Error("Static "+l.name);
  }
  const edge={x:-20,y:10,w:20,h:40};
  if(!outside(edge,panel)||outside({...edge,rotation:45},panel))throw Error("Artboard edge");
  const measured=typography.textBounds(brush,rich,{HH:"11",mm:"20",ss:"33"});
  if(measured.w<50||measured.h<46)throw Error("Tight text bounds");
  for(const key of Object.keys(materialShapes)){
    panel.layers=[{...examples[key],id:"ink",x:0,y:0,w:128,h:128,fill:"#ffffff"}];
    paintPanel();
    const pixels=brush.getImageData(0,0,128,128).data;
    let covered=0;
    for(let i=0;i<pixels.length;i+=4)if(pixels[i]>128)covered++;
    if(covered<1800||covered>=128*128)throw Error("Material shape "+key+" "+covered);
  }
  panel.layers=[{kind:"rect",id:"paper",x:0,y:0,w:128,h:128,fill:"#000000",gradient:"#000000",
    stops:[{at:50,color:"#ff0000"}]}];
  paintPanel();
  if(brush.getImageData(64,64,1,1).data[0]<245)throw Error("Gradient middle stop");
  panel.layers.push({...examples.Clover4Leaf,id:"pane",x:0,y:0,w:128,h:128,effect:"acrylic",
    noise:2,acrylicColor:"#ffffff",autoLuminosity:false,luminosity:90,backdrop:5});
  await unpack(await pack(panel,"clock",{},null));
  paintPanel();
  const acrylic=brush.getImageData(0,0,128,128).data;
  paintPanel();
  const nextFrame=brush.getImageData(0,0,128,128).data;
  // Ignore antialiasing at the outline when switching between GPU and software canvases.
  if(acrylic[1]>2||acrylic[4*(64*128+64)+1]<130||
      nextFrame.reduce((n,v,i)=>n+Math.abs(v-acrylic[i]),0)>nextFrame.length*.1)throw Error("Acrylic clip or noise");
  for(const invalid of [{stops:[{at:0,color:"#000000"}]},{stops:[{at:10,color:"x"}]},{effect:"acrylic",noise:21}]){
    const bad=structuredClone(panel);Object.assign(bad.layers[0],invalid);
    if(await pack(bad,"clock",{},null).then(()=>true,()=>false))throw Error("invalid surface");
  }
  const w=187,h=126;
  const context=()=>{const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;return canvas.getContext("2d",{willReadFrequently:true})};
  const src=context();src.fillStyle="#292929";src.fillRect(0,0,w,h);
  for(let i=0;i<w;i+=14){src.fillStyle="#ededed";src.fillRect(i,0,6,h)}
  src.fillStyle="#fff";src.fillRect(0,19,w,9);
  const compare=(a,b)=>{
    const pixels=a.getImageData(0,0,w,h).data,ref=b.getImageData(0,0,w,h).data;
    const diff=pixels.map((n,i)=>Math.abs(n-ref[i]));
    return [diff.reduce((a,b)=>a+b,0)/diff.length,diff.filter(n=>n>8).length];
  };
  function lens(params={},cpu=false){
    const ctx=context();ctx.drawImage(src.canvas,0,0);
    const layer={w,h,kind:"rect",radius:28,thickness:28,bend:21,depth:50,light:-63,dispersion:86,magnify:106,...params};
    const path=new Path2D();
    if(layer.motif)motif(path,layer.motif,w,h);
    const engine=refractV2(ctx,layer,w,h,1,cpu,contour(path,layer,w,h));
    return {ctx,engine};
  }
  const metrics=[],result=lens();
  for(const options of [{},{kind:"ellipse"},{magnify:100,radius:0,light:29},{radius:63,magnify:135,depth:100},
      {kind:"motif",motif:"Flower",refIndex:212,specular:156,sharpness:9,innerShade:68,edgeCurve:63},{kind:"motif",motif:"PixelTriangle"}]){
    const [mean,issues]=compare(lens(options).ctx,lens(options,true).ctx);
    if(mean>1.1||issues>w*h*.05)throw Error("Shader difference "+mean+" "+issues);
    metrics.push([mean,issues]);
  }
  const color=ctx=>{const data=ctx.getImageData(0,0,w,h).data;let max=0;for(let i=0;i<data.length;i+=4)max=Math.max(max,Math.abs(data[i]-data[i+2]));return max};
  if(color(result.ctx)<64||color(lens({dispersion:0}).ctx)>1)throw Error("chromatic separation");
  if(compare(lens({rim:0,dispersion:0,fresnel:0,magnify:100,bend:0}).ctx,src)[0]>.1)throw Error("neutral lens");
  if(compare(lens({fresnel:0}).ctx,lens({fresnel:100}).ctx)[0]<.1)throw Error("missing reflections");
  for(const [key,value] of Object.entries({refIndex:100,specular:0,sharpness:42,innerShade:92,edgeCurve:208})){
    if(compare(result.ctx,lens({[key]:value}).ctx)[0]<.06)throw Error("ineffective control "+key);
  }
  const report=[result.engine,metrics];
  window.studioResult=["PASS",report,values,colonReport];
})().catch(e=>window.studioResult="FAIL "+String(e))
