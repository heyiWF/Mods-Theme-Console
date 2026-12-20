// pnpm install --frozen-lockfile --ignore-scripts && node build.mjs
import {build} from "esbuild";
import {readFileSync,readdirSync,writeFileSync,realpathSync} from "node:fs";
import {dirname} from "node:path";
import {fileURLToPath} from "node:url";
process.chdir(dirname(fileURLToPath(import.meta.url)));
const read=path=>readFileSync(path,"utf8").replaceAll("\r\n","\n");
const output=(name,text)=>writeFileSync("../../static/"+name,text);
const entry=[
  "button/filled-button","button/outlined-button","button/text-button","button/filled-tonal-button",
  "button/elevated-button","switch/switch","checkbox/checkbox","slider/slider","dialog/dialog",
  "textfield/outlined-text-field","chips/filter-chip"
].map(path=>'import "@material/web/'+path+'.js";').join("\n");
const result=await build({absWorkingDir:process.cwd(),stdin:{contents:entry+'\nexport {MDCSnackbar} from "@material/snackbar";',
  resolveDir:process.cwd()},bundle:true,minify:true,legalComments:"inline",format:"esm",target:"es2021",write:false,metafile:true});
const css=read("node_modules/@material/snackbar/dist/mdc.snackbar.min.css").split("/*# sourceMappingURL")[0];
output("material-web.js",result.outputFiles[0].text+"\nexport const snackbarCss="+JSON.stringify(css)+";\n");
const icons="node_modules/qweather-icons/icons", paths={};
for(const file of readdirSync(icons).sort()){
  if(!/^\d{3}\.svg$/.test(file))continue;
  const svg=read(icons+"/"+file);
  if(!svg.includes('viewBox="0 0 16 16"')||/transform=|<circle|<rect|<polygon/.test(svg))throw Error(file);
  const data=Array.from(svg.matchAll(/<path[^>]* d="([^"]+)"/g),m=>m[1]);
  if(!data.length)throw Error(file);
  paths[file.slice(0,-4)]=data;
}
output("qweather-paths.js","// QWeather Icons, MIT. See COMPONENT-NOTICES.txt\nexport default "+JSON.stringify(paths,null,1)+"\n");
const packages=new Set([realpathSync("node_modules/qweather-icons")]);
for(const file of Object.keys(result.metafile.inputs)){
  const match=file.replaceAll("\\","/").match(/^.*node_modules\/(?:@[^/]+\/)?[^/]+/);
  if(match)packages.add(realpathSync(match[0]));
}
const notices=new Map();
for(const dir of packages){
  const {name,version}=JSON.parse(read(dir+"/package.json"));
  const license=readdirSync(dir).find(k=>/^licen[sc]e(\.md|\.txt)?$/i.test(k));
  if(!license)throw Error(name);
  const text=read(dir+"/"+license).trim();
  if(!notices.has(text))notices.set(text,[]);
  notices.get(text).push(name+" "+version);
}
output("COMPONENT-NOTICES.txt",Array.from(notices,([text,names])=>names.sort().join(", ")+"\n\n"+text+"\n").join("\n"));
