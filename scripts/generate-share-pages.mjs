import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";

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
async function buildSocialCover(sourceUrl){
 const response=await fetch(sourceUrl,{redirect:"follow"});
 if(!response.ok)throw new Error("Cover download failed ("+response.status+"): "+sourceUrl);
 const type=(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
 if(!type.startsWith("image/"))throw new Error("Cover URL did not return an image ("+type+"): "+sourceUrl);
 const input=Buffer.from(await response.arrayBuffer());
 if(!input.length||input.length>20*1024*1024)throw new Error("Cover image is empty or exceeds 20 MB: "+sourceUrl);
 const metadata=await sharp(input,{failOn:"error"}).rotate().metadata();
 if(!metadata.width||!metadata.height||metadata.width<200||metadata.height<200)throw new Error("Cover must be at least 200x200 pixels: "+sourceUrl);
 const background=await sharp(input).rotate().resize(1200,630,{fit:"cover",position:"attention"}).blur(28).modulate({brightness:0.52}).jpeg({quality:86}).toBuffer();
 const foreground=await sharp(input).rotate().resize(1120,580,{fit:"contain",background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();
 const output=await sharp(background).composite([{input:foreground,gravity:"centre"}]).jpeg({quality:90,mozjpeg:true}).toBuffer();
 const hash=crypto.createHash("sha256").update(output).digest("hex").slice(0,16);
 return {bytes:output,fileName:"cover-"+hash+".jpg",width:1200,height:630,sourceWidth:metadata.width,sourceHeight:metadata.height};
}
const generated=new Set(),manifest=[];
for(const post of posts){
 const canonicalSlug=String(post.slug||"");
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(canonicalSlug)){console.warn("Skipping published post with invalid slug:",canonicalSlug||"(empty)");continue}
 const aliases=Array.isArray(post.aliases)?post.aliases:[];
 const routeSlugs=[canonicalSlug,...aliases.map(x=>String(x||"").trim())]
  .filter((value,index,array)=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)&&array.indexOf(value)===index);
 const title=post.seo_title||post.title||"OrangeStories";
 const description=(post.seo_description||plain(post.intro_content||post.content).slice(0,220)||"Read this story on OrangeStories.").slice(0,300);
 const sourceImage=String(post.image_url||"");
 const socialCover=sourceImage?await buildSocialCover(sourceImage):null;
 const readerUrl=BASE+"/story.html?slug="+encodeURIComponent(canonicalSlug);
 for(const routeSourceSlug of routeSlugs){
  const routeSlug=shareSlug(routeSourceSlug);
  if(generated.has(routeSlug))throw new Error("Duplicate share route slug or alias: "+routeSlug);
  generated.add(routeSlug);
  const dir=path.join(ROOT,"s",routeSlug);await fs.mkdir(dir,{recursive:true});
  const shareUrl=BASE+"/s/"+encodeURIComponent(routeSlug)+"/";
  const coverUrl=socialCover?BASE+"/s/"+encodeURIComponent(routeSlug)+"/"+socialCover.fileName:"";
  if(socialCover)await fs.writeFile(path.join(dir,socialCover.fileName),socialCover.bytes);
  const html=`<!doctype html>
<!-- ORANGESTORIES_GENERATED_SHARE_PAGE -->
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — OrangeStories</title><meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(shareUrl)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="OrangeStories">
<meta property="og:url" content="${esc(shareUrl)}"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${socialCover?`<meta property="og:image" content="${esc(coverUrl)}"><meta property="og:image:secure_url" content="${esc(coverUrl)}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(title)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(coverUrl)}">`:'<meta name="twitter:card" content="summary">'}
<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}">
<script>const shareTarget=new URL(${JSON.stringify(readerUrl)});const chapter=new URLSearchParams(location.search).get("chapter");if(chapter&&/^[1-9][0-9]*$/.test(chapter))shareTarget.searchParams.set("chapter",chapter);location.replace(shareTarget.href);</script>
</head><body><p>Opening <a href="${esc(readerUrl)}">${esc(title)}</a>…</p></body></html>`;
  await fs.writeFile(path.join(dir,"index.html"),html,"utf8");
  manifest.push({slug:routeSourceSlug,canonicalSlug,routeSlug,title,shareUrl,readerUrl,isAlias:routeSourceSlug!==canonicalSlug,hasCover:!!socialCover,coverUrl:coverUrl||null,sourceCoverUrl:sourceImage||null,coverWidth:socialCover?.width||null,coverHeight:socialCover?.height||null,sourceWidth:socialCover?.sourceWidth||null,sourceHeight:socialCover?.sourceHeight||null});
 }
}
const shareRoot=path.join(ROOT,"s");await fs.mkdir(shareRoot,{recursive:true});
await fs.writeFile(path.join(shareRoot,"share-manifest.json"),JSON.stringify({generatedAt:new Date().toISOString(),count:manifest.length,stories:manifest},null,2)+"\n","utf8");
console.log(`Generated ${manifest.length} share pages from published CMS stories.`);
console.log(`Downloaded, transformed and stored ${manifest.filter(x=>x.hasCover).length}/${manifest.length} cover images as local 1200x630 JPEG files.`);
