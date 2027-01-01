/* Chai Club pop-up ("slow pour" design, Dec 21). 15 s after the page opens, once nothing else is going on (cart, payment screen,
   a field being typed in), a small espresso card offers the Chai Club. Closing it shrinks it to a 10% dot at the bottom right
   that opens it again. The key is the Bounce one with the Clay letters code (join-bounce.js, which runs after this file); the
   sign-up is the live Chai Club one (assets/js/site.js: data-gc-signup data-gc-club). Settings: _includes/club-pop.html. */
(()=>{const D=document,ss={get:k=>{try{return sessionStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{sessionStorage.setItem(k,v)}catch(e){}}};
 let cfg={};try{cfg=JSON.parse(D.getElementById("gcClubPop").textContent)}catch(e){}
 let member=false;try{member=localStorage.getItem("gc_subscribed")==="1"}catch(e){}
 if(member||ss.get("gc-club")==="1"||ss.get("gc-pop")==="done"||!D.body||!cfg.code)return;
 const esc=t=>String(t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),PCT=esc(cfg.pct||10);
 const still=!!(window.matchMedia&&matchMedia("(prefers-reduced-motion:reduce)").matches),WAIT=15000;
 const X='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
 const tiles=[...String(cfg.code)].map(c=>`<i>${esc(c)}</i>`).join("");
 const w=D.createElement("div");w.className="cp";
 w.innerHTML=`<section class="cp-card" role="dialog" aria-modal="false" aria-labelledby="cpH" hidden><button class="cp-x" type="button" aria-label="Maybe later">${X}</button>`
 +`<b class="cp-h" id="cpH">Pull up a chair. ${PCT}% off your first order.</b><p class="cp-sub">Join the Chai Club for new blends and pop-up dates too. One email when it matters.</p>`
 +`<div class="jb v-d" data-pct="${PCT}"><div class="jsurf"><form class="jfm" id="cpForm" novalidate data-gc-code="${esc(cfg.code)}" data-gc-signup data-gc-club${cfg.api?` data-gc-club-api="${esc(cfg.api)}"`:""} action="${esc(cfg.action||"")}" method="post" target="_blank"><input type="hidden" name="SOURCE" value="${esc(cfg.source||"")}"><input type="email" name="EMAIL" required placeholder="you@email.com" aria-label="Email address for the Chai Club" autocomplete="email" tabindex="-1"><p class="vh" data-gc-signup-msg aria-hidden="true" style="display:none"></p></form>`
 +`<button class="jkey" type="button" aria-expanded="false" aria-controls="cpForm"><span class="l1">Join the Chai Club →</span><span class="l2">Get ${PCT}% off</span><span class="l3"><i class="jperf" aria-hidden="true"></i><i class="jtick" aria-hidden="true"></i><i class="jcol"><em>Your ${PCT}% code</em><b class="tiles">${tiles}</b></i></span></button>`
 +`<button class="jcopy" type="button" tabindex="-1">Copy</button></div><p class="jsr" role="status" aria-live="polite"></p></div><p class="oerr" role="alert" hidden></p></section>`
 +`<button class="cp-dot" type="button" aria-label="Get ${PCT}% off: join the Chai Club" hidden><span aria-hidden="true">${PCT}%</span></button>`;
 D.body.appendChild(w);
 const card=w.querySelector(".cp-card"),dot=w.querySelector(".cp-dot"),jb=w.querySelector(".jb"),fm=w.querySelector("#cpForm");let busy=false;
 const joined=()=>jb.classList.contains("joined")||ss.get("gc-club")==="1";
 const dotRect=()=>{const h=dot.hidden;dot.style.visibility="hidden";dot.hidden=false;const r=dot.getBoundingClientRect();dot.hidden=h;dot.style.visibility="";return r};
 const toDot=(c,d)=>`translate(${(d.left+d.width/2)-(c.left+c.width/2)}px,${(d.top+d.height/2)-(c.top+c.height/2)}px) scale(${d.width/c.width},${d.height/c.height})`;
 const SPR="linear(0,0.0204,0.0737,0.1493,0.2386,0.3345,0.4316,0.5259,0.6143,0.695,0.7668,0.8292,0.8822,0.9261,0.9616,0.9895,1.0106,1.0259,1.0362,1.0424,1.0454,1.0459,1.0445,1.0416,1.0379,1.0337,1.0293,1.0248,1.0206,1.0166,1.013,1.0098,1)";
 const ease=(window.CSS&&CSS.supports&&CSS.supports("transition-timing-function",SPR))?SPR:"cubic-bezier(.3,1.25,.5,1)";
 const showDot=pop=>{dot.hidden=false;dot.classList.remove("pop");if(pop&&!still){void dot.offsetWidth;dot.classList.add("pop")}};
 const open=fromDot=>{if(busy||joined()&&!fromDot)return;card.hidden=false;
  if(!fromDot||still||!card.animate){dot.hidden=true;card.classList.remove("shrink");if(!still){card.classList.remove("in");void card.offsetWidth;card.classList.add("in")}if(fromDot)setTimeout(()=>w.querySelector(".jkey").focus({preventScroll:true}),60);return}
  busy=true;const d=dot.getBoundingClientRect();dot.hidden=true;card.classList.remove("in");card.classList.add("shrink");const c=card.getBoundingClientRect();
  const a=card.animate([{transform:toDot(c,d),borderRadius:"50%"},{transform:"none",borderRadius:"24px"}],{duration:460,easing:ease,fill:"forwards"});
  setTimeout(()=>card.classList.remove("shrink"),190);
  a.onfinish=()=>{a.cancel();busy=false;w.querySelector(".jkey").focus({preventScroll:true})}};
 const close=()=>{if(busy||card.hidden)return;
  if(joined()){ss.set("gc-pop","done");if(still||!card.animate){card.hidden=true;return}busy=true;const a=card.animate([{opacity:1,transform:"none"},{opacity:0,transform:"translateY(10px)"}],{duration:200,easing:"ease",fill:"forwards"});a.onfinish=()=>{card.hidden=true;a.cancel();busy=false};return}
  ss.set("gc-pop","dot");
  if(still||!card.animate){card.hidden=true;showDot(false);dot.focus({preventScroll:true});return}
  busy=true;card.classList.remove("in");card.classList.add("shrink");
  setTimeout(()=>{const c=card.getBoundingClientRect(),d=dotRect();
   const a=card.animate([{transform:"none",borderRadius:"24px"},{transform:toDot(c,d),borderRadius:"50%"}],{duration:380,easing:"cubic-bezier(.55,0,.25,1)",fill:"forwards"});
   a.onfinish=()=>{card.hidden=true;a.cancel();card.classList.remove("shrink");busy=false;showDot(true);if(card.contains(D.activeElement)||D.activeElement===D.body)dot.focus({preventScroll:true})}},100)};
 fm.addEventListener("gc:signup",e=>{if(e.detail==="done")ss.set("gc-club","1")});
 w.querySelector(".cp-x").addEventListener("click",()=>{hold(500);close()});
 dot.addEventListener("click",()=>{hold(560);open(true)});
 card.addEventListener("keydown",e=>{if(e.key==="Escape"&&!jb.classList.contains("open"))close()});
 /* a sign-up anywhere else on the page (the Chai Club band) means no dot */
 D.addEventListener("submit",e=>{const f=e.target;if(f===fm||!f.matches||!f.matches("#club,[data-club]"))return;const i=f.querySelector("input");if(i&&i.value.trim()&&i.checkValidity()){ss.set("gc-pop","done");setTimeout(()=>{if(card.hidden)dot.hidden=true},0)}},true);
 /* wait for a quiet moment: not while the cart, payment screen or a loading screen is up */
 let lastTouch=0;["pointerdown","keydown","wheel","touchmove"].forEach(t=>D.addEventListener(t,()=>{lastTouch=Date.now()},{capture:true,passive:true}));
 const quiet=()=>Date.now()-lastTouch>4000&&!D.documentElement.hasAttribute("data-gc-timer")&&!D.querySelector(".gk-dw.on,.gc-pay.on,.gc-veil.on,.gk-toast.on,#hd.open,.nav.open")&&!(D.activeElement&&/INPUT|TEXTAREA|SELECT/.test(D.activeElement.tagName));
 const tryOpen=()=>{if(joined())return;if(quiet())open(false);else setTimeout(tryOpen,2000)};
 /* a second tap on the dot or the X lands on what just appeared or went away under it: hold it */
 const hold=ms=>{if(window.GCTap)window.GCTap.hold(null,ms)};
 if(ss.get("gc-pop")==="dot")setTimeout(()=>{if(!joined())showDot(true)},900);
 else setTimeout(tryOpen,WAIT);
 w.gcShow=()=>open(false)})();
