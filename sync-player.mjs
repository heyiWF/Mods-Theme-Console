// Run with Node 18+ from the console checkout. No dependency install or network.
import {readFileSync,writeFileSync,realpathSync,existsSync,lstatSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";

const source=fileURLToPath(new URL(".",import.meta.url));
const assets=["agenda.js","calendar.js","calendar-flow.js","player-ui.js","style-spec.js","theme-settings.js",
  "tyme-fields.js","tyme-records.js","TYME-SOURCES.md","material-web.js","COMPONENT-NOTICES.txt","interaction-spec.js","interactions.js","weather.js","qweather-paths.js","player.html","player.js","status.js","status-paths.js","STATUS-NOTICES.txt","pack.js","templates.js","render.js",
  "typography.js","element-spec.js","elements.js","material.js","glass.js","optics.js","fields.js","tyme.mjs","TYME-LICENSE.txt",
  "GLASS-NOTICES.txt","GLASS-APACHE.txt","material-shapes.js","contour.js","MATERIAL-SHAPES-NOTICES.txt"];
const [mode,...roots]=process.argv.slice(2);
if(!["--check","--write"].includes(mode)||!roots.length)
  throw Error("Usage: node sync-player.mjs (--check|--write) path-to-android-checkout [...]");
const tasks=[];
for(const root of roots){
  const app=realpathSync(resolve(root,"app/src"));
  const variants=["ultimate","main"].filter(v=>existsSync(join(app,v,"java/org/mods/themes/StudioPreviewActivity.java")));
  if(variants.length!==1)throw Error("Expected one StudioPreviewActivity under "+app);
  const target=join(app,variants[0],"assets/mods_studio");
  for(const name of assets)tasks.push([join(source,"static",name),join(target,name)]);
  tasks.push([join(source,"tests/studio-test.js"),join(app,"androidTest/assets/studio-test.js")]);
}
const changed=[];
for(const [src,dst] of tasks){
  if(realpathSync(dirname(dst))!==dirname(dst)||existsSync(dst)&&!lstatSync(dst).isFile())throw Error("Unexpected target "+dst);
  const contents=readFileSync(src,"utf8").replaceAll("\r\n","\n");
  if(!existsSync(dst)||readFileSync(dst,"utf8").replaceAll("\r\n","\n")!==contents)
    changed.push({dst,contents});
}
for(const {dst,contents} of changed){
  if(mode==="--write")writeFileSync(dst,contents);
  console.log(mode,dst);
}
console.log(tasks.length+" files checked, "+changed.length+" differences");
if(mode==="--check"&&changed.length)process.exitCode=1;
