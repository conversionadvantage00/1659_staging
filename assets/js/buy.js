/* BUY: "Pick your bottle". Tap a story ring: the bottle flies down to the stage, hearts float up and the card shows where to buy. */
(function(){
  'use strict';
  var row=document.querySelector('.buy__row');if(!row)return;
  var WINES={
    sb:{name:'Sauvignon Blanc',img:'assets/img/bottle-sauvignon.webp',glow:'rgba(201,226,101,.45)',heart:'#C9E265',
        text:'Tropical fruit, a squeeze of lime and a finish that lingers. A cold glass, a warm veranda, a very good book.',note:'assets/docs/1659-sauvignon-blanc-tasting-note.pdf'},
    cr:{name:'Classic Red',img:'assets/img/bottle-classic.webp',glow:'rgba(192,38,61,.45)',heart:'#E0314F',
        text:'Deep, ripe dark fruit with a whisper of spice and vanilla. Made for filet mignon and dinner parties that run late.',note:'assets/docs/1659-classic-red-tasting-note.pdf'},
    ro:{name:'Natural Sweet Rosé',img:'assets/img/bottle-rose.webp',glow:'rgba(244,167,190,.45)',heart:'#F4A7BE',
        text:"Sweet strawberries and fresh raspberries, soft and fruity to the last drop. Goat's cheese, grilled fish, a long lunch.",note:'assets/docs/1659-natural-sweet-rose-tasting-note.pdf'},
    sr:{name:'Sweet Red',img:'assets/img/bottle-sweetred.webp',glow:'rgba(214,59,106,.45)',heart:'#E04A78',
        text:'Violets, berries and a fruit-pastille softness, with raspberry, plums and a little spice. Dinner party material.',note:'assets/docs/1659-sweet-red-tasting-note.pdf'}
  };
  var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $=function(id){return document.getElementById(id)};
  var stageBottle=$('buyBottle'),card=$('buyCard'),floor=stageBottle.parentNode,busy=false,current='sb';   /* Sauvignon Blanc is already on the stage when the page loads (set in index.html), so the section is never an empty black stage */
  var lines=['Good choice.','Excellent taste.','Ooh, that one.','Lovely pick.'];
  var HEART='<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path fill="currentColor" d="M12 21s-7.5-4.6-10-9.2C.3 8.6 2.1 4.5 6 4.5c2.3 0 3.6 1.3 4.5 2.6l1.5 1.9 1.5-1.9c.9-1.3 2.2-2.6 4.5-2.6 3.9 0 5.7 4.1 4 7.3C19.5 16.4 12 21 12 21z"/></svg>';

  function hearts(color){
    var top=stageBottle.offsetTop;
    for(var i=0;i<7;i++){
      var h=document.createElement('span');h.className='buy__heart';h.innerHTML=HEART;
      h.style.color=i%3===2?'#fff':color;h.style.top=(top+40)+'px';
      floor.appendChild(h);
      gsap.fromTo(h,{x:(Math.random()-.5)*60,y:0,scale:.3,opacity:1},
        {x:'+='+((Math.random()-.5)*160),y:-(140+Math.random()*120),scale:.55+Math.random()*.6,duration:1.4+Math.random()*.6,delay:i*.07,ease:'power1.out',
         onComplete:(function(el){return function(){el.remove()}})(h)});
      gsap.to(h,{opacity:0,duration:.5,delay:i*.07+1.1+Math.random()*.4});
    }
  }

  function fill(key){
    var w=WINES[key];
    $('buyLine').textContent=lines[Math.floor(Math.random()*lines.length)];
    $('buyName').textContent=w.name;
    $('buyText').textContent=w.text;
    $('buyNote').href=w.note;
    $('buyGlow').style.setProperty('--glow',w.glow);
    stageBottle.alt='Bottle of 1659 '+w.name;
  }

  function toStage(){
    if(innerWidth>=900)return;
    var r=$('buyCard').closest('.buy__stage').getBoundingClientRect();
    if(r.top<innerHeight*.5)return;
    if(window.lenis)window.lenis.scrollTo(window.scrollY+r.top-innerHeight*.2,{duration:1.1});else scrollBy({top:r.top-innerHeight*.2,behavior:'smooth'});
  }

  function pick(btn){
    var key=btn.dataset.wine;
    if(busy||key===current)return;
    busy=true;
    var prev=row.querySelector('.story.is-picked');
    var src=btn.querySelector('.story__bottle');
    var from=src.getBoundingClientRect();

    function land(){
      fill(key);
      stageBottle.src=WINES[key].img;
      stageBottle.hidden=false;$('buyEmpty').hidden=true;card.hidden=false;
      if(prev)prev.classList.remove('is-picked');
      btn.classList.add('is-picked');
      current=key;
    }

    if(reduce||!window.gsap){land();busy=false;toStage();return;}

    var out=stageBottle.hidden?Promise.resolve():new Promise(function(r){gsap.to(stageBottle,{y:-40,opacity:0,duration:.25,ease:'power2.in',onComplete:r})});
    out.then(function(){
      if(prev)prev.classList.remove('is-picked');
      btn.classList.add('is-picked');
      stageBottle.hidden=false;stageBottle.src=WINES[key].img;
      gsap.set(stageBottle,{opacity:0,y:0});
      requestAnimationFrame(function(){
        var to=stageBottle.getBoundingClientRect();
        var fly=src.cloneNode();fly.removeAttribute('class');
        Object.assign(fly.style,{position:'absolute',left:(from.left+scrollX)+'px',top:(from.top+scrollY)+'px',height:from.height+'px',width:'auto',zIndex:40,pointerEvents:'none',filter:'drop-shadow(0 20px 24px rgba(0,0,0,.6))'});
        document.body.appendChild(fly);
        var s=to.height/from.height;
        var dx=(to.left+to.width/2)-(from.left+from.width/2),dy=to.top-from.top;
        gsap.timeline({onComplete:function(){
          fly.remove();
          land();
          gsap.set(stageBottle,{opacity:1});
          gsap.fromTo(stageBottle,{scaleY:.9,scaleX:1.06,transformOrigin:'50% 100%'},{scaleY:1,scaleX:1,duration:.6,ease:'elastic.out(1,.45)'});
          hearts(WINES[key].heart);
          gsap.fromTo(card.children,{y:18,opacity:0},{y:0,opacity:1,duration:.5,stagger:.05,ease:'power3.out'});
          busy=false;
        }})
          .to(fly,{x:dx*.5,y:dy*.5-120,scale:(1+s)/2,rotation:-14,duration:.35,ease:'power2.out',transformOrigin:'50% 50%'})
          .to(fly,{x:dx,y:dy,scale:s,rotation:0,duration:.4,ease:'power2.in'});
        toStage();
      });
    });
  }

  row.querySelectorAll('.story').forEach(function(b){b.addEventListener('click',function(){pick(b)})});
})();
