/* Join the Chai Club "Bounce" key on the home 10% card ("slow pour" design, Dec 20; Harsh picked Bounce and the D · Clay letters code).
   Markup (index.html): .jb > .jsurf > form.jfm (the live Chai Club sign-up: data-gc-signup data-gc-club), button.jkey (.l1 .l2 .l3), button.jcopy; .jsr status.
   One key shrinks to the right with a soft spring and uncovers the email box; the sign-up itself is assets/js/site.js. Once it says the email
   is in, the key springs back across as the code ticket, each letter a little Clay key, with Copy. If the sign-up fails, the box stays open with a note. */
(()=>{const D=document,still=matchMedia("(prefers-reduced-motion:reduce)").matches,T=still?0:720;
D.querySelectorAll(".jb").forEach(jb=>{const k=jb.querySelector(".jkey"),f=jb.querySelector(".jfm"),i=f.querySelector("input[type=email]"),c=jb.querySelector(".jcopy"),sr=jb.querySelector(".jsr"),
 er=jb.parentElement&&jb.parentElement.querySelector(".oerr"),code=(f.getAttribute("data-gc-code")||"CHAI10").toUpperCase(),pct=jb.getAttribute("data-pct")||"10";
 const h=jb.parentElement&&jb.parentElement.querySelector(":scope>b"),h0=h?h.textContent:"",HJ="You're in. Here's your "+pct+"% off.";let dt=0,busy=false;
 const head=t=>{if(!h||h.textContent===t)return;if(still){h.textContent=t;return}h.style.transition="opacity .22s ease,transform .22s ease";h.style.opacity="0";h.style.transform="translateY(4px)";setTimeout(()=>{h.textContent=t;h.style.opacity="1";h.style.transform="none"},230)};
 const oops=t=>{if(!er)return;er.textContent=t||"";er.hidden=!t};
 const set=s=>{clearTimeout(dt);jb.classList.toggle("open",s!=="closed");jb.classList.toggle("joined",s==="joined");if(s!=="joined")jb.classList.remove("done");else dt=setTimeout(()=>jb.classList.add("done"),T*.92);head(s==="joined"?HJ:h0);k.setAttribute("aria-expanded",String(s!=="closed"));
  i.tabIndex=s==="open"?0:-1;c.tabIndex=s==="joined"?0:-1;k.setAttribute("aria-label",s==="open"?"Get "+pct+"% off":s==="joined"?"Your code is "+code+", "+pct+"% off your first order":"Join the Chai Club");if(sr)sr.textContent=s==="joined"?"You're in. Your code is "+code+", for "+pct+"% off your first order.":""};
 let openedAt=0;
 k.addEventListener("click",()=>{if(jb.classList.contains("joined")||busy)return;if(!jb.classList.contains("open")){openedAt=Date.now();set("open");setTimeout(()=>i.focus({preventScroll:true}),T*.45);return}if(Date.now()-openedAt<700&&!i.value.trim())return;f.requestSubmit?f.requestSubmit():f.dispatchEvent(new Event("submit",{cancelable:true,bubbles:true}))});
 // a bad or empty email stops here; a good one goes on to the live sign-up (assets/js/site.js)
 f.addEventListener("submit",e=>{oops("");if(busy){e.preventDefault();e.stopPropagation();return}if(!i.value.trim()||!i.checkValidity()){e.preventDefault();e.stopPropagation();i.setCustomValidity(i.value.trim()?"":"Add your email to join.");i.reportValidity();i.setCustomValidity("");i.focus()}});
 f.addEventListener("gc:signup",e=>{
  if(e.detail==="sending"){busy=true;k.setAttribute("aria-busy","true");return}
  busy=false;k.removeAttribute("aria-busy");
  if(e.detail==="done"){set("joined");i.blur();setTimeout(()=>{f.reset();c.focus({preventScroll:true})},T)}
  else if(e.detail==="error"){oops("That didn't go through. Check your email and try again.");i.focus()}});
 f.addEventListener("keydown",e=>{if(e.key==="Escape"&&jb.classList.contains("open")&&!jb.classList.contains("joined")&&!busy){e.stopPropagation();set("closed");oops("");k.focus()}});
 const TK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9"/></svg>';
 c.addEventListener("click",()=>{const ok=()=>{c.innerHTML=TK+"Copied";if(sr)sr.textContent="Copied "+code+".";setTimeout(()=>c.textContent="Copy",1600)};try{navigator.clipboard.writeText(code).then(ok,()=>{c.textContent=code})}catch(x){c.textContent=code}});
 set("closed")})})();
