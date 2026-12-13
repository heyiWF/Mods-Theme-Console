(async()=>{
  const {draw}=await import(new URL("./render.js",document.baseURI).href);
  const {starter}=await import(new URL("./templates.js",document.baseURI).href);
  const {pack,unpack}=await import(new URL("./pack.js",document.baseURI).href);
  const doc=starter("clock","aurora");
  doc.layers=doc.layers.filter(l=>["rect","ellipse","ring"].includes(l.kind));
  const bundle=await pack(doc,"clock",{},null);
  const saved=await unpack(bundle);
  for(const patch of [{optics:3},{effect:"none",optics:2},{dispersion:101},{format:77},{kind:"unknown"}]){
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
    const engine=refractV2(ctx,{w,h,kind:"rect",radius:28,thickness:28,bend:21,depth:50,light:-63,dispersion:86,magnify:106,...params},w,h,1,cpu);
    return {ctx,engine};
  }
  const metrics=[],result=lens();
  for(const options of [{},{kind:"ellipse"},{magnify:100,radius:0,light:29},{radius:63,magnify:135,depth:100}]){
    const [mean,issues]=compare(lens(options).ctx,lens(options,true).ctx);
    if(mean>1.1||issues>w*h*.05)throw Error("Shader difference "+mean+" "+issues);
    metrics.push([mean,issues]);
  }
  const color=ctx=>{const data=ctx.getImageData(0,0,w,h).data;let max=0;for(let i=0;i<data.length;i+=4)max=Math.max(max,Math.abs(data[i]-data[i+2]));return max};
  if(color(result.ctx)<64||color(lens({dispersion:0}).ctx)>1)throw Error("chromatic separation");
  if(compare(lens({rim:0,dispersion:0,fresnel:0,magnify:100,bend:0}).ctx,src)[0]>.1)throw Error("neutral lens");
  if(compare(lens({fresnel:0}).ctx,lens({fresnel:100}).ctx)[0]<.1)throw Error("missing reflections");
  const report=[result.engine,metrics];
  window.studioResult=["PASS",report,values];
})().catch(e=>window.studioResult="FAIL "+String(e))
