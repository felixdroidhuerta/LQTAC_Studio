// Sound generator: every effect and piece of music is synthesised from a small "recipe" (type, duration, seed, params).
// No samples and nobody else's recordings. The same recipe and seed always give the same sound, so the preview, the
// saved WAV, the MCP and Pack Studio agree. Used from the window, from a Web Worker (source) and from Node.
(function(root){
const factory=function(){
 'use strict';
 const RATE=48000,TAU=Math.PI*2,clamp=(v,a,b)=>v<a?a:v>b?b:v,hz=m=>440*2**((m-69)/12);
 const P=(key,label,min,max,value,step=.01,unit='')=>({key,label,min,max,value,step,unit}),O=(key,label,options,value=options[0][0])=>({key,label,options,value});
 const NOTES=['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'];
 function random(seed){let a=seed>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
 const samples=s=>Math.max(1,Math.round(s*RATE)),buffer=s=>new Float32Array(samples(s));
 // State variable filter whose cutoff can move. mode: 'low', 'band' or 'high'.
 function filter(x,cutoff,q=.7,mode='band'){let a=0,b=0,g=0,a1=0,a2=0,a3=0;const y=new Float32Array(x.length),k=1/q,moving=typeof cutoff==='function';
  for(let i=0;i<x.length;i++){if(!i||moving&&!(i&15)){g=Math.tan(Math.PI*clamp(moving?cutoff(i/x.length):cutoff,15,RATE*.45)/RATE);a1=1/(1+g*(g+k));a2=g*a1;a3=g*a2;}
   const v3=x[i]-b,v1=a1*a+a2*v3,v2=b+a2*a+a3*v3;a=2*v1-a;b=2*v2-b;y[i]=mode==='low'?v2:mode==='band'?v1*k:x[i]-k*v1-v2;}return y;}
 function noise(s,rng){const y=buffer(s);for(let i=0;i<y.length;i++)y[i]=rng()*2-1;return y;}
 const peakOf=x=>{let p=0;for(const v of x){const a=Math.abs(v);if(a>p)p=a;}return p;};
 const level=(x,to=1)=>{const p=peakOf(x);if(p>1e-9){const k=to/p;for(let i=0;i<x.length;i++)x[i]*=k;}return x;};
 // Short ramps at both ends, so nothing starts or stops with a click.
 function edges(x,a=.003,r=.02){const n=x.length,p=Math.min(n,samples(a)),q=Math.min(n,samples(r));for(let i=0;i<p;i++)x[i]*=i/p;for(let i=0;i<q;i++)x[n-1-i]*=i/q;return x;}
 // Additive mix of a mono sound into a stereo pair, with equal-power pan.
 function put(out,x,at=0,gain=1,pan=0){const start=Math.round(at*RATE),angle=(clamp(pan,-1,1)+1)*Math.PI/4,l=Math.cos(angle)*Math.SQRT2*gain,r=Math.sin(angle)*Math.SQRT2*gain,[L,R]=out;for(let i=Math.max(0,-start);i<x.length&&start+i<L.length;i++){L[start+i]+=x[i]*l;R[start+i]+=x[i]*r;}}
 const tone=(s,f)=>{const y=buffer(s);for(let i=0;i<y.length;i++)y[i]=f(i/RATE);return y;};
 // Phase-accurate sweep: freq(t) in Hz, shape(phase in turns).
 function sweep(s,freq,envelope,shape=p=>Math.sin(TAU*p)){const y=buffer(s);let p=0;for(let i=0;i<y.length;i++){const t=i/RATE;p+=freq(t)/RATE;y[i]=shape(p)*envelope(t);}return y;}
 const square=p=>p%1<.5?1:-1,saw=p=>2*(p%1)-1,triangle=p=>1-4*Math.abs(p%1-.5);
 const curve=(peak,up=2,down=1.6)=>u=>u<peak?(u/peak)**up:Math.max(0,(1-u)/(1-peak))**down;
 // Eight-line feedback delay network, two decorrelated outputs.
 function reverb([L,R],mix,room){if(mix<=0)return [L,R];const lines=[1557,1617,1491,1422,1277,1356,1188,1116].map(n=>new Float32Array(Math.round(n*(.7+room*1.6)))),at=new Uint32Array(8),low=new Float64Array(8),decay=.7+room*.24,out=[new Float32Array(L.length),new Float32Array(L.length)],v=new Float64Array(8);
  for(let i=0;i<L.length;i++){let sum=0;for(let k=0;k<8;k++){low[k]+=.45*(lines[k][at[k]]-low[k]);v[k]=low[k];sum+=v[k];}sum*=.25;
   for(let k=0;k<8;k++){lines[k][at[k]]=(k&1?R[i]:L[i])*.35+(v[k]-sum)*decay;if(++at[k]===lines[k].length)at[k]=0;}
   out[0][i]=L[i]*(1-mix*.35)+(v[0]+v[2]-v[4]+v[6])*mix;out[1][i]=R[i]*(1-mix*.35)+(v[1]-v[3]+v[5]+v[7])*mix;}return out;}

 // --- instruments shared by the effects and the music ---
 function pluck(m,d,bright=3){const f=hz(m);const y=buffer(d);for(let h=1;h<10&&f*h<15000;h++){const w=TAU*f*h/RATE,k=(2.6+h*bright)/RATE,g=.5/h**1.25;for(let i=0;i<y.length;i++)y[i]+=Math.sin(w*i)*Math.exp(-i*k)*g;}return edges(y,.003,.05);}
 function bell(m,d,metal=.5){const f=hz(m),k=1.4+metal*4.2;return edges(tone(d,t=>.4*(Math.sin(TAU*f*t+(.6+metal*2)*Math.exp(-t*5)*Math.sin(TAU*f*k*t))*Math.exp(-t*2.2)+.25*Math.sin(TAU*f*2*t)*Math.exp(-t*4))),.003,Math.min(.2,d/3));}
 function keys(m,d){const f=hz(m),y=buffer(d);for(let h=1;h<8;h++){const w=TAU*f*h*(1+.0004*h*h)/RATE,k=(1.3+.9*h)/RATE,g=.5/h**1.7;for(let i=0;i<y.length;i++)y[i]+=Math.sin(w*i)*Math.exp(-i*k)*g;}return edges(y,.006,Math.min(.3,d/2));}
 function pad(m,d,bright=5,side=0){const f=hz(m)*(1+(side?.0031:-.0028)),y=buffer(d);for(let h=1;h<=bright&&f*h<14000;h++){const w=TAU*f*h/RATE,g=.35/h**1.6;for(let i=0;i<y.length;i++)y[i]+=Math.sin(w*i+h*(side?2.1:.4)+.3*Math.sin(1.445*i/RATE+h))*g;}const a=samples(Math.min(.5,d/3)),r=samples(Math.min(.6,d/3)),n=y.length;for(let i=0;i<n;i++)y[i]*=Math.min(1,i/a,(n-i)/r);return y;}
 function strings(m,d,side=0){const f=hz(m)*(side?1.004:.996),k=side?5.3:4.9;let y=sweep(d,t=>f*(1+.004*Math.sin(TAU*k*t)),()=>1,saw);y=filter(y,900+f*2,.6,'low');const a=samples(Math.min(.35,d/3)),r=samples(Math.min(.5,d/3)),n=y.length;for(let i=0;i<n;i++)y[i]*=.3*Math.min(1,i/a,(n-i)/r);return y;}
 function bassNote(m,d){const f=hz(m);return edges(tone(d,t=>.55*Math.tanh(1.4*(Math.sin(TAU*f*t)+.35*Math.sin(2*TAU*f*t)*Math.exp(-t*6)+.15*Math.sin(3*TAU*f*t)*Math.exp(-t*9)))*Math.exp(-t*.9)),.008,Math.min(.06,d/3));}
 const chip=(m,d,wave=square)=>edges(sweep(d,()=>hz(m),t=>.22*Math.exp(-t*3),wave),.002,Math.min(.02,d/3));
 const kick=()=>edges(sweep(.4,t=>48+90*Math.exp(-28*t),t=>Math.exp(-t*9)),.001,.05);
 function clap(rng){const y=filter(noise(.28,rng),2200,.6);for(let i=0;i<y.length;i++){const t=i/RATE;y[i]*=Math.exp(-t*26)+.6*Math.exp(-Math.abs(t-.012)*300);}return level(edges(y,.001,.05),.6);}
 function hat(rng,open){const d=open?.22:.06,y=filter(noise(d,rng),8500,.7,'high');for(let i=0;i<y.length;i++)y[i]*=Math.exp(-i/RATE*(open?16:70));return level(edges(y,.001,.02),.5);}
 const tom=m=>edges(sweep(.7,t=>hz(m)*(1+.6*Math.exp(-18*t)),t=>Math.exp(-t*6)),.002,.1);
 function burst(d,center,rng,fall=160,q=.8){const y=filter(noise(d,rng),center,q);for(let i=0;i<y.length;i++)y[i]*=Math.exp(-i/RATE*fall);return level(edges(y,.0006,d/4));}

 // --- effects: render({d,p,rng,out,loop}) writes into out (stereo) ---
 const common=[P('reverb','Reverberación',0,1,.2),P('room','Tamaño de sala',0,1,.5),P('panFrom','Panorama al empezar',-1,1,0),P('panTo','Panorama al terminar',-1,1,0),P('gain','Volumen',-24,0,-3,.5,'dB')];
 const defs=[
  {id:'whoosh',name:'Barrido (whoosh)',category:'Transiciones',duration:[.1,6,1.2],params:[P('from','Tono inicial',60,10000,300,10,'Hz'),P('to','Tono final',60,10000,3200,10,'Hz'),P('width','Anchura',0,1,.5),P('peak','Punto fuerte',.05,.95,.55),P('body','Cuerpo grave',0,1,.25)],anchor:(d,p)=>d*p.peak,
   render({d,p,rng,out}){const env=curve(p.peak),n=noise(d,rng),y=filter(filter(n,u=>p.from*(p.to/p.from)**u,2.6-p.width*2.2),u=>p.from*(p.to/p.from)**u,1.6-p.width*1.2);level(y);const low=level(filter(n,180,.7,'low'));for(let i=0;i<y.length;i++)y[i]=(y[i]+low[i]*p.body*.8)*env(i/y.length);put(out,y);}},
  {id:'riser',name:'Subida de tensión',category:'Transiciones',duration:[.5,20,3],params:[P('from','Tono inicial',40,4000,120,10,'Hz'),P('to','Tono final',40,12000,2400,10,'Hz'),P('tone','Mezcla de tono y aire',0,1,.5),P('pulse','Pulso',0,1,.35),P('curve','Aceleración',.5,5,2.2,.1)],anchor:d=>d,
   render({d,p,rng,out}){const f=t=>p.from*(p.to/p.from)**(t/d)**1.3,air=level(filter(noise(d,rng),u=>f(u*d)*1.5,.9)),a=sweep(d,f,()=>1,saw),b=sweep(d,t=>f(t)*1.006,()=>1,saw),y=filter(tone(d,()=>0).map((_,i)=>(a[i]+b[i])*.4),u=>f(u*d)*4,.7,'low');let ph=0;for(let i=0;i<y.length;i++){const u=i/y.length;ph+=(3+u*u*22)/RATE;y[i]=(y[i]*p.tone+air[i]*(1-p.tone))*u**p.curve*(1-p.pulse*(.5+.5*Math.cos(TAU*ph)));}put(out,edges(y,.01,.012));}},
  {id:'impact',name:'Golpe de cine',category:'Impactos',duration:[.2,8,2],params:[P('freq','Grave',22,140,42,1,'Hz'),P('drop','Caída de tono',0,300,80,1,'Hz'),P('decay','Cola',0,1,.5),P('crack','Chasquido',0,1,.3),P('drive','Fuerza',0,1,.35)],anchor:()=>0,
   render({d,p,rng,out}){const k=9-8*p.decay,y=sweep(d,t=>p.freq+p.drop*Math.exp(-14*t),t=>Math.exp(-t*k)),g=1+p.drive*6;for(let i=0;i<y.length;i++)y[i]=Math.tanh(y[i]*g)/Math.tanh(g);put(out,edges(y,.002,d/4));const c=filter(noise(Math.min(d,.5),rng),u=>4500*Math.exp(-u*3)+300,.6);for(let i=0;i<c.length;i++)c[i]*=Math.exp(-i/RATE*18);put(out,level(edges(c,.0005,.05)),0,p.crack*.8);}},
  {id:'explosion',name:'Explosión',category:'Impactos',duration:[.5,10,3.5],params:[P('size','Tamaño',0,1,.6),P('rumble','Retumbo',0,1,.6),P('debris','Escombros',0,1,.4)],anchor:()=>0,
   render({d,p,rng,out}){const y=filter(noise(d,rng),u=>(3500-2200*p.size)*Math.exp(-u*5)+70,.6,'low');level(y);for(let i=0;i<y.length;i++){const u=i/y.length;y[i]=Math.tanh(y[i]*2.5)*(1-u)**(5-3*p.size);}put(out,edges(y,.002,d/5));const low=filter(noise(d,rng),60,.8,'low');level(low);for(let i=0;i<low.length;i++){const u=i/low.length;low[i]*=(1-u)**2*Math.min(1,u*20);}put(out,low,0,p.rumble);
    for(let i=0;i<p.debris*90;i++){const t=.12*d+rng()**1.6*d*.75;put(out,burst(.02+rng()*.05,600+rng()*3800,rng,90),t,.22*rng()*(1-t/d),rng()*1.6-.8);}}},
  {id:'click',name:'Clic y toque',category:'Interfaz',duration:[.03,.6,.12],params:[P('freq','Tono',150,6000,1400,10,'Hz'),P('hard','Dureza',0,1,.5),P('body','Nota',0,1,.5)],anchor:()=>0,
   render({d,p,rng,out}){put(out,burst(Math.min(d,.06),p.freq*1.6,rng,120+p.hard*260),0,.4+p.hard*.6);put(out,edges(sweep(d,t=>p.freq*(1+.5*Math.exp(-t*140)),t=>Math.exp(-t*7/d)),.001,d/3),0,p.body);}},
  {id:'bubble',name:'Burbujas y «pop»',category:'Interfaz',duration:[.08,10,.3],params:[P('freq','Tono',80,2000,420,10,'Hz'),P('count','Cantidad',1,60,1,1),P('rise','Subida',0,1,.5),P('vary','Variedad',0,1,.5)],anchor:()=>0,
   render({d,p,rng,out}){for(let i=0;i<p.count;i++){const f=p.freq*2**((rng()-.5)*2.4*p.vary*(p.count>1?1:0)),l=Math.min(d,.16+rng()*.06),t=p.count===1?0:rng()*Math.max(0,d-l);put(out,edges(sweep(l,x=>f*(1+p.rise*9*x),x=>Math.exp(-x*22)),.003,.03),t,p.count===1?1:.35+rng()*.5,p.count===1?0:rng()*1.4-.7);}}},
  {id:'bell',name:'Campana y aviso',category:'Interfaz',duration:[.2,8,1.6],params:[P('note','Nota',48,96,76,1),O('pattern','Dibujo',[['one','Una nota'],['up','Dos notas que suben'],['down','Dos notas que bajan'],['chord','Acorde'],['arpeggio','Arpegio']],'up'),P('step','Separación',.03,.5,.13,.01,'s'),P('metal','Metal',0,1,.45)],anchor:()=>0,
   render({d,p,out}){const n={one:[0],up:[0,7],down:[7,0],chord:[0,4,7],arpeggio:[0,4,7,12]}[p.pattern];n.forEach((m,i)=>{const at=p.pattern==='chord'?0:Math.min(i*p.step,d*.8);put(out,bell(p.note+m,Math.max(.1,d-at),p.metal),at,1,n.length>1?(i/(n.length-1)-.5)*.5:0);});}},
  {id:'shimmer',name:'Brillo mágico',category:'Magia',duration:[.3,10,2],params:[P('note','Nota base',60,96,76,1),P('count','Destellos',3,60,16,1),O('direction','Dirección',[['up','Sube'],['down','Baja'],['random','Libre']]),P('air','Aire',0,1,.3),P('metal','Cristal',0,1,.4)],anchor:()=>0,
   render({d,p,rng,out}){const scale=[0,2,4,7,9];for(let i=0;i<p.count;i++){const u=i/p.count,k=Math.floor((p.direction==='up'?u:p.direction==='down'?1-u:rng())*12),m=p.note+scale[k%5]+12*Math.floor(k/5);put(out,bell(Math.min(m,115),Math.min(1.6,d*.6),p.metal),u*d*.7+rng()*.02,.5*(.6+rng()*.4),Math.sin(i*2.1)*.8);}
    const a=level(filter(noise(d,rng),u=>4000+6000*u,.8)),e=curve(.45);for(let i=0;i<a.length;i++)a[i]*=e(i/a.length);put(out,a,0,p.air*.5);}},
  {id:'typing',name:'Teclado',category:'Objetos',duration:[.2,60,2.5],params:[P('speed','Pulsaciones',2,20,9,.5,'/s'),P('human','Irregularidad',0,1,.6),P('tone','Tono',600,6000,2600,50,'Hz'),P('mechanical','Máquina de escribir',0,1,.2)],anchor:()=>0,
   render({d,p,rng,out}){for(let t=0;t<d-.05;t+=1/p.speed*(1+(rng()-.45)*1.6*p.human)){const g=.6+rng()*.4,pan=rng()*.5-.25;put(out,burst(.045,p.tone*(.8+rng()*.4),rng,150),t,g,pan);put(out,edges(sweep(.05,()=>160+rng()*.0001+p.mechanical*120,x=>Math.exp(-x*90))),t,.3+p.mechanical*.6,pan);if(p.mechanical>.05)put(out,burst(.03,5200,rng,220,2),t+.018,p.mechanical*.6,pan);}}},
  {id:'projector',name:'Proyector de cine',category:'Objetos',duration:[.5,120,5],loop:true,linear:true,params:[P('rate','Velocidad',6,30,18,1,'/s'),P('mechanism','Mecanismo',0,1,.6),P('dust','Polvo y rayas',0,1,.4),P('hum','Motor',0,1,.3)],anchor:()=>0,
   render({d,p,rng,out,length}){const rate=Math.max(1,Math.round(length*p.rate))/length,hit=burst(.03,2300,rng,170,1.2),back=burst(.025,1100,rng,190,1);for(let i=0;i/rate<d;i++){put(out,hit,i/rate,p.mechanism*.5,-.1);put(out,back,(i+.45)/rate,p.mechanism*.35,.1);}for(let i=0;i<p.dust*d*22;i++)put(out,burst(.004+rng()*.012,1500+rng()*5000,rng,300),rng()*d,rng()*.5,rng()*1.4-.7);put(out,tone(d,t=>.18*(Math.sin(TAU*100*t)+.4*Math.sin(TAU*200*t))),0,p.hum);}},
  {id:'heartbeat',name:'Latido',category:'Objetos',duration:[.5,120,4],loop:true,linear:true,params:[P('bpm','Pulsaciones por minuto',35,180,72,1),P('freq','Grave',30,90,48,1,'Hz'),P('muffled','Lejanía',0,1,.3)],anchor:()=>0,
   render({d,p,out,length}){const every=length/Math.max(1,Math.round(length*p.bpm/60)),beat=g=>filter(edges(sweep(.3,t=>p.freq+60*Math.exp(-30*t),t=>g*Math.exp(-t*15)),.004,.06),900-700*p.muffled,.7,'low'),a=beat(1),b=beat(.7);for(let t=0;t<d;t+=every){put(out,a,t);put(out,b,t+Math.min(.3,every*.36));}}},
  {id:'glitch',name:'Error digital',category:'Retro y digital',duration:[.05,10,.8],params:[P('density','Densidad',2,60,22,1,'/s'),P('freq','Tono',60,6000,900,10,'Hz'),P('bits','Baja resolución',0,1,.6),P('noise','Ruido',0,1,.4)],anchor:()=>0,
   render({d,p,rng,out}){let t=0;while(t<d){const l=Math.min(d-t,(.4+rng()*1.4)/p.density);if(rng()>.22&&l>.004){const f=p.freq*2**(rng()*4-2),raw=rng()<p.noise?noise(l,rng):sweep(l,()=>f,()=>1,rng()<.5?square:saw),hold=1+Math.floor(p.bits*rng()*40),steps=2**(8-p.bits*6);let v=0;for(let i=0;i<raw.length;i++){if(i%hold===0)v=Math.round(raw[i]*steps)/steps;raw[i]=v;}put(out,edges(raw,.0008,.0015),t,.4+rng()*.5,rng()*1.4-.7);}t+=l;}}},
  {id:'arcade',name:'Arcade',category:'Retro y digital',duration:[.05,4,.45],params:[O('shape','Efecto',[['coin','Moneda'],['laser','Láser'],['jump','Salto'],['power','Mejora'],['fail','Fallo']]),P('freq','Tono',80,4000,880,10,'Hz'),O('wave','Onda',[['square','Cuadrada'],['triangle','Triangular'],['saw','Sierra']])],anchor:()=>0,
   render({d,p,out}){const w={square,triangle,saw}[p.wave],f=p.freq,freq={coin:t=>t<d*.2?f:f*4/3,laser:t=>f*3*Math.exp(-t/d*3.4)+60,jump:t=>f*.4*(1+1.8*t/d),power:t=>f*.5*2**(Math.floor(t/d*8)/6),fail:t=>f*.5*2**(-Math.floor(t/d*4)/4)}[p.shape];put(out,edges(sweep(d,freq,t=>Math.exp(-t/d*2.2),w),.002,Math.min(.05,d/4)));}},
  // Science fiction. Original designs in the spirit of the genre: no samples and no copies of any film or series.
  {id:'laser',name:'Láser',category:'Ciencia ficción',duration:[.1,20,.6],params:[O('shape','Efecto',[['bolt','Disparo'],['charge','Carga y disparo'],['beam','Rayo continuo']]),P('freq','Tono inicial',200,9000,3800,10,'Hz'),P('end','Tono final',40,4000,180,10,'Hz'),P('shots','Disparos',1,40,1,1),P('metal','Metal',0,1,.4),P('bite','Chispazo',0,1,.4),P('body','Cuerpo grave',0,1,.3)],anchor:(d,p)=>p.shape==='charge'?d*.6:0,
   render({d,p,rng,out}){
    const bolt=(l,k)=>{const f=t=>p.end+(p.freq*k-p.end)*Math.exp(-t/l*5.5),y=sweep(l,f,t=>Math.exp(-t/l*3.6),x=>Math.sin(TAU*x+(1+p.metal*4)*p.metal*Math.sin(TAU*x*2.41))),z=sweep(l,t=>f(t)*1.013,t=>.45*Math.exp(-t/l*5),saw),low=sweep(l,t=>50+170*Math.exp(-t*22),t=>p.body*Math.exp(-t/l*4));for(let i=0;i<y.length;i++)y[i]=Math.tanh(1.5*(y[i]+z[i]+low[i]));const c=burst(Math.min(l,.06),5200,rng,75,.6);for(let i=0;i<c.length;i++)y[i]+=c[i]*p.bite;return edges(y,.0008,Math.min(.06,l/4));};
    const volley=(at,span)=>{const gap=span/p.shots,l=p.shots===1?span:Math.min(span,gap*1.7);for(let i=0;i<p.shots;i++){const t=i*gap+(i?(rng()-.5)*gap*.15:0);put(out,bolt(Math.min(l,span-t+.2),1+(p.shots>1?(rng()-.5)*.14:0)),at+t,1,p.shots>1?(i%2?.45:-.45):0);}};
    if(p.shape==='bolt')volley(0,d);
    else if(p.shape==='charge'){const c=d*.6,f=t=>p.end+(p.freq*.55-p.end)*(t/c)**2.2;let ph=0;const y=sweep(c,f,t=>.55*(t/c)**1.6,x=>.6*Math.sin(TAU*x+p.metal*3*Math.sin(TAU*x*1.5))+.4*triangle(x*2));for(let i=0;i<y.length;i++){const u=i/y.length;ph+=(8+34*u*u)/RATE;y[i]*=.7+.3*Math.sin(TAU*ph);}put(out,edges(y,.01,.008));volley(c,d-c);}
    else {const f=p.freq*.12+p.end;for(const side of [-.6,.6]){const k=side<0?.994:1.006,y=filter(sweep(d,t=>f*k*(1+.012*Math.sin(TAU*6.3*t+side)),()=>1,x=>.5*saw(x)+.5*Math.sin(TAU*x*2+p.metal*4*Math.sin(TAU*x*3.02))),u=>1400+p.freq*(.7+.3*Math.sin(u*d*TAU*.8+side)),.9,'low'),n=level(filter(noise(d,rng),p.freq,1.2)),b=sweep(d,()=>55*k,()=>p.body);for(let i=0;i<y.length;i++){const t=i/RATE;y[i]=(y[i]+n[i]*p.bite*.35*(.6+.4*Math.sin(TAU*31*t))+b[i])*Math.min(1,.55+t*9);}put(out,edges(y,.004,Math.min(.18,d/4)),0,.7,side);}put(out,bolt(Math.min(d,.3),1),0,.8);}}},
  {id:'timemachine',name:'Máquina del tiempo',category:'Ciencia ficción',duration:[1,60,9],params:[O('move','Movimiento',[['arrive','Aparece'],['leave','Desaparece'],['stay','En marcha']]),P('cycle','Ritmo',.8,5,2.1,.1,'s'),P('freq','Tono',50,400,130,1,'Hz'),P('scrape','Roce de cuerda',0,1,.6),P('metal','Metal',0,1,.5),P('echo','Eco',0,1,.5),P('hum','Motor',0,1,.35)],anchor:(d,p)=>p.move==='arrive'?d*.94:0,
   render({d,p,rng,out}){
    // Two groans per cycle, up and then down, as if a rough edge were dragged along a thick wound string.
    const end=p.move==='arrive'?d*.94:d,n=Math.max(1,Math.round(end/p.cycle)),every=end/n,partials=[1,2.01,3.04,4.1,5.19,6.33,7.52].map((h,i)=>[h,1/(1+i*(1.1-p.metal*.8))]);
    const groan=(l,up)=>{const y=buffer(l),grit=filter(noise(l,rng),260,.7,'low'),phases=partials.map(()=>rng()),glide=u=>p.freq*(up?.72+.75*u**1.3:1.42-.62*u**.8);level(grit);let r=0;for(let i=0;i<y.length;i++){const u=i/y.length,f=glide(u)*(1+grit[i]*.018*p.scrape);r+=(26+f*.16)*(1+grit[i]*.15)/RATE;const tooth=1-p.scrape*.85*(r%1)**.6;let v=0;for(let k=0;k<partials.length;k++){phases[k]+=f*partials[k][0]/RATE;v+=Math.sin(TAU*phases[k])*partials[k][1];}y[i]=Math.tanh(v*1.3)*tooth*Math.sin(Math.PI*u)**.7;}
     const rasp=filter(noise(l,rng),u=>glide(u)*9,2.2);level(rasp);for(let i=0;i<y.length;i++){const u=i/y.length;y[i]+=rasp[i]*p.scrape*.3*Math.sin(Math.PI*u)**1.5;}return level(filter(y,u=>900+2600*(up?u:1-u)*(.4+p.metal),.8,'low'));};
    const env=u=>p.move==='arrive'?.12+.88*u**1.4:p.move==='leave'?1-.93*u**1.2:1;
    for(let c=0;c<n;c++)for(const [at,l,up,g] of [[0,.62,true,1],[.5,.56,false,.82]]){const t=(c+at)*every,x=groan(Math.min(every*l,end-t),up),v=g*env(t/end),pan=up?-.25:.25;put(out,x,t,v,pan);if(p.echo>0)for(let e=1;e<4;e++)put(out,x,t+e*.19,v*p.echo*.5**e,e%2?-pan*2.4:pan*2.4);}
    const h=sweep(end,t=>p.freq*.5*(1+.05*Math.sin(TAU*t/every)),t=>p.hum*.4*env(t/end)*(.6+.4*Math.sin(TAU*t/every)),triangle);put(out,edges(h,.1,.15));
    if(p.move==='arrive'){const k=sweep(Math.max(.05,d-end+.25),t=>44+70*Math.exp(-26*t),t=>Math.exp(-t*11));put(out,edges(k,.002,.06),end,1.1);put(out,burst(.09,900,rng,60),end,.5);}}},
  {id:'scanner',name:'Escáner de luz',category:'Ciencia ficción',duration:[.5,120,6],loop:true,linear:true,params:[P('rate','Pasadas',.4,4,1.3,.1,'/s'),P('freq','Tono',50,600,115,1,'Hz'),P('sweep','Recorrido del brillo',0,1,.6),P('buzz','Zumbido',0,1,.5),P('air','Aire',0,1,.35),P('width','Movimiento lateral',0,1,.8)],anchor:()=>0,
   render({d,p,rng,out,length}){
    // One pass per light sweep: it swells in the middle and alternates left to right and back.
    const passes=Math.max(2,2*Math.round(length*p.rate/2)),each=length/passes,f=Math.max(1,Math.round(p.freq*length))/length,swell=t=>Math.sin(Math.PI*((t/each)%1))**2;
    const src=sweep(d,t=>f*(1+.05*swell(t)),()=>1,x=>p.buzz*.55*(saw(x)+saw(x*1.5+.3)*.5)+(1-p.buzz*.6)*Math.sin(TAU*x)),air=noise(d,rng),cut=u=>f*2+(300+3300*p.sweep)*swell(u*d)**1.3,y=filter(src,cut,2.4,'low'),n=level(filter(air,u=>cut(u)*1.4,2));
    level(y);const L=buffer(d),R=buffer(d);for(let i=0;i<y.length;i++){const t=i/RATE,s=swell(t),x=(y[i]+n[i]*p.air*.6)*(.1+.9*s),pan=-Math.cos(Math.PI*t/each)*p.width,a=(pan+1)*Math.PI/4;L[i]=x*Math.cos(a)*Math.SQRT2;R[i]=x*Math.sin(a)*Math.SQRT2;}for(let i=0;i<L.length;i++){out[0][i]+=L[i];out[1][i]+=R[i];}}},
  {id:'fire',name:'Fuego',category:'Ambientes',duration:[.5,300,8],loop:true,params:[P('crackle','Chisporroteo',0,1,.5),P('rumble','Llama',0,1,.5),P('size','Tamaño',0,1,.4)],anchor:()=>0,
   render({d,p,rng,out}){for(const pan of [-.6,.6]){const y=level(filter(noise(d,rng),160+p.size*420,.6,'low'));const a=rng()*6;for(let i=0;i<y.length;i++){const t=i/RATE;y[i]*=.7+.3*Math.sin(t*2.3+a)*Math.sin(t*.9+a*2);}put(out,y,0,p.rumble*.5,pan);}for(let i=0;i<p.crackle*d*45;i++)put(out,burst(.003+rng()*.012,1200+rng()*6000,rng,260),rng()*d,.12+rng()**3*.8,rng()*1.4-.7);}},
  {id:'wind',name:'Viento',category:'Ambientes',duration:[.5,300,8],loop:true,params:[P('force','Fuerza',0,1,.5),P('gust','Rachas',0,1,.5),P('whistle','Silbido',0,1,.25)],anchor:()=>0,
   render({d,p,rng,out}){for(const pan of [-.7,.7]){const a=rng()*9,g=t=>1-p.gust*(.5+.5*Math.sin(t*.61+a)*Math.sin(t*.27+a*1.7)),n=noise(d,rng),y=filter(n,u=>(180+900*p.force)*g(u*d)+80,.8,'low'),w=filter(n,u=>(500+700*p.force)*(1+.4*g(u*d)),14);level(y);level(w);for(let i=0;i<y.length;i++)y[i]=(y[i]+w[i]*p.whistle*.5)*(.25+.75*g(i/RATE));put(out,y,0,.7,pan);}}},
  {id:'rain',name:'Lluvia',category:'Ambientes',duration:[.5,300,8],loop:true,params:[P('density','Intensidad',0,1,.5),P('drops','Gotas cercanas',0,1,.4),P('tone','Color',0,1,.5)],anchor:()=>0,
   render({d,p,rng,out}){for(const pan of [-.8,.8]){const y=filter(filter(noise(d,rng),700+1500*p.tone,.5,'high'),5000+7000*p.tone,.6,'low');put(out,level(y),0,.12+.5*p.density,pan);}for(let i=0;i<p.drops*d*40;i++){const f=900+rng()*2600;put(out,edges(sweep(.03,t=>f*(1+4*t),t=>Math.exp(-t*170)),.001,.008),rng()*d,.05+rng()**2*.3,rng()*1.8-.9);}}},
  {id:'waves',name:'Olas del mar',category:'Ambientes',duration:[1,300,12],loop:true,params:[P('period','Ritmo',3,16,7,.5,'s'),P('foam','Espuma',0,1,.5),P('depth','Mar de fondo',0,1,.5)],anchor:()=>0,
   render({d,p,rng,out,length}){const period=length/Math.max(1,Math.round(length/p.period));for(const pan of [-.7,.7]){const s=(u,k=0)=>(.5-.5*Math.cos(TAU*(u*d/period+(pan>0?.06:0)+k)))**2,n=noise(d,rng),y=filter(n,u=>250+1800*s(u)*(.4+p.foam),.6,'low'),low=filter(n,120,.7,'low');level(y);level(low);for(let i=0;i<y.length;i++){const u=i/y.length;y[i]=y[i]*(.12+.88*s(u))+low[i]*p.depth*.5;}put(out,y,0,.7,pan);}}},
  {id:'drone',name:'Ambiente de tensión',category:'Ambientes',duration:[1,300,10],loop:true,linear:true,params:[P('note','Nota',24,60,36,1),P('tension','Disonancia',0,1,.3),P('bright','Brillo',0,1,.35),P('motion','Movimiento',0,1,.5)],anchor:()=>0,
   render({d,p,rng,out}){const notes=[[0,1],[7,.6],[12,.5],[1,p.tension*.7],[13,p.tension*.4]];for(const side of [0,1]){const mix=buffer(d);for(const [m,g] of notes){if(!g)continue;const f=hz(p.note+m)*(side?1.002:.998),x=sweep(d,()=>f,()=>g*.3,saw);for(let i=0;i<x.length;i++)mix[i]+=x[i];}const a=rng()*6,y=filter(mix,u=>(150+2600*p.bright**1.5)*(1+.7*p.motion*Math.sin(u*d*.7+a+side)),1.4,'low');put(out,edges(y,.4,.4),0,1,side?.8:-.8);}}}
 ];

 // --- music: chords, bass, arpeggio, melody and drums chosen by the seed, arranged to fit the exact duration ---
 const STYLES={
  bright:{name:'Alegre',scale:'major',bpm:112,chord:'pad',arp:'pluck',lead:'bell',drums:'pop'},
  corporate:{name:'Corporativa',scale:'major',bpm:104,chord:'pad',arp:'pluck',lead:'keys',drums:'soft'},
  cinema:{name:'Épica de cine',scale:'minor',bpm:92,chord:'strings',arp:'strings',lead:'strings',drums:'toms'},
  electronic:{name:'Electrónica',scale:'minor',bpm:124,chord:'pad',arp:'pluck',lead:'pluck',drums:'house'},
  lofi:{name:'Lo-fi',scale:'minor',bpm:78,chord:'keys',arp:'keys',lead:'bell',drums:'lofi'},
  calm:{name:'Tranquila',scale:'major',bpm:72,chord:'pad',arp:'keys',lead:'keys',drums:'none'},
  suspense:{name:'Suspense',scale:'minor',bpm:80,chord:'strings',arp:'pluck',lead:'bell',drums:'heart'},
  arcade:{name:'Videojuego retro',scale:'minor',bpm:140,chord:'chip',arp:'chip',lead:'chip',drums:'chip'}};
 const SCALES={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]},PROGRESSIONS={major:[[0,4,5,3],[0,5,3,4],[3,0,4,5],[0,2,3,4]],minor:[[0,5,2,6],[0,3,5,4],[0,6,5,6],[5,6,0,0]]};
 function music({d,p,rng,out,loop}){
  const style=STYLES[p.style],scale=SCALES[p.mode==='auto'?style.scale:p.mode],degree=k=>scale[(k%7+7)%7]+12*Math.floor(k/7),bpm=p.bpm;
  // Whole bars in exactly d seconds: the tempo moves slightly so the last bar ends with the picture.
  const bars=Math.max(1,Math.round(d*bpm/240)),bar=d/bars,beat=bar/4,s16=bar/16,root=48+p.key-(p.key>6?12:0);
  const prog=PROGRESSIONS[p.mode==='auto'?style.scale:p.mode][Math.floor(rng()*4)],cache=new Map(),drumRng=random(Math.floor(rng()*1e9));
  const play=(kind,m,len,side=0)=>{const k=[kind,m,len.toFixed(4),side].join();if(!cache.has(k))cache.set(k,kind==='pad'?pad(m,len,3+Math.round(p.bright*7),side):kind==='strings'?strings(m,len,side):kind==='keys'?keys(m,len):kind==='bell'?bell(m,len,.4):kind==='chip'?chip(m,len):kind==='bass'?bassNote(m,len):pluck(m,len,5.5-p.bright*4));return cache.get(k);};
  const arp=Array.from({length:8},()=>Math.floor(rng()*4)),swing=p.style==='lofi'?.18:0,at=(b,s)=>b*bar+(s+(s%2?swing:0))*s16;
  // Two one-bar motifs built on chord notes; they answer each other and repeat, so there is a tune to remember.
  const motif=()=>{const notes=[];let s=0,step=Math.floor(rng()*3)*2;while(s<15){notes.push([s,step]);step=clamp(step+Math.floor(rng()*5)-2,-1,8);s+=[2,3,4,4,6][Math.floor(rng()*5)];}return notes;},A=motif(),B=motif();
  const music=[out[0],out[1]],K=kick(),C=clap(drumRng),H=hat(drumRng,false),HO=hat(drumRng,true),T1=tom(38),T2=tom(33),kicks=[],drums=[new Float32Array(out[0].length),new Float32Array(out[0].length)];
  for(let b=0;b<bars;b++){
   const last=!loop&&b===bars-1&&bars>1,u=bars>1?b/(bars-1):.5,chordRoot=last?0:prog[b%4],chord=[0,2,4,6].slice(0,p.style==='lofi'||p.style==='calm'?4:3).map(k=>root+12+degree(chordRoot+k)),low=root-12+degree(chordRoot);
   // Arrangement: starts light, grows, breathes before the final stretch. Short pieces and loops are full from the start.
   const intensity=loop||bars<5?1:u<.13?.35:u<.35?.7:u>.6&&u<.72?.45:1,on=v=>intensity>=v&&!last,len=last?bar+1.6:bar+.35;
   for(const m of chord)if(style.chord==='pad'||style.chord==='strings')for(const side of [0,1])put(music,play(style.chord,m,len,side),b*bar,.34,side?.7:-.7);
    else if(style.chord==='chip'){for(let s=0;s<16;s+=4)put(music,play('chip',m,last?bar:s16*3),at(b,s),last&&s?0:.3,.2);}
    else for(const s of last?[0]:[0,6])put(music,play(style.chord,m,len),at(b,s),s?.2:.32,(m%5-2)*.12);
   if(p.bass>0)for(const s of last?[0]:style.drums==='house'?[2,6,10,14]:on(.6)&&style.drums!=='none'&&style.drums!=='heart'?[0,3,6,8,11,14]:[0])put(music,play('bass',low<30?low+12:low,last||!on(.6)||style.drums==='none'||style.drums==='heart'?bar*.95:s16*2.4),at(b,s),p.bass*.62);
   if(!last&&p.arpeggio>0)for(let s=0;s<16;s+=on(.6)?p.energy>.45?1:2:4){const k=arp[(s>>(p.energy>.45?0:1))%8],m=chord[k%chord.length]+(k===3?12:0)+(s%8===6?12:0);put(music,play(style.arp,m,.7),at(b,s),p.arpeggio*(s%4?.2:.32),.6*Math.sin(s*1.7+b));}
   if(last){if(p.melody>0)put(music,play(style.lead,root+36,Math.min(3,bar+1.6)),b*bar,p.melody*.4,.1);}
   else if(p.melody>0&&on(.6)&&(loop||bars<5||b%8<6))for(const [s,step] of (b%4===1||b%4===3?B:A)){const m=root+24+degree(chordRoot+(s%8?step:Math.round(step/2)*2));put(music,play(style.lead,m,Math.min(2,s16*6)),at(b,s),p.melody*.42,.15);}
   if(p.drums>0){const g=p.drums,hit=(x,s,v,pan=0)=>put(drums,x,at(b,s),v*g,pan),fill=on(.9)&&b%4===3&&!loop;
    if(last){if(style.drums!=='none')hit(style.drums==='toms'?T2:K,0,.8);}
    else if(style.drums==='pop'||style.drums==='house'||style.drums==='soft'||style.drums==='chip'){if(on(.6)){for(const s of style.drums==='house'?[0,4,8,12]:[0,8,10])if(!(fill&&s===12)){hit(K,s,style.drums==='soft'?.5:.75);kicks.push(at(b,s));}for(const s of [4,12])hit(C,s,style.drums==='soft'?.28:.42,.05);}for(let s=0;s<16;s++)if(s%4===2)hit(HO,s,.14,.25);else if(p.energy>.5||s%2===0)hit(H,s,s%2?.08:.12,-.25);if(fill)for(const s of [13,14,15])hit(C,s,.16+.05*(s-13));}
    else if(style.drums==='lofi'){if(on(.6)){for(const s of [0,7,10])hit(K,s,.6);for(const s of [4,12])hit(C,s,.3);}for(let s=0;s<16;s+=2)hit(H,s,.06+drumRng()*.05,-.2);}
    else if(style.drums==='toms'){for(const [s,x,v] of on(.9)?[[0,T2,.95],[3,T1,.5],[6,T1,.6],[8,T2,.85],[11,T1,.5],[12,T1,.6],[14,T1,.7]]:[[0,T2,.8],[8,T1,.45]])hit(x,s,v,x===T1?.3:-.2);}
    else if(style.drums==='heart'){hit(K,0,.65);hit(K,3,.42);}}
  }
  // The music breathes with the kick drum.
  if(kicks.length)for(const t of kicks){const s=Math.round(t*RATE);for(let i=0;i<samples(.35)&&s+i<out[0].length;i++){const g=1-.3*Math.exp(-i/RATE*9)*Math.min(1,i/200);out[0][s+i]*=g;out[1][s+i]*=g;}}
  for(const c of [0,1])for(let i=0;i<out[c].length;i++)out[c][i]+=drums[c][i];
 }
 defs.push({id:'music',name:'Música',category:'Música',duration:[2,600,20],loop:true,music:true,params:[O('style','Estilo',Object.entries(STYLES).map(([k,s])=>[k,s.name])),O('mode','Carácter',[['auto','El del estilo'],['major','Mayor · luminoso'],['minor','Menor · serio']]),{...O('key','Tonalidad',NOTES.map((n,i)=>[i,n])),value:9},P('bpm','Tempo',50,180,112,1,'ppm'),P('energy','Energía',0,1,.55),P('bright','Brillo',0,1,.5),P('arpeggio','Arpegio',0,1,.6),P('melody','Melodía',0,1,.6),P('bass','Bajo',0,1,.6),P('drums','Batería',0,1,.6),P('reverb','Reverberación',0,1,.3),P('room','Tamaño de sala',0,1,.6),P('gain','Volumen',-24,0,-3,.5,'dB')],anchor:()=>0,render:music});
 const types=new Map(defs.map(d=>[d.id,{...d,params:d.music?d.params:[...d.params,...common]}]));

 // --- recipes ---
 const fail=message=>{throw Error('Sonido no válido: '+message);};
 function create(type='whoosh',{name,duration,seed=1,params={},loop=false}={}){const t=types.get(type);if(!t)fail('tipo desconocido «'+type+'»');return normalize({version:1,type,name:name||t.name,duration:duration??t.duration[2],seed,loop:!!(loop&&t.loop),params});}
 // Strict: unknown fields, out-of-range numbers and unknown options are refused, never guessed. Missing params take their default.
 function normalize(recipe){
  if(!recipe||typeof recipe!=='object'||Array.isArray(recipe))fail('faltan los datos');const extra=Object.keys(recipe).find(k=>!['version','type','name','duration','seed','loop','params'].includes(k));if(extra)fail('campo no admitido «'+extra+'»');
  if(recipe.version!==1)fail('versión no compatible');const t=types.get(recipe.type);if(!t)fail('tipo desconocido «'+recipe.type+'»');
  if(typeof recipe.name!=='string'||!recipe.name.trim()||recipe.name.length>80||/[\u0000-\u001f]/.test(recipe.name))fail('nombre');
  const [min,max]=t.duration;if(!Number.isFinite(recipe.duration)||recipe.duration<min||recipe.duration>max)fail('la duración va de '+min+' a '+max+' s');
  if(!Number.isInteger(recipe.seed)||recipe.seed<0||recipe.seed>4294967295)fail('semilla');if(recipe.loop!==undefined&&typeof recipe.loop!=='boolean'||recipe.loop&&!t.loop)fail('este tipo no admite bucle');
  const given=recipe.params??{};if(typeof given!=='object'||Array.isArray(given)||given===null)fail('ajustes');const unknown=Object.keys(given).find(k=>!t.params.some(p=>p.key===k));if(unknown)fail('ajuste desconocido «'+unknown+'»');
  const params={};for(const p of t.params){const v=given[p.key]===undefined?p.value:given[p.key];if(p.options?!p.options.some(o=>o[0]===v):!Number.isFinite(v)||v<p.min||v>p.max||p.step===1&&!Number.isInteger(v))fail(p.label+(p.options?' ('+p.options.map(o=>o[0]).join(', ')+')':' ('+p.min+' a '+p.max+')'));params[p.key]=v;}
  return {version:1,type:recipe.type,name:recipe.name.trim(),duration:recipe.duration,seed:recipe.seed,loop:!!recipe.loop,params};
 }
 // Second of the sound that should fall on the cut (loudest point of a whoosh, end of a riser, start of a hit).
 const anchor=recipe=>{const r=normalize(recipe);return types.get(r.type).anchor(r.duration,r.params);};
 function render(recipe){
  const r=normalize(recipe),t=types.get(r.type),p=r.params,rng=random(r.seed*7919+17),D=r.duration,cross=r.loop&&!t.music?Math.min(1.5,D/3):0,tail=t.music?(r.loop?3:0):r.loop?cross:p.reverb>0?.4+p.room*2.6:0;
  let out=[buffer(D+tail),buffer(D+tail)];t.render({d:t.music?D:D+cross,length:D,p,rng,out,loop:r.loop});
  if(!t.music&&(p.panFrom||p.panTo)){const n=samples(D);for(let i=0;i<out[0].length;i++){const pan=p.panFrom+(p.panTo-p.panFrom)*Math.min(1,i/n),l=Math.min(1,1-pan),q=Math.min(1,1+pan),L=out[0][i],R=out[1][i];out[0][i]=L*l+(pan<0?R*-pan*.5:0);out[1][i]=R*q+(pan>0?L*pan*.5:0);}}
  // Music is levelled before its room so quiet and dense styles get a similar loudness.
  out=reverb(out,p.reverb*(t.music?.6:.9),p.room);const n=samples(D);
  if(r.loop){const x=samples(t.music?tail:cross);out=out.map(c=>{const y=c.slice(0,n);for(let i=0;i<x;i++){if(t.music)y[i%n]+=c[n+i]||0;else{const u=i/x,a=t.linear?u:Math.sin(u*Math.PI/2),b=t.linear?1-u:Math.cos(u*Math.PI/2);y[i]=c[i]*a+(c[n+i]||0)*b;}}return y;});}
  else if(t.music)out.forEach(c=>edges(c,.002,Math.min(1.5,D/8)));
  // Remove rumble below hearing and DC, which only eat headroom. Loops skip it: a filter would break the seam.
  if(!r.loop)out=out.map(c=>filter(c,20,.7,'high'));
  if(t.music){let sum=0;for(const c of out)for(const v of c)sum+=v*v;const k=.19/(Math.sqrt(sum/(2*n))||1);for(const c of out)for(let i=0;i<c.length;i++)c[i]=Math.tanh(c[i]*k);}
  if(!r.loop&&!t.music){const top=Math.max(peakOf(out[0]),peakOf(out[1])),floor=top*.0008;let end=out[0].length;while(end>n&&Math.abs(out[0][end-1])<floor&&Math.abs(out[1][end-1])<floor)end--;out=out.map(c=>edges(c.slice(0,end),.0005,Math.min(.25,(end-n)/RATE+.004)));}
  const top=Math.max(peakOf(out[0]),peakOf(out[1])),k=top>1e-9?.98*10**(p.gain/20)/top:0;for(const c of out)for(let i=0;i<c.length;i++)c[i]*=k;
  return {left:out[0],right:out[1],sampleRate:RATE,durationSeconds:out[0].length/RATE,anchor:t.anchor(D,p),recipe:r};
 }
 // WAV PCM 24 bits, stereo, 48 kHz. The recipe travels in its own chunk after the audio, so any generated WAV can be edited again.
 function encodeWav(sound){
  const json=new TextEncoder().encode(JSON.stringify(sound.recipe)),n=sound.left.length,data=n*6,extra=json.length+(json.length&1),size=44+data+8+extra,bytes=new Uint8Array(size),view=new DataView(bytes.buffer),tag=(at,s)=>{for(let i=0;i<4;i++)bytes[at+i]=s.charCodeAt(i);};
  tag(0,'RIFF');view.setUint32(4,size-8,true);tag(8,'WAVE');tag(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,2,true);view.setUint32(24,sound.sampleRate,true);view.setUint32(28,sound.sampleRate*6,true);view.setUint16(32,6,true);view.setUint16(34,24,true);tag(36,'data');view.setUint32(40,data,true);
  for(let i=0,at=44;i<n;i++)for(const c of [sound.left,sound.right]){const v=Math.round(clamp(c[i],-1,1)*8388607);bytes[at++]=v&255;bytes[at++]=v>>8&255;bytes[at++]=v>>16&255;}
  tag(44+data,'lqsn');view.setUint32(48+data,json.length,true);bytes.set(json,52+data);return bytes;
 }
 function readRecipe(bytes){try{const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),tag=at=>String.fromCharCode(...bytes.subarray(at,at+4));if(tag(0)!=='RIFF'||tag(8)!=='WAVE')return null;for(let at=12;at+8<=bytes.length;){const length=view.getUint32(at+4,true);if(tag(at)==='lqsn')return normalize(JSON.parse(new TextDecoder().decode(bytes.subarray(at+8,at+8+length))));at+=8+length+(length&1);}}catch{}return null;}

 // --- factory sounds: name, type, duration, seed, params (and loop) ---
 const S=(name,type,duration,params={},{seed=1,loop=false}={})=>({id:name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''),name,type,duration,params,seed,loop});
 const presets=[
  S('Barrido corto','whoosh',.6,{from:500,to:4200,peak:.5,body:.15}),S('Barrido de izquierda a derecha','whoosh',1.1,{from:300,to:2600,panFrom:-.9,panTo:.9}),S('Barrido grave de cine','whoosh',1.8,{from:140,to:900,peak:.6,body:.8,reverb:.4,room:.7}),S('Página que pasa','whoosh',.45,{from:1800,to:5200,width:.9,peak:.4,body:0,panFrom:.7,panTo:-.7,reverb:.08}),S('Entrada de luz','whoosh',1.6,{from:1500,to:9000,peak:.7,width:.6,body:0,reverb:.6,room:.8}),
  S('Subida de tensión','riser',3),S('Subida de aire','riser',2,{tone:.05,pulse:0,from:300,to:6000}),S('Alarma creciente','riser',4,{tone:.9,pulse:.8,from:200,to:1600}),
  S('Golpe de tráiler','impact',3,{freq:38,drop:110,decay:.7,crack:.4,drive:.6,reverb:.5,room:.9}),S('Golpe suave','impact',1.1,{freq:46,drop:50,decay:.4,crack:.05,drive:.1}),S('Portazo','impact',.8,{freq:70,drop:120,decay:.15,crack:.9,drive:.7,reverb:.35,room:.4}),S('Explosión','explosion',4),S('Explosión lejana','explosion',5,{size:1,rumble:1,debris:0,reverb:.5,room:1}),
  S('Clic de botón','click',.08,{freq:1800,reverb:0}),S('Toque de madera','click',.18,{freq:520,hard:.3,body:.9,reverb:.1}),S('Pop','bubble',.2,{reverb:.05}),S('Burbujas','bubble',3,{count:30,freq:380,vary:.8}),S('Aviso','bell',1.4),S('Mensaje enviado','bell',.8,{note:81,step:.07,metal:.2}),S('Campanilla','bell',3,{note:88,pattern:'one',metal:.8,reverb:.4}),S('Correcto','bell',1.8,{note:72,pattern:'arpeggio',step:.08,metal:.3}),
  S('Brillo mágico','shimmer',2),S('Polvo de hadas','shimmer',4,{count:44,direction:'random',note:84,air:.5,reverb:.6,room:.8}),S('Hechizo que cae','shimmer',2.4,{direction:'down',count:22,reverb:.5}),
  S('Teclado de ordenador','typing',2.5,{reverb:.05}),S('Máquina de escribir','typing',3,{mechanical:.9,speed:7,tone:1900,reverb:.12}),S('Proyector de cine','projector',6,{reverb:.12},{loop:true}),S('Latido','heartbeat',5,{},{loop:true}),S('Latido acelerado','heartbeat',4,{bpm:135,muffled:.1},{loop:true}),
  S('Error digital','glitch',.8,{reverb:.05}),S('Interferencia','glitch',1.6,{noise:.9,density:40,reverb:.05}),S('Moneda','arcade',.45,{reverb:.05}),S('Láser','arcade',.35,{shape:'laser',wave:'saw',reverb:.1}),S('Salto','arcade',.3,{shape:'jump',reverb:.02}),S('Subir de nivel','arcade',.9,{shape:'power',reverb:.15}),S('Fallo','arcade',.9,{shape:'fail',wave:'triangle',reverb:.05}),
  S('Disparo láser','laser',.6,{reverb:.15}),S('Ráfaga láser','laser',1.8,{shots:9,freq:3200,end:220,metal:.3,reverb:.15}),S('Cañón láser','laser',2.4,{shape:'charge',freq:2600,end:70,metal:.6,bite:.7,body:.9,reverb:.4,room:.8}),S('Láser agudo','laser',.35,{freq:7800,end:700,metal:.15,bite:.2,body:0,reverb:.1}),S('Rayo continuo','laser',3,{shape:'beam',freq:3000,end:90,metal:.5,bite:.6,body:.5}),
  S('Máquina del tiempo · aparece','timemachine',9,{reverb:.35,room:.7}),S('Máquina del tiempo · desaparece','timemachine',9,{move:'leave',reverb:.45,room:.8}),S('Máquina del tiempo · en marcha','timemachine',12,{move:'stay',scrape:.45,hum:.6,reverb:.3}),
  S('Escáner de coche inteligente','scanner',6,{reverb:.12},{loop:true}),S('Escáner lento','scanner',8,{rate:.6,freq:85,air:.5,reverb:.25},{loop:true}),S('Escáner de robot','scanner',4,{rate:2.5,freq:240,buzz:.8,sweep:.8,air:.1,reverb:.05},{loop:true}),
  S('Hoguera','fire',10,{reverb:.05},{loop:true}),S('Papel que arde','fire',2.5,{crackle:1,rumble:.6,size:.8}),S('Viento','wind',10,{},{loop:true}),S('Ventisca','wind',10,{force:.95,gust:.8,whistle:.7},{loop:true}),S('Lluvia','rain',10,{reverb:.1},{loop:true}),S('Tormenta de lluvia','rain',10,{density:1,drops:.8,tone:.3},{loop:true}),S('Olas del mar','waves',14,{},{loop:true}),S('Tensión','drone',10,{reverb:.4,room:.8},{loop:true}),S('Nave espacial','drone',12,{note:29,tension:0,bright:.2,motion:.3,reverb:.5,room:1},{loop:true}),
  ...Object.entries(STYLES).map(([style,s],i)=>S('Música · '+s.name,'music',20,{style,bpm:s.bpm,...(style==='calm'?{energy:.2,drums:0,melody:.5}:style==='suspense'?{energy:.2,melody:.35,arpeggio:.3,bright:.3}:style==='cinema'?{energy:.6,arpeggio:.35,drums:.9,reverb:.5,room:.9}:style==='lofi'?{energy:.3,bright:.25,key:2}:style==='arcade'?{reverb:.05,energy:.7}:{})},{seed:i+3}))];
 const fromPreset=p=>create(p.type,p);
 return {RATE,NOTES,STYLES,types,presets,create,normalize,validate:recipe=>{normalize(recipe);return recipe;},anchor,render,encodeWav,readRecipe,fromPreset};
};
const api=factory();api.source='('+factory.toString()+')()';
if(typeof module==='object'&&module.exports)module.exports=api;else root.LQTACSound=api;
})(typeof globalThis==='object'?globalThis:this);
