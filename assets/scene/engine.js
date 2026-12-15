/* 1659 fruit scene engine: shared by every wine page (assets/scene/<wine>.html). Wine-specific fruit, colours and copy live in each page. */
(function(){
'use strict';
/* per-wine settings come from window.WINE (set in each wine's page); every value falls back to the Sauvignon Blanc original */
var W=window.WINE||{};
function K(k,d){return W[k]!==undefined?W[k]:d;}
function V3(a){return 'vec3('+a.map(function(x){return (+x).toFixed(4);}).join(',')+')';}
function HEX(n){return '#'+('00000'+n.toString(16)).slice(-6);}
var root = document.documentElement;
var EMBED = true; root.classList.add('embed');

/* grain texture (static image; animated only in motion mode) */
(function(){
  try{
    var c=document.createElement('canvas');c.width=c.height=160;var g=c.getContext('2d');var d=g.createImageData(160,160);
    for(var i=0;i<d.data.length;i+=4){var v=Math.random()*255|0;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255;}
    g.putImageData(d,0,0);document.getElementById('grain').style.backgroundImage='url('+c.toDataURL()+')';
  }catch(e){}
})();

var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function glOK(){try{var c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'));}catch(e){return false;}}
var noteEl=document.getElementById('glNote'), noteTxt=document.getElementById('glNoteText'), playBtn=document.getElementById('glPlay');
function note(msg,withBtn){if(EMBED)try{parent.postMessage({failed:true},'*');}catch(e){}noteTxt.textContent=msg;playBtn.hidden=!withBtn;noteEl.hidden=false;}
if(!window.THREE||!window.gsap||!window.ScrollTrigger){note('The animation libraries didn’t load, so you’re seeing the still version. Try reloading the page.');return;}
if(!glOK()){note('This browser has 3D graphics (WebGL) switched off, so you’re seeing the still version.');return;}
var shaderErr=null, _ce=console.error;
console.error=function(){try{var m=Array.prototype.join.call(arguments,' ');if(/WebGLProgram|shader/i.test(m)&&!shaderErr){shaderErr=m.slice(0,160);note('Graphics error: '+shaderErr);}}catch(e){}return _ce.apply(console,arguments);};
/* photographic reference crops (separate WebP files in img/, cached by the browser; serve the site over http, not straight from disk) */
var REFI={};
function withRefs(cb){
  var names=Object.keys(window.REFDATA||{}), left=names.length;
  if(!left){cb();return;}
  names.forEach(function(n){var im=new Image();im.onload=im.onerror=function(){REFI[n]=im;if(--left===0)cb();};im.src=window.REFDATA[n];});
}
if(reduce){
  note('Motion is reduced on this device, so the animation is paused.',true);
  playBtn.addEventListener('click',function(){noteEl.hidden=true;withRefs(boot);},{once:true});
} else { withRefs(boot); }

function boot(){ try {

/* ---------- maths ---------- */
function bez(x1,y1,x2,y2){
  return function(t){
    var x=t;
    for(var i=0;i<7;i++){
      var ix=1-x, cx=3*x1*x*ix*ix+3*x2*x*x*ix+x*x*x-t;
      var dx=3*x1*ix*ix+6*(x2-x1)*x*ix+3*(1-x2)*x*x;
      if(Math.abs(dx)<1e-6)break; x-=cx/dx; x=x<0?0:x>1?1:x;
    }
    var ix2=1-x; return 3*y1*x*ix2*ix2+3*y2*x*x*ix2+x*x*x;
  };
}
var eIO=bez(0.77,0,0.175,1), eO=bez(0.23,1,0.32,1);
function cl(v,a,b){a=a===undefined?0:a;b=b===undefined?1:b;return v<a?a:v>b?b:v;}
function seg(p,a,b){return cl((p-a)/(b-a));}
function lerp(a,b,t){return a+(b-a)*t;}
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
var R=rng(1659);
var TAU=Math.PI*2;

/* ---------- renderer ---------- */
var stage=document.getElementById('stage'), canvas=document.getElementById('gl');
var renderer;
try{ renderer=new THREE.WebGLRenderer({canvas:canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:/[?&]shot/.test(location.search)}); }catch(e){ note('3D graphics couldn’t start in this browser, so you’re seeing the still version.'); return; }
var RATIO_CAP=Math.min(window.devicePixelRatio||1,window.innerWidth<760?1.25:1.35), ratio=Math.min(RATIO_CAP,1.15), ratioHold=0, emaMs=16.7, framesSeen=0, lastRT=0, idleFlip=0;
renderer.setPixelRatio(ratio);
/* adaptive resolution: weak graphics cards drop the canvas resolution a step at a time until the scene holds about 40+ fps, strong ones climb back toward the cap */
function adaptRatio(realMs){
  framesSeen++; if(framesSeen<40)return; /* first frames include shader compiling */
  emaMs+= (Math.min(realMs,80)-emaMs)*0.08; if(ratioHold>0){ratioHold--;return;}
  var next=ratio;
  if(emaMs>23&&ratio>0.62)next=Math.max(0.62,ratio*0.86);
  else if(emaMs<13.5&&ratio<RATIO_CAP)next=Math.min(RATIO_CAP,ratio*1.08);
  if(Math.abs(next-ratio)>0.01){ratio=next;ratioHold=45;renderer.setPixelRatio(ratio);resize();}
}
renderer.outputEncoding=THREE.sRGBEncoding;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.2;
renderer.setClearColor(K('stage',0x050705),1);

var scene=new THREE.Scene();
scene.fog=new THREE.FogExp2(K('stage',0x050705),0.03);
var camera=new THREE.PerspectiveCamera(36,1,0.05,120);
/* soft atmospheric backdrop: a dim green haze behind the action instead of flat black */
(function(){
  var c=document.createElement('canvas');c.width=256;c.height=512;var g=c.getContext('2d');
  g.fillStyle=HEX(K('stage',0x050705));g.fillRect(0,0,256,512);
  var r=g.createRadialGradient(128,230,10,128,230,330);r.addColorStop(0,K('bgA','rgba(58,84,36,0.95)'));r.addColorStop(0.45,K('bgB','rgba(26,40,18,0.8)'));r.addColorStop(1,K('bgC','rgba(5,7,5,0)'));
  g.fillStyle=r;g.fillRect(0,0,256,512);
  var t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;scene.background=t;
})();

/* studio environment for reflections (softboxes) */
(function(){
  var pm=new THREE.PMREMGenerator(renderer), es=new THREE.Scene();
  es.background=new THREE.Color(0x010201);
  function box(w,h,d,x,y,z,c,k){var m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.BackSide}));m.position.set(x,y,z);es.add(m);}
  var room=new THREE.Mesh(new THREE.BoxGeometry(30,30,30),new THREE.MeshBasicMaterial({color:0x020302,side:THREE.BackSide}));es.add(room);
  function panel(w,h,x,y,z,ry,rx,c,k){var m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.y=ry;m.rotation.x=rx;es.add(m);}
  panel(6,6,0,7,0,0,Math.PI/2,0xffffff,5);
  panel(1.2,9,-7,1,1,Math.PI/2,0,K('envSide',0xeaf6c2),3.2);
  panel(1.2,9,7,1,-1,-Math.PI/2,0,0xffffff,2.4);
  panel(8,2,0,0.5,-8,0,0,K('envBack',0x9fb860),0.7);
  scene.environment=pm.fromScene(es,0.035).texture;
  pm.dispose();
})();

var U={time:{value:0}};

/* ---------- photoreal mode (window.WINE.real): refraction pass, liquid sheets, 3D crown splash, relit 3D fruit, glass shading ---------- */
var REAL=!!K('real',false);
var refrRT=null, RES=new THREE.Vector2(1,1), LIQ=[], KEYD=new THREE.Vector3(-0.45,0.85,0.5).normalize();
var LQT=new THREE.Vector3().fromArray(K('liqTint',[0.97,0.8,0.78]));
if(REAL){refrRT=new THREE.WebGLRenderTarget(4,4,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat});refrRT.texture.encoding=THREE.sRGBEncoding;refrRT.texture.generateMipmaps=false;}
var LQU={uRefr:{value:refrRT?refrRT.texture:null},uRes:{value:RES},uTint:{value:LQT},uKey:{value:KEYD},uTime:U.time,
  uBL1:{value:new THREE.Vector3(-2.4,1.0,-1.6)},uBL2:{value:new THREE.Vector3(2.6,0.4,-1.2)},uBC1:{value:new THREE.Color(K('rim',0xcfe36a))},uBC2:{value:new THREE.Color(0xffffff)}};
/* the look of wine: what is behind is refracted and absorbed by the liquid's thickness, the studio softboxes reflect at grazing angles, one tight key highlight */
var LQ_GLSL=[
'uniform sampler2D uRefr;uniform vec2 uRes;uniform vec3 uTint,uKey,uBL1,uBL2,uBC1,uBC2;uniform float uTime;',
'vec3 studio(vec3 r){',
' float top=smoothstep(0.5,0.85,r.y);',
' float L=smoothstep(0.72,0.93,-r.x)*smoothstep(-0.45,0.1,r.y)*(1.0-smoothstep(0.5,0.78,r.y));',
' float R=smoothstep(0.84,0.97,r.x)*smoothstep(-0.35,0.15,r.y)*(1.0-smoothstep(0.45,0.72,r.y));',
' return vec3(1.0,0.97,0.95)*(top*1.0+L*0.9+R*0.55);}',
'vec3 liquid(vec3 wn,vec3 wp,float thick,float refrK,float refl,float body){',
' vec3 v=normalize(cameraPosition-wp);',
' if(dot(wn,v)<0.0)wn=-wn;',
' vec3 vn=normalize((viewMatrix*vec4(wn,0.0)).xyz);',
' float ndv=clamp(dot(wn,v),0.0,1.0);',
' float fr=0.025+0.975*pow(1.0-ndv,5.0);',
' vec2 suv=gl_FragCoord.xy/uRes;',
' vec2 off=vn.xy*refrK*(0.15+thick);float ol=length(off);if(ol>0.011)off*=0.011/ol;',
' vec3 bg=vec3(texture2D(uRefr,suv-off).r,texture2D(uRefr,suv-off*1.045).g,texture2D(uRefr,suv-off*1.09).b);',
' vec3 col=bg*pow(uTint,vec3(0.3+1.6*thick))+mix(uTint,vec3(1.0),0.45)*body*thick;',
' col+=studio(reflect(-v,wn))*fr*refl;',
/* backlight passing through the wine: forward scattering toward the camera, and bright glints where the curved surface bends it to us */
' vec3 L1=normalize(uBL1-wp),L2=normalize(uBL2-wp),rf=refract(-v,wn,0.75);',
' float t1=pow(max(dot(-v,L1),0.0),2.0)*0.6+pow(max(dot(rf,L1),0.0),24.0)*0.9;',
' float t2=pow(max(dot(-v,L2),0.0),2.0)*0.45+pow(max(dot(rf,L2),0.0),24.0)*0.7;',
' float occ=1.0-smoothstep(0.12,0.45,dot(bg,vec3(0.333)));',        /* the bottle behind blocks the backlight */
' float path=mix(0.18,1.0,pow(1.0-ndv,1.5));',                                          /* light travels further through the wine at grazing angles */
' col+=uTint*uTint*(mix(uBC1,vec3(1.0),0.4)*t1+uBC2*t2)*(0.3+thick)*1.6*path*refl*occ;',
' col+=uTint*uTint*0.07*(0.2+thick)*path*occ;',
' vec3 h=normalize(uKey+v);float nh=max(dot(wn,h),0.0);col+=vec3(1.0,0.97,0.94)*(pow(nh,400.0)*0.9+pow(nh,60.0)*0.08)*refl;',
' return col;}',
'vec3 bumpN(vec3 N,vec3 P,float h){vec3 dpx=dFdx(P),dpy=dFdy(P);float dhx=dFdx(h),dhy=dFdy(h);vec3 r1=cross(dpy,N),r2=cross(N,dpx);float det=dot(dpx,r1);if(abs(det)<1e-12)return N;vec3 g=sign(det)*(dhx*r1+dhy*r2);vec3 b=normalize(abs(det)*N-g);return dot(b,N)<0.35?normalize(mix(N,b,0.5)):b;}'
].join('\n');

/* ---------- lights ---------- */
scene.add(new THREE.HemisphereLight(K('hemi',0x6f804e),0x0a0c08,0.95));
var spot=new THREE.SpotLight(0xfff7df,0,0,0.42,0.75,1);
spot.position.set(0.2,6.2,1.4); spot.target.position.set(0,-1.2,0); scene.add(spot); scene.add(spot.target);
var rimL=new THREE.PointLight(K('rim',0xcfe36a),3.4,9,1.2); rimL.position.set(-2.4,1.0,-1.6); scene.add(rimL);
var rimR=new THREE.PointLight(0xffffff,2.2,9,1.2); rimR.position.set(2.6,0.4,-1.2); scene.add(rimR);
var fill=new THREE.DirectionalLight(0xffffff,1.0); fill.position.set(1,1.5,5); scene.add(fill);
if(REAL){ /* product studio: one warm key upper left, soft fill, coloured rims behind; less flat ambient so the fruit has form */
  scene.children.forEach(function(o){if(o.isHemisphereLight){o.intensity=0.4;o.color.set(0x8c8082);}});
  var keyL=new THREE.DirectionalLight(0xfff4ee,1.75); keyL.position.copy(KEYD).multiplyScalar(8); scene.add(keyL);
  fill.intensity=0.42; rimL.intensity=4.6; rimR.intensity=2.8;
}

/* ---------- canvas textures ---------- */
function ctex(size,draw,srgb){var c=document.createElement('canvas');c.width=c.height=size;var g=c.getContext('2d');draw(g,size);var t=new THREE.CanvasTexture(c);if(srgb!==false)t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return t;}
function disc(g,x,y,r){g.beginPath();g.arc(x,y,r,0,TAU);g.fill();}
var noiseTex=ctex(256,function(g,S){g.fillStyle='#808080';g.fillRect(0,0,S,S);for(var i=0;i<2600;i++){var v=(90+R()*90)|0;g.fillStyle='rgba('+v+','+v+','+v+',0.55)';disc(g,R()*S,R()*S,0.8+R()*2.6);}},false);
noiseTex.wrapS=noiseTex.wrapT=THREE.RepeatWrapping;

var smokeTex=ctex(256,function(g,S){
  for(var i=0;i<46;i++){var x=S*(0.28+R()*0.44),y=S*(0.3+R()*0.4),r=S*(0.08+R()*0.2);var gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,0.13)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;disc(g,x,y,r);}
  /* fade to nothing at the edges so a close sprite never shows a square */
  g.globalCompositeOperation='destination-in';var em=g.createRadialGradient(S/2,S/2,S*0.12,S/2,S/2,S*0.5);em.addColorStop(0,'rgba(0,0,0,1)');em.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=em;g.fillRect(0,0,S,S);g.globalCompositeOperation='source-over';
},false);
var dotTex=ctex(64,function(g,S){var gr=g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(0.35,'rgba(255,255,255,0.45)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,S,S);},false);

/* ---------- shared GLSL noise ---------- */
var NOISE=[
'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}',
'float fbm2(vec2 p){return 0.66*vn(p)+0.34*vn(p*2.03);}',
'float fbm(vec2 p){float a=0.5,s=0.0;for(int i=0;i<4;i++){s+=a*vn(p);p*=2.03;a*=0.5;}return s;}'
].join('\n');

/* ---------- bottle (client pack shot) ---------- */
var img=document.getElementById('bottleImg');
var BPX=K('bottlePx',[434,1700]), BH=3.4, BW=BH*BPX[0]/BPX[1], FLOOR=-1.7;
var bottleTex=new THREE.Texture(img);
bottleTex.anisotropy=renderer.capabilities.getMaxAnisotropy();
bottleTex.minFilter=THREE.LinearMipmapLinearFilter;
var BU={map:{value:bottleTex},uForm:{value:0},uTime:U.time,uSweep:{value:0},uSpot:{value:0.4},uEdge:{value:new THREE.Color(K('edge',0xd8ee6e))},
        uMirror:{value:0},uOpacity:{value:1},uTexel:{value:new THREE.Vector2(1/BPX[0],1/BPX[1])},uRipple:{value:0},
        uSil:{value:null},uCap:{value:K('bCap',0.842)},uLab0:{value:K('bLab',[0.133,0.58])[0]},uLab1:{value:K('bLab',[0.133,0.58])[1]},uCond:{value:0},uAsp:{value:BW/BH}};
var bottleVS='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
var bottleFS=[
(REAL?'#define REAL\n':'')+'uniform sampler2D map,uSil;uniform float uForm,uTime,uSweep,uSpot,uMirror,uOpacity,uRipple,uCap,uLab0,uLab1,uCond,uAsp;uniform vec3 uEdge;uniform vec2 uTexel;varying vec2 vUv;',
NOISE,
'void main(){',
' vec2 uv=vUv;',
' if(uMirror>0.5){uv.x+=sin(uv.y*70.0-uTime*7.0)*0.006*uRipple+sin(uv.y*23.0+uTime*2.0)*0.002;}',
'#ifdef REAL',
' float n0=fbm(vUv*vec2(2.2,4.0)+vec2(0.0,-uTime*0.12));',
' float field0=vUv.y*0.9+n0*0.1, f0=uForm*1.1-0.05;',
' float band0=(1.0-smoothstep(0.0,0.07,abs(field0-f0)))*(1.0-smoothstep(0.92,1.0,uForm))*step(0.001,uForm);',
' uv.x+=sin(vUv.y*80.0+uTime*3.0)*0.006*band0;',   /* freshly formed glass still settling: a slight liquid wobble at the front */
'#endif',
' vec4 c=texture2D(map,uv);',
' float aL=texture2D(map,uv-vec2(uTexel.x*7.0,0.0)).a, aR=texture2D(map,uv+vec2(uTexel.x*7.0,0.0)).a, aU=texture2D(map,uv+vec2(0.0,uTexel.y*6.0)).a;',
' float edge=clamp(c.a-min(min(aL,aR),aU),0.0,1.0);',
' vec3 col=c.rgb*1.0;',
'#ifdef REAL',
/* glass on a cylinder: the silhouette table gives each row's left and right edge, so every pixel knows where it sits round the bottle */
' vec4 sl=texture2D(uSil,vec2(uv.y,0.5));float lE=sl.r+sl.g/255.0,rE=sl.b+sl.a/255.0,cx=(lE+rE)*0.5,hw=max((rE-lE)*0.5,0.002);',
' float xn=clamp((uv.x-cx)/hw,-1.0,1.0),nz=sqrt(max(1.0-xn*xn,0.0)),ax=abs(xn);',
' float capM=smoothstep(uCap-0.006,uCap+0.004,uv.y);',
' float lab=smoothstep(uLab0-0.004,uLab0+0.004,uv.y)*(1.0-smoothstep(uLab1-0.004,uLab1+0.004,uv.y));',
' float glass=(1.0-capM)*(1.0-lab);',
' vec3 cBl=(texture2D(map,uv+vec2(uTexel.x*1.2,0.0)).rgb+texture2D(map,uv-vec2(uTexel.x*1.2,0.0)).rgb+texture2D(map,uv+vec2(0.0,uTexel.y*1.2)).rgb+texture2D(map,uv-vec2(0.0,uTexel.y*1.2)).rgb)*0.25;',
' col+=(c.rgb-cBl)*0.9*lab;',                                                                 /* crisp print on the label */
' float lum0=dot(c.rgb,vec3(0.299,0.587,0.114));',
' vec3 wine=mix(vec3(lum0),c.rgb,'+K('wineSat',1.25).toFixed(3)+')*'+V3(K('wineTint',[1.03,0.88,0.76]))+';',                                 /* the wine: peach and salmon rather than candy pink */
' col=mix(col,wine,glass*0.75);',
' col=mix(col,col*'+V3(K('wineEdge',[0.78,0.55,0.42]))+',glass*smoothstep(0.35,0.95,ax)*0.55);',
' col+=glass*'+V3(K('wineGlow',[0,0,0]))+'*pow(nz,1.5)*(0.6+0.4*uSpot)*(1.0-0.6*smoothstep(0.6,0.9,1.0-uv.y));',   /* dark glass: the wine glows ruby where the light passes through */                 /* more wine to look through at the sides: deeper amber */
' col*=mix(0.58,1.0,pow(nz,0.5))*mix(0.88,1.0,uSpot);',                                       /* turns away from the light round the sides */
' col*=1.0-glass*0.45*smoothstep(0.8,0.94,ax)*(1.0-smoothstep(0.96,0.99,ax));',               /* thick glass: a darker band just inside the edge */
' col+=glass*vec3(1.0,0.93,0.9)*0.1*smoothstep(0.955,0.983,ax)*(1.0-smoothstep(0.987,1.0,ax));',
' float s1=exp(-pow((xn+0.52)/0.06,2.0))*(0.85+0.15*sin(uv.y*9.0)),s2=exp(-pow((xn-0.66)/0.022,2.0));',
' col+=vec3(1.0,0.97,0.95)*(s1*0.17+s2*0.3)*mix(1.0,0.1,lab)*(1.0-capM)*c.a;',                /* two narrow softbox strips, no milky wash */
/* screw cap: solid brushed aluminium, keyed from the left */
' float cl=lum0,kd=clamp(0.5-0.55*xn+0.35*nz,0.0,1.0);',
' vec3 alu=mix(vec3(0.74,0.75,0.77)*(0.82+0.3*cl),c.rgb*'+K('capGain',1.15).toFixed(3)+','+K('capTex',0).toFixed(3)+')*(0.42+0.58*kd);',   /* silver, or the cap's own printed colour */
' alu+=vec3(1.0)*exp(-pow((xn+0.3)/0.16,2.0))*0.22+vec3(1.0)*exp(-pow((xn-0.58)/0.05,2.0))*0.12;',
' alu*=0.97+0.03*sin(uv.x*uAsp*1400.0+vn(uv*vec2(4.0,300.0))*3.0);',                          /* fine vertical brushing */
' alu*=1.0-0.35*smoothstep(0.72,1.0,ax);',
' col=mix(col,alu,capM);',
/* condensation: real drops a few pixels across, each a little lens */
' float lit=0.25+0.75*clamp(s1*1.6+s2*2.0+0.35*nz,0.0,1.0);',
' float dmask=uCond*(glass+lab*0.3)*(1.0-capM)*smoothstep(0.92,0.6,ax);',
' float clus=vn(uv*vec2(5.0,11.0)+2.3)*0.65+vn(uv*vec2(13.0,26.0)+7.1)*0.35;',
' for(int L=0;L<2;L++){',
'  float S=L==0?36.0:64.0;',
'  vec2 cg=vec2(uv.x*uAsp,uv.y)*S,id=floor(cg),fc=fract(cg)-0.5;',
'  float rn=h21(id+float(L)*17.3);',
'  if(rn<(L==0?0.82:0.74)-clus*0.3)continue;',                                             /* sparse, in loose clusters */
'  float r=mix(L==0?0.16:0.18,L==0?0.4:0.32,pow(h21(id+1.7+float(L)),2.0));',
'  vec2 v=(fc-(vec2(h21(id+3.1),h21(id+7.7))-0.5)*(0.9-2.0*r))/r;v.y*=v.y<0.0?0.82:1.0;',     /* a little heavier at the bottom */
'  float d=length(v),ins=1.0-smoothstep(0.82,1.0,d);',
'  if(ins<=0.0)continue;',
'  vec2 off=-v*r/S*vec2(1.0/uAsp,1.0)*0.9;',
'  vec3 seen=texture2D(map,uv+off).rgb;seen=mix(seen,mix(vec3(dot(seen,vec3(0.299,0.587,0.114))),seen,'+K('wineSat',1.25).toFixed(3)+')*'+V3(K('wineTint',[1.03,0.88,0.76]))+',glass);', /* the view through the drop, flipped */
'  vec3 dc=mix(col,seen*mix(0.58,1.0,pow(nz,0.5)),0.55*glass+0.25*lab);',
'  dc*=1.0-0.42*smoothstep(0.5,1.0,d)*(0.55+0.45*clamp(dot(v/max(d,0.001),vec2(0.45,-0.9)),0.0,1.0));', /* dark lower rim */
'  dc+=vec3(1.0,0.92,0.86)*exp(-dot(v-vec2(0.12,-0.48),v-vec2(0.12,-0.48))/0.07)*0.16;',      /* light gathered at the bottom */
'  dc+=vec3(1.0)*(1.0-smoothstep(0.04,0.2,length(v-vec2(-0.32,0.36))))*(0.5+0.5*lit);',   /* specular glint */
'  col=mix(col,dc,ins*dmask);',
' }',
' float bx=(uv.x-(0.18+0.64*uSweep))*8.0+(uv.y-0.5)*1.4;',
' col+=vec3(1.0,0.98,0.95)*exp(-bx*bx)*0.06*c.a*(1.0-lab);',
' float field=field0,f=f0;',
' float vis=1.0-smoothstep(f-0.008,f+0.003,field);',
' float forming=1.0-smoothstep(0.92,1.0,uForm);',
' float g=(1.0-smoothstep(0.0,0.012,abs(field-f+0.006)))*forming*step(0.001,uForm);',
' col=mix(col,col*0.72,band0*0.45);',                                                       /* wet, darker band where the glass has just formed */
' col+=vec3(1.0,0.95,0.94)*g*0.3*c.a;',                                                     /* thin meniscus line at the forming edge, no glow */
' float a=c.a*vis;',
'#else',
' float side=abs(uv.x-0.5)*2.0;',
' col*=mix(1.0,0.42,smoothstep(0.35,1.0,side));',
' col*=mix(0.8,1.12,smoothstep(0.05,0.85,uv.y))*mix(0.82,1.0,uSpot);',
' float bx=(uv.x-(0.18+0.64*uSweep))*8.0+(uv.y-0.5)*1.4;',
' col+=vec3(1.0,1.0,0.9)*exp(-bx*bx)*0.26*c.a;',
' col+=uEdge*edge*(0.2+0.18*uSpot); /* was 0.55+0.5: a bright outline round the whole bottle read as a sticker edge */',
' float n=fbm(uv*vec2(3.0,6.0)+vec2(0.0,uTime*0.04));',
' float field=uv.y*0.86+n*0.14;',
' float f=uForm*1.14-0.07;',
' float vis=1.0-smoothstep(f-0.012,f+0.004,field);',
' float forming=1.0-smoothstep(0.9,1.0,uForm);',
' float g=(1.0-smoothstep(0.0,0.09,abs(field-f)))*forming*step(0.001,uForm);',
' col=mix(col,uEdge*1.3,g*0.4);',
' float a=c.a*max(vis,g*0.5);',
'#endif',
' if(uMirror>0.5){a*=(1.0-smoothstep(0.0,0.42,uv.y))*0.38;}',
' a*=uOpacity; if(a<0.004)discard;',
' gl_FragColor=vec4(col,a);',
'}'].join('\n');
var bottleGeo=new THREE.PlaneGeometry(BW,BH);
var bottle=new THREE.Mesh(bottleGeo,new THREE.ShaderMaterial({uniforms:BU,vertexShader:bottleVS,fragmentShader:bottleFS,transparent:true,depthWrite:true}));
bottle.renderOrder=3; scene.add(bottle);
var MU=THREE.UniformsUtils.clone(BU); MU.map.value=bottleTex; MU.uTime=U.time; MU.uMirror.value=1; MU.uForm=BU.uForm; MU.uSpot=BU.uSpot; MU.uSweep=BU.uSweep; MU.uRipple=BU.uRipple;
var mirror=new THREE.Mesh(bottleGeo,new THREE.ShaderMaterial({uniforms:MU,vertexShader:bottleVS,fragmentShader:bottleFS,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
mirror.scale.y=-1; mirror.renderOrder=1; scene.add(mirror);
MU.uCond=BU.uCond; MU.uSil=BU.uSil;
/* each row's left and right glass edge, 16-bit packed, so the glass shading can wrap round the real bottle shape */
function buildSil(){
  var w=img.naturalWidth,h=img.naturalHeight; if(!w||!h)return;
  var c=mkCanvas(w,h),g=c.getContext('2d');g.drawImage(img,0,0);var d=g.getImageData(0,0,w,h).data,N=512,o=new Uint8Array(N*4);
  function pk(v,k){v=Math.max(0,Math.min(0.99998,v))*255;o[k]=Math.floor(v);o[k+1]=Math.round((v-Math.floor(v))*255);}
  for(var i=0;i<N;i++){var y=h-1-Math.round(i/(N-1)*(h-1)),L=-1,Rr=-1;
    for(var x=0;x<w;x++){if(d[(y*w+x)*4+3]>128){if(L<0)L=x;Rr=x;}}
    if(L<0){L=0;Rr=w-1;} pk((L+0.5)/w,i*4); pk((Rr+0.5)/w,i*4+2);}
  var t=new THREE.DataTexture(o,N,1,THREE.RGBAFormat);t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;BU.uSil.value=t;
}

/* ---------- wet floor ---------- */
var FU={uSpot:{value:0.4},uRip:{value:0},uTime:U.time};
var floor=new THREE.Mesh(new THREE.PlaneGeometry(60,60,1,1),new THREE.ShaderMaterial({uniforms:FU,transparent:true,depthWrite:false,
  vertexShader:'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.0);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:['uniform float uSpot,uRip,uTime;varying vec3 vW;',NOISE,
  'void main(){float d=length(vW.xz);',
  ' float n=vn(vW.xz*2.6)*0.6+vn(vW.xz*9.0)*0.4;',
  ' float pool=exp(-d*d/2.2)*uSpot;',
  ' vec3 col='+V3(K('floorBase',[0.016,0.02,0.014]))+'+'+V3(K('floorPool',[0.30,0.33,0.22]))+'*pool*(0.7+0.45*n);',
  ' col+='+V3(K('floorHot',[0.22,0.34,0.04]))+'*exp(-dot(vW.xz-vec2(0.0,0.3),vW.xz-vec2(0.0,0.3))*5.0)*uSpot*'+(REAL?'0.22':'0.55')+';',
  ' float ring=0.0; if(uRip>0.0){float r1=0.45+uRip*1.5, r2=0.45+max(uRip-0.25,0.0)*1.2; float e1=(d-r1)*14.0, e2=(d-r2)*18.0; ring=exp(-e1*e1)*exp(-uRip*1.2)+0.6*exp(-e2*e2)*exp(-uRip*1.6);}',
  ' col+='+V3(K('floorRing',[0.7,0.8,0.42]))+'*ring*'+(REAL?'0.16':'0.55')+'*(0.4+uSpot);',
  (REAL?' float wet=smoothstep(0.0,0.12,uRip)*exp(-pow(d/(0.75+min(uRip,1.5)*0.55),2.0));col=col*(1.0-0.25*wet)+'+V3(K('floorPool',[0.30,0.33,0.22]))+'*wet*0.16*(0.55+0.45*n)*(0.5+uSpot*0.5);':'')+   /* a wet patch spreads where the wine lands */
  ' float a=0.86*exp(-d*d/110.0);',
  ' gl_FragColor=vec4(col,a);}'].join('\n')}));
floor.rotation.x=-Math.PI/2; floor.position.y=FLOOR; floor.renderOrder=2; scene.add(floor);

/* ---------- liquid ribbons ---------- */
function makeRibbon(o){
  var segs=460, rad=22, pts=[];
  for(var i=0;i<=80;i++){
    var t=i/80, ang=o.phase+t*o.turns*TAU, r=lerp(o.r0,o.r1,t)+0.16*Math.sin(t*Math.PI*3+o.phase);
    var y=lerp(o.y0,o.y1,t)+0.1*Math.sin(t*11+o.phase);
    pts.push(new THREE.Vector3(Math.cos(ang)*r,y,Math.sin(ang)*r*0.9));
  }
  var curve=new THREE.CatmullRomCurve3(pts,false,'catmullrom',0.5);
  var fr=curve.computeFrenetFrames(segs,false);
  var P=[],N=[],C=[],T=[],I=[];
  var p=new THREE.Vector3(), nrm=new THREE.Vector3();
  for(var s=0;s<=segs;s++){
    var u=s/segs; curve.getPointAt(u,p);
    var th=o.thick*(0.3+0.7*Math.pow(Math.sin(Math.PI*cl(u*1.04)),0.45))*(1+0.28*Math.sin(u*23+o.phase));
    for(var j=0;j<=rad;j++){
      var v=j/rad*TAU, cx=Math.cos(v), sx=Math.sin(v);
      nrm.set(0,0,0).addScaledVector(fr.normals[s],-cx).addScaledVector(fr.binormals[s],sx).normalize();
      P.push(p.x+fr.normals[s].x*-cx*th*0.55+fr.binormals[s].x*sx*th, p.y+fr.normals[s].y*-cx*th*0.55+fr.binormals[s].y*sx*th, p.z+fr.normals[s].z*-cx*th*0.55+fr.binormals[s].z*sx*th);
      N.push(nrm.x,nrm.y,nrm.z); C.push(p.x,p.y,p.z); T.push(u);
    }
  }
  for(var s2=0;s2<segs;s2++)for(var j2=0;j2<rad;j2++){var a=s2*(rad+1)+j2,b=a+rad+1;I.push(a,b,a+1,b,b+1,a+1);}
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  geo.setAttribute('aCenter',new THREE.Float32BufferAttribute(C,3));
  geo.setAttribute('aT',new THREE.Float32BufferAttribute(T,1));
  geo.setIndex(I);
  var uni={uGrow:{value:0},uTail:{value:0},uTime:U.time};
  var mat=new THREE.MeshPhysicalMaterial({color:K('ribbon',0xd6eb78),roughness:0.03,metalness:0,clearcoat:1,clearcoatRoughness:0.02,transparent:true,opacity:o.opacity,envMapIntensity:2.6,emissive:0x1a2604,depthWrite:false});
  mat.onBeforeCompile=function(sh){
    sh.uniforms.uGrow=uni.uGrow; sh.uniforms.uTail=uni.uTail; sh.uniforms.uTime=uni.uTime;
    sh.vertexShader='attribute vec3 aCenter;\nattribute float aT;\nuniform float uGrow;\nuniform float uTail;\nuniform float uTime;\n'+
      sh.vertexShader.replace('#include <begin_vertex>',[
      'float sc=clamp((uGrow-aT)/0.06,0.0,1.0)*clamp((aT-uTail)/0.06,0.0,1.0);',
      'float wob=1.0+sin(aT*46.0-uTime*3.2)*0.14+sin(aT*17.0+uTime*1.6)*0.1;',
      'vec3 transformed=aCenter+(position-aCenter)*sc*wob;'].join('\n'));
  };
  var mesh=new THREE.Mesh(geo,mat); mesh.renderOrder=4; mesh.frustumCulled=false;
  scene.add(mesh);
  return {mesh:mesh,curve:curve,u:uni};
}
var rib1=makeRibbon({phase:0.4,turns:2.15,r0:1.35,r1:0.62,y0:2.5,y1:-1.62,thick:0.12,opacity:0.6});
var rib2=makeRibbon({phase:0.4+Math.PI,turns:1.7,r0:1.05,r1:0.55,y0:1.9,y1:-1.6,thick:0.07,opacity:0.5});
rib1.mesh.visible=false; rib2.mesh.visible=false; /* the paths still steer the droplets; the visible water is photographic (below) */
function grow1(p){return eIO(seg(p,0.2,0.6));}
function grow2(p){return eIO(seg(p,0.27,0.64));}

/* ---------- liquid sheets (photoreal mode): one continuous, twisting, cupped sheet of wine along each vortex path ---------- */
var SHEETS=[];
function smoothstepJ(a,b,x){var t=cl((x-a)/(b-a));return t*t*(3-2*t);}
var sfT=new THREE.Vector3(),sfR=new THREE.Vector3();
function sheetFrame(curve,o,u,c,B,Nn){ /* centre, across-direction and normal of a sheet at u, and its width there */
  curve.getPointAt(u,c); curve.getTangentAt(u,sfT);
  sfR.set(c.x,0,c.z).normalize(); B.crossVectors(sfT,sfR).normalize();
  B.applyAxisAngle(sfT,o.twist*Math.sin(u*o.tf+o.ph)); Nn.crossVectors(B,sfT).normalize();
  var pin=Math.sin(u*o.wf+o.ph)+0.45*Math.sin(u*o.wf*2.3+1.3)+0.25*Math.sin(u*o.wf*5.1+0.4);
  return o.w*(0.12+0.88*Math.pow(Math.sin(Math.PI*cl(u*1.02)),0.55))*(0.16+0.84*smoothstepJ(-0.9,0.9,pin));   /* wide sheets that pinch into strands */
}
/* drops beading off the free edges of a sheet, carried round with it */
function addBeads(sh){
  var o=sh.o,N=o.beads,pos=new Float32Array(N*3),sz=new Float32Array(N),meta=[],rr=rng(o.seed),c=new THREE.Vector3(),B=new THREE.Vector3(),Nn=new THREE.Vector3();
  for(var i=0;i<N;i++){var u=0.03+rr()*0.94,side=rr()<0.5?-1:1,wd=sheetFrame(sh.curve,o,u,c,B,Nn),off=0.5*wd+0.015+Math.pow(rr(),1.8)*0.32;
    c.addScaledVector(B,side*off).addScaledVector(Nn,(rr()-0.5)*0.1);pos[i*3]=c.x;pos[i*3+1]=c.y;pos[i*3+2]=c.z;
    meta.push({u:u,s:0.006+Math.pow(rr(),2.4)*0.028});}
  var g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('aSize',new THREE.BufferAttribute(sz,1));
  var pts=new THREE.Points(g,drops.material);pts.renderOrder=5;pts.frustumCulled=false;sh.mesh.add(pts);sh.beads={g:g,meta:meta,sz:sz};
}
function updateBeads(sh){
  if(!sh.beads)return;var b=sh.beads,gr=sh.u.uGrow.value,tl=sh.u.uTail.value,op=sh.u.uOp.value;
  for(var i=0;i<b.meta.length;i++){var m=b.meta[i];b.sz[i]=(m.u<gr-0.01&&m.u>tl+0.01&&op>0.2)?m.s:0;}
  b.g.attributes.aSize.needsUpdate=true;
}
function sheetRot(p){return -1.5*eIO(seg(p,0.2,0.8));}   /* the whole vortex keeps turning as it winds down */
function makeSheet(curve,o){
  var S=o.segs, A=o.across, P=[], AT=[], I=[];
  var c=new THREE.Vector3(),B=new THREE.Vector3(),Nn=new THREE.Vector3(),q=new THREE.Vector3();
  for(var s=0;s<=S;s++){
    var u=s/S, wd=sheetFrame(curve,o,u,c,B,Nn);
    for(var j=0;j<=A;j++){
      var w=j/A, e=w-0.5;
      q.copy(c).addScaledVector(B,e*wd).addScaledVector(Nn,-o.cup*(e*e*4-0.33)*wd*0.5);   /* cupped cross-section: the sheet curls like poured wine */
      P.push(q.x,q.y,q.z); AT.push(u,w,wd);
    }
  }
  for(var s2=0;s2<S;s2++)for(var j2=0;j2<A;j2++){var a=s2*(A+1)+j2,b=a+A+1;I.push(a,b,a+1,b,b+1,a+1);}
  var geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  geo.setAttribute('aSh',new THREE.Float32BufferAttribute(AT,3));
  geo.setIndex(I); geo.computeVertexNormals();
  var u={uGrow:{value:0},uTail:{value:0},uOp:{value:0},uSeed:{value:o.ph}};
  Object.keys(LQU).forEach(function(k){u[k]=LQU[k];});
  var mat=new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:THREE.DoubleSide,extensions:{derivatives:true},
    vertexShader:['attribute vec3 aSh;uniform float uTime,uSeed;varying vec3 vSh,vWP,vWN;',
      'void main(){vec3 p=position;float e=aSh.y-0.5;',
      ' float wv=sin(aSh.x*34.0-uTime*2.4+aSh.y*5.0+uSeed)*0.5+sin(aSh.x*13.0+uTime*1.3+uSeed*2.0)*0.8+sin(aSh.x*71.0-uTime*3.7)*0.18;',
      ' p+=normal*wv*aSh.z*(0.05+0.22*e*e);',          /* ripples travel along the sheet, the free edges move most */
      ' vSh=aSh;vec4 w=modelMatrix*vec4(p,1.0);vWP=w.xyz;vWN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}'].join('\n'),
    fragmentShader:[NOISE,LQ_GLSL,'uniform float uGrow,uTail,uOp,uSeed;varying vec3 vSh,vWP,vWN;',
      'void main(){',
      ' float u=vSh.x,w=vSh.y;',
      ' float n1=fbm(vec2(u*46.0-uTime*0.35+uSeed,w*3.2));',
      ' float n2=vn(vec2(u*150.0-uTime*0.8,w*8.0+uSeed));',
      ' float ed=1.0-abs(w-0.5)*2.0;',
      ' float rag=ed-(n1-0.5)*0.95-(n2-0.5)*0.3;',                              /* irregular, organic edges */
      ' float cov=smoothstep(0.03,0.13,rag);',
      ' float hd=uGrow-u+(n1-0.5)*0.05,tl=u-uTail+(n1-0.5)*0.05;',
      ' cov*=smoothstep(0.0,0.05,hd)*smoothstep(0.0,0.05,tl);',                   /* the leading and trailing ends tear into lobes */
      ' cov*=1.0-step(0.8,n2)*smoothstep(0.2,0.0,min(hd,tl))*0.9;',               /* and small holes open there before it breaks into drops */
      ' cov*=uOp; if(cov<0.01)discard;',
      ' float rim=1.0-smoothstep(0.03,0.3,min(rag,min(hd,tl)*3.0));',             /* surface tension rolls the free edge into a thicker bead */
      ' float th=0.12+0.2*n1+0.68*rim;',
      ' float n3=fbm(vec2(u*18.0-uTime*0.25+uSeed,w*1.6));',
      ' float h=n3*0.08+n1*0.012+sqrt(max(0.0,1.0-rim))*0.04;',
      ' vec3 wn=bumpN(normalize(vWN),vWP,h);',
      ' vec3 col=liquid(wn,vWP,th,0.028,1.35,0.05);',
      ' gl_FragColor=vec4(col,cov);}'].join('\n')});
  var mesh=new THREE.Mesh(geo,mat); mesh.renderOrder=4; mesh.frustumCulled=false; mesh.visible=false; scene.add(mesh);
  var sh={mesh:mesh,u:u,o:o,curve:curve}; SHEETS.push(sh); LIQ.push(mesh); return sh;
}
if(REAL){
  makeSheet(rib1.curve,{segs:420,across:28,w:1.0,twist:0.9,tf:6.0,ph:0.4,wf:8.0,cup:0.5,beads:260,seed:71});
  makeSheet(rib2.curve,{segs:360,across:20,w:0.55,twist:1.2,tf:7.5,ph:2.1,wf:11.0,cup:0.4,beads:140,seed:93});
}

/* ---------- droplets ---------- */
var dropMat=new THREE.MeshPhysicalMaterial({color:K('dropMat',0xd8ea96),roughness:0.0,clearcoat:1,clearcoatRoughness:0.0,transparent:true,opacity:0.26,envMapIntensity:2.2,emissive:0x0a1002,blending:THREE.AdditiveBlending,depthWrite:false});
var dropGeo=new THREE.SphereGeometry(1,14,10);
var FLING=190, CROWN=230;
/* droplets: camera-facing sprites with a highlight, rim and refracted light (spheres read as plastic pills) */
var DR=K('drop',['215,232,175','205,226,165','225,240,190','255,255,235','235,248,170']);
var dropTex=ctex(128,function(g,S){
  var c=S/2,r=S*0.46;
  var f=g.createRadialGradient(c,c,r*0.15,c,c,r);f.addColorStop(0,'rgba('+DR[0]+',0.05)');f.addColorStop(0.8,'rgba('+DR[1]+',0.2)');f.addColorStop(1,'rgba('+DR[2]+',0.3)');
  g.fillStyle=f;g.beginPath();g.arc(c,c,r,0,TAU);g.fill();
  g.strokeStyle='rgba('+DR[3]+',0.2)';g.lineWidth=S*0.016;g.beginPath();g.arc(c,c,r*0.97,0,TAU);g.stroke();
  var cs=g.createRadialGradient(c+r*0.42,c+r*0.45,0,c+r*0.42,c+r*0.45,r*0.5);cs.addColorStop(0,'rgba('+DR[4]+',0.6)');cs.addColorStop(1,'rgba('+DR[4]+',0)');g.fillStyle=cs;g.beginPath();g.arc(c,c,r,0,TAU);g.fill();
  var hl=g.createRadialGradient(c-r*0.38,c-r*0.42,0,c-r*0.38,c-r*0.42,r*0.34);hl.addColorStop(0,'rgba(255,255,255,0.95)');hl.addColorStop(0.5,'rgba(255,255,255,0.35)');hl.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=hl;g.beginPath();g.arc(c,c,r,0,TAU);g.fill();
  g.fillStyle='rgba(255,255,255,0.95)';g.beginPath();g.arc(c-r*0.42,c-r*0.46,r*0.07,0,TAU);g.fill();
},true);
var DU={map:{value:dropTex},uPx:{value:600}};
var dropGeo2=new THREE.BufferGeometry();
dropGeo2.setAttribute('position',new THREE.BufferAttribute(new Float32Array((FLING+CROWN)*3),3));
dropGeo2.setAttribute('aSize',new THREE.BufferAttribute(new Float32Array(FLING+CROWN),1));
var drops=new THREE.Points(dropGeo2,REAL?new THREE.ShaderMaterial({uniforms:Object.assign({uPx:DU.uPx},LQU),transparent:true,depthWrite:false,
  vertexShader:'attribute float aSize;uniform float uPx;varying float vPx;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=max(aSize*uPx/max(-mv.z,0.05),0.0);vPx=gl_PointSize;}',
  /* each drop is a tiny lens: it shows the scene behind it upside down and tinted, with a dark refractive rim and one small highlight */
  fragmentShader:['uniform sampler2D uRefr;uniform vec2 uRes;uniform vec3 uTint;varying float vPx;',
    'void main(){vec2 pc=gl_PointCoord*2.0-1.0;pc.y=-pc.y;float r2=dot(pc,pc);if(r2>1.0)discard;vec3 n=vec3(pc,sqrt(1.0-r2));',
    ' vec2 suv=gl_FragCoord.xy/uRes;vec3 bg=texture2D(uRefr,suv-n.xy*vPx/uRes*1.6).rgb;',
    ' float fr=pow(1.0-n.z,3.0);',
    ' vec3 col=bg*pow(uTint,vec3(1.1));',
    ' col+=mix(uTint,vec3(1.0),0.6)*fr*0.38*smoothstep(-0.4,0.9,n.y);',
    ' col+=vec3(1.0)*pow(max(dot(n,normalize(vec3(-0.45,0.55,0.75))),0.0),90.0)*0.9;',
    ' float aa=1.0-smoothstep(1.0-2.4/max(vPx,1.0),1.0,sqrt(r2));',
    ' gl_FragColor=vec4(col,aa);}'].join('\n')}):new THREE.ShaderMaterial({uniforms:DU,transparent:true,depthWrite:false,
  vertexShader:'attribute float aSize;uniform float uPx;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;gl_PointSize=max(aSize*uPx/max(-mv.z,0.05),0.0);}',
  fragmentShader:'uniform sampler2D map;void main(){vec4 c=texture2D(map,gl_PointCoord);if(c.a<0.01)discard;gl_FragColor=c;}'}));
if(REAL){LIQ.push(drops);SHEETS.forEach(addBeads);}
drops.renderOrder=5; drops.frustumCulled=false; scene.add(drops);
var D=[];
function invGrow(fn,u){var lo=0,hi=1;for(var i=0;i<24;i++){var m=(lo+hi)/2;if(fn(m)<u)lo=m;else hi=m;}return lo;}
var tmpV=new THREE.Vector3(), tmpV2=new THREE.Vector3();
for(var i=0;i<FLING;i++){
  var useR2=R()<0.35, rb=useR2?rib2:rib1, u=0.05+R()*0.9;
  var pos=rb.curve.getPointAt(u); var radial=new THREE.Vector3(pos.x,0,pos.z).normalize();
  var tan=rb.curve.getTangentAt(u);
  var vel=radial.multiplyScalar(0.35+R()*1.15).add(new THREE.Vector3(0,0.15+R()*0.9,0)).addScaledVector(tan,0.25+R()*0.4);
  D.push({o:pos,v:vel,pl:0.45+(invGrow(useR2?grow2:grow1,u)+R()*0.03-0.2)*0.8,k:6+R()*3,g:-1.5,s:0.008+Math.pow(R(),2.2)*0.032,life:1.6+R()*0.8});
}
var PS=0.795;
for(var j=0;j<CROWN;j++){
  var a=j/CROWN*TAU+R()*0.05, spike=j%6===0, r0=0.42+R()*0.08;
  var o=new THREE.Vector3(Math.cos(a)*r0,FLOOR+0.01,Math.sin(a)*r0*0.9);
  var vr=spike?0.35+R()*0.35:0.55+R()*1.3, vu=spike?2.4+R()*0.9:1.0+R()*1.9;
  D.push({o:o,v:new THREE.Vector3(Math.cos(a)*vr,vu,Math.sin(a)*vr*0.9),pl:PS+R()*0.012,k:5.2,g:-3.4,s:spike?0.028+R()*0.022:0.01+Math.pow(R(),2)*0.03,life:2.2,crown:true});
}
var dM=new THREE.Matrix4(), dQ=new THREE.Quaternion(), dS=new THREE.Vector3(), dP=new THREE.Vector3(), UP=new THREE.Vector3(0,1,0), ZERO=new THREE.Matrix4().makeScale(0,0,0);
function updateDrops(p){
  var pa=dropGeo2.attributes.position.array, sa=dropGeo2.attributes.aSize.array, live=0;
  for(var i=0;i<D.length;i++){
    var d=D[i], tau=(p-d.pl)*d.k, cr=REAL&&d.crown, life=cr?0.7:d.life, gg=cr?-7.0:d.g;
    if(tau<=0||tau>life||(cr&&((i&1)||(d.o.z>0.1&&Math.abs(d.o.x)<BW*0.5)))){sa[i]=0;continue;}     /* photoreal landing: half as many drops, real gravity, gone once they land */
    dP.copy(d.o).addScaledVector(d.v,tau); dP.y+=0.5*gg*tau*tau;
    if(REAL&&!d.crown){var ra=sheetRot(d.pl),rc=Math.cos(ra),rs=Math.sin(ra),rx=dP.x;dP.x=rx*rc+dP.z*rs;dP.z=-rx*rs+dP.z*rc;}
    if(d.crown&&dP.y<FLOOR-0.01){sa[i]=0;continue;}
    pa[i*3]=dP.x;pa[i*3+1]=dP.y;pa[i*3+2]=dP.z;
    sa[i]=d.s*(REAL?(d.crown?1.05:1.1):1.7)*(1-seg(tau,life*0.75,life)); live++;
  }
  drops.visible=live>0;
  dropGeo2.attributes.position.needsUpdate=true; dropGeo2.attributes.aSize.needsUpdate=true;
}

/* ---------- crown splash (photoreal mode): a real sheet of wine thrown up and out from where the bottle meets the floor ---------- */
var CRW=null;
if(REAL){(function(){
  var NA=192,NV=30,At=[],I=[];
  for(var j=0;j<=NV;j++)for(var i=0;i<=NA;i++)At.push(i/NA*TAU,j/NV);
  for(var j2=0;j2<NV;j2++)for(var i2=0;i2<NA;i2++){var a=j2*(NA+1)+i2,b=a+NA+1;I.push(a,b,a+1,b,b+1,a+1);}
  var geo=new THREE.BufferGeometry();geo.setAttribute('aC',new THREE.Float32BufferAttribute(At,2));geo.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(At.length/2*3),3));geo.setIndex(I);
  var u={uU:{value:0},uOp:{value:0},uR0:{value:BW*0.5+0.05}};Object.keys(LQU).forEach(function(k){u[k]=LQU[k];});
  var mat=new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:THREE.DoubleSide,extensions:{derivatives:true},
    vertexShader:['attribute vec2 aC;uniform float uU,uR0,uTime;varying vec3 vWP,vWN;varying vec2 vC;',
      'float rimN(float t){return 0.5*sin(t*7.0+1.3)+0.3*sin(t*11.0+4.1)+0.22*sin(t*17.0+2.2)+0.12*sin(t*29.0+0.7);}',
      'vec3 P(float t,float v){',
      ' float u=uU;',
      ' float rise=pow(max(sin(3.14159*clamp(u*1.12,0.0,1.0)),0.0),0.7);',     /* thrown up, then gravity pulls it back */
      ' float out1=1.0-pow(1.0-clamp(u*1.5,0.0,1.0),3.0);',                       /* momentum carries it outward */
      ' float fing=1.0+0.3*rimN(t)+0.12*sin(t*23.0+3.0);',
      ' float H=0.66*rise*fing*(1.0+0.15*sin(t*3.0+0.5));',
      ' float lean=0.25+1.1*u;',
      ' float r=uR0+0.62*out1+v*(0.28*out1+lean*H*v*0.8);',
      ' float y=v*H*(1.0-0.25*v*u);',
      ' return vec3(cos(t)*r,'+(FLOOR+0.005).toFixed(3)+'+y,sin(t)*r*0.9);}',
      'void main(){vec3 p=P(aC.x,aC.y);vec3 dt=P(aC.x+0.01,aC.y)-p,dv=P(aC.x,aC.y+0.01)-p;vec3 n=normalize(cross(dv,dt));',
      ' if(dot(n,vec3(p.x,0.0,p.z))<0.0)n=-n;',
      ' vC=aC;vWP=p;vWN=n;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);}'].join('\n'),
    fragmentShader:[NOISE,LQ_GLSL,'uniform float uU,uOp;varying vec3 vWP,vWN;varying vec2 vC;',
      'void main(){float t=vC.x,v=vC.y,u=uU;',
      ' vec2 q=vec2(cos(t),sin(t))*2.2;',
      ' float n1=fbm(q*1.6+vec2(v*3.0,u*2.0)),n2=vn(q*5.0+vec2(v*9.0,0.0));',
      ' float top=1.0-v-(n1-0.5)*0.55-(n2-0.5)*0.25;',                          /* the rim tears into fingers */
      ' float cov=smoothstep(0.0,0.1,top);',
      ' cov*=1.0-step(1.18-u*0.75,n2+v*0.35)*0.95;',                              /* the sheet thins and holes open as it falls */
      ' cov*=uOp;if(cov<0.01)discard;',
      ' float rim=1.0-smoothstep(0.0,0.22,top);',
      ' float th=0.08+0.22*(1.0-v)*(1.0-0.5*u)+0.45*rim;',
      ' vec3 wn=bumpN(normalize(vWN),vWP,n1*0.025+sqrt(max(0.0,1.0-rim))*0.03);',
      ' vec3 col=liquid(wn,vWP,th,0.022,0.95,0.03);',
      ' cov*=smoothstep(0.0,0.12,v+0.02);',                                   /* the foot melts into the wet floor */
      ' gl_FragColor=vec4(col,cov*0.92);}'].join('\n')});
  var m=new THREE.Mesh(geo,mat);m.renderOrder=4.5;m.frustumCulled=false;m.visible=false;scene.add(m);LIQ.push(m);CRW={m:m,u:u};
})();}

