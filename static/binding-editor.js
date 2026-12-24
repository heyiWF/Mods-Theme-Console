import {bindingIndex,styleRules,wholeProps,validSetting} from "./theme-settings.js";
import {id} from "./render.js";
import {textSource,hasTimeSeparators} from "./typography.js";
import {t} from "./i18n.js";

export function authorBindings(box,l,enabled,api){
  const {el,btn,dialog,project,changed}=api,rules=styleRules(l.kind);
  const available=key=>!Object.hasOwn(l.bindings||{},key)&&
    (!["blinkColon","colonBlinkRate"].includes(key)||hasTimeSeparators(l));
  function configure(key){
    const all=bindingIndex(project()),old=l.bindings?.[key];
    const body=dialog(t("主题专属设置"),t("选择开放给使用者的属性。默认值跟随图层，共用设置可同时调整不同页面和方向的多个图层。"));
    const form=el("div",body,null,"pair");
    const prop=el("select",el("label",form,t("元素属性"),"full"));prop.dataset.binding="property";
    for(const [name,rule] of Object.entries(rules)){
      if(name===key||available(name))prop.add(new Option(t(rule[0]),name));
    }
    prop.value=key||([...prop.options].find(o=>o.value==="fill")||prop.options[0]).value;
    prop.disabled=!!old;
    const shared=el("select",el("label",form,t("关联方式"),"full"));shared.dataset.binding="shared";
    const name=el("input",el("label",form,t("设置名称"),"full"));name.maxLength=48;name.dataset.binding="name";
    const info=el("small",form,null,"full");
    const buttons=el("div",body,null,"row");
    const save=btn(buttons,t("保存"),()=>{
      const value=name.value.trim();
      if(!value){name.focus();return}
      const target=all.get(shared.value);
      const binding={label:target&&target.id!==old?.id?target.label:value,id:target?.id||id()};
      if(target?.id===old?.id&&target){
        for(const layer of target.layers)layer.bindings[prop.value]={...binding};
      }
      if(prop.value==="format")l.format??=textSource(l);
      (l.bindings??={})[prop.value]=binding;
      body.closest("dialog").close();changed();
    },"primary");
    save.dataset.binding="save";
    function validate(){
      const limit=all.size>=64&&!shared.value&&(!old||all.get(old.id).layers.length>1);
      save.disabled=!name.value.trim()||limit;
      info.textContent=limit?t("最多 64 项主题设置"):shared.value?
        t("已关联图层数")+" · "+all.get(shared.value).layers.length:t("调整只保存在用户设备上，不更改原稿。");
    }
    function update(){
      const current=all.get(shared.value);
      name.value=current?.label||[l.name,t(rules[prop.value][0])].filter(Boolean).join(" · ").slice(0,48);
      name.disabled=!!current&&current.id!==old?.id;
      validate();
    }
    function populate(){
      shared.replaceChildren(new Option(t("独立设置"),""));
      for(const entry of all.values()){
        if(entry.prop===prop.value&&JSON.stringify(entry.rule)===JSON.stringify(rules[prop.value]))
          shared.add(new Option(entry.label+" · "+entry.layers.length,entry.id));
      }
      shared.value=old?.id||"";update();
    }
    prop.onchange=populate;shared.onchange=update;name.oninput=validate;populate();
  }
  for(const [prop,binding] of Object.entries(l.bindings||{})){
    const row=el("div",box,null,"binding-row full");
    const edit=btn(row,binding.label,()=>configure(prop),"",t(rules[prop][0]));
    edit.disabled=!enabled;edit.dataset.setting=prop;
    el("small",edit,t(rules[prop][0]));
    const remove=btn(row,"×",()=>{
      delete l.bindings[prop];
      if(!Object.keys(l.bindings).length)delete l.bindings;
      changed();
    },"danger",t("解除绑定"));
    remove.disabled=!enabled;remove.setAttribute("aria-label",t("解除绑定")+" · "+binding.label);
  }
  if(enabled&&Object.keys(rules).some(available))
    btn(box,t("＋ 绑定属性"),()=>configure(),"secondary full").dataset.bindProperty="";
}

export function testSettings(doc,values,render,api){
  const {el,btn,dialog}=api,list=bindingIndex(doc);
  const body=dialog(t("主题专属设置"),t("这里的调整仅用于本次预览，退出预览后恢复。"));
  const form=el("div",body,null,"pair");
  for(const item of list.values()){
    const {id,prop,label,rule,value}=item,[,type,max]=rule;
    const row=el("div",form,null,"binding-row full");
    const select=typeof type==="object";
    const field=el(select?"select":type==="text"&&max>200?"textarea":"input",el("label",row,label));
    field.dataset.override=id;
    if(select)for(const [key,caption] of Object.entries(type))field.add(new Option(t(caption),key));
    else if(typeof type==="number"){
      field.type="number";field.min=type;field.max=max;field.step=wholeProps.includes(prop)?1:"any";
    }else if(type==="text")field.maxLength=max;
    else field.type=type==="bool"?"checkbox":"color";
    const set=v=>{if(type==="bool")field.checked=v;else field.value=v};
    set(values[id]??value);
    function change(){
      if(typeof type==="number"&&field.value==="")return;
      const next=type==="bool"?field.checked:typeof type==="number"||select&&typeof max==="number"?Number(field.value):field.value;
      if(validSetting(prop,rule,next)){values[id]=next;render()}
    }
    field.oninput=change;field.onchange=change;
    btn(row,t("重置"),()=>{delete values[id];set(value);render()},"secondary");
  }
  btn(el("div",body,null,"row"),t("完成"),()=>body.closest("dialog").close(),"primary");
}
