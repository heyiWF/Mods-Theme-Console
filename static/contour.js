// An interior Euclidean distance field for an arbitrary filled path.
// For a fixed row or column, each seed is a parabola f[i]+(x-i)^2. Keep the
// lower envelope in order and evaluate it once. Both passes are linear.
function distances(field,w,h){
  const n=Math.max(w,h);
  const samples=new Float32Array(n),sites=new Int32Array(n),starts=new Float64Array(n);
  function scan(offset,stride,length){
    let last=0;
    starts[0]=-Infinity;sites[0]=0;samples[0]=field[offset];
    for(let q=1;q<length;q++){
      const f=samples[q]=field[offset+q*stride];
      if(f===Infinity)continue;
      let boundary;
      for(;;){
        const i=sites[last];
        boundary=(f-samples[i])/(2*(q-i))+(q+i)/2;
        if(boundary>starts[last])break;
        last--;
      }
      starts[++last]=boundary;sites[last]=q;
    }
    let j=0;
    for(let q=0;q<length;q++){
      while(j<last&&starts[j+1]<q)j++;
      const i=sites[j];
      field[offset+q*stride]=samples[i]+(q-i)*(q-i);
    }
  }
  // The transparent border supplies a finite seed at the start of every scan.
  for(let y=0;y<h;y++)scan(y*w,1,w);
  for(let x=0;x<w;x++)scan(x,w,h);
}

function raster(path,l,w,h){
  const canvas=document.createElement("canvas"),stride=w+2;
  canvas.width=stride;canvas.height=h+2;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.setTransform(w/l.w,0,0,h/l.h,1,1);
  ctx.fill(path);
  const pixels=ctx.getImageData(0,0,stride,h+2).data;
  canvas.width=canvas.height=1;
  const d=new Float32Array(stride*(h+2));
  for(let y=1;y<=h;y++)for(let x=1;x<=w;x++){
    const i=y*stride+x,a=pixels[i*4+3];
    d[i]=a===255?Infinity:(a/255)**2;
  }
  distances(d,stride,h+2);
  for(let i=0;i<d.length;i++)d[i]=Math.sqrt(d[i])-.5;
  // Smooth the outward normal over a 3x3 neighbourhood, keeping the original
  // vector path for final coverage. Store distance in 1/32 pixel increments.
  const bytes=new Uint8Array(w*h*4);
  let pos=0;
  for(let y=1;y<=h;y++)for(let x=1;x<=w;x++){
    const i=y*stride+x,top=i-stride,bottom=i+stride;
    const a=d[top-1]-d[bottom+1],b=d[bottom-1]-d[top+1];
    const nx=a+b+2*(d[i-1]-d[i+1]),ny=a-b+2*(d[top]-d[bottom]);
    const norm=127/Math.max(1e-6,Math.sqrt(nx*nx+ny*ny));
    const depth=Math.max(0,Math.round(d[i]*32));
    bytes[pos++]=Math.round(127+nx*norm);
    bytes[pos++]=Math.round(127+ny*norm);
    bytes[pos++]=depth>>8;
    bytes[pos++]=depth&255;
  }
  return bytes;
}

// Reuse geometry even when a clock or video below the glass changes every frame.
// Rotation, translation, reflection and lighting act outside this local space.
const maps=new Map();
let total=0;
export function contour(path,l,w,h){
  if(l.kind==="rect"||l.kind==="ellipse")return null;
  const key=JSON.stringify([l.kind,l.motif,l.petals,l.roundness,l.sides,w,h]);
  let field=maps.get(key);
  if(field)maps.delete(key);
  else{
    field=raster(path,l,w,h);
    total+=field.byteLength;
    while(total>8*1024*1024||maps.size>=24){
      const oldest=maps.keys().next().value;
      total-=maps.get(oldest).byteLength;maps.delete(oldest);
    }
  }
  maps.set(key,field);
  return field;
}
