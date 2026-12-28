// Sound generator: model (every factory sound: determinism, level, silence at the ends, seamless loops, exact music length),
// WAV with its recipe, editor (preview, insert aligned with the cut, undo, save/open, edit in place, My sounds), MCP and render.
// Usage: electron desktop\verify-sounds.cjs [outputFolder]   (the folder receives a screenshot and the WAV files)
const {app,BrowserWindow}=require('electron'),path=require('node:path'),fs=require('node:fs/promises'),assert=require('node:assert/strict');
const {promisify}=require('node:util'),run=promisify(require('node:child_process').execFile);
const root=path.join(app.getPath('temp'),'lqtac-sounds-test-'+process.pid),out=process.argv.slice(2).find(a=>!a.startsWith('-')&&!/verify-sounds/.test(a));
app.setPath('userData',path.join(root,'profile'));app.setPath('documents',path.join(root,'documents'));
app.on('browser-window-created',(_e,w)=>w.webContents.setBackgroundThrottling(false));
const S=require('../dist/assets/sound-model.js'),service=require('./sound-service.cjs'),io=require('./project-io.cjs');
require('./main.cjs');
const peak=x=>x.reduce((p,v)=>Math.max(p,Math.abs(v)),0),near=(a,b,tolerance,label)=>assert(Math.abs(a-b)<=tolerance,label+': '+a+' ≠ '+b);
// Yields between sounds: a blocked main process stalls the window and Electron's own services.
const breathe=()=>new Promise(r=>setImmediate(r));
async function model(){
  const ids=new Set();
  for(const p of S.presets){
    await breathe();assert(!ids.has(p.id),'repeated id '+p.id);ids.add(p.id);const r=S.fromPreset(p),s=S.render(r),n=s.left.length;
    assert(s.left.every(Number.isFinite)&&s.right.every(Number.isFinite),p.name+' finite');near(Math.max(peak(s.left),peak(s.right)),.98*10**(r.params.gain/20),.002,p.name+' peak');
    if(r.loop||r.type==='music')near(s.durationSeconds,r.duration,.001,p.name+' length');
    if(r.loop){let step=0;for(let i=1;i<n;i++)step=Math.max(step,Math.abs(s.left[i]-s.left[i-1]));assert(Math.abs(s.left[0]-s.left[n-1])<=step*1.01+.001,p.name+' seam');}
    else assert(Math.abs(s.left[n-1])<.002&&Math.abs(s.right[n-1])<.002,p.name+' ends in silence');
  }
  const a=S.render(S.create('glitch',{seed:5})),b=S.render(S.create('glitch',{seed:5})),c=S.render(S.create('glitch',{seed:6}));assert.deepEqual(a.left,b.left,'same seed, same sound');assert.notDeepEqual(a.left,c.left,'another seed, another sound');
  // The marked strong point is where a whoosh is loudest and where a riser stops.
  const w=S.render(S.create('whoosh',{duration:2,params:{peak:.7,reverb:0}})),energy=[];for(let i=0;i<40;i++){let e=0;for(let k=0;k<2400;k++)e+=w.left[i*2400+k]**2;energy.push(e);}near((energy.indexOf(Math.max(...energy))+.5)*.05,w.anchor,.25,'whoosh strong point');
  assert.equal(S.anchor(S.create('riser',{duration:3})),3);assert.equal(S.anchor(S.create('impact')),0);
  const left=S.render(S.create('whoosh',{params:{panFrom:-1,panTo:-1,reverb:0}}));assert(peak(left.right)<.01&&peak(left.left)>.5,'pan left');
  for(const duration of [2,7.3,15,61.7]){await breathe();near(S.render(S.create('music',{duration})).durationSeconds,duration,.001,'music length');}
  for(const [bad,re] of [[{type:'nada'},/tipo desconocido/],[{duration:99},/duración/],[{seed:-1},/semilla/],[{loop:true},/bucle/],[{params:{from:1}},/Tono inicial/],[{params:{x:1}},/ajuste desconocido/],[{extra:1},/no admitido/],[{params:{from:NaN}},/Tono inicial/]])assert.throws(()=>S.normalize({...S.create('whoosh'),...bad}),re);
  for(const t of S.types.values())for(const end of ['min','max'])for(const seed of [1,2]){await breathe();const d=Math.min(Math.max(t.duration[0],end==='min'?0:1.5),t.duration[1]),s=S.render(S.create(t.id,{duration:d,seed,params:Object.fromEntries(t.params.filter(p=>!p.options).map(p=>[p.key,p[end]]))}));assert(s.left.every(Number.isFinite)&&s.right.every(Number.isFinite),t.id+' '+end+' limits');}
  return S.presets.length;
}
app.whenReady().then(async()=>{
 const watchdog=setTimeout(()=>{console.error('Sounds test timeout');app.exit(1);},170000);
 try{
  await fs.mkdir(root,{recursive:true});const ffmpeg=require('./render-engine.cjs').ffmpegPath();
  // WAV file: valid for FFmpeg, carries its recipe, never overwrites.
  const one=await service.save(S.create('bell',{name:'Aviso: "dos"/tres'}),{directory:path.join(root,'a')}),two=await service.save(S.create('bell',{name:'Aviso: "dos"/tres'}),{directory:path.join(root,'a')});assert.equal(one.name,'Aviso dos tres.wav');assert.equal(two.name,'Aviso dos tres 2.wav');
  assert.equal((await service.recipeOf(one.filePath)).name,'Aviso: "dos"/tres');await assert.rejects(service.save(S.create('bell'),{filePath:one.filePath}),/ya existe/);
  const probe=await run(ffmpeg,['-hide_banner','-i',one.filePath,'-f','null','-']);assert.match(probe.stderr,/pcm_s24le.*48000 Hz, stereo/);assert(!/error|invalid/i.test(probe.stderr),probe.stderr);
  const plain=path.join(root,'normal.wav');await run(ffmpeg,['-v','error','-f','lavfi','-i','sine=duration=1',plain]);assert.equal(await service.recipeOf(plain),null);assert.equal(await service.recipeOf(path.join(root,'no.wav')),null);
  const win=BrowserWindow.getAllWindows()[0];if(win.webContents.isLoading())await new Promise(r=>win.webContents.once('did-finish-load',r));
  const js=code=>win.webContents.executeJavaScript(code,true);await js('demoReady');const count=await model();
  const wait=async(code,label)=>{for(let i=0;i<200;i++){if(await js(code))return;await new Promise(r=>setTimeout(r,50));}throw Error('Waiting for '+label+' · '+await js("document.querySelector('#soundMessage')?.textContent||''"));};
  const project=()=>js('projectSnapshot()'),ready="/estéreo/.test(document.querySelector('#soundDialog .sound-main .sound-state')?.textContent||'')";
  await js("restoreProject({format:'LQTAC Studio',version:1,name:'Sonidos',library:[],tracks:[{id:'A1',kind:'audio',envelope:[],clips:[]}]})");
  // Same preview in the window as on disk.
  const same=await js("(()=>{const s=LQTACSound.render(LQTACSound.create('music',{duration:4}));return Array.from(s.left.subarray(40000,40050));})()"),disk=S.render(S.create('music',{duration:4})).left.subarray(40000,40050);disk.forEach((v,i)=>near(same[i],v,1e-6,'window and Node agree'));
  // Insert from the menu: the loudest point of the whoosh falls on the cursor.
  await js("(()=>{studioCommands.get(document.querySelector('[data-tool=sound-generator]').dataset.command).run();})()");await wait(ready,'preview');
  await js("(()=>{const d=document.querySelector('#soundDialog');d.querySelector('.sound-auto').checked=false;[...d.querySelectorAll('.sound-list button')].find(b=>b.textContent==='Barrido grave de cine').click();const p=d.querySelector('#soundPosition');p.value=5;})()");await wait(ready,'whoosh');
  await new Promise(r=>setTimeout(r,200));const shot=(await win.webContents.capturePage()).toPNG();await fs.writeFile(path.join(root,'generador.png'),shot);
  await js("document.querySelector('#soundInsert').click()");await wait("!document.querySelector('#soundDialog').open",'insert');
  let p=await project(),track=p.tracks.find(t=>t.role==='sounds'),clip=track.clips[0];const anchor=S.anchor(S.fromPreset(S.presets.find(x=>x.id==='barrido-grave-de-cine')));near(clip.startSeconds,5-anchor,.002,'aligned start');assert.equal(p.library.length,1);assert(clip.filePath.startsWith(path.join(root,'documents','Cinema Studio','Sonidos')),clip.filePath);
  await js('navigateHistory(false)');assert(!(await project()).tracks.some(t=>t.role==='sounds'),'one undo step');await js('navigateHistory(true)');
  // Too close to the start: trimmed so the strong point still falls on the mark.
  await js("LQTACSoundGenerator.open({recipe:LQTACSound.create('riser',{duration:3})})");await wait(ready,'riser');await js("document.querySelector('#soundPosition').value=1;document.querySelector('#soundTrack').value='A1';document.querySelector('#soundInsert').click()");await wait("!document.querySelector('#soundDialog').open",'insert riser');
  p=await project();clip=p.tracks.find(t=>t.id==='A1').clips[0];assert.equal(clip.startSeconds,0);near(clip.sourceOffsetSeconds,2,.002,'trimmed head');
  // Edit in place from the context menu: position, effects and gain stay.
  await js("(()=>{const c=$$('.clip').find(c=>c.closest('.track').dataset.role==='sounds');c.dataset.gain='0.5';const r=c.getBoundingClientRect();c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+3,clientY:r.top+3}));})()");
  await wait("document.querySelector('[data-action=edit-sound]').style.display==='block'",'context menu entry');await js("document.querySelector('[data-action=edit-sound]').click()");await wait("document.querySelector('#soundDialog').open&&"+ready,'edit');
  await js("(()=>{const d=document.querySelector('#soundDialog');d.querySelector('.sound-auto').checked=false;const i=d.querySelector('.sound-duration');i.value=.8;i.dispatchEvent(new Event('change'));const b=d.querySelector('[data-param=body]');b.value=0;b.dispatchEvent(new Event('input'));})()");await wait(ready,'edited preview');
  await js("document.querySelector('#soundKeep').click()");await wait("/Guardado en Mis sonidos/.test(document.querySelector('#soundMessage').textContent)",'my sounds');assert(await js("[...document.querySelectorAll('#soundDialog .sound-list button')][0].dataset.key==='mine:0'"));
  const before=(await project()).tracks.find(t=>t.role==='sounds').clips[0];await js("document.querySelector('#soundUpdate').click()");await wait("!document.querySelector('#soundDialog').open",'update');
  const after=(await project()).tracks.find(t=>t.role==='sounds').clips[0];assert.notEqual(after.filePath,before.filePath);assert.equal(after.startSeconds,before.startSeconds);assert.equal(after.gain,.5);const info=await service.recipeOf(after.filePath);assert.equal(info.params.body,0);assert.equal(info.duration,.8);assert(after.durationSeconds<before.durationSeconds);
  await js('navigateHistory(false)');assert.equal((await project()).tracks.find(t=>t.role==='sounds').clips[0].filePath,before.filePath,'undo returns the old sound');await js('navigateHistory(true)');
  // A normal WAV does not offer the entry.
  await js(`(async()=>{const c=createTimelineClip($$('.track')[0],{kind:'audio',name:'normal',filePath:${JSON.stringify(plain)},startSeconds:8,durationSeconds:1,sourceDurationSeconds:1},8/timelineDurationSeconds*100);c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:200,clientY:200}));await new Promise(r=>setTimeout(r,300));})()`);assert.equal(await js("document.querySelector('[data-action=edit-sound]').style.display"),'none');await js('hideClipContextMenu()');
  // Music fitted to the marked range.
  await js("window.lqtacRenderRange={start:2,end:14.5};LQTACSoundGenerator.open({recipe:LQTACSound.create('music',{duration:20})})");await wait(ready,'music');await js("(()=>{const d=document.querySelector('#soundDialog');d.querySelector('.sound-auto').checked=false;d.querySelector('#soundFit').click();d.querySelector('#soundTrack').value='new';d.querySelector('#soundInsert').click();})()");await wait("!document.querySelector('#soundDialog').open",'music insert');
  p=await project();clip=p.tracks.at(-1).clips[0];near(clip.startSeconds,2,.001,'music start');near(clip.durationSeconds,12.5,.001,'music length');await js('window.lqtacRenderRange=null');
  // LQTS round trip keeps everything; My sounds survives for other projects; bad data never reaches the disk.
  const file=path.join(root,'proyecto.lqts');await io.saveProject(file,await project());const opened=await io.openProject(file);assert.equal(opened.missing.length,0);assert.equal(opened.project.tracks.length,p.tracks.length);
  assert.equal((await js('window.lqtacDesktop.soundsLoad()')).length,1);await assert.rejects(js("window.lqtacDesktop.soundGenerate({version:1,type:'whoosh',name:'x',duration:1,seed:1,params:{},path:'C:/x'})"),/no admitido/);
  // MCP: catalogue, insertion aligned with a cut, errors.
  const {createBridge}=require('./mcp-bridge.cjs'),bridge=createBridge({directory:path.join(root,'mcp'),getWindow:()=>win,authorizeRender:()=>'',subtitles:{},saveSound:r=>service.saveInFirst(r,[path.join(plain,'imposible'),path.join(root,'mcp-sounds')])});
  const list=await bridge.call('cinema_sounds',{});assert.equal(list.types.length,S.types.size);assert(list.presets.some(x=>x.id.startsWith('mine:')));
  const made=await bridge.call('cinema_sound',{preset:'barrido-corto',at:20,params:{to:5000},seed:9});near(made.placed.strongPoint,20,.001,'MCP strong point');assert.equal(made.sound.recipe.params.to,5000);assert(made.sound.path.includes('mcp-sounds'),'falls back to the next folder');
  await assert.rejects(bridge.call('cinema_sound',{preset:'no-existe'}),/desconocido/);await assert.rejects(bridge.call('cinema_sound',{type:'whoosh',params:{from:1}}),/Tono inicial/);await assert.rejects(bridge.call('cinema_sound',{}),/preset o type/);
  // The export contains the generated sounds: silence outside them, signal on the cut.
  const solo={...await project(),renderRange:null};solo.tracks=solo.tracks.filter(t=>t.clips.some(c=>c.filePath===made.sound.path)).map(t=>({...t,clips:t.clips.filter(c=>c.filePath===made.sound.path)}));
  const mix=path.join(root,'mezcla.wav');await(await require('./render-engine.cjs').startRender({project:solo,range:{start:0,end:22},profile:'wav',output:mix,effectsDirectory:path.join(root,'fx')})).finish();
  const {stdout}=await run(ffmpeg,['-v','error','-i',mix,'-ac','1','-ar','8000','-f','f32le','-'],{encoding:'buffer',maxBuffer:1<<26}),pcm=new Float32Array(stdout.buffer.slice(stdout.byteOffset,stdout.byteOffset+stdout.length)),loud=(x,y)=>peak(pcm.subarray(x*8000,y*8000));assert(loud(19.8,20.2)>.1,'exported sound on the cut: '+loud(19.8,20.2));assert(loud(0,19)<.001,'silence before it');
  if(out){await fs.mkdir(out,{recursive:true});await fs.writeFile(path.join(out,'generador.png'),shot);}
  console.log(JSON.stringify({passed:true,count,root}));clearTimeout(watchdog);app.exit(0);
 }catch(e){console.error(e.stack);clearTimeout(watchdog);app.exit(1);}
});
