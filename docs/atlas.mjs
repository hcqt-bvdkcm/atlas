import {loadDevice, saveDevice, saveView, clearDevice} from "./device-store.mjs";
import {openAtlasZip} from "./local-zip.mjs";
import {mountViewport} from "./viewport.mjs";
import {areaIndex, expectedAssets, normalize, validateCatalog} from "./catalog.mjs";

const element = id => document.getElementById(id);
const floor = element("floor");
const kind = element("kind");
const sheetSelect = element("sheet-select");
const sheetList = element("sheet-list");
const region = element("region");
const areaSearch = element("area-search");
const areaList = element("area-list");
const searchAll = element("search-all");
const image = element("drawing-image");
const fullImage = element("full-image");
const paper = element("paper");
const retry = element("retry");
const status = element("load-status");
const reset = element("reset");
const buttons = [reset, element("native"), element("zoom-in"), element("zoom-out")];
const views = mountViewport(element("viewport"), paper, element("highlight"), element("zoom-value"), () => chooseRegion("all"), maybeSharpen);
const disciplines = new Map([["architecture", "Kiến trúc"], ["lighting", "Chiếu sáng"], ["outlet", "Ổ cắm"]]);
const basicRegions = [
  ["all", "Toàn tờ", null],
  ["upper-left", "Trên trái", [.03, .04, .52, .51]],
  ["upper-right", "Trên phải", [.48, .04, .98, .51]],
  ["lower-left", "Dưới trái", [.03, .49, .52, .96]],
  ["lower-right", "Dưới phải", [.48, .49, .98, .96]]
];
let sheet;
let data;
let regions = [];
let chosenArea;
let imageRequest = 0;
let overviewVisible = false;
let sharpening = false;
let sharpenFailed = false;
let sharpRequest;
let indexedAreas = [];
let catalogReady = false;
let zipReader = null;
let packageGeneration = 0;
let savedToken = null;
let hasSavedPackage = false;
let deviceBusy = true;
let selectionError = false;
let lastSelection = "";
function deviceControls(){
  openButton.disabled=deviceBusy;
  const update=Boolean(zipReader||hasSavedPackage);
  const label=update?"Cập nhật ZIP":"Mở ZIP";
  openButton.dataset.mode=update?"update":"open";
  openButton.title=label;openButton.setAttribute("aria-label",label);
  openButton.setAttribute("aria-busy",String(deviceBusy));
  deleteButton.hidden=!zipReader&&!hasSavedPackage;
  deleteButton.disabled=deviceBusy;
}
function rememberSelection(){
  if(!savedToken||!sheet)return;
  const selection={to:sheet.id,floor:sheet.floor,kind:sheet.kind};
  const token=savedToken,key=token+":"+sheet.id;
  if(lastSelection===key)return;
  lastSelection=key;
  saveView(token,selection).catch(()=>{
    if(token===savedToken&&!selectionError){
      selectionError=true;
      packageMessage("Có thể không ghi nhớ được vị trí xem. Kiểm tra quyền lưu trữ của trình duyệt.", "warning");
    }
  });
}
const assetCache = new Map();
function releaseAssets(){
  for(const url of assetCache.values()) URL.revokeObjectURL(url);
  assetCache.clear();
}
async function assetUrl(path) {
  const reader = zipReader;
  if (!reader) return path;
  if (assetCache.has(path)) return assetCache.get(path);
  const blob = await reader.read(path);
  if (zipReader !== reader) throw new Error("Gói đã thay đổi.");
  if (assetCache.has(path)) return assetCache.get(path);
  const url = URL.createObjectURL(new Blob([blob], {type: "image/webp"}));
  assetCache.set(path,url);
  while(assetCache.size>12) {
    const oldest=assetCache.keys().next().value;
    URL.revokeObjectURL(assetCache.get(oldest)); assetCache.delete(oldest);
  }
  return url;
}
function clearDataUrl(){
  const url=new URL(location.href);
  for(const key of ["to","room","zone"]) url.searchParams.delete(key);
  history.replaceState(null,"",url);
}
let toastTimer;
function packageMessage(message, kind="info", duration=0) {
  clearTimeout(toastTimer);
  const toast=element("package-toast"),el=element("package-status");
  el.textContent=message;toast.hidden=!message;toast.dataset.kind=kind;
  if(message&&duration>0)toastTimer=setTimeout(()=>packageMessage(""),duration);
}
element("dismiss-package-status").addEventListener("click",()=>packageMessage(""));

