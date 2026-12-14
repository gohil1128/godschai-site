/* God's Chai loading screens ("slow pour" design), photo-style art in /assets/sp/img/load/.
   Loaded in <head> by _layouts/default.html, after site.css.
   Three sets, one chosen at random per visit and kept for the visit:
     rangoli = marigold ring rises out of the glass and turns slowly   + page change: terracotta petal flower
     chai    = steaming glass                                         + page change: chai wave
     spice   = spices circle the glass and drop in                     + page change: steaming kulhad
   - Between pages: a link to another page of the site opens it straight away (it's fetched early on hover or touch).
     Only if the next page still hasn't arrived after SLOW ms does the set's page change cover the screen, with one line
     and a drawing, and the next page then lifts it away. Fast loads never see it. Reduced motion: never shown.
   - window.GCVeil.show()/hide(): the same cover, for the cart while Square's payment page is on its way.
   - window.GCPay: the payment wait screen from the design, kept for an on-site card form; nothing uses it today.
   - Lines: original chai facts and light jokes (no real memes or web pictures). Each has a picture (key a). */
(()=>{
const D=document,H=D.documentElement;
const still=matchMedia("(prefers-reduced-motion:reduce)").matches;
const ss={get:k=>{try{return sessionStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{sessionStorage.setItem(k,v)}catch(e){}}};
/* Dec 14 (Harsh): one loading screen for everything: the cream one with the kulhad and the drifting steam ("spice").
   The other two sets (chai wave, rangoli flower) stay in the file but are no longer picked. */
const THEMES=["spice"];
const theme="spice";ss.set("gc-theme",theme);

/* landing after a page change: the cover lifts away on its own (pure CSS), this just tidies up after */
if(ss.get("gc-nav")){const t=ss.get("gc-nav");ss.set("gc-nav","");H.classList.add("gc-arrive","gc-t-"+(THEMES.includes(t)?t:theme));setTimeout(()=>H.classList.remove("gc-arrive"),1000)}

const LINES=[
 {k:"fact",a:"kulhad",t:"Chai means tea in Hindi, so “chai tea” is really “tea tea.”"},
 {k:"fact",a:"spices",t:"Masala chai simply means spiced tea. Every family's masala is a little different."},
 {k:"fact",a:"leaves",t:"Assam grows about half of India's tea. It's where the tea in our pouch comes from."},
 {k:"fact",a:"route",t:"Our spices start in Kerala and our tea in Assam, about 2,400 km apart. They meet in one pouch."},
 {k:"fact",a:"cardamom",t:"Cardamom is one of the world's priciest spices, behind only saffron and vanilla. Most of India's grows in Kerala."},
 {k:"fact",a:"pepper",t:"Black pepper is native to Kerala's Malabar Coast. Traders once sailed across oceans for it."},
 {k:"fact",a:"ginger",t:"Ginger isn't a root. It's a rhizome, a stem that grows underground."},
 {k:"fact",a:"spices",t:"A clove is a dried flower bud, picked just before it opens."},
 {k:"fact",a:"leaves",t:"Black, green and white tea all come from the same plant, Camellia sinensis."},
 {k:"fact",a:"kettle",t:"In India, chai is boiled with the milk and spices, not just steeped. That's where the full body comes from."},
 {k:"fact",a:"pour",t:"Pouring chai from up high, back and forth, cools it a little and builds froth."},
 {k:"fact",a:"kulhad",t:"Street stalls in India often pour chai into kulhads, little unglazed clay cups with an earthy smell."},
 {k:"fact",a:"kettle",t:"The word chai travelled from the Chinese chá, by way of Persian, before it reached Hindi."},
 {k:"fact",a:"kulhad",t:"A cup of black tea usually has about half the caffeine of a cup of coffee."},
 {k:"joke",a:"kulhad",t:"Me: just one cup.\nAlso me at 4 pm: just one more cup."},
 {k:"joke",a:"kettle",t:"Saskatoon in January: −30°C outside, 95°C in the mug. Balance."},
 {k:"joke",a:"kettle",t:"Chai boiling over isn't a mess. It's enthusiasm."},
 {k:"joke",a:"pour",t:"POV: you said “quick chai” three stories and 45 minutes ago."},
 {k:"joke",a:"cardamom",t:"Nobody:\nCardamom: I'll be the main character today."},
 {k:"joke",a:"kettle",t:"Coffee people wake up. Chai people simmer into the day."},
 {k:"joke",a:"spices",t:"Patience is a spice too. Sadly, it's not in the pouch."},
 {k:"joke",a:"pour",t:"Stirring builds character. And froth."},
 {k:"joke",a:"kettle",t:"Somewhere a kettle just whistled at you. Respectfully."},
 {k:"joke",a:"kulhad",t:"Plot twist: the second cup was the plan all along."},
 {k:"joke",a:"ginger",t:"Ginger said it would be gentle this time. Ginger lied."}
];
/* only while a payment is running */
const PAYLINES=[{k:"joke",a:"kettle",t:"Your card is chatting with the bank. Your chai is chatting with the milk."},{k:"joke",a:"kettle",t:"The bank is double-checking. We double-boil. Everyone's being thorough."}];
const TAG={fact:"Chai fact",joke:"While you wait"};
/* one at a time, no repeats until all have been seen this visit; facts and jokes take turns */
const pick=(extra=[])=>{const all=LINES.concat(extra);let seen=[];try{seen=JSON.parse(ss.get("gc-seen")||"[]")}catch(e){}
 const last=ss.get("gc-lastk")||"joke",want=last==="fact"?"joke":"fact";
 let pool=all.filter(l=>!seen.includes(l.t));if(!pool.length){seen=[];pool=all}
 const pref=pool.filter(l=>l.k===want),from=pref.length?pref:pool,l=from[Math.floor(Math.random()*from.length)];
 seen.push(l.t);ss.set("gc-seen",JSON.stringify(seen));ss.set("gc-lastk",l.k);return l};
const esc=t=>String(t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=t=>esc(t).replace(/\n/g,"<br>");
const el=h=>{const t=D.createElement("template");t.innerHTML=h.trim();return t.content.firstElementChild};
const PIC={kettle:"kettle",kulhad:"kulhad",pour:"glass",leaves:"leaf",route:"cardamom",spices:"clove",pepper:"clove",cardamom:"cardamom",ginger:"ginger",glass:"glass"};
const LOAD="/assets/sp/img/load/";
const src=k=>`${LOAD}${PIC[k]||"kulhad"}.webp`;
const img=(k,c="")=>`<img${c?` class="${c}"`:""} src="${src(k)}" alt="" decoding="async">`;
/* warm the images the next screen will need */
const warm=t=>{[t==="rangoli"?"flower":t==="spice"?"kulhad":"kulhad","toran","glass","garland","ring"].forEach(n=>{const i=new Image();i.src=`${LOAD}${n}.webp`})};

/* ---------- 1. between pages ---------- */
let veil=null;
/* the two steam bands wobble like smoke: each one's curve keeps changing shape (SMIL, so it works in every browser; the screen isn't shown at all
   for reduced motion). Different lengths and start times keep the two from moving together. */
const SW=(v,dur,begin)=>`<animate attributeName="d" dur="${dur}s" begin="${begin}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.25;.5;.75;1" keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1;.45 0 .55 1" values="${v.join(";")}"/>`;
const P1=["M30 300C10 240 50 200 30 140S50 60 30 0","M34 300C58 236 8 196 26 140S12 64 38 0","M26 300C22 246 62 190 34 140S58 58 24 0","M32 300C4 238 46 204 22 140S42 70 36 0","M30 300C10 240 50 200 30 140S50 60 30 0"];
const P2=["M70 300C90 250 50 210 70 150S50 70 70 10","M64 300C44 254 90 206 74 150S88 74 62 10","M74 300C98 244 44 214 66 150S42 66 76 10","M68 300C84 258 58 196 78 150S56 76 66 10","M70 300C90 250 50 210 70 150S50 70 70 10"];
const WISP=`<svg class="gc-wisp" viewBox="0 0 100 300" preserveAspectRatio="none" aria-hidden="true"><path d="${P1[0]}">${SW(P1,5.2,0)}</path><path d="${P2[0]}">${SW(P2,6.6,-2.3)}</path></svg>`;
const showVeil=(t=theme)=>{if(veil)veil.remove();const l=pick();
 const pic=t==="chai"?`<div class="gc-med">${img(l.a)}</div>`:t==="spice"?img("kulhad","gc-pic"):"";
 const msg=`<div class="gc-msg">${pic}<p class="gc-tag">${TAG[l.k]}</p><p class="gc-line">${fmt(l.t)}</p></div>`;
 veil=el(`<div class="gc-veil v-${t}" aria-hidden="true">${t==="chai"?`<div class="gc-bg"></div>`:t==="rangoli"?`<div class="gc-bg"></div><div class="gc-fl"><img src="${LOAD}flower.webp" alt=""></div>`:`<div class="gc-bg"></div>${WISP}`}${msg}</div>`);
 D.body.append(veil);void veil.offsetWidth;veil.classList.add("on")};
const hideVeil=()=>{if(veil)veil.classList.remove("on")};
const isPage=a=>{if(!a||!a.href||a.target&&a.target!=="_self"||a.hasAttribute("download")||a.dataset.noveil!==undefined)return false;
 let u;try{u=new URL(a.href,location.href)}catch(e){return false}
 if(u.origin!==location.origin||!/^https?:$/.test(u.protocol))return false;
 if(u.pathname===location.pathname&&u.search===location.search)return false; /* same page, e.g. #shop */
 return /(\.html?|\/)$/.test(u.pathname)};
const fetched=new Set();
const prefetch=a=>{if(!isPage(a)||fetched.has(a.href))return;fetched.add(a.href);const l=D.createElement("link");l.rel="prefetch";l.href=a.href;D.head.append(l)};
let warmed=false;
D.addEventListener("pointerover",e=>{if(!warmed){warmed=true;warm(theme)}prefetch(e.target.closest&&e.target.closest("a"))},{passive:true});
D.addEventListener("touchstart",e=>{if(!warmed){warmed=true;warm(theme)}prefetch(e.target.closest&&e.target.closest("a"))},{passive:true});
D.addEventListener("focusin",e=>prefetch(e.target.closest&&e.target.closest("a")));
/* the page change cover shows only when the next page is slow: the browser navigates as normal, and if this page is
   still here after SLOW ms, the cover goes up (and the next page knows to lift it) */
const SLOW=700;let slowT=0;
D.addEventListener("click",e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||still)return;
 const a=e.target.closest&&e.target.closest("a");if(!isPage(a))return;
 clearTimeout(slowT);slowT=setTimeout(()=>{if(D.visibilityState!=="visible")return;ss.set("gc-nav",theme);showVeil();setTimeout(hideVeil,9000)},SLOW)});
addEventListener("pagehide",()=>clearTimeout(slowT));
/* coming back with the Back button: take the cover down */
addEventListener("pageshow",e=>{clearTimeout(slowT);hideVeil();ss.set("gc-nav","");if(e.persisted)H.classList.remove("gc-arrive")});

/* ---------- 2. payment wait screen ---------- */
let pay=null,timers=[],stirs=0,state="idle",returnFocus=null,pt=theme;
const later=(f,ms)=>timers.push(setTimeout(f,ms));
const STIR=[[1,"Nice stir."],[3,"That's a proper stir."],[6,"Chef-level stirring."],[10,"Okay, that chai is very stirred now."],[16,"You may now call yourself a chaiwala."],[25,"Your arm deserves a samosa."]];
const HINT={chai:"Tap the glass to stir while you wait.",rangoli:"Tap the rangoli to give it a spin.",spice:"Tap the glass to stir in the spices."};
const WISPS=`<svg class="gc-wisps" viewBox="0 0 60 60" aria-hidden="true"><path d="M18 58c-8-10 8-16 0-28s6-18 2-28"/><path d="M32 58c-8-12 8-18 0-30s6-16 2-26"/><path d="M46 58c-8-10 8-14 0-26"/></svg>`;
const GLASS=`<div class="gc-glass">${WISPS}<img src="${LOAD}glass.webp" alt=""></div>`;
/* the ring is cut into 24 slices; each grows out of the centre of the cup, behind the glass, and glides to its place */
const RING=(()=>{const N=24,S=286,c=S/2,R=170,mouth=[c,c+8]; /* the centre of the cup */let h="";
 for(let i=0;i<N;i++){const a0=(i/N)*2*Math.PI-Math.PI/2,a1=((i+1)/N)*2*Math.PI-Math.PI/2,am=(a0+a1)/2;
  const p=(a)=>`${(c+R*Math.cos(a)).toFixed(1)}px ${(c+R*Math.sin(a)).toFixed(1)}px`;
  const cp=`polygon(${c}px ${c}px,${p(a0-.004)},${p(am)},${p(a1+.004)})`;
  const ox=c+120*Math.cos(am),oy=c+120*Math.sin(am);
  h+=`<i style="--cp:${cp};--ox:${ox.toFixed(1)}px;--oy:${oy.toFixed(1)}px;--dx:${(mouth[0]-ox).toFixed(1)}px;--dy:${(mouth[1]-oy).toFixed(1)}px"></i>`}
 return `<div class="gc-ring" aria-hidden="true">${h}</div>`})();
const visual=t=>{
 if(t==="rangoli")return`<div class="gc-glow"></div>${RING}${GLASS}`;
 if(t==="spice")return`<div class="gc-glow"></div>${GLASS}<span class="gc-rip"></span><div class="gc-orb">${["leaf","cardamom","clove","ginger"].map((k,i)=>`<div class="gc-slot" style="--a:${i*90}deg"><img src="${LOAD}${k}.webp" alt=""></div>`).join("")}</div>`;
 return`<div class="gc-glow"></div>${GLASS}`};
/* let the ring slices out one after another around the circle, in one smooth sweep */
const ringGrow=()=>{const r=pay&&pay.querySelector(".gc-ring");if(!r)return;[...r.children].forEach((x,j)=>{x.style.setProperty("--d",(.25+j*.1).toFixed(2)+"s");x.classList.add("out")})};
const build=()=>{pay=el(`<div class="gc-pay" role="dialog" aria-modal="true" aria-labelledby="gcT">
 <span class="gc-toran" aria-hidden="true"></span>
 <div class="gc-card" data-step="0">
  <p class="gc-k"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><span class="gc-kt">Secure checkout</span></p>
  <h2 id="gcT" tabindex="-1">Brewing your <em>order</em>…</h2>
  <button class="gc-vis" type="button" aria-label="Play with the chai while you wait"></button>
  <p class="gc-hint" aria-live="polite"></p>
  <ol class="gc-steps"><li>Sending your order</li><li>Talking to your bank</li><li>Confirming payment</li></ol>
  <p class="gc-status" role="status" aria-live="polite"></p>
  <div class="gc-note"><div class="gc-art" aria-hidden="true"></div><p class="gc-tag"></p><p class="gc-line"></p><button class="gc-more" type="button">Another one</button></div>
  <p class="gc-keep">Please keep this page open. It usually takes a few seconds.</p>
  <div class="gc-end" hidden></div>
 </div></div>`);D.body.append(pay);
 pay.querySelector(".gc-vis").addEventListener("click",play);
 pay.querySelector(".gc-more").addEventListener("click",()=>note(true));
 /* keep keyboard focus inside the screen */
 pay.addEventListener("keydown",e=>{if(e.key!=="Tab")return;const f=[...pay.querySelectorAll("button,a[href]")].filter(x=>x.offsetParent);if(!f.length)return;
  const a=f[0],z=f[f.length-1];if(e.shiftKey&&D.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&D.activeElement===z){e.preventDefault();a.focus()}});
};
const note=(user)=>{const l=pick(state==="wait"?PAYLINES:[]),n=pay.querySelector(".gc-note");
 const put=()=>{n.querySelector(".gc-art").innerHTML=img(l.a);n.querySelector(".gc-tag").textContent=TAG[l.k];n.querySelector(".gc-line").innerHTML=fmt(l.t);n.classList.remove("out")};
 if(user&&!still){n.classList.add("out");setTimeout(put,240)}else put()};
/* a tap on the drawing: stir the glass, or spin the rangoli */
const play=()=>{const v=pay.querySelector(".gc-vis");stirs++;
 if(navigator.vibrate)try{navigator.vibrate(8)}catch(e){}
 const hit=[...STIR].reverse().find(s=>stirs>=s[0]),h=pay.querySelector(".gc-hint");
 if(state==="wait"&&hit)h.textContent=`${hit[1]} (${stirs} ${pt==="rangoli"?"spin":"stir"}${stirs>1?"s":""})`;
 if(still)return;
 if(pt==="rangoli"){const r=v.querySelector(".gc-ring");if(r){r.classList.add("fast");clearTimeout(r._t);r._t=setTimeout(()=>r.classList.remove("fast"),900)}}
 else{const c=v.querySelector(".gc-glass");if(c){c.classList.remove("gc-wob");void c.offsetWidth;c.classList.add("gc-wob")}pay.classList.add("stir");clearTimeout(pay._t);pay._t=setTimeout(()=>pay.classList.remove("stir"),700)}
 const kinds=pt==="rangoli"?["petal","petal","","petal"]:["","pod","",""],cols=pt==="rangoli"?["#F0A21E","#E8731C","#6b3a22","#F5C33B"]:["#7a4a2a","#c2884f","#5b2e1a","#a0642f"];
 for(let i=0;i<7;i++){const b=D.createElement("span");b.className="gc-bit "+kinds[i%4];
  b.style.cssText=`--x:${Math.round((Math.random()-.5)*170)}px;--y:${-50-Math.round(Math.random()*80)}px;--r:${Math.round((Math.random()-.5)*540)}deg;--c:${cols[i%4]}`;
  v.append(b);setTimeout(()=>b.remove(),950)}};
const setFill=f=>{};
const step=i=>{const card=pay.querySelector(".gc-card"),li=[...pay.querySelectorAll(".gc-steps li")];card.dataset.step=i;
 li.forEach((x,j)=>{x.className=j<i?"done":j===i?"now":""});pay.querySelector(".gc-status").textContent=i>=0&&i<li.length?li[i].textContent+"…":"";
 const s=[...pay.querySelectorAll(".gc-slot")];s.forEach((x,j)=>x.classList.toggle("in",i>=0&&j<i+(i>=3?1:0)));
 const r=pay.querySelector(".gc-rip");if(r&&i>0){r.classList.remove("go");void r.offsetWidth;r.classList.add("go")}};

const open=(opt={})=>{if(!pay)build();if(state==="wait")return;
 const outcome=opt.outcome||"ok";pt=THEMES.includes(opt.theme)?opt.theme:theme;state="wait";stirs=0;timers.forEach(clearTimeout);timers=[];returnFocus=D.activeElement;
 const card=pay.querySelector(".gc-card");card.className="gc-card";
 pay.querySelector(".gc-vis").innerHTML=visual(pt);pay.querySelector(".gc-hint").textContent=HINT[pt];
 pay.querySelector(".gc-end").hidden=true;pay.querySelector(".gc-note").hidden=false;pay.querySelector(".gc-kt").textContent=opt.demo===false?"Secure checkout":"Secure checkout · preview";
 pay.querySelector("h2").innerHTML="Brewing your <em>order</em>…";
 setFill(.12);step(0);note(false);H.style.overflow="hidden";
 requestAnimationFrame(()=>{pay.classList.add("on");pay.querySelector("h2").focus({preventScroll:true})});
 if(still)pay.querySelectorAll(".gc-ring i").forEach(x=>x.classList.add("out"));else ringGrow();
 if(opt.demo===false)return;
 /* demo timeline: each step fills the glass, opens a rangoli ring or drops a spice */
 later(()=>setFill(.28),300);
 later(()=>{step(1);setFill(.5)},1600);
 if(outcome==="no"){later(()=>finish("no"),4200);return}
 if(outcome==="slow"){later(()=>setFill(.6),4000);later(()=>{pay.querySelector(".gc-status").textContent="Your bank is taking a little longer than usual. We're still waiting with you.";note(false)},7000);later(()=>{step(2);setFill(.8)},10500);later(()=>finish("ok"),12500);return}
 later(()=>{step(2);setFill(.78)},3200);
 later(()=>finish("ok"),4900)};

const finish=(res,opt)=>{if(!pay||state!=="wait")return;state=res;timers.forEach(clearTimeout);timers=[];
 const card=pay.querySelector(".gc-card"),end=pay.querySelector(".gc-end"),h2=pay.querySelector("h2");
 pay.querySelector(".gc-note").hidden=true;
 if(res==="ok"){step(3);setFill(1);card.classList.add("ok");
  h2.innerHTML="Paid. Your chai is <em>on its way.</em>";pay.querySelector(".gc-status").textContent="Payment confirmed.";
  const no=opt&&opt.order?`Order ${esc(opt.order)} · `:"";
  end.innerHTML=`<p>${no}A receipt is on its way to your email.${pay.querySelector(".gc-kt").textContent.includes("preview")?" (Preview only: nothing was charged or sent.)":""}</p>`+(opt&&opt.going?`<p>${esc(opt.going)}</p>`:`<button class="gc-btn" type="button" data-close>Back to the shop</button>`)}
 else{step(-1);setFill(.05);card.classList.add("no");h2.innerHTML="Your bank said <em>not this time.</em>";pay.querySelector(".gc-status").textContent="Payment didn't go through.";
  end.innerHTML=`<p>${opt&&opt.why?esc(opt.why):"Nothing was charged. You can try again or use another card."}</p>`+(opt&&opt.live?`<button class="gc-btn" type="button" data-close>Back to your order</button>`:`<button class="gc-btn" type="button" data-retry>Try again</button><button class="gc-btn ghost" type="button" data-close>Back to the shop</button>`)}
 end.hidden=false;
 {const c=end.querySelector("[data-close]");if(c)c.onclick=close}const r=end.querySelector("[data-retry]");if(r)r.onclick=()=>{state="idle";open({outcome:"ok",theme:pt})};
 setTimeout(()=>h2.focus({preventScroll:true}),50)};

const close=()=>{if(!pay)return;timers.forEach(clearTimeout);timers=[];state="idle";pay.classList.remove("on");H.style.overflow="";if(returnFocus&&returnFocus.focus)returnFocus.focus({preventScroll:true})};

window.GCPay={open,finish,close,step:i=>{if(pay&&state==="wait")step(i)}};
window.GCVeil={show:showVeil,hide:hideVeil};
window.GCLines={all:LINES.concat(PAYLINES),pick};
window.GCTheme={get:()=>theme,set:t=>{if(THEMES.includes(t)){}},all:THEMES};

})();
