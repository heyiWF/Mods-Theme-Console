import paths from "./symbols.js";

export function symbol(name){
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 -960 960 960");
  svg.setAttribute("aria-hidden","true");
  svg.setAttribute("class","symbol");
  const path=document.createElementNS(ns,"path");
  path.setAttribute("d",paths[name]);
  svg.append(path);
  return svg;
}
export function iconButton(button,name,label=button.title){
  button.replaceChildren(symbol(name));
  button.setAttribute("aria-label",label);
  button.title=label;
  button.classList.add("icon-button");
  return button;
}
const toolbar={
  select:"arrow_selector_tool",pen:"draw",pan:"pan_tool",brush:"format_paint",rotate:"screen_rotation_alt",
  help:"help",undo:"undo",redo:"redo",in:"zoom_in",out:"zoom_out"
};
for(const [id,name] of Object.entries(toolbar)){
  const el=document.getElementById(id);
  if(el)iconButton(el,name,el.title||el.textContent);
}
for(const button of document.querySelectorAll("button.close"))iconButton(button,"close",button.getAttribute("aria-label"));
for(const [href,name] of Object.entries({"/":"apps","/audit":"history","/fonts":"font_download","/stats":"monitoring","/studio":"design_services","/users":"manage_accounts","/profile":"settings"})){
  const link=document.querySelector('aside nav a[href="'+href+'"]');
  if(!link)continue;
  const text=link.textContent.replace(/^(?:Aa|◫|◇|◎|⚙)\s*/,"").trim();
  link.replaceChildren(symbol(name),text);
}