const fullscreenButton = element("toggle-fullscreen");
const exitFullscreenButton = element("exit-fullscreen");
let mapFocus = false;
let nativeFullscreen = false;
let focusSequence = 0;
let previousScroll = 0;
function activeFullscreen(){
  return document.fullscreenElement||document.webkitFullscreenElement||null;
}
function syncFocusViewport(){
  if(!mapFocus)return;
  const vv=window.visualViewport;
  const root=document.documentElement;
  root.style.setProperty("--focus-vw", (vv?.width||window.innerWidth)+"px");
  root.style.setProperty("--focus-vh", (vv?.height||window.innerHeight)+"px");
  root.style.setProperty("--focus-left", (vv?.offsetLeft||0)+"px");
  root.style.setProperty("--focus-top", (vv?.offsetTop||0)+"px");
}
function setMapFocus(active) {
  if(mapFocus===active)return;
  if(active)previousScroll=window.scrollY||0;
  mapFocus=active;
  document.documentElement.classList.toggle("map-focus",active);
  const label=active?"Thoát toàn màn hình":"Mở toàn màn hình";
  fullscreenButton.setAttribute("aria-pressed",String(active));
  fullscreenButton.setAttribute("aria-label",label);
  fullscreenButton.title=label;
  if(active){
    window.scrollTo(0,0);
    syncFocusViewport();
    exitFullscreenButton.focus({preventScroll:true});
  }else{
    if(drawer.open)closeDrawer();
    for(const p of ["--focus-vw","--focus-vh","--focus-left","--focus-top"])document.documentElement.style.removeProperty(p);
    window.scrollTo(0,previousScroll);
    fullscreenButton.focus({preventScroll:true});
  }
}
async function leaveNativeFullscreen(){
  const exit=document.exitFullscreen||document.webkitExitFullscreen;
  if(activeFullscreen()&&typeof exit==="function"){
    try{await exit.call(document);}catch{}
  }
}
async function enterMapFocus(){
  if(mapFocus)return;
  const sequence=++focusSequence;
  // Always enter the CSS focus view immediately, including when native fullscreen
  // for HTML is unsupported (for example in some mobile browsers).
  setMapFocus(true);
  const root=document.documentElement;
  const request=root.requestFullscreen||root.webkitRequestFullscreen;
  if((document.fullscreenEnabled||document.webkitFullscreenEnabled)&&typeof request==="function"){
    try{
      await request.call(root);
      if(sequence!==focusSequence||!mapFocus){
        await leaveNativeFullscreen();
      }else{
        nativeFullscreen=Boolean(activeFullscreen());
        syncFocusViewport();
      }
    }catch{/* CSS view already occupies the entire browser viewport. */}
  }
}
async function exitMapFocus(){
  if(!mapFocus)return;
  ++focusSequence;
  nativeFullscreen=false;
  setMapFocus(false);
  await leaveNativeFullscreen();
}
fullscreenButton.addEventListener("click",()=>mapFocus?exitMapFocus():enterMapFocus());
exitFullscreenButton.addEventListener("click",exitMapFocus);
function onFullscreenChange(){
  if(activeFullscreen()){
    if(mapFocus){nativeFullscreen=true;syncFocusViewport();}
    else leaveNativeFullscreen();
  }else if(nativeFullscreen){
    nativeFullscreen=false;
    ++focusSequence;
    setMapFocus(false);
  }
}
document.addEventListener("fullscreenchange",onFullscreenChange);
document.addEventListener("webkitfullscreenchange",onFullscreenChange);
window.addEventListener("resize",syncFocusViewport);
window.addEventListener("orientationchange",()=>requestAnimationFrame(syncFocusViewport));
window.visualViewport?.addEventListener("resize",syncFocusViewport);
window.visualViewport?.addEventListener("scroll",syncFocusViewport);
document.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&mapFocus&&!drawer.open)exitMapFocus();
});

