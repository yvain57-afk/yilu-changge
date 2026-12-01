import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
const root='build/wechat-20261023',e='.cache/iphone-quick/wechat-20261023';
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(p+'/'+x.name):[p+'/'+x.name]);
const r=JSON.parse(fs.readFileSync(e+'/optimization.json')),manifest=JSON.parse(fs.readFileSync(e+'/art-manifest.json')),source=JSON.parse(fs.readFileSync(e+'/source-receipt.json'));
const errors=[];
for(const f of source.source_files)if(createHash('sha256').update(fs.readFileSync(f.path)).digest('hex')!==f.sha256)errors.push('Source changed: '+f.path);
const natives=walk(root+'/subpackages/resources/native');
for(const p of Object.values(manifest.sheets)){
 const meta=JSON.parse(fs.readFileSync('assets/resources/'+p+'.png.meta'));
 const file=natives.find(f=>path.basename(f).split('.')[0]===meta.uuid);
 if(!file){errors.push('Missing art '+p);continue;}
 const out=await sharp(file).metadata(),original=await sharp('assets/resources/'+p+'.png').metadata();
 if(out.width!==original.width||out.height!==original.height)errors.push('Dimensions '+p);
}
for(const p of natives.filter(p=>p.endsWith('.mp3'))){if(fs.statSync(p).size<100)errors.push('Empty audio '+p);}
for(const p of walk(root).filter(p=>p.endsWith('.json'))){try{JSON.parse(fs.readFileSync(p))}catch{errors.push('Invalid JSON '+p)}}
const config=JSON.parse(fs.readFileSync(root+'/project.config.json'));
const identity=JSON.parse(fs.readFileSync(e+'/account-boundary.json'));
if(config.appid!=='touristappid'&&(identity.mode!=='developer_test_account'||config.appid!==identity.appid))errors.push('Unexpected account binding');
const result={errors,artSheets:Object.keys(manifest.sheets).length,gameplaySourceUnchanged:!errors.some(x=>x.startsWith('Source')),totalMiB:r.after/1048576,mainMiB:r.main/1048576,sizePassed:r.after<=r.totalBudget&&r.main<=r.mainBudget,upload:false,phoneTest:false,scope:'Static resources/size verification; no DevTools or device acceptance'};
fs.writeFileSync(e+'/verification.json',JSON.stringify(result,null,2));console.log(result);if(errors.length)process.exitCode=1;
