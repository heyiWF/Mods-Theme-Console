import {refractV2} from "./optics.js";

export const advancedDefaults={optics:2,dispersion:20,fresnel:40,depth:30,magnify:100};
export const finishes=[
  ["清透", {backdrop:1,vibrancy:114,bend:17,thickness:21,dispersion:18,fresnel:44,depth:30,magnify:100,rim:72}],
  ["棱镜", {backdrop:0,vibrancy:137,bend:29,thickness:25,dispersion:84,fresnel:55,depth:50,magnify:103,rim:82}],
  ["透镜", {backdrop:0,vibrancy:110,bend:11,thickness:16,dispersion:25,fresnel:60,depth:64,magnify:121,rim:64}]
];

// Canvas coordinates are logical dp. Copy only the pixels already painted below a surface.
// The inverse layer transform keeps the backdrop stationary while the lens rotates or flips.
export const surfaces = {
  blur: {name:"背景模糊", backdrop:14, tint:0, vibrancy:100, rim:0},
  frost: {name:"毛玻璃", backdrop:18, tint:23, vibrancy:135, rim:50},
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
function refract(ctx,l,w,h,scale) {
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
      if(l.kind==="ellipse"){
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

function sample(c,l,paper,interactive){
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
    if(l.optics===2)pane.dataset.engine=refractV2(ctx,l,w,h,px*scale);
    else refract(ctx,l,w,h,px*scale);
  }
  return pane;
}

const cache=new WeakMap();

// Per-canvas budget, so deleting a layer or switching documents cannot retain
// unbounded high-resolution buffers. Reuse a pane only with an exact prefix hit.
export function glass(c,l,layer,doc,stamp,interactive) {
  let pool=cache.get(c);
  if(!pool){pool={panes:new Map(),pixels:0};cache.set(c,pool)}
  let record=pool.panes.get(layer.id);
  if(!stamp||record?.stamp!==stamp){
    if(record){pool.pixels-=record.pixels;pool.panes.delete(layer.id)}
    const pane=sample(c,l,doc.background,interactive);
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
    if(l.kind==="ellipse"){
      cutout.moveTo(l.w,l.h/2);cutout.ellipse(l.w/2,l.h/2,l.w/2,l.h/2,0,0,2*Math.PI);
    }else cutout.roundRect(0,0,l.w,l.h,Math.max(0,l.radius||0));
    c.save();c.clip(cutout,"evenodd");c.filter="none";c.fill();c.restore();
  }
  c.save();
  c.shadowColor="transparent";
  c.clip();
  c.drawImage(record.pane,0,0,l.w,l.h);
  c.globalAlpha*=(l.tint??15)/100;
  c.fill();
  c.restore();
  if(l.rim>0){
    c.save();
    c.clip();c.shadowColor="transparent";c.filter="none";
    const angle=l.optics===2?(l.light??-55)*Math.PI/180:0;
    const dx=l.optics===2?Math.cos(angle)*l.w/2:-l.w/2,dy=l.optics===2?Math.sin(angle)*l.h/2:-l.h/2;
    const g=c.createLinearGradient(l.w/2+dx,l.h/2+dy,l.w/2-dx,l.h/2-dy);
    for(const [at,a] of [[0,1],[.32,.32],[.56,.08],[1,.8]])g.addColorStop(at,"rgba(255,255,255,"+a+")");
    c.strokeStyle=g;c.lineWidth=2*Math.min(l.sx,l.sy);c.globalAlpha*=l.rim/100;c.stroke();
    c.restore();
  }
}
