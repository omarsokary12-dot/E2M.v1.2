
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
