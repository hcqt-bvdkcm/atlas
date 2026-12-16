// Reads selected local Atlas ZIP data only; never executes package code.
const MAX_FILE=40*1024*1024, MAX_ZIP=512*1024*1024;
const utf8=new TextDecoder("utf-8",{fatal:true});
const view=b=>new DataView(b);
const fail=()=>{throw new Error("ZIP không hợp lệ hoặc chưa được hỗ trợ.");};
async function range(file,a,b){
 if(!Number.isSafeInteger(a)||a<0||b<a||b>file.size)fail();
 return file.slice(a,b).arrayBuffer();
}
async function inflate(blob,size){
 if(!("DecompressionStream" in globalThis))throw new Error("Trình duyệt chưa hỗ trợ ZIP.");
 const reader=blob.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
 let total=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>size||total>MAX_FILE)fail();chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 if(total!==size)fail();return new Blob(chunks);
}
export async function openAtlasZip(file){
 if(!file||file.size<22||file.size>MAX_ZIP)throw new Error("Chọn ZIP Atlas tối đa 512 MiB.");
 const start=Math.max(0,file.size-65557),tail=view(await range(file,start,file.size));
 let end=-1;
 for(let p=tail.byteLength-22;p>=0;--p){if(tail.getUint32(p,true)===0x06054b50&&p+22+tail.getUint16(p+20,true)===tail.byteLength){end=p;break;}}
 if(end<0||tail.getUint16(end+4,true)||tail.getUint16(end+6,true))fail();
 const count=tail.getUint16(end+10,true),centralSize=tail.getUint32(end+12,true),centralStart=tail.getUint32(end+16,true);
 if(!count||count>5000||count!==tail.getUint16(end+8,true)||centralSize>8*1024*1024||centralStart+centralSize>start+end)fail();
 const central=view(await range(file,centralStart,centralStart+centralSize)),entries=new Map();let p=0;
 for(let i=0;i<count;i++){
  if(p+46>central.byteLength||central.getUint32(p,true)!==0x02014b50)fail();
  const flags=central.getUint16(p+8,true),method=central.getUint16(p+10,true),compressed=central.getUint32(p+20,true),size=central.getUint32(p+24,true);
  const n=central.getUint16(p+28,true),extra=central.getUint16(p+30,true),comment=central.getUint16(p+32,true),offset=central.getUint32(p+42,true);
  if(p+46+n+extra+comment>central.byteLength)fail();
  const name=utf8.decode(new Uint8Array(central.buffer,p+46,n));if(entries.has(name))fail();
  entries.set(name,{flags,method,compressed,size,offset});p+=46+n+extra+comment;
 }
 if(p!==central.byteLength)fail();
 const allowed=path=>path==="atlas-data.json"||/^drawings\/[a-z0-9_-]+\.webp$/i.test(path);
 const paths=[...entries.keys()];
 if(!entries.has("atlas-data.json")||paths.some(path=>!allowed(path)))throw new Error("Chỉ chấp nhận gói dữ liệu Share R02.");
 const relative=path=>{if(!allowed(path))fail();return entries.get(path);};
 return {paths,has:path=>Boolean(relative(path)),async read(path){
  const e=relative(path);
  if(!e||e.size>MAX_FILE||e.compressed>MAX_FILE||e.flags&1||![0,8].includes(e.method)||e.offset+30>centralStart)fail();
  const local=view(await range(file,e.offset,e.offset+30));
  if(local.getUint32(0,true)!==0x04034b50||local.getUint16(8,true)!==e.method)fail();
  const a=e.offset+30+local.getUint16(26,true)+local.getUint16(28,true);
  if(a+e.compressed>centralStart)fail();
  const blob=file.slice(a,a+e.compressed);
  if(e.method===0){if(e.compressed!==e.size)fail();return blob;}return inflate(blob,e.size);
 }};
}
