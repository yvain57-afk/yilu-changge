// Build-only optimization. Never edits source art or iOS output.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import sharp from 'sharp';
const root=path.resolve('build/wechat-20261023'), evidence=path.resolve('.cache/iphone-quick/wechat-20261023');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(p,e.name)):[path.join(p,e.name)]);
const hash=b=>createHash('sha256').update(b).digest('hex');
const manifest=JSON.parse(fs.readFileSync(evidence+'/art-manifest.json'));
const keep=new Set([...Object.values(manifest.sheets),'formal20260927/gate-digits',...['home-bg','map-bg','camp-bg','result-bg','hero-home','hero-blade','brand-title','gold-button'].map(x=>'ui20260925/'+x)]);
const originals=new Map();
for(const p of walk('assets/resources').filter(p=>!p.endsWith('.meta'))){const meta=p+'.meta';if(!fs.existsSync(meta))continue;const id=JSON.parse(fs.readFileSync(meta)).uuid;originals.set(id,{p,base:p.slice('assets/resources/'.length).replace(/\.[^.]+$/,'')});}
const ops=[];const before=walk(root).reduce((n,p)=>n+fs.statSync(p).size,0);
for(const p of walk(root+'/subpackages/resources/native')){
 const id=path.basename(p).split('.')[0],src=originals.get(id);if(!src)continue;
 const required=keep.has(src.base)||/^audio\/(shanhe|weapons)\//.test(src.base)||/^audio\/(gather|hit|break|hurt|warn)$/.test(src.base)||src.base==='formal20260927/gate-digits';
 if(!required){ops.push({path:path.relative(root,p),removed:true,source:src.p,bytes:fs.statSync(p).size});fs.unlinkSync(p);continue;}
 if(/\.png$/.test(p)){
 const original=fs.readFileSync(src.p),existing=fs.readFileSync(p),a=await sharp(original).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const candidate=hash(existing)!==hash(original)?existing:await sharp(original).webp({quality:92,alphaQuality:100,effort:6}).toBuffer();
 if(candidate.length>=original.length)continue;
 const b=await sharp(candidate).ensureAlpha().raw().toBuffer({resolveWithObject:true});let sum=0,count=0,alpha=0;
 if(a.info.width!==b.info.width||a.info.height!==b.info.height)throw Error('Dimension mismatch');
 for(let i=0;i<a.data.length;i+=4){alpha=Math.max(alpha,Math.abs(a.data[i+3]-b.data[i+3]));if(a.data[i+3]>24){for(let j=0;j<3;j++)sum+=Math.abs(a.data[i+j]-b.data[i+j]);count+=3;}}
 if(alpha!==0||sum/count>5){const lossless=await sharp(original).webp({lossless:true,effort:6}).toBuffer();fs.writeFileSync(p,lossless.length<original.length?lossless:original);ops.push({path:path.relative(root,p),source:src.p,qualityFallback:'lossless',after:fs.statSync(p).size});continue;}
 fs.writeFileSync(p,candidate);ops.push({path:path.relative(root,p),source:src.p,before:original.length,after:candidate.length,width:a.info.width,height:a.info.height,alphaMaxError:alpha,visibleRGBMAE:sum/count,sourceHash:hash(original),outputHash:hash(candidate),format:'webp'});
 }else if(p.endsWith('.wav')){
 const out=p.slice(0,-4)+'.mp3';execFileSync('/Users/yvainair/.local/bin/ffmpeg',['-v','error','-y','-i',p,'-codec:a','libmp3lame','-b:a','192k',out]);ops.push({path:path.relative(root,out),source:src.p,before:fs.statSync(p).size,after:fs.statSync(out).size});fs.unlinkSync(p);
 }
}
// Cocos native dependency descriptors must match the new audio extension.
for(const p of walk(root+'/subpackages/resources/import').filter(p=>p.endsWith('.json'))){const s=fs.readFileSync(p,'utf8');if(s.includes('".wav"'))fs.writeFileSync(p,s.replaceAll('".wav"','".mp3"'));}
const files=walk(root),after=files.reduce((n,p)=>n+fs.statSync(p).size,0),main=files.filter(p=>!p.includes('/subpackages/')).reduce((n,p)=>n+fs.statSync(p).size,0);
const report={before,after,main,mainBudget:4*1024*1024,totalBudget:30*1024*1024,ops,sourceUntouched:true,visualAcceptance:'pending',wechatDevice:'pending'};fs.writeFileSync(evidence+'/optimization.json',JSON.stringify(report,null,2));console.log({before,after,main,images:ops.filter(x=>x.format).length});