/* ---------- fruit (procedural, physically based) ---------- */
function jit(a,sd){return 1+0.022*Math.sin(3*a+0.7+sd)+0.012*Math.sin(7*a+2.1+sd*1.7);}
function maps(size,draw,seed){
  var out={};
  ['color','bump','rough'].forEach(function(mode){var rr=rng(seed);out[mode]=ctex(size,function(g,S){draw(g,S,mode,rr);},mode==='color');});
  return out;
}
function pk(mode,c,b,r){return mode==='color'?c:mode==='bump'?b:r;}
function limeDraw(g,S,mode,r){
  var c=S/2;
  g.fillStyle=pk(mode,'#284e0e','#c4c4c4','#a0a0a0');disc(g,c,c,c);
  g.fillStyle=pk(mode,'#5f8d22','#b8b8b8','#909090');disc(g,c,c,c*0.968);
  g.fillStyle=pk(mode,'#c9d98a','#c8c8c8','#b0b0b0');disc(g,c,c,c*0.948);
  g.fillStyle=pk(mode,'#ecf0cf','#d6d6d6','#cccccc');disc(g,c,c,c*0.93);
  var n=10+(r()*2|0), gap=0.026, bounds=[];
  for(var k=0;k<n;k++){
    var a0=k/n*TAU+gap+(r()-0.5)*0.03,a1=(k+1)/n*TAU-gap,am=(a0+a1)/2; bounds.push(a0-gap);
    if(mode==='color'){var gr=g.createRadialGradient(c,c,c*0.04,c,c,c*0.88);gr.addColorStop(0,'#eef4be');gr.addColorStop(0.35,'#d9ea86');gr.addColorStop(0.8,'#bcd856');gr.addColorStop(1,'#a3c444');g.fillStyle=gr;}
    else g.fillStyle=pk(mode,'',' #6e6e6e'.trim(),'#262626');
    g.beginPath();g.moveTo(c+Math.cos(am)*c*0.09,c+Math.sin(am)*c*0.09);g.arc(c,c,c*0.885,a0,a1);g.closePath();g.fill();
    g.save();g.beginPath();g.moveTo(c+Math.cos(am)*c*0.09,c+Math.sin(am)*c*0.09);g.arc(c,c,c*0.885,a0,a1);g.closePath();g.clip();
    for(var m=0;m<210;m++){
      var rr=c*(0.1+Math.pow(r(),0.8)*0.8),aa=a0+r()*(a1-a0),x=c+Math.cos(aa)*rr,y=c+Math.sin(aa)*rr,L=c*(0.03+r()*0.035),W=c*(0.008+r()*0.008),light=r()<0.55;
      g.save();g.translate(x,y);g.rotate(aa);
      g.fillStyle=light?pk(mode,'rgba(246,251,214,0.38)','rgba(170,170,170,0.55)','rgba(20,20,20,0.6)'):pk(mode,'rgba(132,170,40,0.28)','rgba(80,80,80,0.5)','rgba(60,60,60,0.5)');
      g.beginPath();g.moveTo(-L,0);g.quadraticCurveTo(0,-W*1.6,L,0);g.quadraticCurveTo(0,W*1.6,-L,0);g.fill();
      if(mode==='color'&&r()<0.25){g.fillStyle='rgba(255,255,245,0.55)';disc(g,L*0.3,-W*0.4,W*0.45);}
      g.restore();
    }
    g.restore();
  }
  g.strokeStyle=pk(mode,'rgba(238,242,214,0.95)','#dedede','#c0c0c0');g.lineCap='round';
  for(var q=0;q<bounds.length;q++){g.lineWidth=S*(0.004+r()*0.003);g.beginPath();g.moveTo(c+Math.cos(bounds[q])*c*0.08,c+Math.sin(bounds[q])*c*0.08);g.lineTo(c+Math.cos(bounds[q])*c*0.9,c+Math.sin(bounds[q])*c*0.9);g.stroke();}
  g.fillStyle=pk(mode,'#f0f3dc','#e0e0e0','#c4c4c4');g.beginPath();
  for(var q2=0;q2<=n*2;q2++){var aa2=q2/(n*2)*TAU,rr2=c*(q2%2?0.045:0.1);if(q2===0)g.moveTo(c+Math.cos(aa2)*rr2,c+Math.sin(aa2)*rr2);else g.lineTo(c+Math.cos(aa2)*rr2,c+Math.sin(aa2)*rr2);}g.fill();
}
function rindDraw(g,S,mode,r){
  g.fillStyle=pk(mode,'#386914','#808080','#6c6c6c');g.fillRect(0,0,S,S);
  for(var i=0;i<380;i++){var x=r()*S,y=r()*S,rad=S*(0.03+r()*0.09);var dark=r()<0.5;
    if(mode==='color'){var gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,dark?'rgba(36,74,10,0.35)':'rgba(96,140,36,0.3)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;disc(g,x,y,rad);}}
  for(var j=0;j<7000;j++){var px=r()*S,py=r()*S,pr=S*(0.0015+r()*0.003);
    g.fillStyle=pk(mode,r()<0.5?'rgba(30,60,8,0.55)':'rgba(140,180,70,0.35)','rgba(40,40,40,0.7)','rgba(150,150,150,0.6)');disc(g,px,py,pr);}
}
function shellDraw(g,S,mode,r){
  g.fillStyle=pk(mode,'#45183a','#808080','#8a8a8a');g.fillRect(0,0,S,S);
  for(var i=0;i<300;i++){var x=r()*S,y=r()*S,rad=S*(0.03+r()*0.12),t=r();
    if(mode==='color'){var gr=g.createRadialGradient(x,y,0,x,y,rad);gr.addColorStop(0,t<0.4?'rgba(32,9,26,0.45)':t<0.75?'rgba(112,44,86,0.35)':'rgba(120,60,40,0.3)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;disc(g,x,y,rad);}}
  g.lineCap='round';
  for(var w=0;w<140;w++){var x0=r()*S,y0=r()*S;g.strokeStyle=pk(mode,'rgba(25,6,20,0.35)','rgba(40,40,40,0.6)','rgba(170,170,170,0.4)');g.lineWidth=S*(0.002+r()*0.004);
    g.beginPath();g.moveTo(x0,y0);g.bezierCurveTo(x0+(r()-0.5)*S*0.15,y0+(r()-0.5)*S*0.15,x0+(r()-0.5)*S*0.15,y0+(r()-0.5)*S*0.15,x0+(r()-0.5)*S*0.2,y0+(r()-0.5)*S*0.2);g.stroke();}
  for(var j=0;j<900;j++){g.fillStyle=pk(mode,'rgba(214,180,196,0.45)','rgba(200,200,200,0.5)','rgba(120,120,120,0.5)');disc(g,r()*S,r()*S,S*(0.001+r()*0.002));}
}
function pulpDraw(g,S,mode,r){
  var c=S/2;
  g.fillStyle=pk(mode,'#230a1c','#a0a0a0','#909090');disc(g,c,c,c);
  g.fillStyle=pk(mode,'#5c2a40','#b0b0b0','#a0a0a0');disc(g,c,c,c*0.97);
  if(mode==='color'){var pg=g.createRadialGradient(c,c,c*0.82,c,c,c*0.955);pg.addColorStop(0,'#f2e2b2');pg.addColorStop(0.7,'#efe6cc');pg.addColorStop(1,'#d9c39a');g.fillStyle=pg;}else g.fillStyle=pk(mode,'','#d0d0d0','#c8c8c8');
  disc(g,c,c,c*0.955);
  g.fillStyle=pk(mode,'#d6a83c','#909090','#606060');disc(g,c,c,c*0.84);
  if(mode==='color'){var gr=g.createRadialGradient(c,c,0,c,c,c*0.82);gr.addColorStop(0,'#f4b830');gr.addColorStop(1,'#cf7410');g.fillStyle=gr;}else g.fillStyle=pk(mode,'','#585858','#141414');
  disc(g,c,c,c*0.82);
  for(var i=0;i<120;i++){var a=r()*TAU,rr=Math.sqrt(r())*c*0.78,x=c+Math.cos(a)*rr,y=c+Math.sin(a)*rr,rad=c*(0.05+r()*0.04);
    if(mode==='color'){var sg=g.createRadialGradient(x-rad*0.3,y-rad*0.3,0,x,y,rad);sg.addColorStop(0,'rgba(255,224,120,0.85)');sg.addColorStop(0.7,'rgba(240,160,30,0.5)');sg.addColorStop(1,'rgba(160,70,0,0.0)');g.fillStyle=sg;}
    else g.fillStyle=pk(mode,'','rgba(150,150,150,0.5)','rgba(10,10,10,0.5)');
    disc(g,x,y,rad);}
}
function pineDraw(g,S,mode,r){
  if(mode==='color'){var gr=g.createLinearGradient(0,0,S,0);gr.addColorStop(0,'#f7d667');gr.addColorStop(0.5,'#f0bd3e');gr.addColorStop(1,'#e2a02a');g.fillStyle=gr;}else g.fillStyle=pk(mode,'','#787878','#3a3a3a');
  g.fillRect(0,0,S,S);
  for(var b=0;b<40;b++){var x=r()*S,y=r()*S,rad=S*(0.05+r()*0.12);if(mode==='color'){var jg=g.createRadialGradient(x,y,0,x,y,rad);jg.addColorStop(0,'rgba(255,236,160,0.45)');jg.addColorStop(1,'rgba(255,236,160,0)');g.fillStyle=jg;disc(g,x,y,rad);}}
  for(var i=0;i<900;i++){var x0=r()*S,dx=(r()-0.5)*S*0.06,light=r()<0.5;
    g.strokeStyle=light?pk(mode,'rgba(253,232,150,0.5)','rgba(190,190,190,0.6)','rgba(30,30,30,0.5)'):pk(mode,'rgba(196,128,22,0.35)','rgba(60,60,60,0.55)','rgba(110,110,110,0.5)');
    g.lineWidth=S*(0.001+r()*0.004);g.beginPath();g.moveTo(x0,-4);g.bezierCurveTo(x0+dx,S*0.33,x0-dx,S*0.66,x0+dx*0.5,S+4);g.stroke();}
}
var limeM=maps(1024,limeDraw,11), rindM=maps(512,rindDraw,12), shellM=maps(512,shellDraw,13), pulpM=maps(1024,pulpDraw,14), pineM=maps(512,pineDraw,15);
function rep(set,x,y){var o={};['color','bump','rough'].forEach(function(k){var t=set[k].clone();t.needsUpdate=true;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(x,y);o[k]=t;});return o;}
var rindSide=rep(rindM,5,0.12), rindDome=rep(rindM,3,1.4), shellDome=rep(shellM,2.5,1.2), pineR=rep(pineM,1.6,1.6);
function pbr(set,o){return new THREE.MeshPhysicalMaterial(Object.assign({map:set.color,bumpMap:set.bump,roughnessMap:set.rough,roughness:1,metalness:0},o));}
var limeFlesh=pbr(limeM,{bumpScale:0.012,clearcoat:1,clearcoatRoughness:0.05,emissive:0xffffff,emissiveMap:limeM.color,emissiveIntensity:0.4,envMapIntensity:1.3});
var rindSideMat=pbr(rindSide,{bumpScale:0.008,clearcoat:0.6,clearcoatRoughness:0.18,envMapIntensity:1.1});
var rindDomeMat=pbr(rindDome,{bumpScale:0.008,clearcoat:0.6,clearcoatRoughness:0.18,envMapIntensity:1.1});
var shellMat=pbr(shellDome,{bumpScale:0.02,clearcoat:0.35,clearcoatRoughness:0.35,sheen:new THREE.Color(0x553046),envMapIntensity:0.9});
var pulpMat=pbr(pulpM,{bumpScale:0.014,clearcoat:1,clearcoatRoughness:0.03,emissive:0xffffff,emissiveMap:pulpM.color,emissiveIntensity:0.3,envMapIntensity:1.4});
var pineMat=pbr(pineR,{bumpScale:0.016,clearcoat:0.9,clearcoatRoughness:0.06,emissive:0xffffff,emissiveMap:pineR.color,emissiveIntensity:0.3,envMapIntensity:1.3});
var sacMat=new THREE.MeshPhysicalMaterial({color:0xf4a52a,roughness:0.04,clearcoat:1,clearcoatRoughness:0.02,transparent:true,opacity:0.8,emissive:0x7a3d04,envMapIntensity:2});
var seedMat=new THREE.MeshPhysicalMaterial({color:0x160a05,roughness:0.18,clearcoat:1,clearcoatRoughness:0.05,envMapIntensity:1.6});

/* ---------- photographic fruit surfaces (built from the reference photos) ---------- */
function canv(S){var c=document.createElement('canvas');c.width=c.height=S;return c;}
function texOf(cv,srgb,mirror){var t=new THREE.CanvasTexture(cv);if(srgb)t.encoding=THREE.sRGBEncoding;t.anisotropy=8;if(mirror)t.wrapS=t.wrapT=THREE.MirroredRepeatWrapping;return t;}
function bumpOf(src,contrast){
  var S=src.width,d=src.getContext('2d').getImageData(0,0,S,S).data,o=canv(S),og=o.getContext('2d'),od=og.createImageData(S,S);
  for(var i=0;i<d.length;i+=4){var l=(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])/255,v=cl((l-0.5)*contrast+0.5)*255;od.data[i]=od.data[i+1]=od.data[i+2]=v;od.data[i+3]=255;}
  og.putImageData(od,0,0);return texOf(o,false,false);
}
function gradeCanvas(cv,sat,con){
  var S=cv.width,g=cv.getContext('2d'),im=g.getImageData(0,0,S,S),d=im.data;
  for(var i=0;i<d.length;i+=4){var l=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];
    for(var k=0;k<3;k++){var v=l+(d[i+k]-l)*sat;v=(v-128)*con+128;d[i+k]=v<0?0:v>255?255:v;}}
  g.putImageData(im,0,0);return cv;
}
function limeFaceCanvas(){
  var S=768,c=S/2,cv=canv(S),g=cv.getContext('2d');
  var rg=g.createRadialGradient(c,c,c*0.9,c,c,c);rg.addColorStop(0,'#9fcf2e');rg.addColorStop(0.6,'#6aa21c');rg.addColorStop(1,'#3a6a10');g.fillStyle=rg;disc(g,c,c,c);
  var im=REFI.lime_half;if(!im)return cv;var sc=S*0.99/Math.max(im.width,im.height);
  g.drawImage(im,c-im.width*sc/2,c-im.height*sc/2,im.width*sc,im.height*sc);
  return cv;
}
(function(){
  var lf=gradeCanvas(limeFaceCanvas(),1.25,1.08), lt=texOf(lf,true), lb=bumpOf(lf,2.1);
  limeFlesh.map=lt;limeFlesh.emissiveMap=lt;limeFlesh.bumpMap=lb;limeFlesh.bumpScale=0.02;limeFlesh.roughnessMap=null;limeFlesh.roughness=0.16;limeFlesh.clearcoat=1;limeFlesh.clearcoatRoughness=0.04;limeFlesh.emissiveIntensity=0.85;limeFlesh.needsUpdate=true;
})();

function faceGeo(Rr,prof,sd,sign){
  var g=new THREE.RingGeometry(0.0006,Rr,96,18), ps=g.attributes.position;
  for(var i=0;i<ps.count;i++){var x=ps.getX(i),y=ps.getY(i),d=Math.sqrt(x*x+y*y),a=Math.atan2(y,x),k=jit(sign*a,sd),q=d/Rr;
    ps.setXYZ(i,x*k,y*k,prof(q)+0.0018*Math.sin(x*71+sd)*Math.sin(y*67-sd));}
  g.computeVertexNormals(); return g;
}
function jitterXZ(g,sd,ys){var ps=g.attributes.position;for(var i=0;i<ps.count;i++){var x=ps.getX(i),z=ps.getZ(i),k=jit(Math.atan2(z,x),sd);ps.setXYZ(i,x*k,ps.getY(i)*(ys||1),z*k);}g.computeVertexNormals();return g;}
var SR=0.3,SH=0.05;
var sliceTop=faceGeo(SR,function(q){return 0.007*(1-q*q);},0.3,-1); sliceTop.rotateX(-Math.PI/2); sliceTop.translate(0,SH/2,0);
var sliceBot=faceGeo(SR,function(q){return 0.005*(1-q*q);},0.3,1); sliceBot.rotateX(Math.PI/2); sliceBot.translate(0,-SH/2,0);
var sliceSide=jitterXZ(new THREE.CylinderGeometry(SR,SR,SH,96,1,true),0.3);
var HR=0.29;
var halfDome=jitterXZ(new THREE.SphereGeometry(HR,64,30,0,TAU,0,Math.PI/2),1.1,1.08);
var halfFace=faceGeo(HR,function(q){return 0.006*(1-q*q);},1.1,1); halfFace.rotateX(Math.PI/2);
var PR=0.27;
var passDome=jitterXZ(new THREE.SphereGeometry(PR,64,30,0,TAU,0,Math.PI/2),2.3,0.98);
function passProf(q){return q<0.84?-0.036*(1-Math.pow(q/0.84,2)):0;}
var passFace=faceGeo(PR,passProf,2.3,1); passFace.rotateX(Math.PI/2);
var pineGeo=(function(){
  var W=0.34,H=0.26,Dp=0.22,rad=0.045,g=new THREE.BoxGeometry(W,H,Dp,12,10,10),ps=g.attributes.position,v=new THREE.Vector3(),cc=new THREE.Vector3(),nn=new THREE.Vector3();
  var ix=W/2-rad,iy=H/2-rad,iz=Dp/2-rad;
  for(var i=0;i<ps.count;i++){v.fromBufferAttribute(ps,i);cc.set(cl(v.x,-ix,ix),cl(v.y,-iy,iy),cl(v.z,-iz,iz));nn.subVectors(v,cc);if(nn.lengthSq()>1e-12)nn.normalize();v.copy(cc).addScaledVector(nn,rad);
    var tp=(v.y/H+0.5); v.x*=lerp(1,0.66,tp); v.z*=lerp(1,0.9,tp);
    v.addScaledVector(nn,0.005*Math.sin(v.x*40+v.y*23)*Math.sin(v.z*37-v.y*19));
    ps.setXYZ(i,v.x,v.y,v.z);}
  g.computeVertexNormals(); return g;
})();
var juiceGeo=new THREE.SphereGeometry(1,12,8);
var juiceMat=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:0.0,clearcoat:1,clearcoatRoughness:0.0,transparent:true,opacity:0.22,envMapIntensity:3.5,depthWrite:false});
function addJuice(parent,n,Rr,yfn,sd){var rr=rng(sd);for(var i=0;i<n;i++){var a=rr()*TAU,q=Math.sqrt(rr())*0.78,x=Math.cos(a)*q*Rr,z=Math.sin(a)*q*Rr,s=0.006+rr()*0.011;var m=new THREE.Mesh(juiceGeo,juiceMat);m.position.set(x,yfn(q)+s*0.4,z);m.scale.set(s,s*0.55,s);parent.add(m);}}
var seedGeo=new THREE.SphereGeometry(1,12,8);


/* ---------- photographic fruit: real cut-outs, camera-facing, soft with depth ---------- */
var SPR_H=K('sprH',{lemon_half:0.62,lemon_round:0.56,lemon_stack:0.68,citrus_a:0.5,citrus_b:0.4,granadilla:0.34,pineapple:0.6,grape1:0.24,grape3:0.32,grape_bunch:0.66,lime_half:0.5,pass_a:0.48,pass_b:0.48,pass_c:0.46,pass_d:0.46,pine_chunk:0.52,pine_rosette:0.48,wedge_left:0.6,wedge_mid:0.4,wedge_top:0.36});
var sprTex={}, sprSoft={};
function mkCanvas(w,h){var c=document.createElement('canvas');c.width=Math.max(4,w|0);c.height=Math.max(4,h|0);return c;}
function sharpTexOf(name){
  if(sprTex[name])return sprTex[name];
  var t=new THREE.Texture(REFI[name]);t.premultiplyAlpha=true;t.anisotropy=8;t.minFilter=THREE.LinearMipmapLinearFilter;t.needsUpdate=true;return sprTex[name]=t;
}
function softTexOf(name){
  if(sprSoft[name])return sprSoft[name];
  var im=REFI[name],w=im.width,h=im.height,a=mkCanvas(w/7,h/7),ag=a.getContext('2d');ag.imageSmoothingQuality='high';ag.drawImage(im,0,0,a.width,a.height);
  var b=mkCanvas(w/3,h/3),bg=b.getContext('2d');bg.imageSmoothingQuality='high';bg.drawImage(a,0,0,b.width,b.height);
  var c=mkCanvas(w,h),cg=c.getContext('2d');cg.imageSmoothingQuality='high';cg.drawImage(b,0,0,c.width,c.height);
  var t=new THREE.CanvasTexture(c);t.premultiplyAlpha=true;return sprSoft[name]=t;
}
var sprVS='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
var sprFS=['uniform sampler2D map;uniform float uOp,uGain,uSat,uTintAmt;uniform vec3 uTint;uniform vec2 uTexel,uLight;varying vec2 vUv;',
'void main(){',
' vec4 c=texture2D(map,vUv);',
' float a=smoothstep(0.1,0.9,c.a);',                                /* tightens the cut edge and drops halo pixels */
' vec3 rgb=c.a>0.002?c.rgb/c.a:vec3(0.0);',
' float l=dot(rgb,vec3(0.299,0.587,0.114));',
' a*=1.0-(1.0-smoothstep(0.10,0.30,l))*(1.0-smoothstep(0.55,0.95,c.a));',
' rgb=mix(vec3(l),rgb,uSat);rgb=(rgb-0.45)*1.18+0.45;rgb*=0.96;rgb=mix(rgb,rgb*uTint*1.9,uTintAmt);',                /* colour grade */
' vec2 q=vUv-0.5;float k=dot(normalize(q+vec2(0.0001)),uLight);',
' rgb*=mix(0.86,1.12,k*0.5+0.5);',                                    /* soft key light across the piece */
' float aOut=texture2D(map,vUv+uLight*uTexel*3.5).a;',
' float rim=clamp(c.a-aOut,0.0,1.0);',
' rgb+='+V3(K('sprRim',[0.72,0.95,0.5]))+'*rim*0.3;',                               /* rim light on the edge facing the key */
' float edge=smoothstep(0.0,0.5,c.a)*(1.0-smoothstep(0.5,1.0,c.a));',
' rgb*=1.0-edge*0.06;',                                              /* darken the very edge so no light fringe shows */
' gl_FragColor=vec4(rgb*uGain*a*uOp,a*uOp);}'].join('\n');
function sprMat(tex,op){
  return new THREE.ShaderMaterial({uniforms:{map:{value:tex},uOp:{value:op},uGain:{value:1},uSat:{value:1.24},uTintAmt:{value:0},uTint:{value:new THREE.Vector3(1,1,1)},uTexel:{value:new THREE.Vector2(1/(tex.image?tex.image.width:512),1/(tex.image?tex.image.height:512))},uLight:{value:new THREE.Vector2(-0.55,0.84)}},vertexShader:sprVS,fragmentShader:sprFS,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor});
}
function makeSprite(name,rr){
  var im=REFI[name],H=SPR_H[name]*(0.92+rr()*0.16),W=H*im.width/im.height,g=new THREE.Group(),geo=new THREE.PlaneGeometry(W,H);
  var sm=sprMat(sharpTexOf(name),1),so=sprMat(softTexOf(name),0);
  var TN=K('sprTint',{grape:{sat:1.2,amt:0.32,rgb:[0.60,0.78,0.40]}}),tk=Object.keys(TN).filter(function(k){return name.indexOf(k)>=0;})[0];
  if(tk){var tv=TN[tk];[sm,so].forEach(function(m){if(tv.sat!==undefined)m.uniforms.uSat.value=tv.sat;if(tv.amt!==undefined)m.uniforms.uTintAmt.value=tv.amt;if(tv.rgb)m.uniforms.uTint.value.set(tv.rgb[0],tv.rgb[1],tv.rgb[2]);});} /* the pale grape renders get a deeper green so they read as grapes */
  var a=new THREE.Mesh(geo,sm),b=new THREE.Mesh(geo,so),fl=rr()<0.5?-1:1;
  a.scale.x=b.scale.x=fl;b.position.z=-0.002;a.renderOrder=4.21;b.renderOrder=4.2;g.add(a);g.add(b);
  g.userData={sprite:true,sharp:sm,soft:so,texH:im.height,worldH:H,worldW:W,flip:fl};return g;
}
var fruitSeed=1;

/* ---------- relit 3D fruit (photoreal mode): each cut-out becomes a rounded solid, lit by the studio lights like the bottle and the wine ---------- */
var RELIEF={};
function reliefOf(name){
  if(RELIEF[name])return RELIEF[name];
  var im=REFI[name],iw=im.width,ih=im.height,asp=iw/ih;
  /* 1. volume: distance from the cut edge, rounded into a dome, so a whole berry is nearly as deep as it is wide and a leaf stays thin */
  var GW=asp>=1?84:Math.max(12,Math.round(84*asp)),GH=asp>=1?Math.max(12,Math.round(84/asp)):84;
  var gc=mkCanvas(GW,GH),gg=gc.getContext('2d');gg.drawImage(im,0,0,GW,GH);var gd=gg.getImageData(0,0,GW,GH).data;
  var D=new Float32Array(GW*GH),BIG=1e5,x,y,i;
  for(i=0;i<GW*GH;i++)D[i]=gd[i*4+3]>110?BIG:0;
  function at(x,y){return x<0||y<0||x>=GW||y>=GH?0:D[y*GW+x];}
  for(y=0;y<GH;y++)for(x=0;x<GW;x++){i=y*GW+x;if(!D[i])continue;D[i]=Math.min(D[i],at(x-1,y)+1,at(x,y-1)+1,at(x-1,y-1)+1.414,at(x+1,y-1)+1.414);}
  for(y=GH-1;y>=0;y--)for(x=GW-1;x>=0;x--){i=y*GW+x;if(!D[i])continue;D[i]=Math.min(D[i],at(x+1,y)+1,at(x,y+1)+1,at(x+1,y+1)+1.414,at(x-1,y+1)+1.414);}
  var dmax=0;for(i=0;i<D.length;i++)dmax=Math.max(dmax,D[i]);dmax=Math.max(dmax,1);
  var Hh=new Float32Array((GW+1)*(GH+1));
  for(y=0;y<=GH;y++)for(x=0;x<=GW;x++){var sum=0;for(var oy=-1;oy<=0;oy++)for(var ox=-1;ox<=0;ox++)sum+=at(x+ox,y+oy);var dn=Math.min(sum/4/dmax,1);Hh[y*(GW+1)+x]=1-Math.pow(1-dn,2.6);}   /* rounded, but no cliff at the rim where the photo's edge pixels would stretch */
  var cut=/half|cut/.test(name),depth=0.82*dmax/GH;  /* half-depth in units of the piece's height */
  function sheet(sign){
    var RMf=K('relMat',{}),rmf=Object.keys(RMf).filter(function(k){return name.indexOf(k)>=0;})[0],fz=rmf&&RMf[rmf].fz!==undefined?RMf[rmf].fz:0.28;
    var dz=depth*(cut?(sign>0?fz:0.85):1)*(rmf&&RMf[rmf].depth!==undefined?RMf[rmf].depth:1);   /* thin things (petals) can be kept thin */       /* a cut half has a nearly flat cut face and a rounded back */
    var P=[],UV=[],I=[];
    for(y=0;y<=GH;y++)for(x=0;x<=GW;x++){var bs=sign>0?1:0.955;P.push((x/GW-0.5)*asp*bs,(0.5-y/GH)*bs,sign*Hh[y*(GW+1)+x]*dz);   /* back half tucked inside the front outline: no dark rim peeking out */UV.push(x/GW,1-y/GH);}
    for(y=0;y<GH;y++)for(x=0;x<GW;x++){if(!(at(x,y)||at(x-1,y)||at(x+1,y)||at(x,y-1)||at(x,y+1)))continue;
      var a=y*(GW+1)+x,b=a+GW+1;if(sign>0)I.push(a,b,a+1,b,b+1,a+1);else I.push(a,a+1,b,b,a+1,b+1);}
    var g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));g.setIndex(I);g.computeVertexNormals();return g;
  }
  /* 2. surface: take most of the photo's own lighting out (so the studio lights do the shading), keep its seeds and texture */
  var W=iw,H=ih,cv=mkCanvas(W,H),cx=cv.getContext('2d');cx.drawImage(im,0,0);var id=cx.getImageData(0,0,W,H),d=id.data;
  var sm=mkCanvas(Math.max(4,W/18),Math.max(4,H/18)),sg=sm.getContext('2d');sg.imageSmoothingQuality='high';sg.drawImage(im,0,0,sm.width,sm.height);
  var bl=mkCanvas(W,H),bg=bl.getContext('2d');bg.imageSmoothingQuality='high';bg.drawImage(sm,0,0,W,H);var bd=bg.getImageData(0,0,W,H).data;
  var em=mkCanvas(Math.max(4,W/7),Math.max(4,H/7)),eg=em.getContext('2d');eg.imageSmoothingQuality='high';eg.drawImage(im,0,0,em.width,em.height);
  var eb=mkCanvas(W,H),ebg=eb.getContext('2d');ebg.imageSmoothingQuality='high';ebg.drawImage(em,0,0,W,H);var ed=ebg.getImageData(0,0,W,H).data;
  var RT=K('relTint',{}),rtk=Object.keys(RT).filter(function(k){return name.indexOf(k)>=0;})[0],rt=rtk?RT[rtk]:null;   /* optional per-fruit grade, e.g. deeper plum flesh */
  var lumSum=0,lumN=0;for(i=0;i<W*H;i++){if(d[i*4+3]>200){lumSum+=0.299*d[i*4]+0.587*d[i*4+1]+0.114*d[i*4+2];lumN++;}}var mean=lumSum/Math.max(lumN,1);
  var L=new Float32Array(W*H),A0=new Uint8Array(W*H),A1=new Uint8Array(W*H);
  for(i=0;i<W*H;i++)A0[i]=d[i*4+3];
  for(var pass=0;pass<2;pass++){for(y=0;y<H;y++)for(x=0;x<W;x++){i=y*W+x;A1[i]=Math.min(A0[i],x>0?A0[i-1]:0,x<W-1?A0[i+1]:0,y>0?A0[i-W]:0,y<H-1?A0[i+W]:0);}var tmp=A0;A0=A1;A1=tmp;}
  for(i=0;i<W*H;i++)d[i*4+3]=A0[i];   /* trims thin matte rings left by the cut-out */
  for(i=0;i<W*H;i++){var r=d[i*4],g2=d[i*4+1],b=d[i*4+2],l=0.299*r+0.587*g2+0.114*b,lb=0.299*bd[i*4]+0.587*bd[i*4+1]+0.114*bd[i*4+2];L[i]=l;
    var k=Math.min(1.6,Math.max(0.72,1+(mean/Math.max(lb,8)-1)*0.5));
    var ew=1-Math.max(0,Math.min(1,(ed[i*4+3]/255-0.55)/0.4));ew=ew*ew*(3-2*ew)*0.8;   /* near the cut edge: take the fruit's own colour from just inside, not the dark matte */
    var eL=0.299*ed[i*4]+0.587*ed[i*4+1]+0.114*ed[i*4+2];if(eL>l){r+=(ed[i*4]-r)*ew;g2+=(ed[i*4+1]-g2)*ew;b+=(ed[i*4+2]-b)*ew;}
    r*=k;g2*=k;b*=k;var l2=0.299*r+0.587*g2+0.114*b;r=l2+(r-l2)*0.97;g2=l2+(g2-l2)*0.97;b=l2+(b-l2)*0.97;
    if(rt&&rt.grad){var gl=Math.pow(Math.min(1,(0.299*r+0.587*g2+0.114*b)/(rt.lmax||220)),rt.gam||1),G0=rt.grad[0],G1=rt.grad[1];r=G0[0]+(G1[0]-G0[0])*gl;g2=G0[1]+(G1[1]-G0[1])*gl;b=G0[2]+(G1[2]-G0[2])*gl;}   /* recolour by brightness: keeps the photo's detail, sets the flesh colour */
    else if(rt){var l3=0.299*r+0.587*g2+0.114*b,sa=rt.sat||1,mu=rt.mul||[1,1,1];r=(l3+(r-l3)*sa)*mu[0];g2=(l3+(g2-l3)*sa)*mu[1];b=(l3+(b-l3)*sa)*mu[2];}
    d[i*4]=Math.max(0,Math.min(255,r*0.86));d[i*4+1]=Math.max(0,Math.min(255,g2*0.86));d[i*4+2]=Math.max(0,Math.min(255,b*0.86));
    var al=d[i*4+3]/255,ae=Math.max(0,Math.min(1,(al-0.5)/0.3));ae=ae*ae*(3-2*ae);if(l<40&&al<0.9)ae*=Math.max(0,(l-15)/25);d[i*4+3]=ae*255;}  /* firm cut edge: no dark matte fringe */
  cx.putImageData(id,0,0);
  /* 3. fine relief from the photo: seeds, dimples, drupelets */
  var nc=mkCanvas(W,H),ng=nc.getContext('2d'),nid=ng.createImageData(W,H),nd=nid.data,st=2.2/255;
  for(y=0;y<H;y++)for(x=0;x<W;x++){i=y*W+x;
    var xl=x>0?L[i-1]:L[i],xr=x<W-1?L[i+1]:L[i],yu=y>0?L[i-W]:L[i],ydn=y<H-1?L[i+W]:L[i];
    var nx=-(xr-xl)*st,ny=(ydn-yu)*st,nz=1,ln=Math.sqrt(nx*nx+ny*ny+1);
    nd[i*4]=(nx/ln*0.5+0.5)*255;nd[i*4+1]=(ny/ln*0.5+0.5)*255;nd[i*4+2]=(nz/ln*0.5+0.5)*255;nd[i*4+3]=255;}
  ng.putImageData(nid,0,0);
  var tA=new THREE.CanvasTexture(cv);tA.encoding=THREE.sRGBEncoding;tA.anisotropy=8;
  var tN=new THREE.CanvasTexture(nc);tN.anisotropy=8;
  var isR=/rasp/.test(name),RM=K('relMat',{}),rmk=Object.keys(RM).filter(function(k){return name.indexOf(k)>=0;})[0],rm=rmk?RM[rmk]:{};
  var mat=new THREE.MeshPhysicalMaterial({map:tA,normalMap:tN,normalScale:new THREE.Vector2(isR?0.9:(rm.nrm||0.7),isR?0.9:(rm.nrm||0.7)),roughness:rm.rough!==undefined?rm.rough:(isR?0.5:0.42),metalness:0,
    clearcoat:rm.cc!==undefined?rm.cc:(isR?0.35:0.6),clearcoatRoughness:0.16,alphaTest:0.5,alphaToCoverage:true,envMapIntensity:rm.env!==undefined?rm.env:0.85,
    emissive:new THREE.Color().fromArray(K('fruitSSS',[0.1,0.018,0.026])).multiplyScalar(rm.sss!==undefined?rm.sss:1),emissiveMap:tA});
  mat.onBeforeCompile=function(sh){ /* light passing through the thin edges of the flesh (a cheap subsurface glow) */
    sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n float sssE=1.0-abs(dot(normal,normalize(vViewPosition)));\n totalEmissiveRadiance*=0.35+1.6*sssE*sssE;');
  };
  var matB=mat;
  if(rm.back){matB=mat.clone();matB.color.setRGB(rm.back[0],rm.back[1],rm.back[2]);matB.clearcoat=0.8;matB.roughness=0.32;matB.emissive.multiplyScalar(0.3);matB.onBeforeCompile=mat.onBeforeCompile;}   /* the back of a cut half is skin, not more flesh */
  return RELIEF[name]={front:sheet(1),back:sheet(-1),mat:mat,matB:matB,asp:asp};
}
/* raspberries are built, not photographed: each berry is ~90 glossy drupelets packed on a rounded cone, so every bead catches the light on its own */
var RASP=null;
function raspParts(){
  if(RASP)return RASP;
  var dg=new THREE.SphereGeometry(1,12,9),core=new THREE.SphereGeometry(1,24,18);
  var mat=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:0.3,metalness:0,clearcoat:1.0,clearcoatRoughness:0.05,sheen:new THREE.Color(0x120206),envMapIntensity:1.1,
    emissive:new THREE.Color(0x0e0003)});
  mat.onBeforeCompile=function(sh){ /* light glowing through each juicy bead at its edges */
    sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n float sssE=1.0-abs(dot(normal,normalize(vViewPosition)));\n totalEmissiveRadiance*=0.3+2.2*sssE*sssE;');
  };
  var cm=new THREE.MeshStandardMaterial({color:0x0c0103,roughness:1.0,envMapIntensity:0.04}),bk=new THREE.MeshStandardMaterial({color:0x070306,roughness:0.6,envMapIntensity:0.3});
  var pts=[],N=150,ga=Math.PI*(3-Math.sqrt(5));
  var prof=function(t){return 0.47*Math.pow(Math.sin(Math.PI*(0.1+0.86*t)),0.62);};
  var AT=[0],K0=200;for(var j=1;j<=K0;j++){var ta=0.05+0.95*(j-0.5)/K0;AT.push(AT[j-1]+prof(ta));}   /* beads spread by surface area, so the fat middle is as full as the ends */
  for(var i=0;i<N;i++){
    var u=(i+0.5)/N*AT[K0],j2=1;while(j2<K0&&AT[j2]<u)j2++;var t=0.05+0.95*(j2-1+(u-AT[j2-1])/(AT[j2]-AT[j2-1]))/K0;   /* base (hollow end) to tip */
    var r=prof(t),y=t*1.0-0.5,a=i*ga;
    var dr=(prof(Math.min(1,t+0.01))-prof(Math.max(0,t-0.01)))/0.02;var n=new THREE.Vector3(Math.cos(a),-dr,Math.sin(a)).normalize();
    var jr=Math.sin(i*12.9898)*43758.5453;jr-=Math.floor(jr);var jr2=Math.sin(i*78.233)*12345.678;jr2-=Math.floor(jr2);
    pts.push({p:new THREE.Vector3(Math.cos(a+(jr-0.5)*0.12)*r,y+(jr2-0.5)*0.025,Math.sin(a+(jr-0.5)*0.12)*r).addScaledVector(n,-0.012+jr*0.02),n:n,s:0.088*(0.86+0.3*jr2)*(t>0.9?0.85:1),e:0.85+0.3*jr});
  }
  var bmat=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:0.4,metalness:0,clearcoat:1.0,clearcoatRoughness:0.02,envMapIntensity:0.3,emissive:new THREE.Color(0x020001)});
  return RASP={dg:dg,core:core,mat:mat,cm:cm,bk:bk,bmat:bmat,pts:pts};
}
function makeBerry(size,rr,black){
  var P=raspParts(),g=new THREE.Group(),N=P.pts.length;
  var im=new THREE.InstancedMesh(P.dg,P.mat,N);im.frustumCulled=false;var M=new THREE.Matrix4(),Q=new THREE.Quaternion(),S=new THREE.Vector3(),C=new THREE.Color(),Z=new THREE.Vector3(0,0,1);
  for(var i=0;i<N;i++){var d=P.pts[i];Q.setFromUnitVectors(Z,d.n);S.set(d.s,d.s*d.e,d.s*0.9);M.compose(d.p,Q,S);im.setMatrixAt(i,M);
    var k=rr();if(black)C.setRGB(0.006+0.006*k,0.0015+0.002*k,0.007+0.007*k);else C.setRGB(0.17+0.1*k,0.0025+0.004*k,0.013+0.01*k);im.setColorAt(i,C);}   /* crimson beads, or near-black ones for a blackberry */
  if(black)im.material=P.bmat;
  var core=new THREE.Mesh(P.core,black?P.bk:P.cm);if(black)core.scale.set(0.46,0.53,0.46);else core.scale.set(0.43,0.5,0.43);g.add(core);g.add(im);
  if(black){im.scale.set(1.06,1.0,1.06);g.scale.set(size,size*1.16,size);}else g.scale.setScalar(size);   /* blackberries: fatter beads, a longer, solid berry */
  return g;
}
function makeRaspberry(name,rr){
  var H=SPR_H[name]*(0.92+rr()*0.16),g=new THREE.Group(),n=/trio/.test(name)?3:/pile/.test(name)?6:/heap/.test(name)?5:1,one=n===1?H*0.95:H*0.5;
  var black=/bberry/.test(name);
  for(var i=0;i<n;i++){var b=makeBerry(one*(0.9+rr()*0.2),rr,black);
    if(n>1){var a=i/n*TAU+rr()*0.5,rad=one*(n>3?0.62:0.5);b.position.set(Math.cos(a)*rad,(rr()-0.5)*one*0.5,Math.sin(a)*rad);}
    b.rotation.set(rr()*TAU,rr()*TAU,rr()*TAU);g.add(b);}
  g.userData={berry:true,worldH:n===1?H:H*1.1,worldW:n===1?H*0.8:H*1.1};return g;
}
/* red currants are built too: a sprig of glossy, slightly see-through beads on a thin stem */
var CUR=null;
function makeCurrant(name,rr){
  if(!CUR){var bm=new THREE.MeshPhysicalMaterial({color:0x6e030b,roughness:0.18,metalness:0,clearcoat:1.0,clearcoatRoughness:0.02,envMapIntensity:0.28,emissive:new THREE.Color(0x6a0410)});
    bm.onBeforeCompile=function(sh){sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n float sssE=1.0-abs(dot(normal,normalize(vViewPosition)));\n totalEmissiveRadiance*=0.25+2.4*sssE*sssE;');};   /* light glowing through the rim of each bead */
    CUR={ball:new THREE.SphereGeometry(1,20,14),bm:bm,sm:new THREE.MeshStandardMaterial({color:0x5a6a2a,roughness:0.7,envMapIntensity:0.3})};}
  var H=SPR_H[name]*(0.92+rr()*0.16),g=new THREE.Group(),n=9+Math.floor(rr()*5),bend=(rr()-0.5)*0.5;
  var pts=[];for(var i=0;i<=8;i++){var t=i/8;pts.push(new THREE.Vector3(Math.sin(t*1.4)*H*0.12*(1+bend),H*(0.5-t),Math.sin(t*2.2)*H*0.05));}
  var cv=new THREE.CatmullRomCurve3(pts);g.add(new THREE.Mesh(new THREE.TubeGeometry(cv,24,H*0.008,5,false),CUR.sm));
  for(i=0;i<n;i++){var t=0.12+0.86*i/(n-1),p=cv.getPoint(t),side=(i%2?1:-1),r=H*0.075*(1.05-0.35*t)*(0.9+rr()*0.2);
    var off=new THREE.Vector3(side*(r*1.15),-r*0.4,(rr()-0.5)*r*1.2),b=new THREE.Mesh(CUR.ball,CUR.bm);b.position.copy(p).add(off);b.scale.setScalar(r);g.add(b);
    var st=new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(p,b.position.clone().addScaledVector(off,-0.6)),2,H*0.004,4,false),CUR.sm);g.add(st);}
  g.userData={berry:true,worldH:H,worldW:H*0.45};return g;
}
function makeRelief(name,rr){
  if(/currant/.test(name))return makeCurrant(name,rr);
  if(/rasp|bberry/.test(name)||!REFI[name]||!REFI[name].width)return makeRaspberry(name,rr);
  var rf=reliefOf(name),H=SPR_H[name]*(0.92+rr()*0.16),W=H*rf.asp,g=new THREE.Group(),fl=rr()<0.5?-1:1;
  var a=new THREE.Mesh(rf.front,rf.mat),b=new THREE.Mesh(rf.back,rf.matB||rf.mat);
  [a,b].forEach(function(m){m.scale.set(H*fl,H,H);g.add(m);});
  g.userData={sprite:true,real:true,texH:REFI[name].height,worldH:H,worldW:W,flip:fl};return g;
}
/* ---------- real 3D fruit (licensed models): kiwi and orange wedge, cloned into the tumble once loaded ---------- */
var M3={kiwi:[],orange:[]}, M3SRC={};
function m3Buf(b64){var b=atob(b64),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;}
function m3Norm(obj,target){var bb=new THREE.Box3().setFromObject(obj),sz=bb.getSize(new THREE.Vector3()),c=bb.getCenter(new THREE.Vector3()),mx=Math.max(sz.x,sz.y,sz.z);
  var inner=new THREE.Group();obj.position.sub(c);inner.add(obj);inner.scale.setScalar(target/mx);var wrap=new THREE.Group();wrap.add(inner);return wrap;}
