const {field}=require('./intake-server.cjs');
const prefix='data:image/jpeg;base64,';
function media(b){
 const result={};
 if(b.snippet)result.snippet=field(b.snippet,3000);
 if(!b.illustration)return result;
 const src=field(b.illustration,120000,32);
 const encoded=src.slice(prefix.length),buf=Buffer.from(encoded,'base64');
 const bad=()=>{throw Error('Invalid field: image');};
 if(!src.startsWith(prefix)||encoded!==buf.toString('base64')||buf.readUInt16BE(0)!==0xffd8||buf.readUInt16BE(buf.length-2)!==0xffd9)bad();
 let frame=false,scan=false;
 for(let p=2;p+4<buf.length;){
   const tag=buf[p+1],size=buf.readUInt16BE(p+2);
   if(buf[p]!==255||size<2||p+2+size>buf.length)bad();
   if(tag===0xda){scan=true;break;}
   if(tag===0xc0||tag===0xc2){
     if(size<8||frame)bad();
     const height=buf.readUInt16BE(p+5),width=buf.readUInt16BE(p+7);
     if(!width||!height||width>1440||height>1440)bad();
     frame=true;
   }
   if(tag===0xe1)bad(); // No EXIF location data
   p+=size+2;
 }
 if(!scan||!frame)bad();
 return {...result,illustration:src,alt_text:field(b.alt_text,180,1)};
}
async function attach(rows,key,table,columns,db){
 const ids=[...new Set(rows.map(r=>r[key]).filter(Boolean))];
 if(!ids.length)return;
 const linked=await db(table+'?select=id,'+columns+'&id=in.('+ids.join(',')+')');
 const byId=new Map(linked.map(r=>[r.id,r]));
 for(const row of rows)if(row[key])row.context=byId.get(row[key])||null;
}
module.exports={media,attach};