const drawer = element("mobile-drawer");
const drawerContent = element("drawer-content");
const drawerRegions = element("drawer-regions");
const phoneLayout = matchMedia("(max-width: 767px), (max-width: 960px) and (max-height: 560px)");
const drawerPanels = {
  catalog: {title: "Chọn bản vẽ", content: element("catalog-content")},
  area: {title: "Khu vực trên bản vẽ", content: element("search-section")},
};
let activeDrawer;

function positionDrawer() {
  const viewport = window.visualViewport;
  if (!drawer.open || !viewport) return;
  const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
  drawer.style.setProperty("--drawer-bottom", `${covered}px`);
  drawer.style.setProperty("--drawer-height", `${viewport.height * .82}px`);
}

function closeDrawer() {
  if (!drawer.open) return;
  drawer.close();
  const {content, parent, sibling} = activeDrawer;
  parent.insertBefore(content, sibling);
  activeDrawer = undefined;
}

function openDrawer(name) {
  if (!(phoneLayout.matches || mapFocus) || drawer.open) return;
  const {title, content} = drawerPanels[name];
  activeDrawer = {content, parent: content.parentNode, sibling: content.nextSibling};
  drawer.dataset.panel = name;
  element("drawer-title").textContent = title;
  drawerRegions.hidden = name !== "area";
  element("drawer-footer").hidden = name !== "catalog";
  drawerContent.append(content);
  drawer.showModal();
  positionDrawer();
  element("drawer-scroll").scrollTop = 0;
}

document.querySelectorAll("[data-drawer]").forEach(button => {
  button.addEventListener("click", () => openDrawer(button.dataset.drawer));
});
element("drawer-close").addEventListener("click", closeDrawer);
element("drawer-done").addEventListener("click", closeDrawer);
drawer.addEventListener("click", event => {
  if (event.target === drawer) closeDrawer();
});
drawer.addEventListener("cancel", event => {
  event.preventDefault();
  closeDrawer();
});
window.visualViewport?.addEventListener("resize", positionDrawer);
window.visualViewport?.addEventListener("scroll", positionDrawer);
phoneLayout.addEventListener("change", event => {
  if (!event.matches) {
    if (!mapFocus) closeDrawer();
    sharpen();
  }
});

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function option(value, label) {
  return new Option(label, value);
}

function floorName(id) {
  return data.floors.find(item => item.id === id).label;
}

function sheetName(item) {
  if (item.kind !== "architecture") return item.title;
  if (item.panel) return `Mặt bằng ${floorName(item.floor).toLocaleLowerCase("vi")} · ${item.panel}`;
  return `Mặt bằng ${floorName(item.floor).toLocaleLowerCase("vi")}`;
}

function markSelection(id) {
  chosenArea = id;
  updateRegionButtons();
  for (const button of areaList.children) {
    button.setAttribute("aria-pressed", String(button.dataset.sheet === sheet.id && button.dataset.area === chosenArea));
  }
}

function showAreas() {
  const term = normalize(areaSearch.value);
  const global = searchAll.checked && Boolean(term);
  const words = term.split(" ");
  const limit = 60;
  const matches = indexedAreas.filter(item =>
    (global || item.sheet.id === sheet.id) && words.every(part => item.key.includes(part)));
  const count = matches.length;
  let message = count ? `${count} nhãn` : "Không tìm thấy nhãn.";
  if (!count && !term && searchAll.checked) message = "Nhập tên phòng hoặc khu vực.";
  if (count > limit) message = `Hiển thị ${limit}/${count} nhãn. Nhập thêm để thu hẹp.`;
  element("area-count").textContent = message;
  const names = new Map();
  for (const {sheet: resultSheet, marker} of matches) {
    const key = resultSheet.id + marker.label;
    names.set(key, (names.get(key) || 0) + 1);
  }
  const results = matches.slice(0, limit).map(({sheet: resultSheet, marker}) => {
    const duplicate = names.get(resultSheet.id + marker.label) > 1;
    const suffix = duplicate ? ` · ${marker.id.split("-").at(-1)}` : "";
    const button = node("button", marker.label + suffix, "area-item");
    if (global || marker.kind === "technical") {
      const subtitle = [];
      if (marker.kind === "technical") subtitle.push("Nhãn kỹ thuật");
      if (global) subtitle.push(floorName(resultSheet.floor), resultSheet.code);
      button.append(node("small", subtitle.join(" · ")));
    }
    button.type = "button";
    button.dataset.area = marker.id;
    button.dataset.sheet = resultSheet.id;
    button.setAttribute("aria-pressed", String(resultSheet.id === sheet.id && chosenArea === marker.id));
    button.addEventListener("click", () => {
      closeDrawer();
      if (resultSheet.id === sheet.id && !paper.hidden) {
        activateArea(marker);
      } else if (resultSheet.id === sheet.id) {
        loadImage({room: marker.id});
      } else {
        floor.value = resultSheet.floor;
        updateSheets(resultSheet.id, {room: marker.id, keepSearch: true});
      }
    });
    return button;
  });
  areaList.replaceChildren(...results);
}
areaSearch.addEventListener("input", showAreas);
searchAll.addEventListener("change", showAreas);

