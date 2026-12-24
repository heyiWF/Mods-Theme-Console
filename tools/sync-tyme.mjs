// Reproduce the offline extension from a local Tyme-Enhanced checkout.
// Older WebViews cannot parse the JSON import attribute. Keep a single table,
// delaying array creation and indexing until the first Master Sung lookup.
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";

const [mode,source]=process.argv.slice(2);
if(!source||!["--check","--write"].includes(mode))throw Error("node tools/sync-tyme.mjs --check|--write ../Tyme-Enhanced");
const dest=fileURLToPath(new URL("../static/",import.meta.url));
const read=path=>readFileSync(path,"utf8").replaceAll("\r\n","\n");
const from=name=>read(resolve(source,"docs",name));
const original=from("tyme.mjs");
const header="import records from './mastersung.json' with { type: \"json\" };";
if(!original.startsWith(header)||!original.includes("new MasterSungCalendar(records)"))throw Error("Review changed upstream loader");
const data=JSON.parse(from("mastersung.json"));
if(!Array.isArray(data)||data.length<1)throw Error("Missing almanac records");
const outputs={
  "tyme.mjs":original.replace(header,"import records from './tyme-records.js';")
    .replace("new MasterSungCalendar(records)","new MasterSungCalendar(records())"),
  "tyme-records.js":"// Generated from Tyme-Enhanced/docs/mastersung.json. See TYME-SOURCES.md.\nexport default function records(){return [\n"+
     data.map(item=>JSON.stringify(item)).join(",\n")+"\n]}\n",
  "TYME-LICENSE.txt":read(resolve(source,"LICENSE")),
  "TYME-SOURCES.md":from("SOURCES.md").replaceAll("](../","](https://github.com/heyiWF/Tyme-Enhanced/blob/main/")
    .replaceAll("](./","](https://github.com/heyiWF/Tyme-Enhanced/blob/main/docs/")+
    "\n\n## 画板离线快照补充\n\n"+
    "tyme-records.js 来自 [Tyme-Enhanced 的宋韶光通胜快照](https://github.com/heyiWF/Tyme-Enhanced/blob/main/docs/mastersung.json)，共 "+data.length+
    " 天。缺失记录保留为空。第三方内容的权利归原权利人，代码许可证不代表数据转载或发行授权。公开分发前需另行核实。\n"
};
for(const [name,contents] of Object.entries(outputs)){
  const target=resolve(dest,name);
  if(mode==="--write")writeFileSync(target,contents);
  else if(read(target)!==contents)throw Error("Snapshot drift: "+name);
}
console.log(Object.keys(outputs).length+" files, "+data.length+" days");
