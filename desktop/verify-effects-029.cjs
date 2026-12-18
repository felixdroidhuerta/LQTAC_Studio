// 0.29.0 checks: new transitions, z-order of transitions into titles, title animations and soft image edges,
// sampled glow, automatic ducking (preview curve = export) and final loudness on export.
// Usage: electron desktop\verify-effects-029.cjs
const {app,BrowserWindow}=require('electron'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync,spawnSync}=require('node:child_process');
const root=path.join(app.getPath('temp'),'lqtac-029-'+process.pid);app.setPath('userData',path.join(root,'profile'));
app.on('browser-window-created',(_e,w)=>w.webContents.setBackgroundThrottling(false));require('./main.cjs');
app.whenReady().then(async()=>{const timer=setTimeout(()=>{console.error('0.29 verification timeout');app.exit(1);},240000);timer.unref();try{
  fs.mkdirSync(root,{recursive:true});
  const engine=require('./render-engine.cjs'),ff=engine.ffmpegPath(),D=require('../dist/assets/audio-ducking.js'),M=require('../dist/assets/title-motion.js'),G=require('../dist/assets/generator-model.js');
  // Models (no page needed).
  assert(['expandX','expandY','zoomOut','flicker'].every(e=>M.effects.includes(e)));
  assert.equal(M.look('expandX',.5,100).sx,.5);assert.equal(M.look('expandY',1,100).sy,1);assert(M.look('zoomOut',0,100).scale>1.5);
  const img={type:'image',asset:'demo.pack:images/a.png',left:0,top:0,width:100,height:100,scaleX:1,scaleY:1,opacity:1,angle:0};
  const title=o=>({version:1,type:'title',name:'t',duration:2,background:null,objects:[o],motion:{preset:'none',in:0,out:0,easing:'smooth'},keys:[]});
  G.validate(title({...img,feather:.2}));assert.throws(()=>G.validate(title({...img,feather:.8})));assert.throws(()=>G.validate(title({type:'rect',left:0,top:0,width:10,height:10,fill:'#ffffff',scaleX:1,scaleY:1,opacity:1,angle:0,feather:.1})));
  const duck={source:'v',amount:12,attack:.25,release:.5},spans=[{start:3,end:6}];
  assert.equal(D.gainAt(duck,spans,1),1);assert(Math.abs(D.gainAt(duck,spans,4)-Math.pow(10,-12/20))<1e-9);assert.equal(D.gainAt(duck,spans,7),1);
  assert.throws(()=>D.validate({...duck,source:'m'},'m'));assert.throws(()=>D.validate({...duck,amount:40},'m'));
  console.log('Title animations, soft edges and ducking model OK');

  // Export: ducking follows the guide events and the final loudness reaches the target.
  const tone=(f,d,name)=>{const p=path.join(root,name);execFileSync(ff,['-v','error','-y','-f','lavfi','-i',`sine=frequency=${f}:duration=${d}:sample_rate=48000`,'-af','volume=0.3','-ac','2',p]);return p;};
  const music=tone(440,10,'music.wav'),voice=tone(1000,3,'voice.wav');
  const aclip=(filePath,s,d)=>({kind:'audio',name:path.basename(filePath),filePath,startSeconds:s,durationSeconds:d,sourceOffsetSeconds:0,playbackRate:1,gain:1,fadeInSeconds:0,fadeOutSeconds:0});
  const project=d=>({format:'LQTAC Studio',version:1,name:'duck',library:[],tracks:[{id:'m',kind:'audio',name:'Música',envelope:[],...(d?{duck:d}:{}),clips:[aclip(music,0,10)]},{id:'v',kind:'audio',name:'Voz',envelope:[],gain:0,clips:[aclip(voice,3,3)]}]});
  const level=(file,at)=>{const raw=execFileSync(ff,['-v','error','-i',file,'-ss',String(at),'-t','0.1','-ac','1','-f','f32le','-']);const a=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);let s=0;for(const v of a)s+=v*v;return 20*Math.log10(Math.sqrt(s/a.length)+1e-9);};
  const plain=path.join(root,'plain.wav'),ducked=path.join(root,'ducked.wav'),loud=path.join(root,'loud.wav');
  await(await engine.startRender({project:project(null),profile:'wav',output:plain})).finish();
  await(await engine.startRender({project:project(duck),profile:'wav',output:ducked})).finish();
  assert(Math.abs(level(ducked,1)-level(plain,1))<.1);assert(Math.abs(level(ducked,4.5)-level(plain,4.5)+12)<.2);assert(Math.abs(level(ducked,8)-level(plain,8))<.1);
  await(await engine.startRender({project:project(null),profile:'wav',output:loud,loudness:-14})).finish();
  const lufs=Number(/I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold/.exec(spawnSync(ff,['-hide_banner','-i',loud,'-af','ebur128','-f','null','-'],{encoding:'utf8'}).stderr)?.[1]);
  assert(Math.abs(lufs+14)<.6,'loudness '+lufs);await assert.rejects(engine.startRender({project:project(null),profile:'wav',output:path.join(root,'x.wav'),loudness:-9}),/Volumen final/);
  console.log('Export ducking (−12 dB under the voice) and loudness '+lufs+' LUFS OK');

  // Page: transitions, z-order into a title over a lower track, glow without ghost copies, ducking in the snapshot.
  const win=BrowserWindow.getAllWindows()[0];if(win.webContents.isLoading())await new Promise(r=>win.webContents.once('did-finish-load',r));
  const js=c=>win.webContents.executeJavaScript(c,true);await js('demoReady');
  const r=await js(`(async()=>{const r={};const W=320,H=180;
    const mk=(c)=>{const k=document.createElement('canvas');k.width=W;k.height=H;const x=k.getContext('2d');x.fillStyle=c;x.fillRect(0,0,W,H);return k;};
    const A=mk('#203060'),B=mk('#c08040'),cv=document.createElement('canvas');cv.width=W;cv.height=H;const R=new LQTACTransitions.Renderer(cv);
    const px=()=>{const k=document.createElement('canvas');k.width=W;k.height=H;const x=k.getContext('2d');x.drawImage(cv,0,0);return [...x.getImageData(W/2,H/2,1,1).data];};
    r.ends={};for(const id of ['flashWhite','flashGold','dipBlack','lightDoor','blurDissolve','zoomBlur','wipeUp','wipeDown','inkSpread','filmBurn']){R.draw(id,A,B,0,{});const a=px();R.draw(id,A,B,1,{});const b=px();R.draw(id,A,B,.5,{});const m=px();r.ends[id]=[a,b,m];}
    const gen=(name,bg,text,top)=>({version:1,type:'title',name,duration:5,background:bg,objects:[{type:'textbox',text,left:200,top,width:1520,fontSize:140,fontFamily:'Georgia',fill:'#ffffff',textAlign:'center',scaleX:1,scaleY:1,opacity:1,angle:0}],motion:{preset:'none',in:0,out:0,easing:'smooth'},keys:[]});
    const g=(gn,s,d,x={})=>({kind:'video',name:gn.name,filePath:'',generator:gn,startSeconds:s,durationSeconds:d,sourceOffsetSeconds:0,playbackRate:1,gain:1,fadeInSeconds:0,fadeOutSeconds:0,...x});
    await restoreProject({format:'LQTAC Studio',version:1,name:'z',fps:24,time:0,zoom:1,zoomStart:0,library:[],tracks:[
      {id:'top',kind:'video',name:'Rótulos',envelope:[],clips:[g(gen('A',null,'A',200),0,3),g(gen('B',null,'B',200),2,3,{transition:'flashWhite'})]},
      {id:'bg',kind:'video',name:'Fondo',envelope:[],clips:[g(gen('Rojo','#801010','',600),0,5)]},
      {id:'mus',kind:'audio',name:'Música',envelope:[],duck:{source:'voz',amount:9,attack:.25,release:.6},clips:[]},{id:'voz',kind:'audio',name:'Voz',envelope:[],clips:[]}]});
    const frame=await captureProjectFrame(2.5,640,360),img=new Image();img.src='data:image/png;base64,'+frame;await img.decode();const k=document.createElement('canvas');k.width=640;k.height=360;const x=k.getContext('2d');x.drawImage(img,0,0);r.mid=[...x.getImageData(320,300,1,1).data];
    r.duck=projectSnapshot().tracks.find(t=>t.id==='mus').duck;r.cards=document.querySelectorAll('.transition-card').length;r.loudness=document.querySelectorAll('#renderLoudness option').length;void LQTACGenerators.edit('title');for(let i=0;i<100&&!document.querySelector('#genFeather');i++)await new Promise(x=>setTimeout(x,100));r.feather=!!document.querySelector('#genFeather');r.effectOptions=[...document.querySelectorAll('#genInEffect option')].map(o=>o.value);document.querySelector('#generatorEditor')?.close();
    const s=document.createElement('canvas');s.width=400;s.height=200;const c=s.getContext('2d');c.fillStyle='#000';c.fillRect(0,0,400,200);c.fillStyle='#fff';c.fillRect(196,0,8,200);
    const out=LQTACVideoEffects.draw(s,{enabled:true,glow:1,glowRadius:24,glowThreshold:.5},1,1),o=document.createElement('canvas');o.width=400;o.height=200;o.getContext('2d').drawImage(out,0,0);const d=o.getContext('2d').getImageData(0,100,400,1).data;
    r.halo=[];for(let i=0;i<=30;i+=2)r.halo.push(d[(204+i)*4]);return r;})()`);
  for(const [id,[a,b,m]] of Object.entries(r.ends)){assert.deepEqual(a.slice(0,3),[32,48,96],id+' start');assert.deepEqual(b.slice(0,3),[192,128,64],id+' end');}
  assert(r.ends.flashWhite[2][0]>230&&r.ends.dipBlack[2][0]<20,'flash and dip midpoints');
  // A white flash between two titles must cover the red track below (it used to be drawn underneath).
  assert(r.mid[0]>200&&r.mid[1]>200,'transition into a title is above lower tracks: '+r.mid);
  assert.deepEqual(r.duck,{source:'voz',amount:9,attack:.25,release:.6});assert.equal(r.cards,17);assert.equal(r.loudness,4);assert(r.feather);assert(['expandX','flicker'].every(e=>r.effectOptions.includes(e)),'title effect list');
  // Glow falls off smoothly: no isolated bright copy beyond the first samples.
  for(let i=2;i<r.halo.length;i++)assert(r.halo[i]<=r.halo[i-1]+6,'glow without ghost copies '+r.halo);
  console.log('Transitions, title z-order, glow falloff and UI controls OK');
  console.log('0.29 VERIFICATION PASSED',root);clearTimeout(timer);app.exit(0);
}catch(error){console.error(error);app.exit(1);}});
