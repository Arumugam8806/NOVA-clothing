import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();
const metaFile=path.join(root,'server','fashion-catalog.json');
const imageDir=path.join(root,'client','public','images','catalog');
await fs.mkdir(imageDir,{recursive:true});
const previous=JSON.parse(await fs.readFile(metaFile,'utf8'));
const targets={Men:300,Women:380,Footwear:160,Accessories:160};
const counts=Object.fromEntries(Object.keys(targets).map(g=>[g,previous.filter(x=>x.group===g).length]));
const typeCounts=new Map();for(const x of previous){const k=x.group+'|'+x.type;typeCounts.set(k,(typeCounts.get(k)||0)+1);}
const ids=new Set(previous.map(x=>String(x.id))), candidates={Men:[],Women:[],Footwear:[],Accessories:[]};
const excluded=/(kids?|boys?|girls?|infant|baby|toddler|bra|brief|lingerie|innerwear|underwear|nightwear|night ?suit|sleepwear|camisole|panty|panties)/i;
const wanted=(r)=>{
 const type=String(r.article_type||'');const name=String(r.product_display_name||'');
 if(!type||!name||excluded.test(type)||excluded.test(name))return null;
 if(r.master_category==='Footwear'&&['Men','Women'].includes(r.gender))return 'Footwear';
 if(r.master_category==='Accessories'&&['Men','Women','Unisex'].includes(r.gender))return 'Accessories';
 if(r.master_category==='Apparel'&&['Men','Women'].includes(r.gender))return r.gender;
 return null;
};
async function getPage(offset){
 const url=`https://datasets-server.huggingface.co/rows?dataset=PestoRosso%2Flamoda-fashion-product-images&config=default&split=train&offset=${offset}&length=100`;
 let last;
 for(let i=0;i<5;i++){try{const response=await fetch(url);if(!response.ok)throw Error(`HTTP ${response.status}`);return await response.json();}catch(e){last=e;await new Promise(r=>setTimeout(r,500*(i+1)));}}
 throw last;
}
const pages=44239;const width=10;
for(let start=0;start<pages&&Object.keys(targets).some(g=>counts[g]<targets[g]);start+=100*width){
 const offsets=Array.from({length:Math.min(width,Math.ceil((pages-start)/100))},(_,i)=>start+i*100);
 let batches;
 try{batches=await Promise.all(offsets.map(getPage));}catch(e){console.error('Could not retrieve dataset block',start,e.message);continue;}
 for(const batch of batches){for(const x of batch.rows||[]){const r=x.row,id=String(r.id),group=wanted(r);if(!group||ids.has(id))continue;
  const cap=group==='Men'||group==='Women'?70:65;const type=String(r.article_type);const key=group+'|'+type;
  if(counts[group]>=targets[group]+25||(typeCounts.get(key)||0)>=cap)continue;
  ids.add(id);typeCounts.set(key,(typeCounts.get(key)||0)+1);
  candidates[group].push({id:Number(r.id),group,type,colour:String(r.base_color||'Black'),name:String(r.product_display_name),gender:String(r.gender),url:r.image?.src});
  counts[group]++;
 }}
 console.log('Metadata',start,JSON.stringify(counts));
}
const initial=JSON.parse(await fs.readFile(metaFile,'utf8'));
const existing=Object.fromEntries(Object.keys(targets).map(g=>[g,initial.filter(x=>x.group===g)]));
const allNew=Object.values(candidates).flat();let next=0,done=0;const good=[];const total=allNew.length;
async function worker(){while(true){const i=next++;if(i>=total)return;const item=allNew[i];const out=path.join(imageDir,`fashion-${item.id}.jpg`);let ok=false;
 for(let attempt=0;attempt<4&&!ok;attempt++){try{const old=await fs.stat(out).catch(()=>null);if(old?.size>1000){ok=true;break;}const res=await fetch(item.url);if(!res.ok)throw Error(`HTTP ${res.status}`);const bytes=Buffer.from(await res.arrayBuffer());if(bytes.length<1000)throw Error('image response was empty');await fs.writeFile(out,bytes);ok=true;}catch(e){if(attempt===3)console.error('Image failed',item.id,e.message);else await new Promise(r=>setTimeout(r,400*(attempt+1)));}}
 if(ok)good.push(item);done++;if(done%100===0)console.log('Downloaded',done,'/',total);
}}
await Promise.all(Array.from({length:18},worker));
const output=[];for(const group of Object.keys(targets)){const old=existing[group].slice(0,targets[group]);const need=targets[group]-old.length;const added=good.filter(x=>x.group===group).slice(0,need);if(added.length<need)throw Error(`${group} needs ${need}, only ${added.length} images downloaded. Existing catalog is unchanged.`);output.push(...old,...added);}
await fs.writeFile(metaFile,JSON.stringify(output,null,2)+'\n');
console.log('Catalog ready',output.length,JSON.stringify(Object.fromEntries(Object.keys(targets).map(g=>[g,output.filter(x=>x.group===g).length]))));
