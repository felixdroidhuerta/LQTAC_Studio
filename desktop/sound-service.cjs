// Generated sounds on disk: renders a recipe (dist/assets/sound-model.js) in a worker thread and saves it as a new WAV.
// Never overwrites a file unless asked to. The recipe is stored inside the WAV, so the sound can be edited again.
const fs=require('node:fs/promises'),path=require('node:path'),{Worker}=require('node:worker_threads');
const MODEL=path.join(__dirname,'..','dist','assets','sound-model.js'),model=require(MODEL);
const WORKER=`const {workerData,parentPort}=require('node:worker_threads');const M=require(workerData.model),s=M.render(workerData.recipe),bytes=M.encodeWav(s);parentPort.postMessage({bytes,durationSeconds:s.durationSeconds,anchor:s.anchor,recipe:s.recipe},[bytes.buffer]);`;
function render(recipe){recipe=model.normalize(recipe);return new Promise((resolve,reject)=>{const worker=new Worker(WORKER,{eval:true,workerData:{model:MODEL,recipe}});worker.once('message',resolve);worker.once('error',reject);worker.once('exit',code=>{if(code)reject(Error('No se pudo generar el sonido'));});});}
const fileName=name=>name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').replace(/[. ]+$/,'').trim().slice(0,60)||'Sonido';
async function save(recipe,{filePath,directory,overwrite=false}){
  const sound=await render(recipe),{bytes,...info}=sound;
  if(filePath){if(!path.isAbsolute(filePath)||!/\.wav$/i.test(filePath))throw Error('El destino debe ser un archivo WAV local');try{await fs.writeFile(filePath,bytes,{flag:overwrite?'w':'wx'});}catch(error){throw error.code==='EEXIST'?Error('El destino ya existe. Usa overwrite=true para reemplazarlo'):error;}}
  else{await fs.mkdir(directory,{recursive:true});const base=fileName(info.recipe.name);for(let n=1;;n++){filePath=path.join(directory,base+(n>1?' '+n:'')+'.wav');try{await fs.writeFile(filePath,bytes,{flag:'wx'});break;}catch(error){if(error.code!=='EEXIST'||n>=9999)throw error;}}}
  return {filePath,name:path.basename(filePath),...info};
}
// First folder that accepts the file: the project's own folder may be read-only or on a disconnected drive.
async function saveInFirst(recipe,directories){let last;for(const directory of directories)try{return await save(recipe,{directory});}catch(error){if(!['EACCES','EPERM','EROFS','ENOENT','ENOTDIR'].includes(error.code))throw error;last=error;}throw last;}
// Reads only the chunk headers and the recipe, not the audio. null = not a generated sound.
async function recipeOf(filePath){
  if(typeof filePath!=='string'||!path.isAbsolute(filePath)||!/\.wav$/i.test(filePath))return null;let handle;
  try{handle=await fs.open(filePath,'r');const {size}=await handle.stat(),head=Buffer.alloc(12);await handle.read(head,0,12,0);if(head.toString('latin1',0,4)!=='RIFF'||head.toString('latin1',8,12)!=='WAVE')return null;
    for(let at=12,i=0;at+8<=size&&i<64;i++){await handle.read(head,0,8,at);const length=head.readUInt32LE(4);if(head.toString('latin1',0,4)==='lqsn'){if(length>65536)return null;const data=Buffer.alloc(length);await handle.read(data,0,length,at+8);return model.normalize(JSON.parse(data.toString('utf8')));}at+=8+length+length%2;}
  }catch{}finally{await handle?.close();}
  return null;
}
// "Mis sonidos": the person's own recipes, kept in the profile and shared by every project.
function createSoundLibrary(directory){
  const file=path.join(directory,'my-sounds.json');
  const check=list=>{if(!Array.isArray(list)||list.length>1000)throw Error('Lista de sonidos no válida');return list.map(model.normalize);};
  async function load(){let data;try{data=JSON.parse(await fs.readFile(file,'utf8'));}catch(error){if(error.code==='ENOENT')return [];throw Error('No se pudieron leer tus sonidos: '+error.message);}return check(data.sounds);}
  async function saveAll(list){const text=JSON.stringify({format:'Cinema Studio sounds',version:1,sounds:check(list)});await fs.mkdir(directory,{recursive:true});const temporary=file+'.'+process.pid+'.tmp';await fs.writeFile(temporary,text);await fs.rename(temporary,file);return list.length;}
  return {load,save:saveAll,file};
}
module.exports={render,save,saveInFirst,recipeOf,createSoundLibrary,fileName,model};