function syncViewUrl() {
  if(zipReader){clearDataUrl(); rememberSelection(); return;}
  const url = new URL(location.href);
  url.searchParams.set("to", sheet.id);
  url.searchParams.delete("room");
  url.searchParams.delete("zone");
  if (chosenArea) url.searchParams.set("room", chosenArea);
  else if (region.value !== "all") url.searchParams.set("zone", region.value);
  history.replaceState(null, "", url);
}

function activateArea(marker) {
  region.value = "all";
  markSelection(marker.id);
  views.focus(marker.rect, true);
  syncViewUrl();
}

function setControls(ready) {
  for (const button of buttons) button.disabled = !ready;
  region.disabled = !ready;
  element("pan-controls").hidden = !ready;
  for (const entry of drawerRegions.children) entry.disabled = !ready;
}

function imageSize(asset) {
  element("image-size").textContent = `${asset.size[0]} × ${asset.size[1]} px`;
}

function maybeSharpen(scale) {
  if (!overviewVisible || sharpening || sharpenFailed) return;
  const density = Math.min(2, window.devicePixelRatio || 1);
  if (sheet.size[0] * scale * density > sheet.preview.size[0] * .95) sharpen();
}

async function sharpen() {
  if (!overviewVisible || sharpening) return;
  const generation = imageRequest;
  const current = sheet;
  sharpening = true;
  sharpenFailed = false;
  fullImage.disabled = true;
  fullImage.textContent = "…";
  fullImage.setAttribute("aria-label", "Đang tải ảnh gốc");
  fullImage.title = "Đang tải ảnh gốc";
  const original = new Image();
  sharpRequest = original;
  original.decoding = "async";
  try {
    const src = await assetUrl(current.image);
    if(generation !== imageRequest) return;
    original.src = src;
    await original.decode();
    if (generation !== imageRequest) return;
    if (original.naturalWidth !== current.size[0] || original.naturalHeight !== current.size[1]) {
      throw new Error("Kích thước ảnh gốc không khớp.");
    }
    overviewVisible = false;
    image.src = original.src;
    image.dataset.quality = "original";
    imageSize(current);
    fullImage.textContent = "HD";
    fullImage.setAttribute("aria-label", "Đang xem ảnh gốc");
    fullImage.title = "Đang xem ảnh gốc";
  } catch {
    if (generation !== imageRequest) return;
    sharpenFailed = true;
    fullImage.disabled = false;
    fullImage.textContent = "↻ HD";
    fullImage.setAttribute("aria-label", "Thử lại ảnh gốc");
    fullImage.title = "Thử lại ảnh gốc";
  } finally {
    if (generation === imageRequest) {
      sharpening = false;
      sharpRequest = undefined;
    }
  }
}

fullImage.addEventListener("click", sharpen);

