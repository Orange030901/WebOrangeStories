(() => {
"use strict";
const $ = (s, root=document) => root.querySelector(s);
const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const cfg = window.ORANGESTORIES_CONFIG || {};
const client = window.supabase?.createClient && cfg.SUPABASE_URL && cfg.SUPABASE_PUBLISHABLE_KEY
  ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {auth:{persistSession:false,autoRefreshToken:false}})
  : null;
let stories=[], page=1, perPage=9, activeCategory="all", query="", adSlots={};
const dateLabel = value => value ? new Date(value).toLocaleDateString("en-US",{year:"numeric",month:"short",day:"numeric"}) : "";
const plainText = html => {const d=document.createElement("div");d.innerHTML=window.DOMPurify?DOMPurify.sanitize(String(html||""),{ALLOWED_TAGS:["p","br","strong","b","em","i","u","h1","h2","h3","ul","ol","li","blockquote","a"]}):escapeHTML(html);return d.textContent||d.innerText||""};
const wordCount = value => (plainText(value).trim().match(/\S+/g)||[]).length;
const readTime = value => Math.max(1,Math.ceil(wordCount(value)/220))+" min read";
const safeRichText = value => {
  const source=String(value||"");
  if(!source)return "<p>Chapter content will be available soon.</p>";
  if(window.DOMPurify)return DOMPurify.sanitize(source,{USE_PROFILES:{html:true},ADD_ATTR:["target","rel"]});
  return "<p>"+escapeHTML(source).replace(/\n/g,"</p><p>")+"</p>";
};
async function loadAdSlots(){
 if(!client){adSlots={};return}
 const {data,error}=await client.from("ad_slots").select("slot_key,label,ad_code,height_px,enabled").eq("enabled",true);
 if(error){console.warn("OrangeStories ad slots:",error);adSlots={};return}
 adSlots=Object.fromEntries((data||[]).map(x=>[x.slot_key,x]));
}
function recordAdMetric(key,type){try{const k="orange-ad-metrics-v1",all=JSON.parse(localStorage.getItem(k)||"{}");all[key]=all[key]||{requested:0,loaded:0,viewable:0,empty:0,error:0,lastAt:null};all[key][type]=(all[key][type]||0)+1;all[key].lastAt=new Date().toISOString();localStorage.setItem(k,JSON.stringify(all));if(client)client.from("ad_events").insert({slot_key:key,event_type:type,page_path:location.pathname}).then(({error})=>{if(error)console.warn("Orange ad metrics:",error)});window.dispatchEvent(new CustomEvent("orange:ad-metric",{detail:{slot:key,type}}));}catch(_){}}
function watchAdViewability(node,key){if(!node||node.dataset.viewabilityWatch)return;node.dataset.viewabilityWatch="1";if(!("IntersectionObserver" in window))return;let timer=null,seen=false;const observer=new IntersectionObserver(entries=>{const e=entries[0],visible=!!e&&e.isIntersecting&&e.intersectionRatio>=.5;if(visible&&!seen&&!timer){timer=window.setTimeout(()=>{timer=null;const r=node.getBoundingClientRect(),vh=Math.min(r.bottom,window.innerHeight)-Math.max(0,r.top);if(r.width>0&&vh/Math.max(1,r.height)>=.5){seen=true;recordAdMetric(key,"viewable");node.dataset.adViewable="1";observer.disconnect();}},1000);}else if(!visible&&timer){clearTimeout(timer);timer=null;}},{threshold:[0,.5,1]});observer.observe(node);}
function runAdCode(node,slot,key,{global=false}={}){
 if(!node||!slot?.ad_code)return;
 const target=global?document.body:node,template=document.createElement("template");
 template.innerHTML=String(slot.ad_code);
 const children=[...template.content.childNodes];
 const scripts=children.filter(child=>child.nodeType===Node.ELEMENT_NODE&&child.tagName==="SCRIPT");
 const staticNodes=children.filter(child=>child.nodeType!==Node.ELEMENT_NODE||child.tagName!=="SCRIPT");
 if(!global){
  staticNodes.forEach(child=>target.appendChild(child.cloneNode(true)));
  node.hidden=true;node.dataset.adStatus="loading";recordAdMetric(key,"requested");
 }
 let observer=null,finished=false,scriptFailures=0;
 // Listen in capture phase BEFORE the ad provider injects its iframe. This
 // avoids missing a fast iframe load between MutationObserver callbacks.
 const onCreativeFrameLoad=e=>{
  const frame=e.target;
  if(frame&&frame.tagName==="IFRAME"&&node.contains(frame)){
   frame.dataset.orangeFrameLoaded="1";
   finish("loaded");
  }
 };
 if(!global)node.addEventListener("load",onCreativeFrameLoad,true);
 const cleanup=()=>{if(observer){observer.disconnect();observer=null;}if(!global)node.removeEventListener("load",onCreativeFrameLoad,true);};
 const finish=(status)=>{if(finished)return;finished=true;cleanup();if(global){recordAdMetric(key,status==="loaded"?"script_loaded":status);return;}
  if(!node.isConnected)return;
  if(status==="loaded"){node.hidden=false;node.dataset.adStatus="loaded";recordAdMetric(key,"loaded");if(key==="home_top")fitLeaderboard(node);watchAdViewability(node,key);}
  else{node.hidden=true;node.dataset.adStatus=status;recordAdMetric(key,status);node.replaceChildren();}
 };
 const creativeReady=()=>{
  if(global)return false;
  const frames=[...node.querySelectorAll("iframe")];
  if(frames.length)return frames.some(frame=>frame.dataset.orangeFrameLoaded==="1");
  const native=node.querySelector('[id^="container-"]');
  if(native&&native.children.length){
   const imgs=[...native.querySelectorAll("img")];
   return !imgs.length||imgs.every(img=>img.complete&&img.naturalWidth>0);
  }
  // Direct-link placements have visible, user-clickable content but no iframe.
  return !!node.querySelector("a[href]");
 };
 if(!global){
  observer=new MutationObserver(()=>{
   const frame=node.querySelector("iframe");
   if(frame&&!frame.dataset.orangeLoadWatch){
    frame.dataset.orangeLoadWatch="1";
    // The parent capture listener was registered before provider scripts ran.
    if(frame.dataset.orangeFrameLoaded==="1")finish("loaded");
   }
   if(creativeReady())finish("loaded");
  });
  observer.observe(node,{childList:true,subtree:true,attributes:true,attributeFilter:["src"]});
  if(creativeReady())finish("loaded");
 }
 window.__orangeAdScriptQueue=window.__orangeAdScriptQueue||Promise.resolve();
 window.__orangeAdScriptQueue=window.__orangeAdScriptQueue.then(async()=>{
  for(let i=0;i<scripts.length;i++){
   const child=scripts[i],script=document.createElement("script");
   for(const attr of [...child.attributes])script.setAttribute(attr.name,attr.value);
   script.setAttribute("data-cfasync","false");
   script.dataset.orangeAd=key+"-"+i;
   if(document.querySelector('script[data-orange-ad="'+script.dataset.orangeAd+'"]'))continue;
   if(child.src){
    await new Promise(resolve=>{
     let done=false;const complete=ok=>{if(done)return;done=true;if(!ok)scriptFailures++;resolve();};
     script.onload=()=>complete(true);script.onerror=()=>complete(false);script.src=child.src;target.appendChild(script);
     window.setTimeout(()=>complete(false),12000);
    });
   }else{script.textContent=child.textContent||"";target.appendChild(script);}
  }
  if(global){finish(scriptFailures===0?"loaded":"error");return;}
  if(!scripts.length&&creativeReady()){finish("loaded");return;}
  const began=Date.now(),poll=()=>{
   if(finished||!node.isConnected)return;
   if(creativeReady()){finish("loaded");return;}
   if(Date.now()-began>=18000){finish("empty");return;}
   window.setTimeout(poll,250);
  };
  window.setTimeout(poll,250);
 }).catch(error=>{console.warn("OrangeStories ad loader:",error);finish("error");});
}
function fitLeaderboard(node){
 const frame=node?.querySelector("iframe");if(!frame)return;
 const apply=()=>{
  const width=Math.max(280,node.clientWidth||window.innerWidth-24);
  const scale=Math.min(1,width/728);
  frame.style.setProperty("width","728px","important");
  frame.style.setProperty("height","90px","important");
  frame.style.setProperty("max-width","none","important");
  frame.style.setProperty("transform","scale("+scale+")","important");
  frame.style.setProperty("transform-origin","top left","important");
  frame.style.setProperty("margin","0","important");
  node.style.height=(90*scale)+"px";
  node.style.overflow="hidden";
 };
 apply();
 if(!node.dataset.orangeFitResize){node.dataset.orangeFitResize="1";window.addEventListener("resize",apply,{passive:true});}
}
function observeLazyAd(node,key,slot){if(node.dataset.adObserved)return;node.dataset.adObserved="1";const start=()=>{if(node.dataset.adStarted)return;node.dataset.adStarted="1";runAdCode(node,slot,key);};if(!("IntersectionObserver" in window)){start();return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();start();}},{rootMargin:"500px 0px",threshold:0});observer.observe(node);}
function armHomePopunder(node,slot){if(window.__orangePopunderArmed)return;window.__orangePopunderArmed=true;const activate=e=>{if(window.__orangePopunderLoaded||!node.isConnected)return;const target=e.target?.closest?.(".story-card a, .hero .button");if(!target)return;let last=0;try{last=Number(sessionStorage.getItem("orange-popunder-last")||0)}catch(_){}if(Date.now()-last<30*60*1000)return;try{sessionStorage.setItem("orange-popunder-last",String(Date.now()))}catch(_){}window.__orangePopunderLoaded=true;document.removeEventListener("click",activate,true);runAdCode(node,slot,"home_bottom",{global:true});};document.addEventListener("click",activate,true);}
function mountAdSlots(root=document){root.querySelectorAll("[data-ad-slot]").forEach(node=>{const key=node.dataset.adSlot;if(key==="chapter_unlock")return;const slot=adSlots[key];if(!slot||!slot.ad_code||!slot.enabled){node.hidden=true;node.replaceChildren();return;}if(node.dataset.adMounted)return;node.dataset.adMounted="1";node.replaceChildren();node.style.minHeight="0";if(key==="home_bottom"){node.hidden=true;armHomePopunder(node,slot);return;}if(key==="story_inline"||key==="story_sidebar_160"||key==="home_inline"){observeLazyAd(node,key,slot);return;}node.hidden=key!=="chapter_six";runAdCode(node,slot,key);});}
function triggerSocialBar(slot){if(!slot?.enabled||!slot.ad_code)return;let last=0;try{last=Number(sessionStorage.getItem("orange-social-last")||0)}catch(_){}if(Date.now()-last<15*60*1000)return;try{sessionStorage.setItem("orange-social-last",String(Date.now()))}catch(_){}window.setTimeout(()=>runAdCode(document.body,slot,"chapter_unlock",{global:true}),250);}
function mountChapterUnlockAd(){const slot=adSlots.chapter_unlock;if(!slot||!slot.enabled||!slot.ad_code)return;let pending=false;try{pending=sessionStorage.getItem("orange-social-next")==="1";if(pending)sessionStorage.removeItem("orange-social-next");}catch(_){}if(pending&&!window.__orangeNextSocialTriggered){window.__orangeNextSocialTriggered=true;triggerSocialBar(slot);}}
function insertChapterAdMarker(html,ratio,slotKey){
 const root=document.createElement("div");root.innerHTML=html;
 const blocks=[...root.querySelectorAll("p,blockquote,h2,h3,h4,ul,ol")].filter(el=>el.textContent.trim());
 const total=blocks.reduce((sum,el)=>sum+el.textContent.length,0);if(total<300||!blocks.length)return root.innerHTML;
 const target=total*ratio;let seen=0,anchor=null;
 for(const block of blocks){seen+=block.textContent.length;if(seen>=target){anchor=block;break;}}
 if(anchor){const marker=document.createElement("div");marker.className="ad-slot chapter-inline-ad";marker.dataset.adSlot=slotKey;marker.setAttribute("aria-label","Advertisement");anchor.insertAdjacentElement("afterend",marker);}
 return root.innerHTML;
}
function buildChapterGate(html,key){
 let unlocked=false;try{unlocked=localStorage.getItem("orangestories-chapter-unlocked:"+key)==="1"}catch(_){}
 const parsed=document.createElement("div");parsed.innerHTML=html;
 // Split by text position rather than top-level HTML elements. This also gates
 // chapters stored as one long paragraph or one wrapper element.
 const walker=document.createTreeWalker(parsed,NodeFilter.SHOW_TEXT);
 const textNodes=[];let totalChars=0,node;
 while((node=walker.nextNode())){if(node.nodeValue){textNodes.push(node);totalChars+=node.nodeValue.length}}
 if(totalChars<2||textNodes.length===0)return html;
 const target=Math.max(1,Math.floor(totalChars*.40));
 let seen=0,boundaryNode=null,boundaryOffset=0;
 for(const textNode of textNodes){
  const length=textNode.nodeValue.length;
  if(seen+length>=target){boundaryNode=textNode;boundaryOffset=target-seen;break}
  seen+=length;
 }
 if(!boundaryNode)return html;
 // Prefer a nearby word boundary so the 40% cut never chops a word in half.
 const nextSpace=boundaryNode.nodeValue.slice(boundaryOffset).search(/\s/);
 if(nextSpace>=0&&nextSpace<80)boundaryOffset+=nextSpace+1;
 const firstRange=document.createRange();
 firstRange.setStart(textNodes[0],0);firstRange.setEnd(boundaryNode,boundaryOffset);
 const secondRange=document.createRange();
 secondRange.setStart(boundaryNode,boundaryOffset);
 const lastNode=textNodes[textNodes.length-1];
 secondRange.setEnd(lastNode,lastNode.nodeValue.length);
 const visibleWrap=document.createElement("div"),lockedWrap=document.createElement("div");
 visibleWrap.appendChild(firstRange.cloneContents());lockedWrap.appendChild(secondRange.cloneContents());
 const visible=visibleWrap.innerHTML,locked=lockedWrap.innerHTML;
 if(!locked.trim())return html;
 if(unlocked)return visible+locked;
 return visible+
  '<section class="chapter-gate" data-gate-key="'+escapeHTML(key)+'"><div class="chapter-gate-blurred">'+locked+'</div><div class="chapter-gate-shade"><span class="chapter-gate-lock">🔒</span><strong>40% nội dung đã đọc</strong><small>Mở khóa để tiếp tục chương này</small></div></section>'+
  '<div class="chapter-gate-bar" id="chapterGateBar"><div class="chapter-gate-icon">🔒</div><div class="chapter-gate-copy"><strong>Đã đọc 40% chương</strong><small id="chapterGateMessage">Mở khóa để đọc tiếp.</small></div><button type="button" class="chapter-gate-button" id="chapterGateStart">Mở khóa</button></div>';
}
function attachChapterGate(root){
 const gate=root.querySelector(".chapter-gate");if(!gate)return;
 const button=root.querySelector("#chapterGateStart");if(!button)return;
 button.addEventListener("click",()=>{
  if(button.disabled)return;
  button.disabled=true;button.textContent="Đang mở khóa…";
  try{localStorage.setItem("orangestories-chapter-unlocked:"+gate.dataset.gateKey,"1")}catch(_){}
  gate.classList.add("is-unlocked");
  const bar=root.querySelector("#chapterGateBar");if(bar)bar.remove();
  gate.querySelector(".chapter-gate-shade")?.remove();
  gate.querySelector(".chapter-gate-blurred")?.classList.add("is-unlocked");
  const slot=adSlots.chapter_unlock;
  if(slot?.enabled&&slot.ad_code)triggerSocialBar(slot);
 });
}

