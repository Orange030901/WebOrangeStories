import fs from "node:fs/promises";
import path from "node:path";
const ROOT=path.resolve(process.argv[2]||process.cwd());
const manifest=JSON.parse(await fs.readFile(path.join(ROOT,"s","share-manifest.json"),"utf8"));
if(!Array.isArray(manifest.stories)||manifest.count!==manifest.stories.length)throw new Error("Share manifest count mismatch.");
if(!manifest.count)throw new Error("No published stories found; refusing to deploy an empty share set.");
let withCover=0;
for(const story of manifest.stories){
 const html=await fs.readFile(path.join(ROOT,"s",story.routeSlug,"index.html"),"utf8");
 const checks=[
  ["generated marker",html.includes("ORANGESTORIES_GENERATED_SHARE_PAGE")],
  ["og:url",html.includes('property="og:url"')],
  ["og:title",html.includes('property="og:title"')],
  ["og:description",html.includes('property="og:description"')],
  ["canonical URL",html.includes(story.shareUrl)],
  ["reader destination",html.includes(story.readerUrl)]
 ];
 if(story.hasCover){checks.push(["og:image",html.includes('property="og:image"')&&html.includes(story.coverUrl)]);withCover++}
 else checks.push(["cover omission recorded",!html.includes('property="og:image"')]);
 const failed=checks.filter(([,ok])=>!ok).map(([name])=>name);
 if(failed.length)throw new Error(`${story.slug}: failed ${failed.join(", ")}`);
}
console.log(`Verified ${manifest.count} published story pages; ${withCover} include cover images.`);