async function loadImage(selection = {}) {
  const generation = ++imageRequest;
  const current = sheet;
  const useOverview = phoneLayout.matches && Boolean(current.preview);
  const asset = useOverview ? current.preview : current;
  sharpRequest?.removeAttribute("src");
  sharpRequest = undefined;
  overviewVisible = sharpening = sharpenFailed = false;
  fullImage.hidden = !useOverview;
  fullImage.disabled = true;
  fullImage.textContent = "HD";
  fullImage.setAttribute("aria-label", "Xem ảnh gốc");
  fullImage.title = "Xem ảnh gốc";
  paper.hidden = true;
  retry.hidden = true;
  status.hidden = false;
  status.textContent = "Đang tải bản vẽ…";
  element("image-size").textContent = "";
  setControls(false);
  image.removeAttribute("src");
  try {
    const src = await assetUrl(asset.image);
    if(generation !== imageRequest) return;
    image.src = src;
    await image.decode();
    {
    if (generation !== imageRequest) return;
    if (image.naturalWidth !== asset.size[0] || image.naturalHeight !== asset.size[1]) {
      throw new Error("Kích thước bản vẽ không khớp danh mục.");
    }
    image.alt = `${current.code} · ${sheetName(current)}`;
    views.setSheet(...current.size);
    paper.hidden = false;
    setControls(true);
    status.hidden = true;
    imageSize(asset);
    overviewVisible = useOverview;
    image.dataset.quality = useOverview ? "overview" : "original";
    fullImage.disabled = !useOverview;
    const marker = current.markers?.find(item => item.id === selection.room);
    if (marker) activateArea(marker);
    else chooseRegion(regions.some(([key]) => key === selection.zone) ? selection.zone : "all");
    }
  } catch {
    if (generation !== imageRequest) return;
    status.textContent = "Chưa tải được bản vẽ.";
    retry.hidden = false;
  }
}
retry.addEventListener("click", () => {
  if (catalogReady && sheet) loadImage(Object.fromEntries(new URLSearchParams(location.search)));
  else loadCatalog();
});

function showSheet(next, selection = {}) {
  sheet = next;
  chosenArea = null;
  if (!selection.keepSearch) {
    areaSearch.value = "";
    searchAll.checked = !sheet.markers?.some(marker => marker.kind !== "technical");
  }
  element("drawing-code").textContent = sheet.code;
  element("drawing-floor").textContent = floorName(sheet.floor);
  element("drawing-title").textContent = sheetName(sheet);
  const notice = element("title-notice");
  notice.hidden = !sheet.titleMismatch;
  notice.textContent = sheet.titleMismatch ? "Tên in trên tờ khác tên danh mục. Tra cứu theo mã tờ và bộ môn." : "";
  regions = [...basicRegions];
  if (sheet.legendRect) regions.push(["legend", "Bảng ký hiệu", sheet.legendRect]);
  renderRegions();
  showAreas();
  const url = new URL(location.href);
  if(!zipReader){
  url.searchParams.set("to", sheet.id);
  url.searchParams.delete("room");
  url.searchParams.delete("zone");
  if (selection.room) url.searchParams.set("room", selection.room);
  if (selection.zone) url.searchParams.set("zone", selection.zone);
  history.replaceState(null, "", url);
  }else {clearDataUrl();rememberSelection();}
  loadImage(selection);
}

function chooseSheet(sheets, id, selection) {
  const next = sheets.find(item => item.id === id) || sheets[0];
  sheetSelect.value = next.id;
  for (const button of sheetList.children) button.setAttribute("aria-current", String(button.dataset.sheet === next.id));
  showSheet(next, selection);
}

function updateSheets(pinnedId, selection) {
  const floorSheets = data.sheets.filter(item => item.floor === floor.value);
  const availableKinds = new Set(floorSheets.map(item => item.kind));
  const oldKind = kind.value;
  kind.replaceChildren(...[...disciplines].filter(([key]) => availableKinds.has(key)).map(([key, label]) => option(key, label)));
  const pinned = floorSheets.find(item => item.id === pinnedId);
  kind.value = pinned?.kind || (availableKinds.has(oldKind) ? oldKind : kind.options[0].value);
  const sheets = floorSheets.filter(item => item.kind === kind.value);
  element("sheet-count").textContent = `${sheets.length} tờ`;
  sheetSelect.replaceChildren(...sheets.map(item => option(item.id, `${item.code} · ${item.panel || sheetName(item)}`)));
  sheetList.replaceChildren(...sheets.map(item => {
    const button = node("button", "", "sheet-item");
    button.type = "button";
    button.dataset.sheet = item.id;
    button.append(node("strong", item.code), node("span", sheetName(item)));
    button.addEventListener("click", () => chooseSheet(sheets, item.id));
    return button;
  }));
  chooseSheet(sheets, pinnedId, selection);
}

