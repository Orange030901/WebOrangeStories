import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
const ROOT=path.resolve(process.argv[2]||process.cwd());
const manifest=JSON.parse(await fs.readFile(path.join(ROOT,"s","share-manifest.json"),"utf8"));
if(!Array.isArray(manifest.stories)||manifest.count!==manifest.stories.length)throw new Error("Share manifest count mismatch.");
if(!manifest.count)throw new Error("No published stories found; refusing to deploy an empty share set.");
let withCover=0;
for(const story of manifest.stories){
 const dir=path.join(ROOT,"s",story.routeSlug);
 const html=await fs.readFile(path.join(dir,"index.html"),"utf8");
 const checks=[
  ["generated marker",html.includes("ORANGESTORIES_GENERATED_SHARE_PAGE")],
  ["og:url",html.includes('property="og:url"')],
  ["og:title",html.includes('property="og:title"')],
  ["og:description",html.includes('property="og:description"')],
  ["canonical URL",html.includes(story.shareUrl)],
  ["reader destination",html.includes("id=\"reader\"")&&html.includes("assets/app.js")&&html.includes("history.replaceState")&&html.includes("encodeURIComponent("+JSON.stringify(story.canonicalSlug)+")")]
 ];
 if(story.hasCover){
  if(!story.coverUrl)throw new Error(story.slug+": manifest says cover exists but coverUrl is empty");
  const fileName=story.coverUrl.split("/").pop();
  const imagePath=path.join(dir,fileName);
  const stat=await fs.stat(imagePath);
  if(stat.size<10000||stat.size>8*1024*1024)throw new Error(story.slug+": generated cover size outside expected range: "+stat.size);
  const meta=await sharp(imagePath).metadata();
  checks.push(["local og:image",html.includes('property="og:image"')&&html.includes(story.coverUrl)]);
  checks.push(["og:image dimensions",html.includes('property="og:image:width" content="1200"')&&html.includes('property="og:image:height" content="630"')]);
  checks.push(["JPEG 1200x630",meta.format==="jpeg"&&meta.width===1200&&meta.height===630&&story.coverWidth===1200&&story.coverHeight===630]);
  withCover++;
 }else{
  checks.push(["cover omission recorded",!html.includes('property="og:image"')]);
 }
 const failed=checks.filter(([,ok])=>!ok).map(([name])=>name);
 if(failed.length)throw new Error(`${story.slug}: failed ${failed.join(", ")}`);
}
console.log(`Verified ${manifest.count} story pages; ${withCover} local 1200x630 JPEG covers pass file and metadata checks.`);
