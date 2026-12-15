// Store only changed leaves for routine drags and inspector edits. Replacing
// an array is intentional when insertion/deletion changes its index space.
export function savePayload(saved,body){
  const document=JSON.stringify(body);
  if(!saved)return {document};
  const ops=[];
  function compare(before,after,path){
    if(before===after||ops.length>1024)return;
    if(before&&after&&typeof before==="object"&&typeof after==="object"&&
       Array.isArray(before)===Array.isArray(after)){
      if(Array.isArray(before)){
        if(before.length!==after.length){ops.push([path,after]);return}
        for(let i=0;i<before.length;i++)compare(before[i],after[i],[...path,i]);
      }else{
        for(const k of Object.keys(before))if(!Object.hasOwn(after,k))ops.push([[...path,k]]);
        for(const k of Object.keys(after))compare(before[k],after[k],[...path,k]);
      }
    }else ops.push([path,after]);
  }
  compare(JSON.parse(saved)[1],body,[]);
  const patch=JSON.stringify(ops);
  if(ops.length>1024||patch.length>=document.length||new Blob([patch]).size>96*1024)return {document};
  return {patch};
}
