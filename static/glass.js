import {refractV2} from "./optics.js";
import {contour} from "./contour.js";

export const advancedDefaults={optics:2,dispersion:20,fresnel:40,depth:30,magnify:100,refIndex:150,specular:85,sharpness:4,innerShade:12,edgeCurve:100};
export const finishes=[
  ["清透", {backdrop:1,vibrancy:114,bend:17,thickness:21,dispersion:18,fresnel:44,depth:30,magnify:100,rim:72}],
  ["棱镜", {backdrop:0,vibrancy:137,bend:29,thickness:25,dispersion:84,fresnel:55,depth:50,magnify:103,rim:82}],
  ["透镜", {backdrop:0,vibrancy:110,bend:11,thickness:16,dispersion:25,fresnel:60,depth:64,magnify:121,rim:64}]
];

// Canvas coordinates are logical dp. Copy only the pixels already painted below a surface.
// The inverse layer transform keeps the backdrop stationary while the lens rotates or flips.
export const surfaces = {
  blur: {name:"背景模糊", backdrop:14, tint:0, vibrancy:100, rim:0},
  frost: {name:"模糊玻璃", backdrop:18, tint:23, vibrancy:135, rim:50},
  acrylic: {name:"亚克力", backdrop:30, tint:64, vibrancy:100, rim:0, noise:2, acrylicColor:"#f3f3f3", autoLuminosity:true, luminosity:72},
  liquid: {...advancedDefaults,name:"液态玻璃", backdrop:2, tint:8, vibrancy:125, rim:85, bend:17, thickness:21, light:-55}
};

const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));

function surfaceCanvas(w,h) {
  const canvas=document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  return canvas;
}

// For the rim, use the gradient of a rounded-box distance field (or an ellipse).
// The center is locally flat. A smooth slope near the contour displaces the sampled
// background inwards, with a thin, directional edge reflection on top.
function refract(ctx,l,w,h,scale,field) {
  const a=w/2,b=h/2,r=clamp((l.radius||0)*w/l.w,0,Math.min(a,b));
  const band=clamp((l.thickness??12)*scale,1,Math.min(a,b));
  const amount=Math.min((l.bend??14)*scale,Math.min(a,b)*.72);
  const reflection=(l.rim??85)/100,angle=(l.light??-55)*Math.PI/180;
  const lx=Math.cos(angle),ly=Math.sin(angle);
  const src=ctx.getImageData(0,0,w,h), data=src.data;
  const out=ctx.createImageData(w,h),dst=out.data;
  dst.set(data);
  for(let y=0;y<h;y++){
    const dy=y+.5-b;
    for(let x=0;x<w;x++){
      const dx=x+.5-a;
      let nx=0,ny=0,distance;
      if(field){
        const p=(y*w+x)*4;
        nx=field[p]/127-1;ny=field[p+1]/127-1;
        distance=(field[p+2]*256+field[p+3])/32;
      }else if(l.kind==="ellipse"){
        const rho=Math.hypot(dx/a,dy/b);
        const norm=Math.hypot(dx/(a*a),dy/(b*b));
        if(!norm)continue;
        distance=(1-rho)*rho/norm;
        nx=dx/(a*a*norm); ny=dy/(b*b*norm);
      }else{
        const qx=Math.abs(dx)-a+r,qy=Math.abs(dy)-b+r;
        if(qx>0&&qy>0){
          const len=Math.sqrt(qx*qx+qy*qy);
          distance=r-len; nx=Math.sign(dx)*qx/len; ny=Math.sign(dy)*qy/len;
        }else if(qx>qy){distance=r-qx;nx=Math.sign(dx)}
        else {distance=r-qy;ny=Math.sign(dy)}
      }
      if(distance>band||distance< -1)continue;
      const t=clamp(1-distance/band,0,1), slope=t*t*(3-2*t);
      const u=clamp(x-nx*amount*slope,0,w-1),v=clamp(y-ny*amount*slope,0,h-1);
      const i=Math.floor(u),j=Math.floor(v),fx=u-i,fy=v-j;
      const p=(j*w+i)*4, q=i===w-1?0:4, z=j===h-1?0:4*w;
      const dot=nx*lx+ny*ly;
      const gleam=(.14+.86*dot*dot)*(.26*slope+.68*Math.pow(t,8));
      const edge=(gleam*(dot>0?1:.64)+.17*Math.pow(Math.sin(t*Math.PI),4))*reflection;
      const target=(y*w+x)*4;
      for(let ch=0;ch<3;ch++){
        const k=p+ch;
        const value=(1-fy)*((1-fx)*data[k]+fx*data[k+q])+fy*((1-fx)*data[k+z]+fx*data[k+z+q]);
        dst[target+ch]=value*(1-edge)+255*edge;
      }
    }
  }
  ctx.putImageData(out,0,0);
}

