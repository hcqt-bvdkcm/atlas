// One local package per Atlas deployment path and browser profile.
// ZIP bytes never leave the browser. Separate view records avoid rewriting the ZIP.
const scope = new URL(".", location.href).pathname;
const dbName = "htorc-atlas-local-v1:" + scope;
const viewKey = dbName + ":view";
let opening;
function request(req) {
  return new Promise((resolve,reject)=>{
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
function done(tx){
  return new Promise((resolve,reject)=>{
    tx.oncomplete=()=>resolve();
    tx.onabort=tx.onerror=()=>reject(tx.error || new Error("Lưu trữ không khả dụng."));
  });
}
function database(){
  if(!opening) opening=new Promise((resolve,reject)=>{
    try{
      const req=indexedDB.open(dbName,1);
      req.onupgradeneeded=()=>req.result.createObjectStore("device");
      req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>{db.close();opening=undefined;};resolve(db);};
      req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(new Error("Lưu trữ đang bị khóa."));
    }catch(error){reject(error);}
  }).catch(error=>{opening=undefined;throw error;});
  return opening;
}
function localView(){
  try{return JSON.parse(localStorage.getItem(viewKey)||"null");}catch{return null;}
}
function putLocalView(view){
  try{if(view)localStorage.setItem(viewKey,JSON.stringify(view));else localStorage.removeItem(viewKey);}catch{}
}
export async function loadDevice(){
  const db=await database(),tx=db.transaction("device","readonly"),store=tx.objectStore("device");
  const [pkg,view]=await Promise.all([request(store.get("package")),request(store.get("view"))]);
  if(!pkg)return null;
  const instant=localView();
  return {...pkg,view:instant?.token===pkg.token?instant:view?.token===pkg.token?view:null};
}
export async function saveDevice(blob,token,view){
  const db=await database(),tx=db.transaction("device","readwrite"),store=tx.objectStore("device"),complete=done(tx);
  store.put({blob,token},"package");
  if(view)store.put({...view,token},"view");else store.delete("view");
  await complete;
  putLocalView(view?{...view,token}:null);
}
export function saveView(token,view){
  const record={...view,token};
  // Synchronous backup restores the last selection even after an immediate reload.
  putLocalView(record);
  return (async()=>{
    const db=await database(),tx=db.transaction("device","readwrite"),store=tx.objectStore("device"),complete=done(tx);
    const req=store.get("package");
    req.onsuccess=()=>{if(req.result?.token===token)store.put(record,"view");};
    await complete;
  })();
}
export async function clearDevice(){
  const db=await database(),tx=db.transaction("device","readwrite"),complete=done(tx);
  tx.objectStore("device").clear();
  await complete;
  putLocalView(null);
}
