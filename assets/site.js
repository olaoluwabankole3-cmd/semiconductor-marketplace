'use strict';
const $ = id => document.getElementById(id);
const clamp = (n,a=0,b=1) => Math.max(a,Math.min(b,n));
const smooth = (x) => {x=clamp(x);return x*x*(3-2*x);};
const segment = (p,a,b) => smooth((p-a)/(b-a));
const media=matchMedia('(prefers-reduced-motion: reduce)');
document.documentElement.classList.replace('no-js','js');
const film=$('film'),screen=$('screen'),opening=$('opening'),cut=$('cutLine'),caption=$('filmCaption'),hud=$('filmHud');
const menu=$('menu'),nav=$('navlinks');
menu.addEventListener('click',()=>{const expanded=menu.getAttribute('aria-expanded')==='true';menu.setAttribute('aria-expanded',String(!expanded));nav.classList.toggle('open',!expanded);});
nav.addEventListener('click',e=>{if(e.target.closest('a')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}});
let current=0,paused=media.matches,progress=0,timer=0,frame=0,chapter=-1;
let travel=1,filmTop=0,screenHeight=0,lastPaint=-1,lastPercent=-1,openingHidden=false,openingOff=false;
const percentEl=$('percent'),progressEl=$('progress');
function measureFilm(){const r=film.getBoundingClientRect();filmTop=r.top+window.scrollY;screenHeight=screen.offsetHeight;travel=Math.max(1,film.offsetHeight-screenHeight);lastPaint=-1;}
let liveScene=null,attempted=false;function getScene(){if(!attempted&&window.FuseScene){attempted=true;try{liveScene=window.FuseScene.start();}catch(e){$('sceneNotice').hidden=false;}}return liveScene;}
const labels=['THE ART OF FABRICATION','THE MINDS BEHIND SILICON','PRECISION AT EVERY SCALE'];
const slides=[...document.querySelectorAll('.slide')],slideButtons=[...document.querySelectorAll('[data-index]')];
function selectSlide(i){current=(i+slides.length)%slides.length;slides.forEach((el,j)=>el.classList.toggle('active',j===current));slideButtons.forEach((el,j)=>el.setAttribute('aria-pressed',String(j===current)));$('slideNo').textContent=String(current+1).padStart(2,'0');$('slideLabel').textContent=labels[current];}
function stopTimer(){clearInterval(timer);timer=0;}
function updateTimer(){stopTimer();if(!paused&&!media.matches&&!document.hidden&&progress<.08)timer=setInterval(()=>selectSlide(current+1),6200);}
function setPause(v){paused=v;opening.classList.toggle('motion-paused',v);$('pause').textContent=v?'Play':'Pause';$('pause').setAttribute('aria-label',v?'Play slideshow':'Pause slideshow');updateTimer();}
slideButtons.forEach(b=>b.addEventListener('click',()=>{selectSlide(Number(b.dataset.index));updateTimer();}));
$('pause').addEventListener('click',()=>setPause(!paused));
document.addEventListener('visibilitychange',updateTimer);
const chapters=[['02 / THE SILICON CORE','Everything starts with a chip.','The package opens to reveal the silicon beneath.'],['03 / INTO THE SILICON','Connections become possibilities.','Follow the pathways as the city begins to take shape.'],['04 / THE FUSEIN CITY','Welcome to FuseIn.','One connected home for the people building the future of silicon.']];
function setChapter(i){if(i===chapter)return;chapter=i;const [k,t,p]=chapters[i];$('chapter').textContent=k;$('chapterTitle').textContent=t;$('chapterText').textContent=p;$('hudText').textContent=k;}
function paint(){
 frame=0;
 if(media.matches){opening.style.transform='';opening.inert=false;opening.removeAttribute('aria-hidden');opening.classList.remove('offscreen');openingHidden=false;openingOff=false;progress=0;getScene()?.render(1,false);return;}
 const y=window.scrollY,p=clamp((y-filmTop)/travel),visible=y>=filmTop-1&&y<filmTop+travel+screenHeight&&p>.005,prev=progress;progress=p;
 if(p!==lastPaint){
  lastPaint=p;const lift=segment(p,.015,.23),hide=p>.19,off=lift>=.999;
  opening.style.transform='translate3d(0,'+(-lift*101.5)+'%,0)';
  if(hide!==openingHidden){openingHidden=hide;opening.inert=hide;opening.setAttribute('aria-hidden',String(hide));}
  if(off!==openingOff){openingOff=off;opening.classList.toggle('offscreen',off);}
  cut.style.transform='translate3d(0,'+(-lift*screenHeight)+'px,0)';cut.style.opacity=String(Math.sin(lift*Math.PI)*.95);
  const i=p<.47?0:p<.79?1:2;setChapter(i);
  const fade=i===0?segment(p,.17,.27)*(1-segment(p,.39,.47)):i===1?segment(p,.47,.55)*(1-segment(p,.73,.79)):segment(p,.79,.91);
  caption.style.opacity=String(fade);caption.style.transform='translate3d(0,'+((1-fade)*18)+'px,0)';
  hud.style.opacity=String(segment(p,.17,.26));const percent=Math.round(p*100);
  if(percent!==lastPercent){lastPercent=percent;progressEl.style.transform='scaleX('+percent/100+')';percentEl.textContent=String(percent).padStart(2,'0')+'%';}
  if((prev<.08)!==(p<.08))updateTimer();
 }
 if(p>.005||liveScene)getScene()?.render(p,visible);
}
function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',()=>{measureFilm();schedule();},{passive:true});
media.addEventListener('change',()=>{setPause(media.matches);measureFilm();schedule();});
measureFilm();setPause(paused);paint();
const warm=()=>{if(!document.hidden){getScene();schedule();}};
if('requestIdleCallback' in window)window.requestIdleCallback(warm,{timeout:1200});else setTimeout(warm,350);
const districts=[
 ['01 / PROFESSIONAL IDENTITY','Connect.','Find the people behind the technology. Build a semiconductor-specific identity, showcase your work and form meaningful industry relationships.',['Technical profiles & portfolios','Professional discovery','Specialist communities']],
 ['02 / KNOWLEDGE & TALENT','Learn.','Enter the industry with a clearer path. Discover learning, mentors, institutions and practical engineering opportunities that turn curiosity into capability.',['Learning pathways','Courses & institutions','Skills & project evidence']],
 ['03 / ENGINEERING COMMERCE','Create.','Find specialist design expertise and authorized semiconductor IP. Post a nonconfidential requirement, compare proposals and discover potential collaborators.',['IP & engineering services','Buyer requirements','Proposals & introductions']],
 ['04 / PROFESSIONAL OPPORTUNITY','Grow.','Turn demonstrated skills into opportunities. Discover roles, internships, research and projects built around semiconductor disciplines.',['Jobs & internships','Talent discovery','Evidence-based portfolios']],
 ['05 / FROM DESIGN TO SILICON','Build.','Connect engineering teams with manufacturing, packaging, testing and specialist providers. Take the next step from design to physical production.',['Manufacturing providers','Packaging & testing','Commercial inquiries']]
];
const districtButtons=[...document.querySelectorAll('[data-district]')];
function selectDistrict(i){const d=districts[i];if(!d)return;districtButtons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.district)===i)));$('districtTag').textContent=d[0];$('districtTitle').textContent=d[1];$('districtText').textContent=d[2];$('districtFeatures').replaceChildren(...d[3].map(t=>{const el=document.createElement('span');el.textContent=t;return el;}));}
districtButtons.forEach(b=>b.addEventListener('click',()=>selectDistrict(Number(b.dataset.district))));
$('districtPanel').setAttribute('aria-live','polite');
const journeys=[['Make your expertise visible.','Build a technical portfolio, discover requirements, meet collaborators and grow into new commercial opportunities.',['Showcase your skills','Find a buyer requirement','Submit a proposal','Start an introduction']],['Find the expertise to build.','Find relevant engineering talent, explore IP and service offerings, and establish a relationship with a provider.',['Describe your requirement','Discover specialists','Compare proposals','Connect with the designer']],['Find your way into silicon.','Discover education, demonstrate your skills with projects and connect achievements to career opportunities.',['Explore learning','Develop a specialization','Publish your projects','Discover opportunities']],['Connect capabilities to demand.','Bring your team, technical services or learning opportunities to a shared ecosystem and connect with relevant participants.',['Showcase capabilities','Discover talent','Receive inquiries','Build relationships']]];
const journeyButtons=[...document.querySelectorAll('[data-journey]')];journeyButtons.forEach(b=>b.addEventListener('click',()=>{const i=Number(b.dataset.journey),j=journeys[i];journeyButtons.forEach(el=>el.setAttribute('aria-pressed',String(el===b)));$('journeyTitle').textContent=j[0];$('journeyText').textContent=j[1];$('journeySteps').replaceChildren(...j[2].map(t=>{const el=document.createElement('li');el.textContent=t;return el;}));}));
