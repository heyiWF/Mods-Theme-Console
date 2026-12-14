import messages from "./messages.js";

export const locale=document.documentElement.lang||"zh-CN";
const index={"zh-TW":0,"en-US":1}[locale];

export function t(value){
  if(typeof value!=="string"||index===undefined)return value;
  const key=value.trim();
  return Object.hasOwn(messages,key)?value.replace(key,()=>messages[key][index]):value;
}

export function translatePresets(grid){
  for(const label of grid.querySelectorAll(".preset b,.preset small"))label.textContent=t(label.textContent);
}
