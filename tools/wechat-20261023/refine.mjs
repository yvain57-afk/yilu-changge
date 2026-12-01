import fs from 'node:fs';import path from 'node:path';import sharp from 'sharp';
const root='build/wechat-20261023',e='.cache/iphone-quick/wechat-20261023';const walk=p=>fs.readdirSync(p,{withFileTypes:true}).flatMap(x=>x.isDirectory()?walk(p+'/'+x.name):[p+'/'+x.name]);
const sources=new Map();for(const p of walk('assets/resources').filter(p=>p.endsWith('.png'))){if(fs.existsSync(p+'.meta'))sources.set(JSON.parse(fs.readFileSync(p+'.meta')).uuid,p);}
const ops=[];
for(const p of walk(root+'/subpackages/resources/native').filter(p=>p.endsWith('.png'))){const src=sources.get(path.basename(p).split('.')[0]);if(!src)continue;
 const candidate=await sharp(src).webp({quality:82,alphaQuality:100,effort:4}).toBuffer();if(candidate.length>=fs.statSync(p).size)continue;
 const a=await sharp(src).ensureAlpha().raw().toBuffer({resolveWithObject:true}),b=await sharp(candidate).ensureAlpha().raw().toBuffer({resolveWithObject:true});let sum=0,n=0,alpha=0;if(a.info.width!==b.info.width||a.info.height!==b.info.height)throw Error('dimensions');
 for(let i=0;i<a.data.length;i+=4){alpha=Math.max(alpha,Math.abs(a.data[i+3]-b.data[i+3]));if(a.data[i+3]>24){for(let j=0;j<3;j++)sum+=Math.abs(a.data[i+j]-b.data[i+j]);n+=3;}}
 if(alpha||sum/n>5){ops.push({source:src,keptPrevious:true,error:sum/n});continue;}
 const before=fs.statSync(p).size;fs.writeFileSync(p,candidate);ops.push({source:src,path:p,before,after:candidate.length,error:sum/n,alphaMaxError:alpha});
}
const report=JSON.parse(fs.readFileSync(e+'/optimization.json'));report.after=walk(root).reduce((n,p)=>n+fs.statSync(p).size,0);report.refinement=ops;fs.writeFileSync(e+'/optimization.json',JSON.stringify(report,null,2));console.log({MiB:report.after/1048576,accepted:ops.filter(x=>!x.keptPrevious).length,keptPrevious:ops.filter(x=>x.keptPrevious).length});
