// Optics v2. Modified for the Mods renderer, see GLASS-NOTICES.txt.
// Rounded-box distance gradient and circular lens curve adapted from
// Kyant's Shaders.kt (Copyright 2025 Kyant, Apache-2.0).
// Only this bundled shader is compiled. Themes supply bounded numbers.
const vertex=`#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment=`#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 size, light;
uniform float radius, band, travel, split, reflection, magnification, depth;
uniform float ior, highlight, sharpness, shadeAmount, profile;
uniform bool oval, mapped;
uniform highp sampler2D normals;
out vec4 color;

void main() {
  vec2 halfBox = size * 0.5;
  vec2 p = vec2(gl_FragCoord.x, size.y-gl_FragCoord.y)-halfBox;
  vec2 n;
  float inside;
  if(mapped) {
    vec4 f = floor(texelFetch(normals,ivec2(p+halfBox),0)*255.0+0.5);
    n = f.rg/127.0-1.0;
    inside = dot(f.ba,vec2(256.0,1.0))/32.0;
  } else if (oval) {
    vec2 slope = p/(halfBox*halfBox);
    float rho = length(p/halfBox);
    float len = length(slope);
    inside = len < 0.000001 ? min(halfBox.x,halfBox.y) : (1.0-rho)*rho/len;
    n = slope/max(0.000001,len);
  } else {
    vec2 q = abs(p)-halfBox+radius;
    inside = radius-length(max(q,vec2(0.0)))-min(max(q.x,q.y),0.0);
    // Smooth the direction around corners independently of the silhouette.
    vec2 curve = max(abs(p)-halfBox+min(radius*1.5,min(halfBox.x,halfBox.y)),vec2(0.0));
    float len = length(curve);
    n = sign(p)*(len > 0.000001 ? curve/len :
        (q.x > q.y ? vec2(1.0,0.0) : vec2(0.0,1.0)));
  }
  vec2 base = halfBox+p/magnification;
  if (inside >= band) {
    color = texture(source,base/size);
    return;
  }
  float t = clamp(1.0-inside/band,0.0,1.0);
  float cosine = sqrt(max(0.0,1.0-t*t));
  float arc = pow(max(0.0,1.0-cosine),profile);
  // Snell deflection relative to the original n=1.5 profile. At n=1
  // there is no offset, while Fresnel and specular remain independent.
  float glass = sqrt(max(0.0,ior*ior-t*t));
  float deviation = (glass-cosine)/ior;
  float reference = (sqrt(2.25-t*t)-cosine)/1.5;
  vec2 dir = n+depth*p/max(0.000001,length(p));
  vec2 shift = dir/max(0.000001,length(dir))*travel*arc*(deviation/reference);
  vec2 uv = (base-shift)/size;
  vec3 rgb = texture(source,uv).rgb;
  if (split > 0.0) {
    vec2 fringe = shift*split/size;
    rgb.r = texture(source,uv-fringe).r;
    rgb.b = texture(source,uv+fringe).b;
  }
  float angle = clamp(dot(n,light),-1.0,1.0);
  float lobe = pow(abs(angle),sharpness)*(angle>0.0?1.0:0.55);
  float spec = highlight*(0.7*lobe+0.08)*pow(t,7.0);
  float fresnel = reflection*(0.04*t*t+0.96*pow(arc,5.0));
  float shade = max(0.0,1.0-shadeAmount*(1.0-angle)*arc*cosine);
  color = vec4(mix(rgb*shade,vec3(1.0),clamp(spec+fresnel,0.0,1.0)),1.0);
}`;

function parameters(l,w,h,scale){
  const limit=Math.min(w,h)/2;
  const a=(l.light??-55)*Math.PI/180;
  return {
    light:[Math.cos(a),Math.sin(a)],oval:l.kind==="ellipse",
    radius:Math.min(limit,Math.max(0,l.radius||0)*w/l.w),
    band:Math.min(limit,Math.max(1,(l.thickness??12)*scale)),
    travel:Math.min((l.bend??14)*scale,limit*.72),
    split:(l.dispersion??20)*.002,
    reflection:(l.fresnel??40)/100,magnification:(l.magnify??100)/100,
    depth:(l.depth??30)/100,
    ior:(l.refIndex??150)/100,profile:(l.edgeCurve??100)/100,
    highlight:(l.specular??l.rim??85)/100,sharpness:l.sharpness??4,
    shadeAmount:(l.innerShade??(l.rim??85)*.14)/100
  };
}

let device;
function createDevice(){
  const canvas=document.createElement("canvas");
  const gl=canvas.getContext("webgl2",{alpha:false,depth:false,antialias:false,stencil:false});
  if(!gl)return null;
  canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();device=null});
  canvas.addEventListener("webglcontextrestored",()=>{device=undefined});
  const program=gl.createProgram();
  for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);gl.compileShader(shader);
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.disable(gl.DITHER);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
  for(const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
  const uniforms={};
  for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
    const {name}=gl.getActiveUniform(program,i);
    uniforms[name]=gl.getUniformLocation(program,name);
  }
  gl.uniform1i(uniforms.source,0);
  gl.uniform1i(uniforms.normals,1);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
  gl.activeTexture(gl.TEXTURE0);
  return {gl,canvas,uniforms};
}

function gpu(ctx,w,h,params){
  if(device===undefined)device=createDevice();
  if(!device)return false;
  const {gl,canvas,uniforms}=device;
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  gl.viewport(0,0,w,h);
  gl.uniform2f(uniforms.size,w,h);
  const {light,oval,field,...values}=params;
  gl.uniform1i(uniforms.mapped,field?1:0);
  if(field&&device.field!==field){
    gl.activeTexture(gl.TEXTURE1);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,field);
    gl.activeTexture(gl.TEXTURE0);
    device.field=field;
  }
  gl.uniform2fv(uniforms.light,light);
  gl.uniform1i(uniforms.oval,oval?1:0);
  for(const key in values)gl.uniform1f(uniforms[key],values[key]);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ctx.canvas);
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)return false;
  ctx.drawImage(canvas,0,0);
  return true;
}

export function refractV2(ctx,l,w,h,scale,software=false,field=null){
  const params=parameters(l,w,h,scale);
  params.field=field;
  if(!software){
    try {if(gpu(ctx,w,h,params))return "WebGL 2"}
    catch(error){device=null;console.warn("Glass shader unavailable",error)}
  }
  cpu(ctx,w,h,params);
  return "Canvas 2D";
}

// Matched reference for WebViews without working WebGL 2. Texture coordinates
// address pixel centers, and samples beyond the pane use CLAMP_TO_EDGE.
function cpu(ctx,w,h,p){
  const a=w*.5,b=h*.5,curve=Math.min(p.radius*1.5,a,b);
  const frame=ctx.getImageData(0,0,w,h),out=frame.data,src=out.slice();
  function read(x,y,ch){
    x=Math.min(w-1,Math.max(0,x));y=Math.min(h-1,Math.max(0,y));
    const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,k=4*(j*w+i)+ch;
    const dx=i+1===w?0:4,dy=j+1===h?0:w*4;
    return (1-v)*((1-u)*src[k]+u*src[k+dx])+v*((1-u)*src[k+dy]+u*src[k+dx+dy]);
  }
  for(let y=0;y<h;y++){
    const py=y+.5-b;
    for(let x=0;x<w;x++){
      const px=x+.5-a;
      let nx,ny,inside;
      if(p.field){
        const i=(y*w+x)*4;
        nx=p.field[i]/127-1;ny=p.field[i+1]/127-1;
        inside=(p.field[i+2]*256+p.field[i+3])/32;
      }else if(p.oval){
        nx=px/(a*a);ny=py/(b*b);
        const len=Math.hypot(nx,ny),rho=Math.hypot(px/a,py/b);
        inside=len<1e-6?Math.min(a,b):(1-rho)*rho/len;
        nx/=Math.max(1e-6,len);ny/=Math.max(1e-6,len);
      }else{
        const u=Math.abs(px)-a,v=Math.abs(py)-b;
        if(p.magnification===1&&Math.max(u,v)<-Math.max(p.band,curve))continue;
        const qx=u+p.radius,qy=v+p.radius;
        inside=p.radius-Math.hypot(Math.max(qx,0),Math.max(qy,0))-Math.min(Math.max(qx,qy),0);
        const cx=Math.max(u+curve,0),cy=Math.max(v+curve,0),len=Math.hypot(cx,cy);
        nx=Math.sign(px)*(len>1e-6?cx/len:Number(u>v));
        ny=Math.sign(py)*(len>1e-6?cy/len:Number(u<=v));
      }
      const k=(y*w+x)*4,bx=a+px/p.magnification-.5,by=b+py/p.magnification-.5;
      if(inside>=p.band){
        if(p.magnification!==1)for(let i=0;i<3;i++)out[k+i]=read(bx,by,i);
        continue;
      }
      const t=Math.min(1,1-inside/p.band),cosine=Math.sqrt(Math.max(0,1-t*t)),arc=(1-cosine)**p.profile;
      const deviation=(Math.sqrt(Math.max(0,p.ior*p.ior-t*t))-cosine)/p.ior;
      const reference=(Math.sqrt(2.25-t*t)-cosine)/1.5;
      const radial=p.depth/Math.max(1e-6,Math.hypot(px,py));
      const dx=nx+radial*px,dy=ny+radial*py,move=p.travel*arc*(deviation/reference)/Math.max(1e-6,Math.hypot(dx,dy));
      const angle=Math.min(1,Math.max(-1,nx*p.light[0]+ny*p.light[1]));
      const lobe=Math.abs(angle)**p.sharpness*(angle>0?1:.55);
      const glare=Math.min(1,p.highlight*(.7*lobe+.08)*t**7+p.reflection*(.04*t*t+.96*arc**5));
      const fade=(1-glare)*Math.max(0,1-p.shadeAmount*(1-angle)*arc*cosine);
      for(let i=0;i<3;i++){
        const amount=move*(1+(1-i)*p.split);
        out[k+i]=read(bx-dx*amount,by-dy*amount,i)*fade+255*glare;
      }
    }
  }
  ctx.putImageData(frame,0,0);
}
