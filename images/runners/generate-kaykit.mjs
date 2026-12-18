// Offline baker. RUNNER_TOOLS=/tmp/yep-runner-tools YEP_PLAYWRIGHT_MODULE=... node images/runners/generate-kaykit.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const root=process.env.RUNNER_TOOLS;
if(!root||!process.env.YEP_PLAYWRIGHT_MODULE) throw Error('Set RUNNER_TOOLS and YEP_PLAYWRIGHT_MODULE');
const require=createRequire(path.join(root,'package.json')),sharp=require('sharp'),{chromium}=require(process.env.YEP_PLAYWRIGHT_MODULE);
const out=path.dirname(new URL(import.meta.url).pathname),temp=fs.mkdtempSync(path.join(os.tmpdir(),'yep-kaykit-'));
const base='https://raw.githubusercontent.com/GeorgeQLe/assets-kaykit-3d-characters/af08a62d3669370ec4636ae6314b38cdcd5dd759/';
const names=['Rogue','Barbarian','Knight','Mage','Ranger','Druid','Engineer','Ninja'];
const paths=names.map(n=>n==='Ninja'?'assets/kaykit/mystery-monthly-series-4/8 - February 2024 - Ninja/character/Ninja.glb':`assets/kaykit/adventurers-2.0/Characters/gltf/${n}.glb`);
paths.push('assets/kaykit/adventurers-2.0/Animations/gltf/Rig_Medium/Rig_Medium_MovementBasic.glb','assets/kaykit/adventurers-2.0/Animations/gltf/Rig_Medium/Rig_Medium_General.glb','LICENSES/KayKit-CC0-License.txt');
const previous=fs.existsSync(path.join(out,'kaykit-manifest.json'))?JSON.parse(fs.readFileSync(path.join(out,'kaykit-manifest.json'))):null;
const sources=[];
let browser,server;
const watchdog=setTimeout(()=>{console.error("KayKit bake timeout");browser?.close();server?.close();fs.rmSync(temp,{recursive:true,force:true});process.exit(124);},180000);watchdog.unref();
try {
 for(let i=0;i<paths.length;i++) {const url=base+encodeURI(paths[i]);const r=await fetch(url,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(url+': '+r.status);const b=Buffer.from(await r.arrayBuffer());const sha256=createHash('sha256').update(b).digest('hex');if(previous&&previous.sources[i].sha256!==sha256)throw Error('Source checksum mismatch '+paths[i]);sources.push({path:paths[i],url,sha256,bytes:b.length});fs.writeFileSync(path.join(temp,i+'.glb'),b);if(i===10)fs.writeFileSync(path.join(out,'KayKit-CC0-License.txt'),b);}
 const html=`<style>body{margin:0}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><script type="module">
import * as T from 'three';import {GLTFLoader} from '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
const loader=new GLTFLoader(),scene=new T.Scene(),renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});renderer.setSize(256,384);renderer.setClearColor(0,0);document.body.append(renderer.domElement);
const camera=new T.OrthographicCamera(-1,1,1.5,-1.5,.1,30);camera.position.set(.35,2,-8);camera.lookAt(0,1.35,0);scene.add(new T.HemisphereLight(0xffffff,0x7c8397,2.2));const light=new T.DirectionalLight(0xffffff,2.5);light.position.set(-3,5,-4);scene.add(light);
const models=await Promise.all(Array.from({length:8},(_,i)=>loader.loadAsync('/'+i+'.glb'))),movement=await loader.loadAsync('/8.glb'),general=await loader.loadAsync('/9.glb');
const run=movement.animations.find(a=>a.name==='Running_A'),idle=general.animations.find(a=>a.name==='Idle_A');
// Druid antlers are wider than the shared body rig; one fixed model scale keeps the full silhouette inside its frame.
models[5].scene.scale.setScalar(.85);
const mixers=models.map(g=>{scene.add(g.scene);g.scene.visible=false;return new T.AnimationMixer(g.scene);});
// Animation tracks address the original exported bone names, including GLTFLoader's sanitized dots.
for(const [i,m] of mixers.entries()) for(const clip of [run,idle]) for(const track of clip.tracks){const node=track.name.slice(0,track.name.lastIndexOf('.'));if(!T.PropertyBinding.findNode(models[i].scene,node))throw Error('Missing animation target '+i+' '+node);}
window.metadata={runClip:run.name,idleClip:idle.name,durationMs:run.duration*1000};
window.draw=(index,frame)=>{models.forEach((g,i)=>g.scene.visible=i===index);const mixer=mixers[index];mixer.stopAllAction();const clip=frame===36?idle:run;mixer.clipAction(clip).reset().play();mixer.setTime(frame===36?0:frame/36*run.duration);scene.updateMatrixWorld(true);renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');};window.ready=true;
</script>`;
 server=http.createServer((req,res)=>{try{if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end(html);}const file=req.url.startsWith('/node_modules/')?root+req.url:path.join(temp,path.basename(req.url));res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const page=await browser.newPage();page.on('pageerror',e=>console.error(e));await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>window.ready);
 const animation=await page.evaluate(()=>window.metadata),characters=[];const contacts=[];
 for(let i=0;i<8;i++){const layers=[];for(let f=0;f<37;f++){const data=await page.evaluate(([i,f])=>window.draw(i,f),[i,f]);const input=await sharp(Buffer.from(data.split(',')[1],'base64')).resize(128,192).png().toBuffer();layers.push({input,left:f%6*128,top:Math.floor(f/6)*192});if(f===36)contacts.push({input,left:i*128,top:0});}const file='kaykit-'+names[i].toLowerCase()+'.webp';await sharp({create:{width:768,height:1344,channels:4,background:'#00000000'}}).composite(layers).webp({quality:90,alphaQuality:100}).toFile(path.join(out,file));const artifact=fs.readFileSync(path.join(out,file));characters.push({id:names[i],file,sha256:createHash('sha256').update(artifact).digest('hex'),bytes:artifact.length,sourceIndex:i,bib:{x:64,y:i===5?142:133},...animation});console.log(names[i],animation);}
 await sharp({create:{width:1024,height:192,channels:4,background:'#27334d'}}).composite(contacts).png().toFile('/tmp/ips-kaykit8-contact.png');
 fs.writeFileSync(path.join(out,'kaykit-manifest.json'),JSON.stringify({revision:'af08a62d3669370ec4636ae6314b38cdcd5dd759',atlas:{width:128,height:192,columns:6,rows:7,runFrames:36,idleFrame:36},characters,sources},null,2)+'\n');
}finally{clearTimeout(watchdog);if(browser)await browser.close();if(server)server.close();fs.rmSync(temp,{recursive:true,force:true});}