floor.addEventListener("change", () => updateSheets());
kind.addEventListener("change", () => updateSheets());
sheetSelect.addEventListener("change", () => {
  const visible = data.sheets.filter(item => item.floor === floor.value && item.kind === kind.value);
  chooseSheet(visible, sheetSelect.value);
  closeDrawer();
});

function updateRegionButtons() {
  for (const button of drawerRegions.children) {
    button.setAttribute("aria-pressed", String(!chosenArea && region.value === button.dataset.region));
  }
}

function chooseRegion(value) {
  const selection = regions.find(([key]) => key === value);
  region.value = value;
  markSelection(null);
  if (selection[2]) views.focus(selection[2]);
  else views.reset();
  syncViewUrl();
}

function renderRegions() {
  region.replaceChildren(...regions.map(([key, label]) => option(key, label)));
  drawerRegions.replaceChildren(...regions.map(([key, label]) => {
    const button = node("button", label);
    button.type = "button";
    button.dataset.region = key;
    button.addEventListener("click", () => {
      chooseRegion(key);
      closeDrawer();
    });
    return button;
  }));
  updateRegionButtons();
}

region.addEventListener("change", () => chooseRegion(region.value));
reset.addEventListener("click", () => chooseRegion("all"));
element("native").addEventListener("click", () => {
  views.native();
  sharpen();
});
element("zoom-in").addEventListener("click", () => views.zoomAt(1.4));
element("zoom-out").addEventListener("click", () => views.zoomAt(1 / 1.4));

for (const button of document.querySelectorAll("[data-pan]")) {
  button.addEventListener("click", () => views.pan(...button.dataset.pan.split(",").map(Number)));
}

