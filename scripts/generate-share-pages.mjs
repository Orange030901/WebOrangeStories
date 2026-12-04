import fs from "node:fs/promises";
import path from "node:path";

const ROOT=process.cwd();
const CONFIG=await fs.readFile(path.join(ROOT,"assets/supabase-config.js"),"utf8");
const SUPABASE_URL=CONFIG.match(/SUPABASE_URL:\s*"([^"]+)"/)?.[1];
const SUPABASE_KEY=CONFIG.match(/SUPABASE_PUBLISHABLE_KEY:\s*"([^"]+)"/)?.[1];
if(!SUPABASE_URL||!SUPABASE_KEY)throw new Error("Missing public Supabase configuration");

const PAGE_SIZE=1000,posts=[];
for(let offset=0;;offset+=PAGE_SIZE){
 const url=new URL(SUPABASE_URL+"/rest/v1/posts");
 url.searchParams.set("select","title,slug,aliases,image_url,seo_title,seo_description,intro_content,content,status");
 url.searchParams.set("status","eq.published");
 url.searchParams.set("order","updated_at.desc");
 const response=await fetch(url,{headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,"Range-Unit":"items",Range:`${offset}-${offset+PAGE_SIZE-1}`}});
 if(!response.ok)throw new Error("Supabase query failed: "+response.status+" "+(await response.text()).slice(0,500));
 const batch=await response.json();posts.push(...batch);if(batch.length<PAGE_SIZE)break;
}
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const plain=value=>String(value??"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
const BASE="https://orange030901.github.io/WebOrangeStories";
const shareSlug=slug=>{if(slug.length<=180)return slug;let h=2166136261;for(let i=0;i<slug.length;i++){h^=slug.charCodeAt(i);h=Math.imul(h,16777619)}return slug.slice(0,160)+"-"+(h>>>0).toString(36)};
const generated=new Set(),manifest=[];
for(const post of posts){
 const canonicalSlug=String(post.slug||"");
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(canonicalSlug)){console.warn("Skipping published post with invalid slug:",canonicalSlug||"(empty)");continue}
 const aliases=Array.isArray(post.aliases)?post.aliases:[];
 const routeSlugs=[canonicalSlug,...aliases.map(x=>String(x||"").trim())]
  .filter((value,index,array)=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)&&array.indexOf(value)===index);
 const title=post.seo_title||post.title||"OrangeStories";
 const description=(post.seo_description||plain(post.intro_content||post.content).slice(0,220)||"Read this story on OrangeStories.").slice(0,300);
 const image=String(post.image_url||""),safeImage=/^https:\/\//i.test(image)?image:"";
 const ext=safeImage?new URL(safeImage).pathname.toLowerCase().split(".").pop():"";
 const imageType=({png:"image/png",webp:"image/webp",gif:"image/gif"})[ext]||"image/jpeg";
 const readerUrl=BASE+"/story.html?slug="+encodeURIComponent(canonicalSlug);
 for(const routeSourceSlug of routeSlugs){
  const routeSlug=shareSlug(routeSourceSlug);
  if(generated.has(routeSlug))throw new Error("Duplicate share route slug or alias: "+routeSlug);
  generated.add(routeSlug);
  const dir=path.join(ROOT,"s",routeSlug);await fs.mkdir(dir,{recursive:true});
  const shareUrl=BASE+"/s/"+encodeURIComponent(routeSlug)+"/";
  const html=`<!doctype html>
<!-- ORANGESTORIES_GENERATED_SHARE_PAGE -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — OrangeStories</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(shareUrl)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="OrangeStories">
<meta property="og:url" content="${esc(shareUrl)}"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${safeImage?`<meta property="og:image" content="${esc(safeImage)}"><meta property="og:image:secure_url" content="${esc(safeImage)}"><meta property="og:image:type" content="${imageType}"><meta property="og:image:alt" content="${esc(title)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(safeImage)}">`:'<meta name="twitter:card" content="summary">'}
<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}">
<script>const shareTarget=new URL(${JSON.stringify(readerUrl)});const chapter=new URLSearchParams(location.search).get("chapter");if(chapter&&/^[1-9][0-9]*$/.test(chapter))shareTarget.searchParams.set("chapter",chapter);location.replace(shareTarget.href);</script>
</head><body><p>Opening <a href="${esc(readerUrl)}">${esc(title)}</a>…</p></body></html>`;
  await fs.writeFile(path.join(dir,"index.html"),html,"utf8");
  manifest.push({slug:routeSourceSlug,canonicalSlug,routeSlug,title,shareUrl,readerUrl,isAlias:routeSourceSlug!==canonicalSlug,hasCover:!!safeImage,coverUrl:safeImage||null});
 }
}
const shareRoot=path.join(ROOT,"s");await fs.mkdir(shareRoot,{recursive:true});
for(const entry of await fs.readdir(shareRoot,{withFileTypes:true})){
 if(!entry.isDirectory()||generated.has(entry.name))continue;
 const file=path.join(shareRoot,entry.name,"index.html");
 try{const old=await fs.readFile(file,"utf8");if(old.includes("ORANGESTORIES_GENERATED_SHARE_PAGE"))await fs.rm(path.join(shareRoot,entry.name),{recursive:true,force:true})}catch{}
}
await fs.writeFile(path.join(shareRoot,"share-manifest.json"),JSON.stringify({generatedAt:new Date().toISOString(),count:manifest.length,stories:manifest},null,2)+"\n","utf8");
console.log(`Generated ${manifest.length} share pages from published CMS stories.`);
console.log(`Cover images present: ${manifest.filter(x=>x.hasCover).length}/${manifest.length}.`);