function m3Fill(type){if(!M3SRC[type])return;for(var i=0;i<M3[type].length;i++)M3[type][i].add(M3SRC[type].clone(true));}
function makeModelFruit(type){var g=new THREE.Group();M3[type].push(g);if(M3SRC[type])g.add(M3SRC[type].clone(true));return g;}
function loadModels(){
  var D=window.M3DDATA; if(!D)return;
  try{
    var txt=atob(D.orangeObj).split('\n'),V=[],T=[],N=[],pos=[],uv=[],nor=[];
    function vi(t,n,a){var q=t.split('/');var v=V[+q[0]-1];pos.push(v[0],v[1],v[2]);var u=q[1]?T[+q[1]-1]:[0,0];uv.push(u[0],u[1]);var nn=q[2]?N[+q[2]-1]:[0,1,0];nor.push(nn[0],nn[1],nn[2]);}
    for(var i=0;i<txt.length;i++){var l=txt[i].trim().split(/\s+/);
      if(l[0]==='v')V.push([+l[1],+l[2],+l[3]]);else if(l[0]==='vt')T.push([+l[1],+l[2]]);else if(l[0]==='vn')N.push([+l[1],+l[2],+l[3]]);
      else if(l[0]==='f'){var f=l.slice(1);for(var k=1;k<f.length-1;k++){vi(f[0]);vi(f[k]);vi(f[k+1]);}}}
    var geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
    var imD=new Image(),imN=new Image(),tD=new THREE.Texture(imD),tN=new THREE.Texture(imN);tD.encoding=THREE.sRGBEncoding;tD.anisotropy=4;
    var left=2,done=function(){if(--left)return;var cv=document.createElement('canvas');cv.width=imD.width;cv.height=imD.height;var cx=cv.getContext('2d');cx.drawImage(imD,0,0);var id=cx.getImageData(0,0,cv.width,cv.height),d=id.data,an=26*Math.PI/180,co=Math.cos(an),si=Math.sin(an);
      var m=[0.213+co*0.787-si*0.213,0.715-co*0.715-si*0.715,0.072-co*0.072+si*0.928,0.213-co*0.213+si*0.143,0.715+co*0.285+si*0.140,0.072-co*0.072-si*0.283,0.213-co*0.213-si*0.787,0.715-co*0.715+si*0.715,0.072+co*0.928+si*0.072];
      for(var q=0;q<d.length;q+=4){var r=d[q],g=d[q+1],bb=d[q+2];d[q]=Math.min(255,m[0]*r+m[1]*g+m[2]*bb);d[q+1]=Math.min(255,m[3]*r+m[4]*g+m[5]*bb);d[q+2]=Math.min(255,m[6]*r+m[7]*g+m[8]*bb);var L=0.299*d[q]+0.587*d[q+1]+0.114*d[q+2];d[q]=Math.max(0,Math.min(255,(L+(d[q]-L)*1.45)*0.92));d[q+1]=Math.max(0,Math.min(255,(L+(d[q+1]-L)*1.45)*0.92));d[q+2]=Math.max(0,Math.min(255,(L+(d[q+2]-L)*1.45)*0.92));}
      cx.putImageData(id,0,0);tD.image=cv;tD.needsUpdate=true;tN.needsUpdate=true;
      var mat=new THREE.MeshStandardMaterial({map:tD,normalMap:tN,normalScale:new THREE.Vector2(1,1),roughness:0.5,metalness:0,envMapIntensity:0.7,side:THREE.DoubleSide});
      var mesh=new THREE.Mesh(geo,mat);mesh.frustumCulled=false;M3SRC.orange=m3Norm(mesh,0.56);m3Fill('orange');};
    imD.onload=imN.onload=done;imD.src=D.orangeD;imN.src=D.orangeN;
  }catch(e){if(window.console)console.warn('orange model',e);}
}
function makeFruit(type){
  if(type==='orange3d')return makeModelFruit('orange');
  var g=new THREE.Group(); fruitSeed++;
  if(SPR_H[type]){return REAL?makeRelief(type,rng(fruitSeed*29)):makeSprite(type,rng(fruitSeed*29));}
  if(type==='slice'){
    g.add(new THREE.Mesh(sliceTop,limeFlesh));g.add(new THREE.Mesh(sliceBot,limeFlesh));g.add(new THREE.Mesh(sliceSide,rindSideMat));
    addJuice(g,9,SR,function(q){return SH/2+0.007*(1-q*q);},fruitSeed*31);
    return g;
  }
  if(type==='half'){g.add(new THREE.Mesh(halfDome,rindDomeMat));var f=new THREE.Mesh(halfFace,limeFlesh);g.add(f);
    var jg=new THREE.Group();jg.rotation.x=Math.PI;g.add(jg);addJuice(jg,9,HR,function(q){return 0.006*(1-q*q);},fruitSeed*17);return g;}
  if(type==='passion'){
    g.add(new THREE.Mesh(passDome,shellMat));g.add(new THREE.Mesh(passFace,pulpMat));
    var fl=new THREE.Group(); fl.rotation.x=Math.PI/2; g.add(fl);
    var N=0, sacs=new THREE.InstancedMesh(seedGeo,sacMat,N), seeds=new THREE.InstancedMesh(seedGeo,seedMat,N), rr=rng(fruitSeed*7), M4=new THREE.Matrix4(), Q=new THREE.Quaternion(), E=new THREE.Euler(), Pp=new THREE.Vector3(), Sc=new THREE.Vector3();
    for(var i=0;i<N;i++){var a=rr()*TAU,q=Math.sqrt(rr())*0.74,x=Math.cos(a)*q*PR,y=Math.sin(a)*q*PR,z=passProf(q);
      E.set((rr()-0.5)*0.4,(rr()-0.5)*0.4,rr()*TAU);Q.setFromEuler(E);
      Pp.set(x,y,z+0.004);Sc.set(0.034,0.025,0.016);M4.compose(Pp,Q,Sc);sacs.setMatrixAt(i,M4);
      Pp.set(x,y,z+0.008);Sc.set(0.015,0.011,0.008);M4.compose(Pp,Q,Sc);seeds.setMatrixAt(i,M4);}
    fl.add(sacs);fl.add(seeds);
    g.scale.setScalar(0.92); return g;
  }
  g.add(new THREE.Mesh(pineGeo,pineMat));
  addJuice(g,3,0.11,function(){return 0.13;},fruitSeed*13);
  return g;
}
var order=K('order',['lemon_half','pass_a','grape_bunch','granadilla','orange3d','lemon_round','lemon_round','lime_half','lemon_half','lime_half','pass_c','lemon_half','grape_bunch','orange3d','granadilla','lemon_round','lime_half','lime_half','lemon_half','pass_a','lemon_half','grape_bunch','orange3d','granadilla','lemon_round','lemon_round','lime_half','lemon_half','lime_half','pass_c','orange3d']);
/* where the fruit comes to rest on the floor around the bottle (x, z, yaw) */
var SLOTS=[{x:-1.55,z:0.25,yaw:0.5,s:1.1},{x:-1.0,z:0.7,yaw:-0.6,s:1.0},{x:-0.5,z:0.95,yaw:1.1,s:1.15},{x:0.12,z:0.82,yaw:-0.3,s:0.95},{x:0.62,z:1.0,yaw:0.8,s:1.1},{x:1.15,z:0.6,yaw:-1.0,s:1.0},{x:1.7,z:0.05,yaw:0.4,s:1.1},{x:-1.95,z:-0.35,yaw:-0.8,s:1.0},{x:2.05,z:-0.4,yaw:0.9,s:1.05},{x:-1.1,z:-0.7,yaw:0.2,s:1.0},{x:1.05,z:-0.7,yaw:-0.5,s:1.1},{x:0.0,z:-1.0,yaw:1.4,s:1.0}];
var SETTLE=[]; /* no fruit rests on the floor any more: every piece flies out before the bottle lands (was [3,5,6,7,9,11,12,14,16,19,21,23]) */
var shadowTex=ctex(128,function(g,S){var gr=g.createRadialGradient(S/2,S/2,0,S/2,S/2,S/2);gr.addColorStop(0,'rgba(0,0,0,0.95)');gr.addColorStop(0.55,'rgba(0,0,0,0.45)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,S,S);},false);
var F=[];
loadModels();
for(var f=0;f<order.length;f++){
  var m=makeFruit(order[f]); scene.add(m);
  var near=R()<0.25, si=SETTLE.indexOf(f), slot=si>=0?SLOTS[si]:null;
  var fe={m:m,
    cloud:new THREE.Vector3((R()*2-1)*(near?2.2:3.8),-1.1+R()*3.4,near?0.8+R()*1.8:-2.4+R()*4),
    spin:new THREE.Vector3(R()*2-1,R()*2-1,R()*2-1),
    e0:new THREE.Euler(R()*TAU,R()*TAU,R()*TAU),
    ang:R()*TAU, rad:1.05+R()*0.9, oy:-1.2+R()*3.0, d:R()*0.08, d2:R()*0.06,
    s0:(near?1.1:1.0)*(0.85+R()*0.3), slot:slot, dl:R()*0.03, dd:R()*0.02, bob:R()*TAU, ground:0, flatQ:null, shadow:null};
  if(slot&&m.userData.sprite){
    fe.flatQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2+0.32,slot.yaw,0,'YXZ'));
    var sh=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:0}));
    sh.rotation.x=-Math.PI/2;sh.renderOrder=3.5;sh.visible=false;scene.add(sh);fe.shadow=sh;
  }
  F.push(fe);
}
var qA=new THREE.Quaternion(),eT=new THREE.Euler(),vA=new THREE.Vector3(),vB=new THREE.Vector3(),vS=new THREE.Vector3();
function orbitAt(fr,p,t,out){
  var vtx=eIO(seg(p,0.14+fr.d,0.46+fr.d)), th=fr.ang+p*7.5+t*0.05, orbR=fr.rad*(1-0.15*vtx);
  vA.copy(fr.cloud); vA.y+=Math.sin(t*0.55+fr.bob)*0.06; vA.x+=Math.cos(t*0.4+fr.bob)*0.04;
  vB.set(Math.cos(th)*orbR,fr.oy+Math.sin(t*0.7+fr.bob)*0.05,Math.sin(th)*orbR*0.9);
  out.lerpVectors(vA,vB,vtx);
  return lerp(fr.s0,0.85,vtx);
}
function updateFruit(p,t){
  for(var i=0;i<F.length;i++){
    var fr=F[i], m=fr.m, sc=orbitAt(fr,p,t,m.position), ground=0;
    var spinT=p*6+t*0.22;
    eT.set(fr.e0.x+fr.spin.x*spinT,fr.e0.y+fr.spin.y*spinT,fr.e0.z+fr.spin.z*spinT); qA.setFromEuler(eT);
    if(fr.slot){
      /* after the bottle lands the fruit drops, bounces once and comes to rest on the floor */
      var td0=PS+0.004+fr.dl, td1=td0+0.05+fr.dd, u=seg(p,td0,td1);
      if(u>0){
        var sc0=orbitAt(fr,td0,t,vS), e=eO(u);
        m.position.x=lerp(vS.x,fr.slot.x,e); m.position.z=lerp(vS.z,fr.slot.z,e);
        m.position.y=lerp(vS.y,FLOOR+0.035,u*u)+(u>=1?0.05*Math.exp(-(p-td1)*70)*Math.abs(Math.sin((p-td1)*260)):0);
        sc=lerp(sc0,fr.slot.s*1.45,e); ground=u;
      }
      m.visible=true;
    }else{
      var ab=eIO(seg(p,0.34+fr.d2,0.54+fr.d2)), dirx=m.position.x>=0?1:-1;
      m.position.x+=dirx*ab*7; m.position.y+=ab*2.2; m.position.z+=ab*5;   /* flies out and past the camera */
      sc*=lerp(1,1.5,ab); m.visible=ab<0.985;
    }
    if(m.userData.sprite){
      fr.roll=fr.e0.z*0.35+fr.spin.z*(p*1.1+t*0.05);
      var cq=Math.cos(fr.e0.y+fr.spin.y*(p*4+t*0.18)); fr.ax=1;
      fr.ground=ground;
    }else m.quaternion.copy(qA);
    fr.sc=Math.max(sc,0.0001); m.scale.setScalar(fr.sc);
  }
}