function getViewSessionId(){
 try{
  let id=sessionStorage.getItem("orangestories-view-session");
  if(!id){id=crypto.randomUUID();sessionStorage.setItem("orangestories-view-session",id)}
  return id;
 }catch(_){return crypto.randomUUID()}
}
async function recordStoryView(post,chapter){
 if(!client||!post?.id)return;
 const postKey="orangestories-view-post:"+post.id;
 const chapterKey=chapter?.id?"orangestories-view-chapter:"+chapter.id:null;
 let countPost=false,countChapter=false;
 try{countPost=!sessionStorage.getItem(postKey);countChapter=!!chapterKey&&!sessionStorage.getItem(chapterKey)}
 catch(_){countPost=true;countChapter=!!chapterKey}
 if(!countPost&&!countChapter)return;
 const session_id=getViewSessionId();
 if(countPost){
  const {error}=await client.from("story_view_events").insert({post_id:post.id,event_type:"post",session_id});
  if(!error||error.code==="23505"){try{sessionStorage.setItem(postKey,"1")}catch(_){}}
  else console.error("OrangeStories post view tracking:",error);
 }
 if(countChapter){
  const {error}=await client.from("story_view_events").insert({post_id:post.id,chapter_id:chapter.id,event_type:"chapter",session_id});
  if(!error||error.code==="23505"){try{sessionStorage.setItem(chapterKey,"1")}catch(_){}}
  else console.error("OrangeStories chapter view tracking:",error);
 }
}
function initTheme(){
  if(localStorage.getItem("orangestories-theme")==="dark")document.body.classList.add("dark");
  $("#themeToggle")?.addEventListener("click",()=>{document.body.classList.toggle("dark");localStorage.setItem("orangestories-theme",document.body.classList.contains("dark")?"dark":"light")});
}
function initMenu(){$("#menuToggle")?.addEventListener("click",()=>$("#mainNav")?.classList.toggle("open"))}
function initCommon(){$("#year")&&($("#year").textContent=new Date().getFullYear());initTheme();initMenu()}
function makeShareSlug(slug){if(slug.length<=180)return slug;let h=2166136261;for(let i=0;i<slug.length;i++){h^=slug.charCodeAt(i);h=Math.imul(h,16777619)}return slug.slice(0,160)+"-"+(h>>>0).toString(36)}
function postExcerpt(post){return post.seo_description || plainText(post.intro_content || post.content || "").slice(0,180)}
function cover(post){return post.image_url ? '<img loading="lazy" src="'+escapeHTML(post.image_url)+'" alt="'+escapeHTML(post.title)+'">' : '<span class="cover-symbol">'+(post.lang==="VI"?"✦":"✧")+'</span>'}
function card(post){
 const href="story.html?slug="+encodeURIComponent(post.slug);
 const content=post.intro_content||post.content||"";
 return '<article class="story-card"><a href="'+href+'"><div class="story-cover">'+cover(post)+'</div><div class="story-body"><div class="meta">'+escapeHTML(post.category||"Story")+' · '+escapeHTML(dateLabel(post.published_at||post.created_at))+' · '+escapeHTML(readTime(content))+'</div><h3>'+escapeHTML(post.title)+'</h3><p>'+escapeHTML(postExcerpt(post))+'</p><span class="read-link">READ STORY →</span></div></a></article>';
}
function renderHome(){
 const grid=$("#storyGrid"); if(!grid)return;
 const cats=[...new Set(stories.map(s=>s.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 const filter=$("#categoryFilter");
 if(filter){const previous=activeCategory;filter.innerHTML='<option value="all">All categories</option>'+cats.map(c=>'<option value="'+escapeHTML(c)+'">'+escapeHTML(c)+'</option>').join("");filter.value=cats.includes(previous)?previous:"all";activeCategory=filter.value;}
 $("#categoryPills").innerHTML=["all",...cats].map(c=>'<button class="pill '+(activeCategory===c?'active':'')+'" data-cat="'+escapeHTML(c)+'">'+(c==="all"?"All stories":escapeHTML(c))+'</button>').join("");
 const filtered=stories.filter(s=>(activeCategory==="all"||s.category===activeCategory)&&((s.title+" "+postExcerpt(s)+" "+(s.category||"")).toLowerCase().includes(query)));
 const pages=Math.max(1,Math.ceil(filtered.length/perPage));page=Math.min(page,pages);
 const shown=filtered.slice((page-1)*perPage,page*perPage);
 const cards=shown.map(card);grid.innerHTML=cards.join("");
 if(cards.length>=4){const marker=document.createElement("div");marker.className="ad-slot home-inline-slot";marker.dataset.adSlot="home_inline";marker.setAttribute("aria-label","Advertisement");const after=Math.min(5,cards.length-2);grid.children[after]?.insertAdjacentElement("afterend",marker);}
 mountAdSlots(document);
 $("#emptyState").hidden=filtered.length>0;
 $("#pagination").innerHTML=pages>1?Array.from({length:pages},(_,i)=>'<button class="page-btn '+(page===i+1?'active':'')+'" data-page="'+(i+1)+'">'+(i+1)+'</button>').join(""):"";
 $("#categoryPills").querySelectorAll("[data-cat]").forEach(b=>b.addEventListener("click",()=>{activeCategory=b.dataset.cat;page=1;renderHome()}));
 $("#pagination").querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",()=>{page=Number(b.dataset.page);renderHome();$("#latest").scrollIntoView({behavior:"smooth"})}));
}
async function loadHome(){
 if(!client){const status=$("#loadStatus");if(status)status.textContent="The reading service is not configured. Please try again later.";return}
 await loadAdSlots();mountAdSlots(document);
 const loadStatus=$("#loadStatus");if(loadStatus)loadStatus.textContent="Loading published stories…";
 const {data,error}=await client.from("posts").select("id,title,slug,status,category,content,lang,post_type,image_url,seo_title,seo_description,views,published_at,created_at,featured,intro_content,skip_intro,audio_youtube_url").eq("status","published").order("featured",{ascending:false}).order("published_at",{ascending:false,nullsFirst:false}).order("created_at",{ascending:false});
 if(error){console.error("OrangeStories load posts:",error);const status=$("#loadStatus");if(status)status.textContent="Stories could not be loaded right now. Please refresh in a moment.";return}
 stories=data||[];const status=$("#loadStatus");if(status){status.hidden=stories.length>0;if(!stories.length)status.textContent="No published stories yet. New stories will appear here as soon as they are published.";}
 renderHome();
}
function chapterRowsToContent(chapter){return chapter.content||""}
async function renderStory(){
 const host=$("#reader");if(!host)return;
 if(!client){host.innerHTML='<div class="empty-state">The reading service is not configured. Please try again later.</div>';return}
 const params=new URLSearchParams(location.search),slug=params.get("slug");
 if(!slug){host.innerHTML='<div class="empty-state">Story not found. <a href="./">Return to the home page</a>.</div>';return}
 const {data:post,error}=await client.from("posts").select("id,title,slug,category,content,lang,post_type,image_url,seo_title,seo_description,views,published_at,created_at,intro_content,skip_intro,audio_youtube_url").eq("slug",slug).eq("status","published").maybeSingle();
 if(error||!post){console.error("OrangeStories story:",error);host.innerHTML='<div class="empty-state">This story is unavailable or has not been published. <a href="./">Browse published stories</a>.</div>';return}
 let chapters=[];
 const chapterResult=await client.from("post_chapters").select("id,chapter_number,title,slug,content,status,sort_order,published_at,views").eq("post_id",post.id).eq("status","published").order("sort_order",{ascending:true}).order("chapter_number",{ascending:true});
 if(chapterResult.error){console.error("OrangeStories chapters:",chapterResult.error);host.innerHTML='<div class="empty-state">Chapters could not be loaded. Please try again later.</div>';return}
 chapters=chapterResult.data||[];
 // Older single-part stories may store their full text directly on the parent post.
 if(!chapters.length && post.content){
   chapters=[{id:post.id,chapter_number:1,title:"Full story",content:post.content,sort_order:0}];
 }
 await loadAdSlots();
 const requested=Math.max(1,Number(params.get("chapter")||1));
 const activeIndex=Math.min(chapters.length-1,requested-1);
 const current=chapters[activeIndex];
 await recordStoryView(post,current&&current.id!==post.id?current:null);
 document.title=(post.seo_title||post.title)+" — OrangeStories";
 const metaDescription=post.seo_description||postExcerpt(post);
 const meta=$('meta[name="description"]');if(meta)meta.content=metaDescription;
 const saved=JSON.parse(localStorage.getItem("orangestories-saved")||"[]");
 const intro=post.skip_intro?"":(post.intro_content?'<section class="story-intro">'+safeRichText(post.intro_content)+'</section>':"");
 const audio=post.audio_youtube_url?'<p class="audio-note"><a href="'+escapeHTML(post.audio_youtube_url)+'" target="_blank" rel="noopener noreferrer">Listen to the story audio ↗</a></p>':"";
 const rawChapterContent=current?safeRichText(chapterRowsToContent(current)):"<p>Chapters will be available soon. Please check back later.</p>";
 const chapterGateKey=post.id+":"+(current?.id||activeIndex+1);
 const chapterWithInline=insertChapterAdMarker(rawChapterContent,0.25,"story_inline");
 const chapterWithBottom=insertChapterAdMarker(chapterWithInline,0.70,"story_bottom");
 const chapterContent=buildChapterGate(chapterWithBottom,chapterGateKey);
 const chapterTitle=current?current.title:"Coming soon";
 const total=chapters.length;
 const nav=(id,dir,label,disabled)=>'<button class="tool-btn" id="'+id+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
 host.innerHTML='<div class="reading-progress" aria-hidden="true"><span id="readingProgressBar"></span></div><div class="breadcrumbs"><a href="./">Home</a> / '+escapeHTML(post.category||"Stories")+' / '+escapeHTML(post.title)+'</div>'+
 '<header class="reader-head">'+(post.image_url?'<img class="reader-cover" src="'+escapeHTML(post.image_url)+'" alt="'+escapeHTML(post.title)+'">':"")+
 '<div class="meta">'+escapeHTML(post.category||"Story")+' · '+escapeHTML(dateLabel(post.published_at||post.created_at))+' · '+total+' chapter'+(total===1?"":"s")+'</div><h1>'+escapeHTML(post.title)+'</h1><p>'+escapeHTML(metaDescription)+'</p>'+
 '<div class="reader-tools"><button class="tool-btn" id="saveBtn">'+(saved.includes(post.id)?"♥ Saved":"♡ Save story")+'</button><button class="tool-btn" id="shareBtn">↗ Share</button><button class="tool-btn" id="fontDown">A−</button><button class="tool-btn" id="fontUp">A+</button></div></header>'+
 intro+audio+'<div class="reader-layout"><section class="reader-main"><div class="ad-slot" data-ad-slot="story_top" aria-label="Advertisement"></div>'+
 (activeIndex===5?'<div class="ad-slot chapter-six-ad" data-ad-slot="chapter_six" aria-label="Advertisement"></div>':"")+
 (total?'<div class="chapter-nav">'+nav("prevChapter","prev","← Previous",activeIndex===0)+'<span class="meta">CHAPTER '+(activeIndex+1)+' OF '+total+'</span>'+nav("nextChapter","next","Next →",activeIndex===total-1)+'</div>':"")+
 '<article class="chapter-text" id="chapterText">'+(current&&current.image_url?'<img class="chapter-lead-image" src="'+escapeHTML(current.image_url)+'" alt="'+escapeHTML(chapterTitle)+'" loading="eager">':"")+'<h2>'+escapeHTML(chapterTitle)+'</h2>'+chapterContent+'</article>'+
 (total?'<div class="chapter-nav chapter-nav-bottom">'+nav("prevBottom","prev","← Previous chapter",activeIndex===0)+nav("nextBottom","next","Next chapter →",activeIndex===total-1)+'</div>':"")+
 '</section><aside class="reader-sidebar"><div class="reader-sidebar-card"><div class="reader-sidebar-title"><span>▤</span><strong>'+escapeHTML(post.title)+'</strong></div><div class="reader-sidebar-label"><span>TABLE OF CONTENTS</span><span>'+total+'</span></div><div class="ad-slot reader-sidebar-ad" data-ad-slot="story_sidebar_160" aria-label="Advertisement"></div><nav class="reader-chapter-list" aria-label="Table of contents">'+chapters.map((c,i)=>'<a class="'+(i===activeIndex?'active':'')+'" href="story.html?slug='+encodeURIComponent(post.slug)+'&chapter='+(i+1)+'"><span class="chapter-number">'+String(i+1).padStart(2,"0")+'</span><span class="chapter-name">Chapter '+(i+1)+' — '+escapeHTML(c.title)+'</span></a>').join("")+'</nav></div></aside></div><h2 class="more-heading">More stories to explore</h2><div class="story-grid">'+stories.filter(x=>x.id!==post.id).slice(0,3).map(card).join("")+'</div>'+
 (total?'<div class="reader-sticky-nav" role="navigation" aria-label="Chapter navigation"><button class="tool-btn" id="stickyPrev" '+(activeIndex===0?'disabled':'')+'>← Previous</button><span>Chapter '+(activeIndex+1)+' / '+total+'</span><button class="button" id="stickyNext" '+(activeIndex===total-1?'disabled':'')+'>Next chapter →</button></div>':"");
 mountAdSlots(host);
 mountChapterUnlockAd();
 // No Social Bar on story entry or at the 40% reading gate.
 attachChapterGate(host);
 const go=n=>{
  if(n<0||n>=total)return;
  const navigate=()=>location.href="story.html?slug="+encodeURIComponent(post.slug)+"&chapter="+(n+1);
  // Arm Social Bar for the destination page after an intentional Next action.
  if((activeIndex===2||activeIndex===4)&&adSlots.chapter_unlock?.enabled&&adSlots.chapter_unlock.ad_code&&!window.__orangeNextSocialTriggered){try{sessionStorage.setItem("orange-social-next","1")}catch(_){}}
  navigate();
 };
 ["prevChapter","prevBottom"].forEach(id=>$("#"+id)?.addEventListener("click",()=>go(activeIndex-1)));
 ["nextChapter","nextBottom","stickyNext"].forEach(id=>$("#"+id)?.addEventListener("click",()=>go(activeIndex+1)));
 $("#stickyPrev")?.addEventListener("click",()=>go(activeIndex-1));
 const progressBar=$("#readingProgressBar");
 const updateReadingProgress=()=>{if(!progressBar)return;const max=document.documentElement.scrollHeight-window.innerHeight;const value=max>0?Math.min(100,Math.max(0,(window.scrollY/max)*100)):0;progressBar.style.width=value+"%";};
 window.addEventListener("scroll",updateReadingProgress,{passive:true});updateReadingProgress();
 $("#saveBtn")?.addEventListener("click",()=>{let list=JSON.parse(localStorage.getItem("orangestories-saved")||"[]");list=list.includes(post.id)?list.filter(x=>x!==post.id):[...list,post.id];localStorage.setItem("orangestories-saved",JSON.stringify(list));$("#saveBtn").textContent=list.includes(post.id)?"♥ Saved":"♡ Save story"});
 $("#shareBtn")?.addEventListener("click",async()=>{const shareUrl="https://orange030901.github.io/WebOrangeStories/s/"+encodeURIComponent(makeShareSlug(post.slug))+"/"+(activeIndex>0?"?chapter="+(activeIndex+1):"");try{if(navigator.share){await navigator.share({title:post.title,url:shareUrl})}else{await navigator.clipboard.writeText(shareUrl);$("#shareBtn").textContent="Link copied"}}catch(e){if(e?.name!=="AbortError"){try{await navigator.clipboard.writeText(shareUrl);$("#shareBtn").textContent="Link copied"}catch(_){}}}});
 let size=19;$("#fontUp")?.addEventListener("click",()=>{size=Math.min(27,size+1);$("#chapterText").style.fontSize=size+"px"});$("#fontDown")?.addEventListener("click",()=>{size=Math.max(15,size-1);$("#chapterText").style.fontSize=size+"px"});
}
document.addEventListener("DOMContentLoaded",async()=>{
 initCommon();
 $("#searchInput")?.addEventListener("input",e=>{query=e.target.value.toLowerCase();page=1;renderHome()});
 $("#categoryFilter")?.addEventListener("change",e=>{activeCategory=e.target.value;page=1;renderHome()});
 $("#newsletterForm")?.addEventListener("submit",e=>{e.preventDefault();$("#newsletterMessage").textContent="Thanks for your interest! Email subscriptions are not enabled yet."});
 await loadHome();
 await renderStory();
});
})();