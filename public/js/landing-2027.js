
// Magnetic, cursor-aware buttons.
document.querySelectorAll('.btn').forEach(function(b){
  b.addEventListener('pointermove',function(e){
    var r=b.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
    b.style.setProperty('--mx',x+'px');b.style.setProperty('--my',y+'px');
    if(matchMedia('(pointer:fine)').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
      b.style.transform='translate('+((x-r.width/2)*.14)+'px,'+((y-r.height/2)*.22)+'px)';
  });
  b.addEventListener('pointerleave',function(){b.style.transform='';});
});
// Reveal on scroll.
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.12});
document.querySelectorAll('.reveal').forEach(function(el){io.observe(el);});
// Demo: shake on a bad code, add button becomes a counter, card flies to target.
var code=document.getElementById('invite-code'),msg=document.getElementById('try-msg');
document.getElementById('check-code').addEventListener('click',function(){
  if(/^[A-Za-z0-9]{6,}$/.test(code.value.trim())){msg.textContent='That format works. Your administrator gives you the real code.';msg.className='try-msg';}
  else{msg.textContent='Codes are at least 6 letters or numbers. Check it and try again.';msg.className='try-msg err';
    code.classList.remove('shake');void code.offsetWidth;code.classList.add('shake');code.focus();}
});
var add=document.getElementById('add-task'),counter=document.getElementById('counter'),
    out=document.getElementById('count'),card=document.getElementById('fly-card'),
    target=document.getElementById('workspace-target'),n=0;
function render(){out.textContent=n;add.style.display=n?'none':'inline-flex';counter.classList.toggle('on',n>0);}
add.addEventListener('click',function(){n=1;render();
  var a=card.getBoundingClientRect(),t=target.getBoundingClientRect(),clone=card.cloneNode(true);
  clone.style.cssText='position:fixed;left:'+a.left+'px;top:'+a.top+'px;width:'+a.width+'px;margin:0;z-index:80;pointer-events:none';
  document.body.appendChild(clone);
  clone.animate([{transform:'translate(0,0) scale(1)',opacity:1},
    {transform:'translate('+(t.left-a.left+t.width/2-a.width/2)+'px,'+(t.top-a.top)+'px) scale(.12)',opacity:.35}],
    {duration:650,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=function(){clone.remove();target.classList.add('hit');target.textContent='Task in your workspace. One owner. Evidence required.';};
});
document.getElementById('plus').addEventListener('click',function(){n++;render();});
document.getElementById('minus').addEventListener('click',function(){n=Math.max(0,n-1);render();});
// Manager / Employee view tabs swap the same task's perspective.
var views={
  manager:{meta:'Owner: Operations lead · Due 14 Dec · Task #1042',status:'In review',
    label:'Employee note',row2:'All three suppliers signed. Two renew in June, flagged in the summary.',
    decide:true,note:'Your decision stays on the task. No chasing, no thread archaeology.'},
  employee:{meta:'Assigned to you · Due 14 Dec · Task #1042',status:'Submitted',
    label:'Your note',row2:'All three suppliers signed. Two renew in June, flagged in the summary.',
    decide:false,note:'Waiting on your manager. Your evidence and note are already on record.'}
};
function setView(name){
  var v=views[name];if(!v)return;
  document.querySelector('[data-sheet-meta]').textContent=v.meta;
  document.querySelector('[data-sheet-status]').textContent=v.status;
  document.querySelector('[data-row2-label]').textContent=v.label;
  document.querySelector('[data-row2]').textContent=v.row2;
  document.querySelector('[data-decide]').style.display=v.decide?'flex':'none';
  document.querySelector('[data-decide-note]').textContent=v.note;
  document.getElementById('tab-manager').setAttribute('aria-selected',String(name==='manager'));
  document.getElementById('tab-employee').setAttribute('aria-selected',String(name==='employee'));
}
document.getElementById('tab-manager').addEventListener('click',function(){setView('manager');});
document.getElementById('tab-employee').addEventListener('click',function(){setView('employee');});
document.querySelectorAll('[data-decision]').forEach(function(b){
  b.addEventListener('click',function(){
    document.querySelector('[data-decide-note]').textContent=b.getAttribute('data-decision');
    document.querySelector('[data-sheet-status]').textContent=b.textContent==='Approve'?'Approved':'Changes requested';
  });
});
// Theme toggle: shares the app preference (e2m-theme). Cream is light-mode only.
(function(){
  var b=document.querySelector('[data-theme-toggle]');if(!b)return;
  function label(){b.textContent=document.documentElement.getAttribute('data-theme')==='dark'?'Light':'Dark';}
  label();
  b.addEventListener('click',function(){
    var next=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
    document.documentElement.setAttribute('data-theme',next);
    try{localStorage.setItem('e2m-theme',next);}catch(e){}
    label();
  });
})();


// Hero scroll journey: photo settles, product rises, sign-in card arrives.
(function(){
  var stage=document.getElementById('hero-scroll');if(!stage)return;
  var login=stage.querySelector('[data-hero-login]');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){login.classList.add('on');return;}
  var ticking=false;
  function clamp(v){return Math.max(0,Math.min(1,v));}
  function update(){
    ticking=false;
    var r=stage.getBoundingClientRect();
    var total=stage.offsetHeight-innerHeight;
    var p=total>0?clamp(-r.top/total):0;
    var q=clamp((p-.62)/.3);
    stage.style.setProperty('--p',p.toFixed(4));
    stage.style.setProperty('--q',q.toFixed(4));
    login.classList.toggle('on',q>.55);
  }
  addEventListener('scroll',function(){if(!ticking){ticking=true;requestAnimationFrame(update);}},{passive:true});
  addEventListener('resize',update);update();
})();
