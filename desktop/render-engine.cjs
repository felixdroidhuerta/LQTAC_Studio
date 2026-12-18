const fs = require('node:fs');
const path = require('node:path');
const {spawn,execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {randomUUID} = require('node:crypto');
const {validateProject} = require('./project-io.cjs');
const {enabled,balance,calibrated} = require('../dist/assets/work-model.js');
const presets = {
  gif:{label:'GIF animado · sin audio',video:true,silent:true,args:['-loop','0']},
  mp4:{label:'Vídeo MP4 · H.264 + AAC',video:true,args:['-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart']},
  webm:{label:'Vídeo WebM · VP9 + Opus',video:true,args:['-c:v','libvpx-vp9','-crf','32','-b:v','0','-deadline','realtime','-cpu-used','6','-pix_fmt','yuv420p','-c:a','libopus','-b:a','160k']},
  wav:{label:'Audio WAV · PCM 24 bits',args:['-c:a','pcm_s24le']},
  mp3:{label:'Audio MP3 · 320 kb/s',args:['-c:a','libmp3lame','-b:a','320k']},
  flac:{label:'Audio FLAC · sin pérdida',args:['-c:a','flac']},
  m4a:{label:'Audio M4A · AAC 256 kb/s',args:['-c:a','aac','-b:a','256k']}
};
const ducking=require('../dist/assets/audio-ducking.js');
function ffmpegPath() {
  const bundled=path.join(__dirname,'codecs','ffmpeg.exe');
  if(fs.existsSync(bundled)) return bundled;
  try {return require('ffmpeg-static');} catch {throw new Error('Falta el motor de exportación local. Utiliza el paquete portable completo.');}
}
const number = n => Number(n).toFixed(6);
const renameBlocked = error => ['EPERM','EACCES','EBUSY'].includes(error?.code);
async function commitOutput(temporary,output) {
  for(let attempt=0;attempt<5;attempt++) {
    try {await fs.promises.rename(temporary,output);return output;}
    catch(error) {
      if(!renameBlocked(error))throw error;
      if(attempt<4)await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
    }
  }
  // Windows may keep an existing MP4 open in a player or another editor.
  // Keep that file untouched and give the completed render a unique name.
  if(!fs.existsSync(output))throw new Error(`No se pudo guardar el render en ${output}. El vídeo terminado se conserva en ${temporary}.`);
  const parsed=path.parse(output);
  const alternative=path.join(parsed.dir,`${parsed.name} - render ${randomUUID().slice(0,8)}${parsed.ext}`);
  try {await fs.promises.rename(temporary,alternative);return alternative;}
  catch(error){throw new Error(`El destino está bloqueado y tampoco se pudo guardar una copia. El vídeo terminado se conserva en ${temporary}.`,{cause:error});}
}
function envelopeExpression(points) {
  if (!points.length) return '1';
  let expression=number(points.at(-1).value);
  for(let i=points.length-2;i>=0;i--) {
    const a=points[i],b=points[i+1], delta=b.time-a.time;
    const segment=delta>0?`${number(a.value)}+(t-${number(a.time)})*${number((b.value-a.value)/delta)}`:number(b.value);
    expression=`if(lt(t,${number(b.time)}),${segment},${expression})`;
  }
  return `if(lt(t,${number(points[0].time)}),${number(points[0].value)},${expression})`;
}
function curveExpression(type,tables,p){
  const samples=tables?.[type];if(!samples?.length)return `clip(${p},0,1)`;
  if(calibrated(type,samples)){const x=`clip(${p},0,1)`;return {Linear:x,Fast:`1-pow(1-${x},2)`,Slow:`pow(${x},2)`,Smooth:`pow(${x},2)*(3-2*${x})`,Sharp:`(pow(2*${x}-1,3)+1)/2`,None:`gte(${x},1)`}[type];}
  const n=samples.length-1;let expression=number(samples[n]);
  for(let i=n-1;i>=0;i--){const a=i/n,b=(i+1)/n;expression=`if(lt(${p},${number(b)}),${number(samples[i])}+(${p}-${number(a)})*${number((samples[i+1]-samples[i])*n)},${expression})`;}
  return `if(lte(${p},0),${number(samples[0])},${expression})`;
}
async function hasAudio(filePath) {
  try {await promisify(execFile)(ffmpegPath(),['-hide_banner','-i',filePath],{windowsHide:true,maxBuffer:1024*1024});return false;}
  catch(error) {return /Stream .*Audio:/.test(error.stderr||'');}
}
async function startRender({project,profile,width=1280,height=720,fps=24,output,effectsDirectory,range=project.renderRange,loudness},progress=()=>{}) {
  validateProject(project);
  if(loudness!==undefined&&loudness!==null&&![-14,-16,-23].includes(loudness)) throw new Error('Volumen final no válido: usa -14, -16 o -23 LUFS.');
  const preset=presets[profile];
  if(!preset || ![10,15,24,25,30].includes(fps) || ![[640,360],[1280,720],[1920,1080],[360,640],[720,1280],[1080,1920],[1080,1350],[1080,1080],[1440,1080],[1080,1440]].some(([w,h])=>w===width&&h===height)) throw new Error('Formato de exportación no válido.');
  const clips=project.tracks.flatMap(t=>t.clips);
  if(!clips.length) throw new Error('El proyecto no tiene eventos que exportar.');
  if(clips.some(c=>c.kind!=='subtitle'&&path.resolve(c.filePath).toLowerCase()===path.resolve(output).toLowerCase())) throw new Error('El destino no puede sobrescribir un medio del proyecto.');
  const bounds=require('../dist/assets/render-range-model.js').bounds(project,range);
  project=structuredClone(project);
  // Autotune guide tracks are resolved before muted/disabled tracks are dropped: a silenced guide still guides.
  for(const track of project.tracks)for(const clip of track.clips)if(clip.kind==='audio'&&clip.audioFx?.enabled&&clip.audioFx.autotune&&clip.audioFx.autotuneGuideTrack){const guide=project.tracks.find(t=>t.id===clip.audioFx.autotuneGuideTrack);clip.autotuneGuide=require('../dist/assets/autotune-core.js').guidePieces(clip,(guide?.clips||[]).filter(c=>c!==clip&&c.kind==='audio'));}
  project.tracks=project.tracks.filter(t=>enabled(t,project.tracks)).map(t=>({...t,clips:t.clips.filter(c=>!c.mute&&c.startSeconds<bounds.end&&c.startSeconds+c.durationSeconds>bounds.start)}));
  for(const c of project.tracks.flatMap(t=>t.clips).filter(c=>c.kind!=='subtitle'&&!c.generator)) if(!c.filePath || !fs.existsSync(c.filePath)) throw new Error('Medio no encontrado: '+c.filePath);
  project=structuredClone(project);
  const cache=effectsDirectory||path.join(require('node:os').tmpdir(),'lqtac-effects-cache');
  if(!preset.silent)for(const track of project.tracks)for(const clip of track.clips)if(clip.kind==='audio'&&clip.reverse){clip.filePath=await require('./reverse-media.cjs').prepare({filePath:clip.filePath,kind:'audio',offset:clip.sourceOffsetSeconds||0,duration:clip.durationSeconds*(clip.playbackRate||1)},path.join(cache,'reverse'));clip.sourceOffsetSeconds=0;clip.sourceDurationSeconds=clip.durationSeconds*(clip.playbackRate||1);clip.reverse=false;}
  if(!preset.silent)for(const track of project.tracks)for(const clip of track.clips)if(clip.kind==='audio'&&clip.audioFx?.enabled){const animated=require('../dist/assets/effects-model.js').animatedAudio(clip.audioFx);clip.filePath=await require('./effects-audio.cjs').prepare(clip.filePath,clip.audioFx,cache,{offset:clip.sourceOffsetSeconds||0,duration:clip.durationSeconds,rate:clip.playbackRate||1,...(clip.autotuneGuide?{guide:clip.autotuneGuide}:{})});if(animated){clip.sourceOffsetSeconds=0;clip.playbackRate=1;}}
  const renderClips=project.tracks.flatMap(t=>t.clips);
  const duration=bounds.duration;
  const temporary=path.join(path.dirname(output),`.lqtac-render-${process.pid}-${Date.now()}.${profile}`);
  const args=['-hide_banner','-y'];
  let input=0;
  if(preset.video) {args.push('-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0');input++;}
  const audioPaths=preset.silent?[]:[...new Set(renderClips.filter(c=>c.kind==='audio').map(c=>c.filePath))];
  const available=new Map(await Promise.all(audioPaths.map(async p=>[p,await hasAudio(p)])));
  const filters=[],labels=[];
  for(const track of project.tracks.filter(t=>!preset.silent&&enabled(t,project.tracks))) for(const clip of track.clips.filter(c=>!c.mute&&c.kind==='audio'&&available.get(c.filePath))) {
    args.push('-i',clip.filePath);
    let gain=envelopeExpression(track.envelope).replace(/\bt\b/g,`(t+${number(clip.startSeconds)})`);
    gain+=`*${number((track.gain??1)*(clip.gain??1))}`;
    // Automatic ducking under a guide track (same curve as the preview, see audio-ducking.js).
    if(track.duck){const guide=project.tracks.find(t=>t.id===track.duck.source);if(guide){const spans=guide.clips.filter(c=>!c.mute&&c.kind==='audio').map(c=>({start:c.startSeconds,end:c.startSeconds+c.durationSeconds}));const duck=ducking.expression(track.duck,spans,`(t+${number(clip.startSeconds)})`,clip.startSeconds,clip.startSeconds+clip.durationSeconds);if(duck!=='1')gain+=`*${duck}`;}}
    if(clip.fadeInSeconds>0)gain+=`*(${curveExpression(clip.fadeInCurve,clip.vegasCurves,`t/${number(clip.fadeInSeconds)}`)})`;
    if(clip.fadeOutSeconds>0)gain+=`*(1-(${curveExpression(clip.fadeOutCurve,clip.vegasCurves,`(t-${number(clip.durationSeconds-clip.fadeOutSeconds)})/${number(clip.fadeOutSeconds)}`)}))`;
    for(const peer of track.clips.filter(c=>clip.autoCrossfade!==false&&c!==clip&&!c.mute&&c.kind==='audio')) {
      const left=Math.max(clip.startSeconds,peer.startSeconds),right=Math.min(clip.startSeconds+clip.durationSeconds,peer.startSeconds+peer.durationSeconds);
      if(right<=left) continue;
      const p=`((t+${number(clip.startSeconds)}-${number(left)})/${number(right-left)})`;
      gain+=`*if(between(t+${number(clip.startSeconds)},${number(left)},${number(right)}),${clip.startSeconds>peer.startSeconds?p:`1-${p}`},1)`;
    }
    const label='a'+labels.length;
    let rate=clip.playbackRate??1;const tempo=[];while(rate>2){tempo.push('atempo=2');rate/=2;}while(rate<.5){tempo.push('atempo=0.5');rate/=.5;}tempo.push('atempo='+number(rate));
    const pan=balance(track.pan||0);
    filters.push(`[${input++}:a]atrim=start=${number(clip.sourceOffsetSeconds||0)}:duration=${number(clip.durationSeconds*(clip.playbackRate??1))},asetpts=PTS-STARTPTS,${tempo.join(',')},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,pan=stereo|c0=${number(pan.left)}*c0|c1=${number(pan.right)}*c1,aeval=exprs='val(0)*(${gain})|val(1)*(${gain})':c=stereo,aformat=channel_layouts=stereo,adelay=${Math.round(clip.startSeconds*48000)}S:all=1[${label}]`);
    labels.push(`[${label}]`);
  }
  if(labels.length) filters.push(`${labels.join('')}amix=inputs=${labels.length}:normalize=0,apad${project.compatibility?'':',alimiter=limit=0.98:level=false'}[aout]`);
  else if(!preset.silent){args.push('-f','lavfi','-i','anullsrc=r=48000:cl=stereo');filters.push(`[${input}:a]anull[aout]`);}
  if(!preset.silent){for(let i=0;i<filters.length;i++)filters[i]=filters[i].replace(/\[aout\]$/, '[amixed]');filters.push(`[amixed]atrim=start=${number(bounds.start)}:end=${number(bounds.end)},asetpts=PTS-STARTPTS${Number.isFinite(loudness)?`,loudnorm=I=${loudness}:TP=-1.5:LRA=11,aresample=48000,atrim=end=${number(bounds.duration)}`:''}[aout]`);}
  if(profile==='gif')filters.push('[0:v]split[gifframes][gifcolors];[gifcolors]palettegen=stats_mode=single[palette];[gifframes][palette]paletteuse=new=1:dither=sierra2_4a[gifout]');
  const filterFile=temporary+'.filters.txt';await fs.promises.writeFile(filterFile,filters.join(';'),'utf8');args.push('-filter_complex_script',filterFile);
  if(preset.video) args.push('-map',profile==='gif'?'[gifout]':'0:v');
  if(!preset.silent)args.push('-map','[aout]');
  args.push('-t',number(duration),...preset.args,'-progress','pipe:1','-nostats',temporary);
  const child=spawn(ffmpegPath(),args,{windowsHide:true,stdio:['pipe','pipe','pipe']});
  let stderr='',cancelled=false,settled=false,frames=0;
  child.stderr.on('data',data=>{stderr=(stderr+data).slice(-10000);});
  child.stdout.on('data',data=>{const match=String(data).match(/out_time_us=(\d+)/);if(match)progress(Math.min(1,Number(match[1])/1e6/duration));});
  child.stdin.on('error',()=>{});
  const done=new Promise((resolve,reject)=>{
    child.once('error',error=>{void fs.promises.rm(filterFile,{force:true});reject(error);});
    child.once('close',async code=>{
      settled=true;
      try {
        if(cancelled)throw new Error('Exportación cancelada.');
        if(code!==0)throw new Error('No se pudo exportar: '+stderr);
        const saved=await commitOutput(temporary,output);resolve({output:saved,duration,frames});
      }catch(error){
        if(cancelled||code!==0)await fs.promises.rm(temporary,{force:true}).catch(()=>{});
        else if(fs.existsSync(temporary)&&!String(error.message).includes(temporary))error=new Error(`${error.message} El vídeo terminado se conserva en ${temporary}.`,{cause:error});
        reject(error);
      }finally{await fs.promises.rm(filterFile,{force:true}).catch(()=>{});}
    });
  });
  done.catch(()=>{});
  return {duration,startSeconds:bounds.start,video:!!preset.video,done,
    async frame(base64){if(settled||cancelled)throw new Error('La exportación se ha detenido.');const bytes=Buffer.from(base64,'base64');if(bytes.length>32*1024*1024)throw new Error('Fotograma demasiado grande.');await new Promise((resolve,reject)=>child.stdin.write(bytes,error=>error?reject(error):resolve()));frames++;},
    finish(){child.stdin.end();return done;},
    cancel(){cancelled=true;child.kill();}
  };
}
module.exports={presets,ffmpegPath,startRender,envelopeExpression,commitOutput};
