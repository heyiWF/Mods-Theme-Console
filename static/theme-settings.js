import styles from "./style-spec.js";
import elements from "./element-spec.js";

// Authors choose a property, name and stable id. Types, choices and limits
// always come from the installed renderer, never from the theme file.
const rules=new Map();
export function styleRules(kind){
  if(!rules.has(kind)){
    const available={};
    for(const spec of [styles,elements])for(const [group,props] of Object.entries(spec)){
      if(group==="*"||group.split(" ").includes(kind))Object.assign(available,props);
    }
    delete available.motif;
    rules.set(kind,available);
  }
  return rules.get(kind);
}
export const wholeProps=["petals","interval","segments","agendaRows"];
export function validSetting(key,rule,value){
  const [,type,max]=rule;
  if(typeof type==="number")return Number.isFinite(value)&&value>=type&&value<=max&&(!wholeProps.includes(key)||Number.isInteger(value));
  if(type==="bool")return typeof value==="boolean";
  if(type==="color")return typeof value==="string"&&/^#[a-f0-9]{6}$/i.test(value);
  if(type==="text")return typeof value==="string"&&value.length<=max;
  return typeof value===typeof max&&Object.hasOwn(type,value);
}
export function defaultSetting(l,key,accent){
  const rule=styleRules(l.kind)[key],fallback=rule.at(-1);
  if(validSetting(key,rule,l[key]))return l[key];
  if(fallback==="accent")return (key==="fill"?null:l.accent)||accent;
  if(fallback==="fill")return l.fill||accent;
  if(key==="overflow"&&l.wrap)return "wrap";
  if(key==="size"&&["month","week","agenda"].includes(l.kind))return l.kind==="agenda"?15:14;
  if(key==="weight"){
    if(["month","week","agenda"].includes(l.kind))return 500;
    if(["analog","progress"].includes(l.kind))return 600;
  }
  return fallback;
}
export function bindingIndex(doc){
  const list=new Map();
  for(const page of [doc,...(doc.pages||[])])for(const board of [page,page.landscape]){
    if(!board)continue;
    for(const layer of board.layers){
      if(!("bindings" in layer))continue;
      const table=layer.bindings;
      if(!table||typeof table!=="object"||Array.isArray(table))throw Error("Invalid style bindings");
      const rules=styleRules(layer.kind);
      for(const [prop,binding] of Object.entries(table)){
        const {id,label}=binding||{},rule=rules[prop],prior=list.get(id);
        if(!Object.hasOwn(rules,prop)||typeof id!=="string"||!/^[A-Za-z0-9_-]{1,48}$/.test(id)||
          typeof label!=="string"||!label.trim()||label.length>48||Object.keys(binding).length!==2||
          (prior&&(prior.prop!==prop||prior.label!==label||JSON.stringify(prior.rule)!==JSON.stringify(rule))))
          throw Error("Invalid style binding");
        if(prior)prior.layers.push(layer);
        else list.set(id,{id,label,prop,rule,value:defaultSetting(layer,prop,board.accent),layers:[layer]});
        if(list.size>64)throw Error("Too many style bindings");
      }
    }
  }
  return list;
}

// Apply to a copy so previews, exports, undo and the verified original stay intact.
export function withSettings(doc,overrides){
  if(!overrides||!Object.keys(overrides).length)return doc;
  const apply=layer=>{
    if(!layer.bindings)return layer;
    const copy={...layer};
    for(const [prop,{id}] of Object.entries(layer.bindings)){
      const value=Object.hasOwn(overrides,id)?overrides[id]:undefined;
      if(!validSetting(prop,styleRules(layer.kind)[prop],value))continue;
      if((prop==="text"||prop==="format")&&value!==layer[prop])delete copy.runs;
      copy[prop]=value;
    }
    return copy;
  };
  const layout=page=>({...page,layers:page.layers.map(apply),...(page.landscape?{landscape:{...page.landscape,layers:page.landscape.layers.map(apply)}}:{})});
  return {...layout(doc),...(doc.pages?{pages:doc.pages.map(layout)}:{})};
}

export const dateActions=["pickDate","today","addEvent","manageEvents"];
export const canLinkDate=l=>["field","month","week","agenda"].includes(l.kind)||l.kind==="control"&&dateActions.includes(l.action);
export const validGroup=id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,32}$/.test(id);
export function webAddress(raw){
  if(typeof raw!=="string"||raw.length>2048||!/^(?:https?):\/\/[^/?#@%]+(?:[/?#]|$)/i.test(raw)||
     /[\s\\\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(raw))return null;
  try{
    const url=new URL(raw);
    return url.hostname&&!url.username&&!url.password&&url.port!=="0"&&url.href.length<=8192?url:null;
  }catch{return null}
}
