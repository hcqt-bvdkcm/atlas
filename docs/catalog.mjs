const disciplines = new Set(["architecture","lighting","outlet"]);
const text = (v,n=300) => typeof v==="string" && v.trim().length>0 && v.length<=n && !/https?:\/\/|[\u0000-\u001f]/i.test(v);
const keys = (obj,allow) => obj && typeof obj==="object" && !Array.isArray(obj) && Object.keys(obj).every(k=>allow.includes(k));
const id = v => typeof v==="string" && /^[a-z0-9_-]{1,100}$/i.test(v);
const drawing = path => typeof path==="string" && /^drawings\/[a-z0-9_-]+\.webp$/i.test(path);
const size = v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isSafeInteger(n)&&n>0&&n<=20000);
const validRect = v=>Array.isArray(v)&&v.length===4&&v.every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&v[0]<v[2]&&v[1]<v[3];
export function normalize(text) {
  return text.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{Mark}/gu,"").replaceAll("đ","d").replace(/[^a-z0-9]+/g," ").trim();
}
export function validateCatalog(data){
  if(!keys(data,["format","demo","floors","sheets"])||data.format!=="atlas-share-r02"||typeof data.demo!=="boolean"
      ||!Array.isArray(data.floors)||!data.floors.length||data.floors.length>100
      ||!Array.isArray(data.sheets)||!data.sheets.length||data.sheets.length>2000)throw new Error("Danh mục Share R02 không hợp lệ.");
  const floors=new Set(),sheets=new Set(),occupied=new Set(),assets=new Set();
  for(const f of data.floors){
    if(!keys(f,["id","label"])||!id(f.id)||!text(f.label)||floors.has(f.id))throw new Error("Tầng không hợp lệ.");
    floors.add(f.id);
  }
  for(const s of data.sheets){
    if(!keys(s,["id","floor","code","kind","title","panel","size","image","preview","markers","legendRect","titleMismatch"])
       ||!id(s.id)||!floors.has(s.floor)||sheets.has(s.id)||!text(s.code)||!text(s.title)||!disciplines.has(s.kind)
       ||!size(s.size)||!drawing(s.image)||assets.has(s.image)
       ||(s.panel!==undefined&&!text(s.panel))||(s.titleMismatch!==undefined&&s.titleMismatch!==true)
       ||(s.legendRect!==undefined&&!validRect(s.legendRect)))throw new Error("Tờ bản vẽ không hợp lệ.");
    assets.add(s.image);
    const p=s.preview;
    if(!keys(p,["image","size"])||!drawing(p.image)||assets.has(p.image)||!size(p.size)
       ||p.size.some((n,i)=>n>s.size[i]))throw new Error("Ảnh xem nhanh không hợp lệ.");
    assets.add(p.image);
    if(!Array.isArray(s.markers)||s.markers.length>10000)throw new Error("Danh sách nhãn không hợp lệ.");
    const markers=new Set();
    for(const m of s.markers){
      if(!keys(m,["id","label","rect","kind"])||!id(m.id)||!text(m.label,500)||!validRect(m.rect)
         ||markers.has(m.id)||(m.kind!==undefined&&m.kind!=="technical"))throw new Error("Nhãn không hợp lệ.");
      markers.add(m.id);
    }
    sheets.add(s.id);occupied.add(s.floor);
  }
  if(occupied.size!==floors.size)throw new Error("Tầng thiếu bản vẽ.");
  return data;
}
export function areaIndex(data){
  return data.sheets.flatMap(sheet=>sheet.markers.map(marker=>({sheet,marker,key:normalize(marker.label)})));
}
export function expectedAssets(data){
  return new Set(["atlas-data.json",...data.sheets.flatMap(s=>[s.image,s.preview.image])]);
}