/* ---------- photographic water (splash plates keyed from the reference photos) ---------- */
var plateVS='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
var plateFS=['uniform sampler2D map;uniform float uReveal,uTail,uAmt,uTime,uFlip,uMode,uBright,uLo;uniform vec3 uTint;varying vec2 vUv;',NOISE,
'void main(){',
' vec2 uv=vUv; if(uFlip>0.5)uv.x=1.0-uv.x;',
' vec2 w=vec2(fbm2(uv*4.0+vec2(uTime*0.11,0.0)),fbm2(uv*4.0+vec2(5.0,uTime*0.09)))-0.5;',
' vec3 c=texture2D(map,uv+w*0.012).rgb;',
' float l=dot(c,vec3(0.299,0.587,0.114));',
' vec2 q=vUv-vec2(0.5);',
' float field=mix(atan(q.y,q.x)/6.2831853+0.5,vUv.y,uMode);',
' field=field*0.78+fbm2(vUv*5.0)*0.22;',
' float f1=uReveal*1.2-0.1, f2=uTail*1.2-0.1;',
' float vis=(1.0-smoothstep(f1-0.03,f1+0.03,field))*smoothstep(f2-0.03,f2+0.03,field);',
' l=smoothstep(uLo,0.95,l);',
' float a=smoothstep(0.08,0.55,l)*vis*uAmt*mix(1.0,0.8,smoothstep(0.5,0.95,l));',
' vec3 col=uTint*(0.03+pow(l,1.5)*1.25)*uBright+vec3(1.0,1.0,0.92)*pow(l,3.0)*0.34*uBright;',
' float edge=smoothstep(0.0,0.16,vUv.x)*smoothstep(1.0,0.84,vUv.x)*smoothstep(0.0,0.16,vUv.y)*smoothstep(1.0,0.84,vUv.y);',
' a*=edge; if(a<0.003)discard; gl_FragColor=vec4(col,a);}'].join('\n');
var plates=[];
function makePlate(name,w,h,o){
  var t=new THREE.Texture(REFI[name]); t.needsUpdate=true; t.anisotropy=8; t.minFilter=THREE.LinearMipmapLinearFilter;
  var u={map:{value:t},uReveal:{value:0},uTail:{value:0},uAmt:{value:o.amt},uTime:U.time,uFlip:{value:o.flip?1:0},uMode:{value:o.mode||0},uBright:{value:o.bright||1},uLo:{value:o.lo||0.13},uTint:{value:new THREE.Color(o.tint||K('plate',0xe3f29a))}};
  var m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.ShaderMaterial({uniforms:u,vertexShader:plateVS,fragmentShader:plateFS,transparent:true,depthWrite:false}));
  m.position.set(o.x,o.y,o.z); m.renderOrder=o.order; m.frustumCulled=false; m.visible=false;
  scene.add(m); var pl={m:m,u:u,roll:o.roll||0,base:new THREE.Vector3(o.x,o.y,o.z),s:1,b0:o.bright||1}; plates.push(pl); return pl;
}
/* swirl around the bottle: one behind, one in front (the bottle sits inside the vortex) */
function updatePlates(){}