// WinUI's in-app acrylic recipe, also compared with Avalonia's acrylic material.
// Canvas uses the actual blend names. Generate a fixed noise tile once, so
// repainting an animated backdrop never introduces temporal shimmer.
let noiseTile;
function acrylic(ctx,l,w,h){
  const tint=l.acrylicColor||"#f3f3f3",alpha=(l.tint??64)/100;
  const rgb=tint.slice(1).match(/../g).map(v=>parseInt(v,16)/255);
  const v=Math.max(...rgb),s=v?(v-Math.min(...rgb))/v:0;
  const automatic=l.autoLuminosity!==false;
  const attenuation=.9-(v>.5?.45:.05)*Math.abs(2*v-1)*Math.max(0,1-2*s);
  const value=clamp(v,.125,.965);
  const mapped=rgb.map(ch=>Math.round(255*(v?ch*value/v:value)));
  ctx.save();
  ctx.globalCompositeOperation="luminosity";
  ctx.fillStyle=automatic?"rgb("+mapped.join(",")+")":tint;
  ctx.globalAlpha=automatic?Math.min(1,.15+.88*alpha):(l.luminosity??72)/100;
  ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation="color";
  ctx.fillStyle=tint;ctx.globalAlpha=alpha*(automatic?attenuation:1);
  ctx.fillRect(0,0,w,h);
  if((l.noise??2)>0){
    if(!noiseTile){
      noiseTile=surfaceCanvas(128,128);
      const c=noiseTile.getContext("2d"),tile=c.createImageData(128,128);
      let state=8011;
      for(let i=0;i<tile.data.length;i+=4){
        state=(Math.imul(1664525,state)+1013904223)>>>0;
        tile.data[i]=tile.data[i+1]=tile.data[i+2]=state>>>24;tile.data[i+3]=255;
      }
      c.putImageData(tile,0,0);
    }
    ctx.globalCompositeOperation="source-over";ctx.globalAlpha=(l.noise??2)/100;
    ctx.fillStyle=ctx.createPattern(noiseTile,"repeat");ctx.fillRect(0,0,w,h);
  }
  ctx.restore();
}

function sample(c,l,paper,interactive,path){
  const matrix=c.getTransform(),density=Math.hypot(matrix.a,matrix.b);
  const scale=Math.min(l.sx,l.sy), sigma=(l.backdrop??12)*scale;
  // Bound temporary buffers on high-DPI screens or deliberately oversized objects.
  const px=Math.min(density,2048/Math.max(l.w,l.h),Math.sqrt((interactive?115000:1250000)/(l.w*l.h)),sigma?32/sigma:Infinity);
  const w=Math.max(1,Math.round(l.w*px)),h=Math.max(1,Math.round(l.h*px));
  const pad=Math.ceil(sigma*px*3)+2;
  const raw=surfaceCanvas(w+2*pad,h+2*pad), copy=raw.getContext("2d");
  copy.fillStyle=paper;copy.fillRect(0,0,raw.width,raw.height);
  const inverse=matrix.inverse();
  copy.translate(pad,pad);copy.scale(w/l.w,h/l.h);
  copy.transform(inverse.a,inverse.b,inverse.c,inverse.d,inverse.e,inverse.f);
  copy.drawImage(c.canvas,0,0);
  const pane=surfaceCanvas(w,h),ctx=pane.getContext("2d",{willReadFrequently:l.effect==="liquid"&&l.optics!==2});
  ctx.filter="blur("+(sigma*px)+"px) saturate("+(l.vibrancy??100)+"%)";
  ctx.drawImage(raw,-pad,-pad);ctx.filter="none";
  if(l.effect==="liquid"){
    const field=contour(path,l,w,h);
    if(l.optics===2)pane.dataset.engine=refractV2(ctx,l,w,h,px*scale,false,field);
    else refract(ctx,l,w,h,px*scale,field);
  }
  if(l.effect==="acrylic")acrylic(ctx,l,w,h);
  return pane;
}

const cache=new WeakMap();

// Per-canvas budget, so deleting a layer or switching documents cannot retain
// unbounded high-resolution buffers. Reuse a pane only with an exact prefix hit.
export function glass(c,l,layer,doc,stamp,interactive,path) {
  let pool=cache.get(c);
  if(!pool){pool={panes:new Map(),pixels:0};cache.set(c,pool)}
  let record=pool.panes.get(layer.id);
  if(!stamp||record?.stamp!==stamp){
    if(record){pool.pixels-=record.pixels;pool.panes.delete(layer.id)}
    const pane=sample(c,l,doc.background,interactive,path);
    record={stamp,pane,pixels:pane.width*pane.height};
    if(stamp){
      pool.pixels+=record.pixels;pool.panes.set(layer.id,record);
      while(pool.pixels>4000000||pool.panes.size>12){
        const first=pool.panes.keys().next().value;
        pool.pixels-=pool.panes.get(first).pixels;pool.panes.delete(first);
      }
    }
  }
  if(record.pane.dataset.engine)c.canvas.dataset.engine=record.pane.dataset.engine;
  if(l.shadow){
    // Cast a shadow outside the lens without painting over its transparent center.
    const cutout=new Path2D(),margin=Math.max(512,3*c.shadowBlur/Math.hypot(c.getTransform().a,c.getTransform().b));
    cutout.rect(-margin,-margin,l.w+2*margin,l.h+2*margin);
    cutout.addPath(path);
    c.save();c.clip(cutout,"evenodd");c.filter="none";c.fill(path);c.restore();
  }
  c.save();
  c.shadowColor="transparent";
  c.clip(path);
  c.drawImage(record.pane,0,0,l.w,l.h);
  c.globalAlpha*=(l.tint??15)/100;
  if(l.effect!=="acrylic")c.fill(path);
  c.restore();
  if(l.rim>0){
    c.save();
    c.clip(path);c.shadowColor="transparent";c.filter="none";
    const angle=l.optics===2?(l.light??-55)*Math.PI/180:0;
    const dx=l.optics===2?Math.cos(angle)*l.w/2:-l.w/2,dy=l.optics===2?Math.sin(angle)*l.h/2:-l.h/2;
    const g=c.createLinearGradient(l.w/2+dx,l.h/2+dy,l.w/2-dx,l.h/2-dy);
    for(const [at,a] of [[0,1],[.32,.32],[.56,.08],[1,.8]])g.addColorStop(at,"rgba(255,255,255,"+a+")");
    c.strokeStyle=g;c.lineWidth=2*Math.min(l.sx,l.sy);c.globalAlpha*=l.rim/100;c.stroke(path);
    c.restore();
  }
}
