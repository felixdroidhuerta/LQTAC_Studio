// Automatic ducking: an audio track (music) goes down while another audio track (voice) has events.
// The level follows the voice events, not the signal, so preview and export give exactly the same curve.
// track.duck = {source: trackId, amount: dB (1–30), attack: s (0,02–2), release: s (0,05–4)}.
(function(root){
  const defaults={amount:9,attack:.25,release:.6};
  const finite=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  function validate(duck,trackId,tracks){
    if(duck===undefined||duck===null)return;
    if(typeof duck!=='object'||Array.isArray(duck)||Object.keys(duck).some(k=>!['source','amount','attack','release'].includes(k)))throw Error('Atenuación automática no válida.');
    if(typeof duck.source!=='string'||!duck.source||duck.source===trackId)throw Error('Pista guía de la atenuación no válida.');
    if(tracks&&!tracks.some(t=>t.id===duck.source&&(t.kind||'video')==='audio'))throw Error('La atenuación automática debe seguir a una pista de audio.');
    if(!finite(duck.amount,1,30)||!finite(duck.attack,.02,2)||!finite(duck.release,.05,4))throw Error('Valores de atenuación fuera de rango.');
  }
  const normalize=d=>({source:d.source,amount:Number(d.amount??defaults.amount),attack:Number(d.attack??defaults.attack),release:Number(d.release??defaults.release)});
  // Share of the full reduction (0–1) at project time T for voice spans [{start,end}].
  function activity(d,spans,T){let a=0;for(const s of spans){const v=Math.min((T-(s.start-d.attack))/d.attack,((s.end+d.release)-T)/d.release);if(v>a)a=v;if(a>=1)return 1;}return Math.max(0,Math.min(1,a));}
  const floor=d=>Math.pow(10,-d.amount/20);
  function gainAt(duck,spans,T){if(!duck)return 1;const d=normalize(duck);return 1-(1-floor(d))*activity(d,spans,T);}
  // FFmpeg expression of the same curve. `time` is the expression for project seconds; only spans touching [from,to] are kept.
  const n=x=>Number(x).toFixed(6);
  function expression(duck,spans,time,from,to){
    if(!duck)return '1';const d=normalize(duck);
    const near=spans.filter(s=>s.end+d.release>from&&s.start-d.attack<to).sort((a,b)=>a.start-b.start);
    if(!near.length)return '1';
    // Merge spans closer than attack+release: same curve, shorter expression.
    const merged=[];for(const s of near){const last=merged.at(-1);if(last&&s.start-last.end<=0)last.end=Math.max(last.end,s.end);else merged.push({...s});}
    const terms=merged.map(s=>`min((${time}-${n(s.start-d.attack)})/${n(d.attack)},(${n(s.end+d.release)}-${time})/${n(d.release)})`);
    let act=terms[0];for(let i=1;i<terms.length;i++)act=`max(${act},${terms[i]})`;
    return `(1-${n(1-floor(d))}*clip(${act},0,1))`;
  }
  const api={defaults,validate,normalize,activity,gainAt,expression};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.LQTACDucking=api;
})(typeof globalThis==='object'?globalThis:this);