function activateCatalog(next,reader,requested={}){
  ++imageRequest;
  releaseAssets();
  zipReader=reader;
  data=next;
  indexedAreas=areaIndex(data);
  if(reader)clearDataUrl();
  deviceControls();
  element("dataset-mode").textContent=reader?"Hồ sơ trên thiết bị":"Dữ liệu mẫu";
  const initial=data.sheets.find(item=>item.id===requested.to)||data.sheets[0];
  floor.replaceChildren(...data.floors.map(item=>option(item.id,item.label)));
  floor.value=initial.floor;
  updateSheets(initial.id,requested.to===initial.id?requested:{});
  catalogReady=true;
  for(const control of [floor,kind,sheetSelect,areaSearch,searchAll])control.disabled=false;
}
async function loadCatalog() {
  const generation=++packageGeneration;
  setControls(false);
  retry.hidden=true;
  status.hidden=false;
  status.textContent="Đang tải danh mục bản vẽ mẫu…";
  try{
    const response=await fetch("atlas-data.json",{cache:"no-cache"});
    if(!response.ok)throw new Error("Không tìm thấy dữ liệu mẫu.");
    const next=validateCatalog(await response.json());
    if(generation!==packageGeneration)return;
    activateCatalog(next,null,Object.fromEntries(new URLSearchParams(location.search)));
  }catch{
    if(generation!==packageGeneration)return;
    status.textContent="Chưa tải được danh mục bản vẽ.";
    retry.hidden=false;
  }
}
const packageInput=element("package-file"),openButton=element("open-package"),deleteButton=element("delete-package");
async function validatePackage(file){
  const reader=await openAtlasZip(file);
  const payload=await reader.read("atlas-data.json");
  const next=validateCatalog(JSON.parse(await payload.text()));
  if(next.demo)throw new Error("Chọn gói dữ liệu sử dụng.");
  const wanted=expectedAssets(next);
  if(reader.paths.length!==wanted.size||reader.paths.some(path=>!wanted.has(path)))throw new Error("Gói không đúng phạm vi dữ liệu.");
  for(const path of wanted)if(!reader.has(path))throw new Error("Gói ZIP thiếu dữ liệu.");
  return {reader,next};
}
function newToken(){
  return globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
}
openButton.addEventListener("click",()=>packageInput.click());
deleteButton.addEventListener("click",async()=>{
  if(!confirm("Xóa bộ hồ sơ Atlas và vị trí xem trên trình duyệt này? Tệp ZIP gốc trên thiết bị không bị xóa."))return;
  deviceBusy=true;deviceControls();
  try{
    if(hasSavedPackage)await clearDevice();
    else {try{await clearDevice();}catch{}}
    hasSavedPackage=false;
    savedToken=null;
    selectionError=false;
    ++imageRequest;
    sharpRequest?.removeAttribute("src");
    image.removeAttribute("src");
    paper.hidden=true;
    releaseAssets();
    zipReader=null;data=null;sheet=null;indexedAreas=[];catalogReady=false;
    areaSearch.value="";areaSearch.disabled=searchAll.disabled=true;
    for(const control of [floor,kind,sheetSelect])control.disabled=true;
    for(const el of [sheetList,areaList,floor,kind,sheetSelect,region])el.replaceChildren();
    element("drawing-code").textContent="";element("drawing-floor").textContent="";
    element("drawing-title").textContent="Đang mở dữ liệu mẫu…";
    element("title-notice").hidden=true;element("area-count").textContent="";element("sheet-count").textContent="";
    element("image-size").textContent="";element("dataset-mode").textContent="Dữ liệu mẫu";fullImage.hidden=true;
    clearDataUrl();
    packageMessage("Đã xóa dữ liệu đã lưu.", "success", 2200);
    await loadCatalog();
  }catch{
    packageMessage("Chưa xóa được dữ liệu. Thử lại hoặc xóa dữ liệu trang trong cài đặt trình duyệt.", "warning");
  }finally{deviceBusy=false;deviceControls();}
});
packageInput.addEventListener("change",async()=>{
  const file=packageInput.files?.[0];
  packageInput.value="";
  if(!file||deviceBusy)return;
  const generation=++packageGeneration;
  deviceBusy=true;deviceControls();
  packageMessage("Đang kiểm tra gói Atlas trên thiết bị…");
  try{
    const {reader,next}=await validatePackage(file);
    if(generation!==packageGeneration)return;
    // Restore the same sheet when updating a compatible package.
    const pinned=zipReader&&sheet?next.sheets.find(s=>s.id===sheet.id&&s.code===sheet.code):null;
    const target=pinned||next.sheets[0],requested={to:target.id,floor:target.floor,kind:target.kind};
    let token=newToken();
    packageMessage("Đang lưu hồ sơ trên trình duyệt này…");
    try{
      await saveDevice(file,token,requested);
      hasSavedPackage=true;savedToken=token;selectionError=false;
      activateCatalog(next,reader,requested);
      packageMessage("Đã lưu "+next.sheets.length+" bản vẽ trên thiết bị.", "success", 2200);
      // Browsers can deny persistence; IndexedDB remains usable when possible.
      navigator.storage?.persist?.().catch(()=>{});
    }catch{
      savedToken=null;
      activateCatalog(next,reader,requested);
      packageMessage("Chưa lưu được trên thiết bị. Chỉ xem trong phiên này. "+(hasSavedPackage?"Dữ liệu đã lưu trước đó vẫn được giữ.":"Cần mở ZIP lại khi tải trang."), "warning");
    }
  }catch{
    packageMessage("Không mở được ZIP. Chọn gói Share R02 hợp lệ và thử lại. Dữ liệu hiện tại không bị thay thế.", "warning");
  }finally{deviceBusy=false;deviceControls();}
});
async function startup(){
  // Restore silently; do not display a permanent local-data banner.
  try{
    const stored=await loadDevice();
    if(stored){
      hasSavedPackage=true;
      const {reader,next}=await validatePackage(stored.blob);
      savedToken=stored.token;
      activateCatalog(next,reader,stored.view||{});
      packageMessage("");
      return;
    }
    packageMessage("");
  }catch{
    packageMessage("Không khôi phục được dữ liệu đã lưu. Hãy mở ZIP lại hoặc kiểm tra lưu trữ của trình duyệt.", "warning");
  }finally{
    deviceBusy=false;deviceControls();
  }
  await loadCatalog();
}
areaSearch.disabled=searchAll.disabled=true;
startup();