/* ---------- footage layer: real filmed water and fruit on black, scrubbed by scroll ---------- */
var FOOT_META={plunge:{cols:8,rows:6,n:48,tw:512,th:288},sweep:{cols:12,rows:4,n:48,tw:288,th:512},burst:{cols:12,rows:4,n:43,tw:288,th:512},crown:{cols:10,rows:7,n:66,tw:400,th:225},slices:{cols:18,rows:4,n:62,tw:216,th:384}};
var footVS='varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
var footFS=['uniform sampler2D map;uniform vec2 uGrid,uTile;uniform float uF,uN,uOp,uGain,uLo,uFlip,uHue,uSolid;varying vec2 vUv;',
'vec3 samp(float i){float col=mod(i,uGrid.x),row=floor(i/uGrid.x);vec2 uv=vUv;if(uFlip>0.5)uv.x=1.0-uv.x;vec2 ins=vec2(0.5)/uTile;uv=clamp(uv,ins,1.0-ins);',
'  return texture2D(map,vec2((col+uv.x)/uGrid.x,1.0-(row+1.0-uv.y)/uGrid.y)).rgb;}',
'void main(){',
' float i0=floor(uF),i1=min(i0+1.0,uN-1.0);',
' vec3 c=mix(samp(i0),samp(i1),fract(uF));',
' float yel=clamp((min(c.r,c.g)-c.b)*3.0,0.0,1.0)*smoothstep(0.55,0.95,c.r/max(c.g,0.001));',
' c.r*=mix(1.0,0.72,yel*uHue);',
' float l=dot(c,vec3(0.299,0.587,0.114));',
' float k=smoothstep(uLo,uLo+mix(0.3,0.12,uSolid),l);',
' float e=smoothstep(0.0,0.08,vUv.x)*smoothstep(1.0,0.92,vUv.x)*smoothstep(0.0,0.08,vUv.y)*smoothstep(1.0,0.92,vUv.y);',
' gl_FragColor=vec4(c*uGain*k*e*uOp,mix(1.0,k*e*uOp,uSolid));}'].join('\n');
var footTex={}, FP=[];
function footTexOf(name){if(footTex[name])return footTex[name];var t=new THREE.Texture(REFI['atl_'+name]);t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return footTex[name]=t;}
function makeFoot(name,w,o){
  var M=FOOT_META[name]; if(!REFI['atl_'+name])return null;
  var h=w*M.th/M.tw;
  var u={map:{value:footTexOf(name)},uGrid:{value:new THREE.Vector2(M.cols,M.rows)},uTile:{value:new THREE.Vector2(M.tw,M.th)},uF:{value:0},uN:{value:M.n},uOp:{value:0},uGain:{value:o.gain||1},uLo:{value:o.lo||0.07},uFlip:{value:o.flip?1:0},uHue:{value:o.hue?1:0},uSolid:{value:o.solid?1:0}};
  var m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.ShaderMaterial(Object.assign({uniforms:u,vertexShader:footVS,fragmentShader:footFS,transparent:true,depthWrite:false},o.solid?{blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor}:{blending:THREE.AdditiveBlending})));
  m.position.set(o.x,o.y,o.z);m.renderOrder=o.order;m.frustumCulled=false;m.visible=false;scene.add(m);
  var f={m:m,u:u,n:M.n,base:new THREE.Vector3(o.x,o.y,o.z),a:o.a,b:o.b,f0:o.f0||0,f1:o.f1===undefined?M.n-1:o.f1,amt:o.amt,fi:o.fi,fo:o.fo,roll:o.roll||0,ps:o.ps||1,dx:o.dx||0};
  FP.push(f);return f;
}
var lite=window.innerWidth<760;
/* plunge (lemons and limes underwater) tried and removed: the footage fruit ghosted next to the sharper photo fruit */
/* the scroll-long water streaks (sweep footage) were removed: mid-sweep frames read as smeared strokes next to the sharp fruit */
if(K('crownFoot',true)&&!REAL)makeFoot('crown',6.0,{x:0.0,y:FLOOR+1.0,z:0.35,order:4.9,a:PS,b:PS+0.14,fi:[PS-0.005,PS+0.01],fo:[PS+0.11,PS+0.17],amt:1.0,gain:1.35});
/* ---------- real water (licensed 2K renders with transparency): vortex, splashes and crown, always behind the bottle ---------- */
var WS=[];
function makeWater(name,w,o){
  var im=REFI['wtr_'+name]; if(!im||REAL)return;
  var src=im;
  if(o.cut){ /* keep only the splash itself: a soft oval round the crown, everything else (the flat water disc) is rubbed out */
    var cv=document.createElement('canvas'); cv.width=im.width; cv.height=im.height; var cx=cv.getContext('2d'); cx.drawImage(im,0,0);
    var rx=cv.width*o.cut[2], ry=cv.height*o.cut[3];
    cx.globalCompositeOperation='destination-in'; cx.save(); cx.translate(cv.width*o.cut[0],cv.height*o.cut[1]); cx.scale(1,ry/rx);
    var gr=cx.createRadialGradient(0,0,0,0,0,rx); gr.addColorStop(0,'rgba(0,0,0,1)'); gr.addColorStop(0.78,'rgba(0,0,0,1)'); gr.addColorStop(1,'rgba(0,0,0,0)');
    cx.fillStyle=gr; cx.fillRect(-rx,-rx,2*rx,2*rx); cx.restore(); src=cv;
  }
  var t=new THREE.Texture(src); t.needsUpdate=true; t.anisotropy=4; t.minFilter=THREE.LinearMipmapLinearFilter;
  /* clear water only shows as bright edges and highlights, so the shader keeps those and drops the grey in between (that grey is what made it look like fog) */
  var mat=new THREE.ShaderMaterial({uniforms:{map:{value:t},uOp:{value:0},uGain:{value:o.gain||1},uTint:{value:new THREE.Color(o.tint===undefined?0xffffff:o.tint)}},
    vertexShader:'varying vec2 vUv;varying float vY;void main(){vUv=uv;vY=(modelMatrix*vec4(position,1.0)).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'uniform sampler2D map;uniform float uOp,uGain;uniform vec3 uTint;varying vec2 vUv;varying float vY;void main(){vec4 c=texture2D(map,vUv);c.a*=smoothstep('+(FLOOR-0.15).toFixed(2)+','+(FLOOR+0.65).toFixed(2)+',vY);float l=dot(c.rgb,vec3(0.299,0.587,0.114));float k=pow(clamp(l,0.0,1.0),2.0);vec3 col=uTint*(0.07+1.5*k)*c.a*uGain*uOp;gl_FragColor=vec4(col,1.0);}',
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  var m=new THREE.Mesh(new THREE.PlaneGeometry(w,w),mat); m.position.set(o.x,o.y,o.z); m.renderOrder=o.order||2.6; m.frustumCulled=false; m.visible=false; scene.add(m);
  WS.push({m:m,o:o,roll:0});
}
var WT=K('water',0xd8efb0);
/* the story in water: a vortex winds round the bottle as it forms, splashes follow the fruit as it is thrown out, then one big burst and a crown when the bottle lands */
makeWater('v2',4.9,{x:0.1,y:0.0,z:-0.9,order:2.55,a:0.29,b:0.78,fi:[0.29,0.40],fo:[0.67,0.775],amt:0.55,gain:1.5,tint:WT,s0:0.65,s1:1.1,r0:0.4,r1:-1.2});
makeWater('v1',3.7,{x:0.0,y:0.1,z:-0.45,order:2.6,a:0.28,b:0.775,fi:[0.28,0.37],fo:[0.65,0.77],amt:0.75,gain:1.6,tint:WT,s0:0.6,s1:1.05,r0:-0.3,r1:1.5});
/* removed: makeWater('s3',3.4,{x:1.3,y:0.9,z:-0.8,order:2.65,a:0.40,b:0.57,fi:[0.40,0.44],fo:[0.50,0.57],amt:0.5,gain:1.5,tint:WT,s0:0.4,s1:1.15,r0:0.9,r1:0.3}); */
/* removed: makeWater('s2',3.2,{x:-1.5,y:0.3,z:-1.0,order:2.65,a:0.44,b:0.60,fi:[0.44,0.48],fo:[0.53,0.60],amt:0.45,gain:1.5,tint:WT,s0:0.4,s1:1.2,r0:0.4,r1:-0.2}); */
makeWater('s1',5.4,{x:0.0,y:FLOOR+1.15,z:-0.7,order:2.65,a:PS-0.004,b:PS+0.10,fi:[PS-0.004,PS+0.006],fo:[PS+0.04,PS+0.105],amt:0.85,gain:1.6,tint:WT,s0:0.3,s1:1.3,r0:0.1,r1:0.4});
makeWater('s2',4.2,{x:0.5,y:FLOOR+0.8,z:-0.5,order:2.6,a:PS-0.002,b:PS+0.09,fi:[PS-0.002,PS+0.008],fo:[PS+0.035,PS+0.095],amt:0.6,gain:1.5,tint:WT,s0:0.3,s1:1.15,r0:2.3,r1:2.7});
makeWater('crown',6.6,{x:0.0,y:FLOOR+0.06,z:-0.3,order:2.6,a:PS-0.004,b:PS+0.12,fi:[PS-0.004,PS+0.012],fo:[PS+0.07,PS+0.15],amt:0.8,gain:1.3,tint:WT,s0:0.35,s1:1.1,r0:0,r1:0,cut:[0.476,0.50,0.17,0.15],baseOff:0.075,w:6.6});
function updateWater(p){
  var port=camera.aspect<1;
  for(var i=0;i<WS.length;i++){var q=WS[i],o=q.o,u=seg(p,o.a,o.b);
    var op=o.amt*seg(p,o.fi[0],o.fi[1])*(1-seg(p,o.fo[0],o.fo[1]));
    q.m.visible=op>0.003; q.m.material.uniforms.uOp.value=op;
    var sc=lerp(o.s0,o.s1,eO(u))*(port?0.75:1); q.m.scale.setScalar(sc);
    q.m.position.set(o.x*(port?0.45:1),o.baseOff!==undefined?o.y+o.baseOff*o.w*sc:o.y,o.z); q.roll=lerp(o.r0,o.r1,u);}
}
function faceWater(){for(var i=0;i<WS.length;i++){var q=WS[i];q.m.quaternion.copy(camera.quaternion);q.m.rotateZ(q.roll);}}
function updateFoot(p){
  var port=camera.aspect<1;
  for(var i=0;i<FP.length;i++){var f=FP[i],pr=seg(p,f.a,f.b),fr=lerp(f.f0,f.f1,pr);
    var op=f.amt*seg(p,f.fi[0],f.fi[1])*(1-seg(p,f.fo[0],f.fo[1]));
    f.u.uF.value=fr;f.u.uOp.value=op;f.m.visible=op>0.003;
    f.m.position.x=f.base.x*(port?0.45:1);f.m.scale.setScalar(port?0.8:1);}
}

/* ---------- smoke, light cone, motes ---------- */
var smoke=[];
for(var k=0;k<18;k++){
  var sm=new THREE.Sprite(new THREE.SpriteMaterial({map:smokeTex,color:K('smoke',0xa7b393),transparent:true,depthWrite:false,opacity:0}));
  sm.position.set((R()*2-1)*3.4,FLOOR+0.2+R()*1.6,-2.2+R()*3.4); var ss=2.6+R()*3.2; sm.scale.set(ss,ss*0.75,1);
  sm.userData={x:sm.position.x,sp:0.02+R()*0.04,rot:(R()*2-1)*0.03,base:0.5+R()*0.5};
  sm.renderOrder=6; scene.add(sm); smoke.push(sm);
}
var coneU={uAmt:{value:0}};
var cone=new THREE.Mesh(new THREE.ConeGeometry(1.75,8,64,1,true),new THREE.ShaderMaterial({uniforms:coneU,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
  vertexShader:'varying vec2 vUv;varying float vF;void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.0);vec3 n=normalize(normalMatrix*normal);vF=abs(dot(n,normalize(-mv.xyz)));gl_Position=projectionMatrix*mv;}',
  fragmentShader:'uniform float uAmt;varying vec2 vUv;varying float vF;void main(){float a=pow(vF,2.2)*mix(0.25,1.0,vUv.y)*uAmt;gl_FragColor=vec4(vec3(1.0,0.97,0.86)*a*0.09,1.0);}'}));
cone.position.set(0.1,FLOOR+4,0.3); cone.renderOrder=7; scene.add(cone);
var MOTES=280, mg=new THREE.BufferGeometry(), mp=new Float32Array(MOTES*3), mseed=[];
for(var q=0;q<MOTES;q++){mp[q*3]=(R()*2-1)*2.6;mp[q*3+1]=FLOOR+R()*4.6;mp[q*3+2]=(R()*2-1)*2.2;mseed.push(R());}
mg.setAttribute('position',new THREE.BufferAttribute(mp,3));
var motes=new THREE.Points(mg,new THREE.PointsMaterial({map:dotTex,color:K('motes',0xe6f4b4),size:0.03,sizeAttenuation:true,transparent:true,opacity:0.5,depthWrite:false,blending:THREE.AdditiveBlending}));
motes.renderOrder=8; scene.add(motes);
if(REAL){motes.material.opacity=0.16;motes.material.size=0.02;}

/* photoreal fruit: pieces never pass through each other (a gentle push apart, worked out fresh each frame so scrolling back gives the same picture) */
var sepV=new THREE.Vector3();
function sepFruit(){
  for(var it=0;it<2;it++)for(var i=0;i<F.length;i++){var a=F[i].m;if(!a.visible)continue;var ra=0.4*Math.max(a.userData.worldW||0.4,a.userData.worldH||0.4)*F[i].sc;
    for(var j=i+1;j<F.length;j++){var b=F[j].m;if(!b.visible)continue;var rb=0.4*Math.max(b.userData.worldW||0.4,b.userData.worldH||0.4)*F[j].sc;
      sepV.subVectors(a.position,b.position);var dd=sepV.length(),mn=ra+rb;if(dd<mn&&dd>1e-4){sepV.multiplyScalar((mn-dd)/dd*0.5);a.position.add(sepV);b.position.sub(sepV);}}}
}
/* weight: each piece's spin follows the scroll through a soft spring, so it carries on turning a moment after the scroll stops */
function realFruit(fq,fm,t,dt,p){
  var k=1-Math.exp(-dt*2.6);
  var tr=fq.roll||0,ty=0.36*Math.sin(fq.e0.y+fq.spin.y*p*5.0+t*0.2*(0.5+Math.abs(fq.spin.y))),tx=0.26*Math.sin(fq.e0.x+fq.spin.x*p*4.0+t*0.16*(0.5+Math.abs(fq.spin.x)));
  if(fq.rS===undefined){fq.rS=tr;fq.yS=ty;fq.xS=tx;}
  fq.rS+=(tr-fq.rS)*k;fq.yS+=(ty-fq.yS)*k;fq.xS+=(tx-fq.xS)*k;
  fm.quaternion.copy(camera.quaternion);fm.rotateZ(fq.rS);fm.rotateY(fq.yS);fm.rotateX(fq.xS);
  fm.scale.setScalar(fq.sc);
}

/* ---------- camera path ---------- */
var wide=true;
var CK=[];
function buildCam(){
  var a=camera.aspect; wide=a>1.05;
  /* closing shot on wide screens: the bottle fills about 70% of the height and sits far enough right to stay clear of the copy, whatever the window shape */
  var Z=wide?7.4:8.6, X=wide?-(0.55+0.09*Math.min(1,Math.max(0,(1.75-a)/0.35)))*Z*Math.tan(18*Math.PI/180)*Math.min(a,2.0):0;
  CK=[
    {t:0.00,p:[0,0.55,7.4],l:[0,0.35,0],r:0.04},
    {t:0.18,p:[0.95,0.42,5.9],l:[0,0.3,0],r:-0.03},
    {t:0.36,p:[1.55,0.25,4.7],l:[0,0.2,0],r:-0.07},
    {t:0.55,p:[0.5,0.85,3.05],l:[0,0.72,0],r:-0.17},
    {t:0.69,p:[-0.65,0.3,3.6],l:[0,0.2,0],r:0.06},
    {t:0.79,p:[0.1,-1.05,4.3],l:[0,-1.05,0],r:0.0},
    {t:0.9,p:[X*0.5,wide?-0.15:-0.45,wide?5.4:8.2],l:[X*0.5,wide?-0.4:-1.0,0],r:0.0},
    {t:1.00,p:[X,wide?0.2:-0.8,wide?Z:11.2],l:[X,wide?-0.25:-2.2,0],r:0.0}
  ];
  /* calmer path: a third of the roll, half the sideways swing on wide screens (a quarter on phones), and on phones the camera
     stays further back so the bottle never fills the screen while it forms and tilts */
  var sx=wide?0.55:0.25, sz=wide?1:1.55;
  for(var ci=0;ci<CK.length;ci++){var ck=CK[ci]; if(ck.t>=0.18&&ck.t<=0.69){ck.p[0]*=sx;ck.p[2]*=sz;ck.r*=0.35;}}
}
function cr(p0,p1,p2,p3,t){var t2=t*t,t3=t2*t;return 0.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t2+(-p0+3*p1-3*p2+p3)*t3);}
var camPos=new THREE.Vector3(), camLook=new THREE.Vector3(), camRoll=0;
function sampleCam(p){
  if(!CK.length)buildCam();
  var n=CK.length, i=0; while(i<n-2&&p>CK[i+1].t)i++;
  var k0=CK[Math.max(i-1,0)],k1=CK[i],k2=CK[i+1],k3=CK[Math.min(i+2,n-1)];
  var u=eIO(seg(p,k1.t,k2.t))*0.35+seg(p,k1.t,k2.t)*0.65;
  camPos.set(cr(k0.p[0],k1.p[0],k2.p[0],k3.p[0],u),cr(k0.p[1],k1.p[1],k2.p[1],k3.p[1],u),cr(k0.p[2],k1.p[2],k2.p[2],k3.p[2],u));
  camLook.set(cr(k0.l[0],k1.l[0],k2.l[0],k3.l[0],u),cr(k0.l[1],k1.l[1],k2.l[1],k3.l[1],u),cr(k0.l[2],k1.l[2],k2.l[2],k3.l[2],u));
  camRoll=cr(k0.r,k1.r,k2.r,k3.r,u);
}

/* ---------- pointer parallax (additive, fine pointers only) ---------- */
var ptr={x:0,y:0,tx:0,ty:0}, finePtr=window.matchMedia('(hover: hover) and (pointer: fine)').matches, lastPtr=0;
if(finePtr){window.addEventListener('pointermove',function(e){var now=performance.now();if(now-lastPtr<16)return;lastPtr=now;ptrAt=now;ptr.tx=(e.clientX/window.innerWidth-0.5);ptr.ty=(e.clientY/window.innerHeight-0.5);},{passive:true});
  window.addEventListener('blur',function(){ptr.tx=ptr.ty=0;});}

/* ---------- frame ---------- */
var P=0, targetP=0, clock=new THREE.Clock(), running=true, visible=true, useLenis=false, lastT=0;
var ptrAt=0; function ptrMoving(){return performance.now()-ptrAt<1200;}
function frame(){
  if(!running||!visible)return;
  var nowRT=performance.now(); if(lastRT){adaptRatio(nowRT-lastRT);} lastRT=nowRT;
  if(Math.abs(targetP-P)<1e-4&&!ptrMoving()){idleFlip^=1;if(idleFlip){lastRT=0;return;}} /* standing still: render every other frame */
  var t=clock.getElapsedTime(); U.time.value=t; var dt=Math.min(Math.max(t-lastT,0),0.1); lastT=t;
  var dbgP=/[?&]p=([0-9.]+)/.exec(location.search); if(dbgP){targetP=P=+dbgP[1];} if(window.__P!==undefined){targetP=P=window.__P;} /* capture hook for visual checks */ /* test hook: ?p=0.5 jumps to that point of the story */
  /* time-based damping: same feel at 30, 60 and 120 fps; lighter when Lenis already smooths the wheel */
  P+=(targetP-P)*(1-Math.pow(useLenis?2e-5:1.2e-4,dt)); if(Math.abs(targetP-P)<1e-5)P=targetP;
  var p=P;

  var form=eIO(seg(p,0.26,0.52));
  BU.uForm.value=form;
  var tilt=lerp(-0.2,0,eIO(seg(p,0.6,0.76)));
  var drop=seg(p,0.755,PS); var hover=0.3*(1-drop*drop);
  var settle=p>PS?Math.sin(seg(p,PS,0.83)*Math.PI)*-0.035:0;
  bottle.position.set(0,hover+settle,0);
  bottle.rotation.z=tilt; bottle.rotation.y=Math.sin(t*0.4)*0.035;
  mirror.position.set(0,FLOOR*2-(hover+settle),0.001); mirror.rotation.z=-tilt;
  MU.uOpacity.value=form*(1-cl(hover/0.32))*1.0+form*0.25;
  BU.uSweep.value=(p*1.6+t*0.03)%1;

  var flash=Math.exp(-Math.pow((p-PS)*40,2))*(REAL?0.3:1);
  var spotAmt=0.5+0.5*eO(seg(p,0.52,0.7))+0.5*flash;
  BU.uSpot.value=Math.min(spotAmt,1.2); FU.uSpot.value=spotAmt;
  spot.intensity=lerp(1.8,3.4,cl(spotAmt));
  coneU.uAmt.value=(0.25+0.75*cl(spotAmt)+flash)*(REAL?0.35:1);
  FU.uRip.value=p>PS?(p-PS)*6:0; BU.uRipple.value=p>PS?Math.exp(-(p-PS)*8):0;

  rib1.u.uGrow.value=grow1(p)*1.08; rib2.u.uGrow.value=grow2(p)*1.08;
  rib1.u.uTail.value=eIO(seg(p,0.7,0.8))*1.1-0.06; rib2.u.uTail.value=eIO(seg(p,0.71,0.8))*1.1-0.06;
  updateDrops(p);
  updateFruit(p,t);
  if(REAL){
    sepFruit();
    var env=seg(p,0.24,0.32)*(1-seg(p,0.72,0.79)),srot=sheetRot(p);
    SHEETS[0].u.uGrow.value=grow1(p)*1.08; SHEETS[0].u.uTail.value=eIO(seg(p,0.7,0.8))*1.1-0.06;
    SHEETS[1].u.uGrow.value=grow2(p)*1.08; SHEETS[1].u.uTail.value=eIO(seg(p,0.71,0.8))*1.1-0.06;
    for(var si=0;si<SHEETS.length;si++){var shq=SHEETS[si];shq.u.uOp.value=env;shq.mesh.visible=env>0.003&&shq.u.uGrow.value>0.02;shq.mesh.rotation.y=srot;updateBeads(shq);}
    CRW.u.uU.value=seg(p,PS-0.003,PS+0.11); CRW.u.uOp.value=seg(p,PS-0.003,PS+0.006)*(1-seg(p,PS+0.06,PS+0.105)); CRW.m.visible=CRW.u.uOp.value>0.003;
    BU.uCond.value=seg(p,0.5,0.72);
  }
  updatePlates(p,t);
  updateFoot(p);
  updateWater(p);
  var pk2=camera.aspect<1?0.72:1; /* portrait: smaller, closer sheets so the water fills a narrow frame */
  for(var qi=0;qi<plates.length;qi++){var pq=plates[qi];pq.m.scale.multiplyScalar(pk2);pq.m.position.x=pq.base.x*(pk2<1?0.4:1);pq.u.uBright.value=pq.b0*(pk2<1?1.7:1);}

  var smokeAmt=lerp(1,0.55,seg(p,0.6,1))+flash*0.6;
  for(var k=0;k<smoke.length;k++){var sm=smoke[k];sm.position.x=sm.userData.x+Math.sin(t*sm.userData.sp*3)*0.6;sm.material.rotation+=sm.userData.rot*0.016;sm.material.opacity=0.13*sm.userData.base*smokeAmt*(camera.aspect<1?0.5:1)*(REAL?0.3:1);}
  var arr=mg.attributes.position.array;
  for(var q=0;q<MOTES;q++){arr[q*3+1]+=0.0009*(0.4+mseed[q]);if(arr[q*3+1]>FLOOR+4.6)arr[q*3+1]=FLOOR;}
  mg.attributes.position.needsUpdate=true;

  sampleCam(p);
  ptr.x+=(ptr.tx-ptr.x)*0.06; ptr.y+=(ptr.ty-ptr.y)*0.06;
  var hx=Math.sin(t*0.37)*0.018+Math.sin(t*0.91)*0.007, hy=Math.sin(t*0.29+1.3)*0.014+Math.sin(t*0.77)*0.006; /* slow handheld breathing */
  camera.position.set(camPos.x+ptr.x*0.22+hx,camPos.y-ptr.y*0.14+hy,camPos.z);
  camera.up.set(Math.sin(camRoll),Math.cos(camRoll),0);
  camera.lookAt(camLook);
  var fdist=camera.position.length();
  for(var fi=0;fi<F.length;fi++){var fq=F[fi],fm=fq.m;if(!fm.userData.sprite)continue;
    if(fm.userData.real){realFruit(fq,fm,t,dt,p);continue;}
    var gnd=fq.ground||0;
    fm.quaternion.copy(camera.quaternion);fm.rotateZ(fq.roll||0);
    if(gnd>0&&fq.flatQ)fm.quaternion.slerp(fq.flatQ,eIO(gnd));
    fm.scale.set(fq.sc*lerp(fq.ax||1,1,gnd),fq.sc,fq.sc);
    var dcam=fm.position.distanceTo(camera.position),dz=Math.abs(dcam-fdist),bl=cl((dz-0.9)/2.4)*0.95;
    var pxH=fm.userData.worldH*fq.sc/(2*Math.max(dcam,0.1)*Math.tan(camera.fov*Math.PI/360))*renderer.domElement.height;
    bl=Math.max(bl,cl((pxH/fm.userData.texH-1.0)/1.1)*0.9); /* stretched past its real resolution: soft focus instead of a crunchy blow-up */
    bl=Math.min(bl,0.6)*(1-gnd);
    var uo=fm.userData;uo.sharp.uniforms.uOp.value=1;uo.soft.uniforms.uOp.value=Math.min(0.22,bl*1.2);uo.sharp.uniforms.uGain.value=uo.soft.uniforms.uGain.value=1.04-0.22*bl;fm.children[1].visible=bl>0.02;
    /* key light stays upper left on screen whatever the piece's own spin */
    var rl=fq.roll||0,lc=Math.cos(-rl),ls=Math.sin(-rl),lx=(-0.55*lc-0.84*ls)*uo.flip,ly=-0.55*ls+0.84*lc;
    uo.sharp.uniforms.uLight.value.set(lx,ly);uo.soft.uniforms.uLight.value.set(lx,ly);
    if(fq.shadow){var shw=uo.worldW*fq.sc;fq.shadow.position.set(fm.position.x,FLOOR+0.004,fm.position.z);fq.shadow.scale.set(shw*1.5,shw*1.05,1);fq.shadow.material.opacity=0.62*gnd*gnd;fq.shadow.visible=gnd>0.01;}
  }
  for(var fo2=0;fo2<FP.length;fo2++){var fq2=FP[fo2];fq2.m.quaternion.copy(camera.quaternion);fq2.m.rotateZ(fq2.roll);}
  for(var pi=0;pi<plates.length;pi++){var pl=plates[pi];pl.m.quaternion.copy(camera.quaternion);pl.m.rotateZ(pl.roll);}
  faceWater();

  if(REAL){ /* refraction pass: draw everything except the wine into a half-size buffer, which the wine then bends and tints */
    var liqOn=[],anyL=false;for(var li=0;li<LIQ.length;li++){liqOn[li]=LIQ[li].visible;if(liqOn[li])anyL=true;}
    if(anyL){for(li=0;li<LIQ.length;li++)LIQ[li].visible=false;renderer.setRenderTarget(refrRT);renderer.render(scene,camera);renderer.setRenderTarget(null);for(li=0;li<LIQ.length;li++)LIQ[li].visible=liqOn[li];}
  }
  renderer.render(scene,camera);
  tl.time(p);
}

/* ---------- copy choreography (GSAP owns all DOM motion) ---------- */
var tl=gsap.timeline({paused:true,defaults:{ease:'none'}});
tl.to('.b-intro',{autoAlpha:0,y:-30,duration:0.06,ease:eO},0.055)
  .fromTo('.b-nose',{autoAlpha:0,y:26},{autoAlpha:1,y:0,duration:0.06,ease:eO},0.24)
  .to('.b-nose',{autoAlpha:0,y:-18,duration:0.05,ease:eO},0.41)
  .fromTo('.b-palate',{autoAlpha:0,y:26},{autoAlpha:1,y:0,duration:0.06,ease:eO},0.57)
  .to('.b-palate',{autoAlpha:0,y:-18,duration:0.05,ease:eO},0.7)
  .fromTo('.b-final .fx-a',{autoAlpha:0,y:16},{autoAlpha:1,y:0,duration:0.04,ease:eO},0.88)
  .fromTo('.b-final .w',{yPercent:160},{yPercent:0,duration:0.06,stagger:0.014,ease:eO},0.89)
  .fromTo('.b-final .reveal',{autoAlpha:0,y:22},{autoAlpha:1,y:0,duration:0.05,stagger:0.016,ease:eO},0.93)
  .fromTo('#bar',{scaleX:0},{scaleX:1,duration:1,ease:'none'},0);

/* ---------- boot ---------- */
function resize(){
  var w=stage.clientWidth,h=stage.clientHeight; if(!w||!h)return;
  renderer.setSize(w,h,false); camera.aspect=w/h; DU.uPx.value=renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360)); renderer.toneMappingExposure=((w/h)<1?1.7:1.2)*(REAL?0.92:1); if(REAL){renderer.getDrawingBufferSize(RES);refrRT.setSize(Math.max(4,Math.ceil(RES.x*0.7)),Math.max(4,Math.ceil(RES.y*0.7)));} camera.fov=camera.aspect<1?48:36; camera.updateProjectionMatrix(); DU.uPx.value=renderer.domElement.height/(2*Math.tan(camera.fov*Math.PI/360)); buildCam();
}
function start(){
  if(/[?&]shot/.test(location.search))window.__cap=async function(dir,ps,wait){var out=0;for(var i=0;i<ps.length;i++){var p=ps[i];window.__P=p;window.postMessage({p:p,vis:true},'*');await new Promise(function(r){setTimeout(r,wait||900);});await fetch('http://127.0.0.1:8768/',{method:'POST',body:JSON.stringify({dir:dir,name:'p'+String(p).replace('.','')+'.jpg',data:canvas.toDataURL('image/jpeg',0.9)})});out++;}return out;}; /* visual check hook: saves frames to the local review folder */
  bottleTex.needsUpdate=true; if(REAL)buildSil();
  if('scrollRestoration' in history)history.scrollRestoration='manual';
  if(!EMBED)window.scrollTo(0,0);
  root.classList.add('motion');
  resize();
  /* warm-up: compile every shader and upload every texture to the graphics card now, behind the scenes, so nothing hitches the first time a piece of fruit appears */
  try{
    var hid=[]; scene.traverse(function(o){if(o.visible===false){hid.push(o);o.visible=true;}});
    renderer.compile(scene,camera);
    scene.traverse(function(o){var ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];ms.forEach(function(m){for(var k in m){var v=m[k];if(v&&v.isTexture&&renderer.initTexture)renderer.initTexture(v);}});});
    hid.forEach(function(o){o.visible=false;});
  }catch(e){}
  var lenis=null;
  if(EMBED){
    useLenis=true;
    window.addEventListener('wheel',function(e){e.preventDefault();try{parent.postMessage({wheel:[e.deltaX,e.deltaY,e.deltaMode]},'*');}catch(x){}},{passive:false});
    window.addEventListener('message',function(e){var d=e.data; if(!d||typeof d.p!=='number')return; targetP=Math.min(1,Math.max(0,d.p)); visible=!!d.vis;});
    visible=false;
    Array.prototype.forEach.call(document.querySelectorAll('a[href^="#"]'),function(a){a.addEventListener('click',function(ev){ev.preventDefault();var h=a.getAttribute('href'); try{parent.postMessage({go:h},'*');}catch(x){}});});
    try{parent.postMessage({ready:true},'*');}catch(x){}
  } else if(window.Lenis){
    lenis=new Lenis({lerp:0.085,smoothWheel:true}); useLenis=true;
    lenis.on('scroll',ScrollTrigger.update);
    gsap.ticker.add(function(time){lenis.raf(time*1000);});
    gsap.ticker.lagSmoothing(0);
  }
  if(!EMBED)ScrollTrigger.create({trigger:'#scene',start:'top top',end:'bottom bottom',onUpdate:function(s){targetP=s.progress;}});
  ScrollTrigger.refresh();
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){ScrollTrigger.refresh();});
  gsap.ticker.add(frame);
  gsap.fromTo('.b-intro .w',{yPercent:160},{yPercent:0,duration:0.8,stagger:0.06,ease:eO,delay:0.15});
  gsap.fromTo('.b-intro .kicker, .b-intro .cue',{autoAlpha:0,y:12},{autoAlpha:1,y:0,duration:0.6,stagger:0.1,ease:eO,delay:0.45});

  var io=new IntersectionObserver(function(en){visible=en[0].isIntersecting;},{threshold:0});
  if(!EMBED)io.observe(document.getElementById('scene'));
  document.addEventListener('visibilitychange',function(){running=!document.hidden;clock.getDelta();});
  var ro=new ResizeObserver(function(){resize();ScrollTrigger.refresh();}); ro.observe(stage);
  canvas.addEventListener('webglcontextlost',function(e){e.preventDefault();running=false;root.classList.remove('motion');ScrollTrigger.getAll().forEach(function(s){s.kill();});if(lenis)lenis.destroy();});
  window.addEventListener('pagehide',function(){
    running=false; gsap.ticker.remove(frame); io.disconnect(); ro.disconnect(); if(lenis)lenis.destroy();
    scene.traverse(function(o){if(o.geometry)o.geometry.dispose();var ms=o.material?(Array.isArray(o.material)?o.material:[o.material]):[];ms.forEach(function(mm){if(mm.map)mm.map.dispose();mm.dispose();});});
    renderer.dispose();
  });
}
if(img.complete&&img.naturalWidth)start(); else img.addEventListener('load',start,{once:true});
} catch(err) { root.classList.remove('motion'); note('The animation hit an error: '+(err&&err.message?err.message:err)); if(window.console)_ce.call(console,err); } }
})();
