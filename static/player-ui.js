export const node=(parent,tag,text,css)=>{
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  if(css)el.style.cssText=css;
  parent.append(el);
  return el;
};
export const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
export const label=(cn,en,tw=cn)=>document.documentElement.lang==="zh-TW"?tw:document.documentElement.lang.startsWith("zh")?cn:en;
export function field(parent,caption,type,value){
  const wrapper=node(parent,"label",null,"display:grid;gap:5px;margin:6px 0 12px;font:500 13px system-ui;color:#514b60");
  node(wrapper,"span",caption);
  const input=node(wrapper,"input",null,"color-scheme:light;background:#fff;color:#241f2f;box-sizing:border-box;min-width:0;width:100%;padding:11px 12px;border:1px solid #90899f;border-radius:10px;font:16px system-ui");
  input.type=type;input.value=value;
  if(type==="date"){input.min="1901-01-01";input.max="2099-12-31"}
  return input;
}
// Writes are addressed only to a bundled endpoint. Keep all personal
// content out of URLs, history, cached responses and server requests.
export async function localEdit(endpoint,edit){
  const response=await fetch("./"+endpoint+".json",{method:"POST",cache:"no-store",
    headers:{"X-Studio-Edit":encodeURIComponent(JSON.stringify(edit))}});
  if(!response.ok)throw Error("Local action failed");
  return response.json();
}
