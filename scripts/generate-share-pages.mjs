import fs from "node:fs/promises";
import path from "node:path";

const ROOT=process.cwd();
const CONFIG=await fs.readFile(path.join(ROOT,"assets/supabase-config.js"),"utf8");
const URL=CONFIG.match(/SUPABASE_URL:\s*"([^"]+)"/)?.[1];
const KEY=CONFIG.match(/SUPABASE_PUBLISHABLE_KEY:\s*"([^"]+)"/)?.[1];
if(!URL||!KEY) throw new Error("Missing public Supabase configuration");

const response=await fetch(URL+"/rest/v1/posts?select=title,slug,image_url,seo_title,seo_description,intro_content,content,status&status=eq.published&order=updated_at.desc",{headers:{apikey:KEY,Authorization:"Bearer "+KEY}});
if(!response.ok) throw new Error("Supabase query failed: "+response.status+" "+(await response.text()).slice(0,500));
const posts=await response.json();
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const plain=value=>String(value??"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/\s+/g," ").trim();
const base="https://orange030901.github.io/WebOrangeStories";
const shareSlug=slug=>{if(slug.length<=180)return slug;let h=2166136261;for(let i=0;i<slug.length;i++){h^=slug.charCodeAt(i);h=Math.imul(h,16777619)}return slug.slice(0,160)+"-"+(h>>>0).toString(36)};
const generated=new Set();
for(const post of posts){
 const slug=String(post.slug||"");
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) continue;
 const routeSlug=shareSlug(slug);
 const dir=path.join(ROOT,"s",routeSlug);
 await fs.mkdir(dir,{recursive:true});
 const pageUrl=base+"/s/"+encodeURIComponent(routeSlug)+"/";
 const target=base+"/story.html?slug="+encodeURIComponent(slug);
 const title=post.seo_title||post.title||"OrangeStories";
 const description=(post.seo_description||plain(post.intro_content||post.content).slice(0,220)||"Read this story on OrangeStories.").slice(0,300);
 const image=String(post.image_url||"");
 const safeImage=/^https:\/\//i.test(image)?image:"";
 const html=`<!doctype html>
<!-- ORANGESTORIES_GENERATED_SHARE_PAGE -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — OrangeStories</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(pageUrl)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="OrangeStories">
<meta property="og:url" content="${esc(pageUrl)}"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${safeImage?`<meta property="og:image" content="${esc(safeImage)}"><meta property="og:image:secure_url" content="${esc(safeImage)}"><meta property="og:image:alt" content="${esc(title)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(safeImage)}">`:'<meta name="twitter:card" content="summary">'}
<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}">
<meta http-equiv="refresh" content="0;url=${esc(target)}">
<script>const shareTarget=new URL(${JSON.stringify(target)});const chapter=new URLSearchParams(location.search).get("chapter");if(chapter&&/^[1-9][0-9]*$/.test(chapter))shareTarget.searchParams.set("chapter",chapter);location.replace(shareTarget.href);</script>
</head><body><p>Opening <a href="${esc(target)}">${esc(title)}</a>…</p></body></html>`;
 await fs.writeFile(path.join(dir,"index.html"),html,"utf8");
 generated.add(slug);
}
const shareRoot=path.join(ROOT,"s");
await fs.mkdir(shareRoot,{recursive:true});
for(const entry of await fs.readdir(shareRoot,{withFileTypes:true})){
 if(!entry.isDirectory()||generated.has(entry.name)) continue;
 const file=path.join(shareRoot,entry.name,"index.html");
 try{const old=await fs.readFile(file,"utf8");if(old.includes("ORANGESTORIES_GENERATED_SHARE_PAGE"))await fs.rm(path.join(shareRoot,entry.name),{recursive:true,force:true});}catch{}
}
console.log(`Generated ${generated.size} share pages from published CMS stories.`);