// Page side: track menu entry and settings dialog. Only runs inside the editor.
if(typeof window==='object'&&typeof document==='object'&&typeof clipContextMenu!=='undefined')(()=>{
  const D=window.LQTACDucking;
  const trackName=track=>$$('#trackLabels .track-label strong')[$$('.track').indexOf(track)]?.textContent||track.dataset.track;
  const read=track=>{try{return track?.dataset.duck?JSON.parse(track.dataset.duck):null;}catch{return null;}};
  // Voice spans of the guide track (enabled, unmuted audio events), cached per render pass.
  let cache={stamp:-1,map:new Map()};
  function spans(sourceId){const stamp=performance.now()|0;if(cache.stamp!==stamp)cache={stamp,map:new Map()};if(cache.map.has(sourceId))return cache.map.get(sourceId);
    const src=$$('.track').find(t=>t.dataset.track===sourceId);let list=[];
    if(src&&trackIsEnabled(src))list=timelineClips().filter(c=>c.parentElement===src&&c.dataset.mute!=='true'&&(c.dataset.kind||src.dataset.kind)==='audio').map(c=>{const t=clipTiming(c);return {start:t.startSeconds,end:t.startSeconds+t.durationSeconds};});
    cache.map.set(sourceId,list);return list;}
  window.lqtacDuckGain=(track,time)=>{const d=read(track);return d?D.gainAt(d,spans(d.source),time):1;};

  const button=document.createElement('button');button.type='button';button.dataset.action='duck-track';button.textContent='Atenuar bajo otra pista…';button.style.display='none';clipContextMenu.append(button);
  new MutationObserver(()=>{button.style.display=contextTrack&&!contextClip&&contextTrack.dataset.kind==='audio'?'block':'none';}).observe(clipContextMenu,{attributes:true,attributeFilter:['class']});

  const dialog=document.createElement('dialog');dialog.id='duckDialog';dialog.className='work-dialog';dialog.style.width='min(460px,94vw)';document.body.append(dialog);
  dialog.innerHTML='<h2>Atenuación automática</h2><p>Esta pista baja de volumen mientras la pista guía tiene eventos (por ejemplo, la música bajo la voz). Se oye igual en la vista previa y en la exportación.</p>'+
    '<label>Pista guía<select id="duckSource"></select></label><label>Reducción (dB)<input id="duckAmount" type="number" min="1" max="30" step="0.5"></label>'+
    '<label>Bajada antes de la voz (s)<input id="duckAttack" type="number" min="0.02" max="2" step="0.05"></label><label>Recuperación después (s)<input id="duckRelease" type="number" min="0.05" max="4" step="0.05"></label>'+
    '<p id="duckStatus" role="status"></p><footer><button type="button" id="duckRemove">Quitar atenuación</button> <button type="button" id="duckCancel">Cancelar</button> <button type="button" id="duckApply" class="primary">Aplicar</button></footer>';
  const q=id=>dialog.querySelector('#'+id);let target=null;
  function open(track){target=track;const d=read(track)||D.defaults,others=$$('.track').filter(t=>t!==track&&t.dataset.kind==='audio');
    q('duckSource').replaceChildren(...others.map(t=>{const o=document.createElement('option');o.value=t.dataset.track;o.textContent=trackName(t);return o;}));
    if(!others.length){toast('Añade otra pista de audio (la voz) para usarla como guía.');return;}
    const guess=others.find(t=>/voz|voice|narra|di[aá]logo/i.test(trackName(t)));q('duckSource').value=d.source&&others.some(t=>t.dataset.track===d.source)?d.source:(guess||others[0]).dataset.track;
    q('duckAmount').value=d.amount;q('duckAttack').value=d.attack;q('duckRelease').value=d.release;q('duckRemove').hidden=!read(track);q('duckStatus').textContent='';dialog.showModal();}
  const num=(id,min,max)=>Math.max(min,Math.min(max,Number(q(id).value)));
  q('duckApply').onclick=()=>{if(!target?.isConnected)return dialog.close();const d={source:q('duckSource').value,amount:num('duckAmount',1,30),attack:num('duckAttack',.02,2),release:num('duckRelease',.05,4)};
    try{D.validate(d,target.dataset.track);}catch(error){q('duckStatus').textContent=error.message;return;}
    historyCheckpoint();target.dataset.duck=JSON.stringify(d);dialog.close();void renderTimelineAt(timelineTime);toast(`Atenuación automática: −${d.amount} dB bajo «${trackName($$('.track').find(t=>t.dataset.track===d.source))}»`);};
  q('duckRemove').onclick=()=>{if(target?.isConnected){historyCheckpoint();delete target.dataset.duck;void renderTimelineAt(timelineTime);toast('Atenuación automática quitada');}dialog.close();};
  q('duckCancel').onclick=()=>dialog.close();
  button.addEventListener('click',()=>{const track=contextTrack;hideClipContextMenu();if(track)open(track);});
  window.LQTACDucking.open=open;
})();
