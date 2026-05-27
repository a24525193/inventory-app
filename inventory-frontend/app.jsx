const { useState, useEffect, useMemo } = React;
const API = window.API_BASE || "http://localhost:8000";

// ── API helpers ───────────────────────────────────────────────────────────────
async function apiFetch(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "API 錯誤");
  }
  return res.json();
}

const fetchItems   = ()         => apiFetch("GET",    "/items");
const createItem   = (item)     => apiFetch("POST",   "/items", item);
const updateItem   = (id, item) => apiFetch("PUT",    `/items/${id}`, item);
const deleteItem   = (id)       => apiFetch("DELETE", `/items/${id}`);
const fetchOptions = ()         => apiFetch("GET",    "/options");
const saveOptions  = (opts)     => apiFetch("PUT",    "/options", opts);

// ── helpers ───────────────────────────────────────────────────────────────────
const fmtMoney = n => n ? `NT$ ${Number(n).toLocaleString()}` : "—";
const EMPTY = { id: null, name: "", category: "", location: "", brand: "", platform: "", tags: "", photo_url: "", value: "", purchase_date: "", warranty_date: "", notes: "" };

const DEFAULT_OPTIONS = {
  categories: ["3C 電子","家電","傢俱","衣物","書籍","廚房","運動","收藏","文具","其他"],
  locations:  ["客廳","臥室","書房","廚房","浴室","倉庫","玄關","其他"],
  brands:     ["Apple","Sony","Samsung","LG","IKEA","無印良品","其他"],
  platforms:  ["蝦皮","PChome","momo","Yahoo購物","博客來","實體店面","Apple Store","其他"],
};

function warrantyStatus(d) {
  if (!d) return null;
  const diff = Math.ceil((new Date(d) - new Date()) / 86400000);
  if (diff < 0)   return { label: "已過期",       color: ["rgba(252,129,129,.15)","#fc8181"] };
  if (diff <= 30) return { label: `${diff}天到期`, color: ["rgba(246,173,85,.15)","#f6ad55"]  };
  if (diff <= 90) return { label: `${diff}天到期`, color: ["rgba(99,179,237,.15)","#63b3ed"]  };
  return { label: "保固中", color: ["rgba(104,211,145,.15)","#68d391"] };
}

// ── UI atoms ──────────────────────────────────────────────────────────────────
function Badge({ bg, text, children }) {
  return <span style={{ background: bg, color: text, padding: "2px 8px", borderRadius: 999, fontSize: ".7rem", fontWeight: 600, whiteSpace: "nowrap" }}>{children}</span>;
}

function TInput({ label, value, onChange, type="text", placeholder, style={} }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:4, ...style }}>
      {label && <label style={{ fontSize:".72rem", color:"#8888aa", letterSpacing:".08em" }}>{label}</label>}
      <input type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)}
        style={{ background:"rgba(255,255,255,.05)", border:"1px solid rgba(255,255,255,.1)", borderRadius:8, padding:"8px 12px", color:"#e0e0f0", fontSize:".88rem", outline:"none", width:"100%" }}
        onFocus={e => e.target.style.borderColor="rgba(129,140,248,.6)"}
        onBlur={e  => e.target.style.borderColor="rgba(255,255,255,.1)"} />
    </div>
  );
}

function DynSelect({ label, value, onChange, options, onAdd, placeholder="請選擇…" }) {
  const [adding, setAdding] = useState(false);
  const [nv, setNv] = useState("");
  const confirm = () => { const v=nv.trim(); if(v){ if(!options.includes(v)) onAdd(v); onChange(v); } setNv(""); setAdding(false); };
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:4 }}>
      {label && <label style={{ fontSize:".72rem", color:"#8888aa", letterSpacing:".08em" }}>{label}</label>}
      {adding ? (
        <div style={{ display:"flex", gap:4 }}>
          <input autoFocus value={nv} onChange={e=>setNv(e.target.value)} onKeyDown={e=>{ if(e.key==="Enter") confirm(); if(e.key==="Escape") setAdding(false); }} placeholder="輸入新項目…"
            style={{ flex:1, background:"rgba(255,255,255,.05)", border:"1px solid rgba(129,140,248,.5)", borderRadius:8, padding:"8px 10px", color:"#e0e0f0", fontSize:".85rem", outline:"none" }} />
          <button onClick={confirm} style={{ padding:"0 12px", background:"rgba(129,140,248,.25)", border:"1px solid rgba(129,140,248,.4)", borderRadius:8, color:"#818cf8", cursor:"pointer" }}>✓</button>
          <button onClick={()=>setAdding(false)} style={{ padding:"0 10px", background:"rgba(255,255,255,.04)", border:"1px solid rgba(255,255,255,.1)", borderRadius:8, color:"#666", cursor:"pointer" }}>✕</button>
        </div>
      ) : (
        <div style={{ display:"flex", gap:4 }}>
          <select value={value} onChange={e=>onChange(e.target.value)}
            style={{ flex:1, background:"#1a1a2e", border:"1px solid rgba(255,255,255,.1)", borderRadius:8, padding:"8px 12px", color: value?"#e0e0f0":"#6666aa", fontSize:".88rem", outline:"none", cursor:"pointer" }}>
            {!value && <option value="">{placeholder}</option>}
            {options.map(o=><option key={o} value={o}>{o}</option>)}
          </select>
          <button onClick={()=>setAdding(true)} style={{ padding:"0 12px", background:"rgba(129,140,248,.1)", border:"1px solid rgba(129,140,248,.25)", borderRadius:8, color:"#818cf8", cursor:"pointer", fontSize:"1rem" }}>＋</button>
        </div>
      )}
    </div>
  );
}

// ── Manage Modal ──────────────────────────────────────────────────────────────
function ManageModal({ options, onUpdate, onClose }) {
  const [state, setState] = useState({ categories:[...options.categories], locations:[...options.locations], brands:[...options.brands], platforms:[...options.platforms] });
  const [inputs, setInputs] = useState({ categories:"", locations:"", brands:"", platforms:"" });
  const sections = [
    { key:"categories", title:"📂 分類"    },
    { key:"locations",  title:"📍 位置"    },
    { key:"brands",     title:"🏷️ 品牌"   },
    { key:"platforms",  title:"🛒 購買平台" },
  ];
  const addItem = key => {
    const v = inputs[key].trim();
    if (v && !state[key].includes(v)) { setState(s=>({...s,[key]:[...s[key],v]})); setInputs(i=>({...i,[key]:""})); }
  };
  const delItem = (key, idx) => setState(s=>({...s,[key]:s[key].filter((_,i)=>i!==idx)}));
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.75)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1100, padding:"1rem" }}
      onClick={e=>e.target===e.currentTarget&&onClose()}>
      <div style={{ background:"#12122a", border:"1px solid rgba(129,140,248,.3)", borderRadius:18, padding:"1.5rem", width:"100%", maxWidth:520, maxHeight:"88vh", overflowY:"auto" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"1.2rem" }}>
          <h2 style={{ margin:0, fontSize:"1.05rem", color:"#c7c7ff" }}>管理選項</h2>
          <button onClick={onClose} style={{ background:"none", border:"none", color:"#666", fontSize:"1.4rem", cursor:"pointer" }}>×</button>
        </div>
        {sections.map(({key,title})=>(
          <div key={key} style={{ marginBottom:"1.4rem" }}>
            <div style={{ fontSize:".8rem", color:"#a0a0c0", marginBottom:".6rem", fontWeight:600 }}>{title}</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:".7rem" }}>
              {state[key].map((item,i)=>(
                <div key={item} style={{ display:"flex", alignItems:"center", gap:4, background:"rgba(129,140,248,.1)", border:"1px solid rgba(129,140,248,.2)", borderRadius:8, padding:"4px 8px 4px 10px" }}>
                  <span style={{ fontSize:".82rem", color:"#c0c0f0" }}>{item}</span>
                  <button onClick={()=>delItem(key,i)} style={{ background:"none", border:"none", color:"#666", cursor:"pointer", fontSize:".85rem", padding:"0 2px" }}>×</button>
                </div>
              ))}
            </div>
            <div style={{ display:"flex", gap:6 }}>
              <input value={inputs[key]} onChange={e=>setInputs(i=>({...i,[key]:e.target.value}))}
                onKeyDown={e=>e.key==="Enter"&&addItem(key)} placeholder="輸入新項目…"
                style={{ flex:1, background:"rgba(255,255,255,.05)", border:"1px solid rgba(255,255,255,.1)", borderRadius:8, padding:"7px 10px", color:"#e0e0f0", fontSize:".85rem", outline:"none" }}
                onFocus={e=>e.target.style.borderColor="rgba(129,140,248,.5)"}
                onBlur={e=>e.target.style.borderColor="rgba(255,255,255,.1)"} />
              <button onClick={()=>addItem(key)} style={{ padding:"7px 14px", background:"rgba(129,140,248,.2)", border:"1px solid rgba(129,140,248,.35)", borderRadius:8, color:"#818cf8", cursor:"pointer", fontSize:".85rem" }}>＋</button>
            </div>
          </div>
        ))}
        <button onClick={()=>onUpdate(state)} style={{ width:"100%", padding:10, background:"linear-gradient(135deg,#667eea,#818cf8)", border:"none", borderRadius:10, color:"#fff", fontWeight:700, cursor:"pointer", fontSize:".9rem" }}>儲存設定</button>
      </div>
    </div>
  );
}

// ── ItemCard ──────────────────────────────────────────────────────────────────
function ItemCard({ item, onEdit, onDelete, deleting }) {
  const ws = warrantyStatus(item.warranty_date);
  const tags = item.tags ? item.tags.split(",").map(t=>t.trim()).filter(Boolean) : [];
  return (
    <div style={{ background:"rgba(255,255,255,.04)", border:"1px solid rgba(255,255,255,.08)", borderRadius:14, overflow:"hidden", transition:"transform .2s,box-shadow .2s", opacity:deleting?.4:1 }}
      onMouseEnter={e=>{e.currentTarget.style.transform="translateY(-2px)";e.currentTarget.style.boxShadow="0 8px 32px rgba(0,0,0,.3)";}}
      onMouseLeave={e=>{e.currentTarget.style.transform="none";e.currentTarget.style.boxShadow="none";}}>
      <div style={{ height:140, background:item.photo_url?`url(${item.photo_url}) center/cover no-repeat`:"linear-gradient(135deg,#1a1a3e,#2a2a4e)", display:"flex", alignItems:"center", justifyContent:"center", position:"relative" }}>
        {!item.photo_url && <span style={{ fontSize:"2.5rem", opacity:.3 }}>📦</span>}
        {ws && <div style={{ position:"absolute", top:8, right:8 }}><Badge bg={ws.color[0]} text={ws.color[1]}>{ws.label}</Badge></div>}
        <div style={{ position:"absolute", bottom:8, left:8, display:"flex", gap:4, flexWrap:"wrap" }}>
          {item.location && <Badge bg="rgba(160,160,180,.15)" text="#a0a0c0">{item.location}</Badge>}
          {item.brand    && <Badge bg="rgba(167,139,250,.15)" text="#a78bfa">{item.brand}</Badge>}
        </div>
      </div>
      <div style={{ padding:"12px 14px" }}>
        <div style={{ fontWeight:700, fontSize:".95rem", color:"#e8e8ff", marginBottom:4, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{item.name}</div>
        <div style={{ fontSize:".75rem", color:"#6666aa", marginBottom:6 }}>{item.category}{item.platform?` · 購自 ${item.platform}`:""}</div>
        {item.value && <div style={{ fontSize:".8rem", color:"#f6ad55", marginBottom:6 }}>{fmtMoney(item.value)}</div>}
        {tags.length>0 && (
          <div style={{ display:"flex", flexWrap:"wrap", gap:4, marginBottom:8 }}>
            {tags.slice(0,3).map(t=><span key={t} style={{ fontSize:".65rem", background:"rgba(129,140,248,.15)", color:"#818cf8", padding:"2px 7px", borderRadius:999 }}>#{t}</span>)}
          </div>
        )}
        <div style={{ display:"flex", gap:8, marginTop:8 }}>
          <button onClick={()=>onEdit(item)} style={{ flex:1, padding:"6px", background:"rgba(129,140,248,.15)", border:"1px solid rgba(129,140,248,.3)", borderRadius:8, color:"#818cf8", fontSize:".78rem", cursor:"pointer" }}>編輯</button>
          <button onClick={()=>onDelete(item)} disabled={deleting} style={{ padding:"6px 10px", background:"rgba(252,129,129,.1)", border:"1px solid rgba(252,129,129,.2)", borderRadius:8, color:"#fc8181", fontSize:".78rem", cursor:"pointer" }}>刪</button>
        </div>
      </div>
    </div>
  );
}

// ── Item Modal ────────────────────────────────────────────────────────────────
function ItemModal({ item, options, onAdd, onSave, onClose, saving }) {
  const [form, setForm] = useState({...EMPTY,...item});
  const set = k => v => setForm(f=>({...f,[k]:v}));
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.7)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000, padding:"1rem" }}
      onClick={e=>e.target===e.currentTarget&&!saving&&onClose()}>
      <div style={{ background:"#12122a", border:"1px solid rgba(129,140,248,.3)", borderRadius:18, padding:"1.5rem", width:"100%", maxWidth:560, maxHeight:"92vh", overflowY:"auto" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:"1.2rem" }}>
          <h2 style={{ margin:0, fontSize:"1.1rem", color:"#c7c7ff" }}>{item.id?"編輯物品":"新增物品"}</h2>
          <button onClick={onClose} disabled={saving} style={{ background:"none", border:"none", color:"#666", fontSize:"1.4rem", cursor:"pointer" }}>×</button>
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:".9rem" }}>
          <TInput label="物品名稱 *" value={form.name} onChange={set("name")} placeholder="例：Sony 耳機" style={{ gridColumn:"1/-1" }} />
          <DynSelect label="分類"     value={form.category} onChange={set("category")} options={options.categories} onAdd={v=>onAdd("categories",v)} />
          <DynSelect label="擺放位置" value={form.location}  onChange={set("location")}  options={options.locations}  onAdd={v=>onAdd("locations",v)}  />
          <DynSelect label="🏷️ 品牌"  value={form.brand}    onChange={set("brand")}    options={options.brands}    onAdd={v=>onAdd("brands",v)}    placeholder="選擇品牌…" />
          <DynSelect label="🛒 購買平台" value={form.platform} onChange={set("platform")} options={options.platforms} onAdd={v=>onAdd("platforms",v)} placeholder="選擇平台…" />
          <TInput label="估值 (NT$)"  value={form.value}        onChange={set("value")}        type="number" placeholder="0" />
          <TInput label="購買日期"    value={form.purchase_date} onChange={set("purchase_date")} type="date" />
          <TInput label="保固到期日"  value={form.warranty_date} onChange={set("warranty_date")} type="date" style={{ gridColumn:"1/-1" }} />
          <TInput label="標籤（逗號分隔）" value={form.tags}     onChange={set("tags")}     placeholder="藍牙,降噪,音樂" style={{ gridColumn:"1/-1" }} />
          <TInput label="照片網址"    value={form.photo_url}    onChange={set("photo_url")}    placeholder="https://..." style={{ gridColumn:"1/-1" }} />
          <div style={{ gridColumn:"1/-1", display:"flex", flexDirection:"column", gap:4 }}>
            <label style={{ fontSize:".72rem", color:"#8888aa", letterSpacing:".08em" }}>備註</label>
            <textarea value={form.notes} onChange={e=>set("notes")(e.target.value)} rows={2}
              style={{ background:"rgba(255,255,255,.05)", border:"1px solid rgba(255,255,255,.1)", borderRadius:8, padding:"8px 12px", color:"#e0e0f0", fontSize:".88rem", outline:"none", resize:"vertical" }} />
          </div>
        </div>
        <div style={{ display:"flex", gap:".8rem", marginTop:"1.2rem" }}>
          <button onClick={onClose} disabled={saving} style={{ flex:1, padding:10, background:"transparent", border:"1px solid rgba(255,255,255,.15)", borderRadius:10, color:"#888", cursor:"pointer" }}>取消</button>
          <button onClick={()=>form.name.trim()&&onSave(form)} disabled={saving||!form.name.trim()}
            style={{ flex:2, padding:10, background:saving?"rgba(129,140,248,.4)":"linear-gradient(135deg,#667eea,#818cf8)", border:"none", borderRadius:10, color:"#fff", fontWeight:700, cursor:saving?"not-allowed":"pointer", fontSize:".9rem" }}>
            {saving?"儲存中…":"💾 儲存"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────────
function App() {
  const [items, setItems]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState("");
  const [modal, setModal]       = useState(null);
  const [saving, setSaving]     = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [search, setSearch]     = useState("");
  const [fCat, setFCat]         = useState("全部");
  const [fLoc, setFLoc]         = useState("全部");
  const [fBrand, setFBrand]     = useState("全部");
  const [fPlatform, setFPlatform] = useState("全部");
  const [tab, setTab]           = useState("all");
  const [showManage, setShowManage] = useState(false);
  const [options, setOptions]   = useState(DEFAULT_OPTIONS);

  useEffect(() => { load(); loadOpts(); }, []);

  const load = async () => {
    setLoading(true); setError("");
    try { setItems(await fetchItems()); }
    catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  const loadOpts = async () => {
    try { const o = await fetchOptions(); setOptions({ ...DEFAULT_OPTIONS, ...o }); }
    catch {}
  };

  const handleAdd = async (key, val) => {
    const next = { ...options, [key]: [...(options[key]||[]), val] };
    setOptions(next);
    try { await saveOptions(next); } catch {}
  };

  const handleManageSave = async (newOpts) => {
    setOptions({ ...DEFAULT_OPTIONS, ...newOpts });
    try { await saveOptions(newOpts); } catch (e) { setError(e.message); }
    setShowManage(false);
  };

  const handleSave = async (form) => {
    setSaving(true); setError("");
    const payload = { ...form, value: form.value ? Number(form.value) : null };
    try {
      if (form.id) { const updated = await updateItem(form.id, payload); setItems(prev=>prev.map(i=>i.id===form.id?updated:i)); }
      else         { const created = await createItem(payload);           setItems(prev=>[created,...prev]); }
      setModal(null);
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const handleDelete = async (item) => {
    if (!confirm(`確定刪除「${item.name}」？`)) return;
    setDeletingId(item.id); setError("");
    try { await deleteItem(item.id); setItems(prev=>prev.filter(i=>i.id!==item.id)); }
    catch (e) { setError(e.message); }
    finally { setDeletingId(null); }
  };

  const filtered = useMemo(() => {
    let list = items;
    if (tab==="warranty") list = list.filter(i=>i.warranty_date && Math.ceil((new Date(i.warranty_date)-new Date())/86400000)<=90);
    if (fCat!=="全部")      list = list.filter(i=>i.category===fCat);
    if (fLoc!=="全部")      list = list.filter(i=>i.location===fLoc);
    if (fBrand!=="全部")    list = list.filter(i=>i.brand===fBrand);
    if (fPlatform!=="全部") list = list.filter(i=>i.platform===fPlatform);
    if (search) { const q=search.toLowerCase(); list=list.filter(i=>[i.name,i.tags,i.notes,i.brand,i.platform].join(" ").toLowerCase().includes(q)); }
    return list;
  }, [items, search, fCat, fLoc, fBrand, fPlatform, tab]);

  const totalValue   = items.reduce((s,i)=>s+(Number(i.value)||0),0);
  const warningCount = items.filter(i=>i.warranty_date&&Math.ceil((new Date(i.warranty_date)-new Date())/86400000)<=30).length;

  const FSel = (val, set, placeholder, opts) => (
    <select value={val} onChange={e=>set(e.target.value)}
      style={{ background:"#1a1a2e", border:"1px solid rgba(255,255,255,.1)", borderRadius:8, padding:"9px 12px", color:"#d0d0f0", fontSize:".82rem", cursor:"pointer", outline:"none" }}>
      <option value="全部">{placeholder}</option>
      {opts.map(o=><option key={o}>{o}</option>)}
    </select>
  );

  return (
    <div style={{ minHeight:"100vh", background:"#0d0d1f" }}>
      {/* Header */}
      <div style={{ background:"rgba(13,13,31,.95)", borderBottom:"1px solid rgba(129,140,248,.15)", padding:"1rem 1.5rem", position:"sticky", top:0, zIndex:100, backdropFilter:"blur(12px)" }}>
        <div style={{ maxWidth:1100, margin:"0 auto", display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:".8rem" }}>
          <div>
            <div style={{ fontSize:".65rem", letterSpacing:".25em", color:"#818cf8", textTransform:"uppercase" }}>Local SQLite</div>
            <h1 style={{ margin:0, fontSize:"1.3rem", fontWeight:700, color:"#e8e8ff" }}>個人物品庫</h1>
          </div>
          <div style={{ display:"flex", gap:".6rem", flexWrap:"wrap" }}>
            <button onClick={()=>setShowManage(true)} style={{ padding:"9px 14px", background:"rgba(255,255,255,.05)", border:"1px solid rgba(255,255,255,.1)", borderRadius:10, color:"#aaa", cursor:"pointer", fontSize:".85rem" }}>⚙ 管理選項</button>
            <button onClick={load} disabled={loading} style={{ padding:"9px 14px", background:"rgba(255,255,255,.05)", border:"1px solid rgba(255,255,255,.1)", borderRadius:10, color:"#aaa", cursor:"pointer", fontSize:".85rem" }}>{loading?"載入中…":"↻ 重新整理"}</button>
            <button onClick={()=>setModal(EMPTY)} style={{ background:"linear-gradient(135deg,#667eea,#818cf8)", border:"none", borderRadius:10, padding:"9px 18px", color:"#fff", fontWeight:700, cursor:"pointer", fontSize:".88rem" }}>＋ 新增物品</button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth:1100, margin:"0 auto", padding:"1.5rem 1rem" }}>
        {error && (
          <div style={{ background:"rgba(252,129,129,.1)", border:"1px solid rgba(252,129,129,.3)", borderRadius:10, padding:".8rem 1rem", marginBottom:"1rem", color:"#fc8181", fontSize:".85rem", display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <span>⚠️ {error}</span>
            <button onClick={()=>setError("")} style={{ background:"none", border:"none", color:"#fc8181", cursor:"pointer", fontSize:"1.1rem" }}>×</button>
          </div>
        )}

        {/* Stats */}
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))", gap:".8rem", marginBottom:"1.5rem" }}>
          {[["📦","物品總數",items.length,"#818cf8"],["💰","總估值",fmtMoney(totalValue),"#f6ad55"],["⚠️","保固即將到期",warningCount,"#fc8181"]].map(([icon,label,value,color])=>(
            <div key={label} style={{ background:"rgba(255,255,255,.04)", border:"1px solid rgba(255,255,255,.07)", borderRadius:12, padding:"1rem", textAlign:"center" }}>
              <div style={{ fontSize:"1.5rem", marginBottom:4 }}>{icon}</div>
              <div style={{ fontSize:"1.1rem", fontWeight:700, color }}>{value}</div>
              <div style={{ fontSize:".7rem", color:"#6666aa", marginTop:2 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div style={{ display:"flex", gap:".5rem", marginBottom:"1rem" }}>
          {[["all","全部物品"],["warranty",`保固提醒${warningCount>0?` (${warningCount})`:""}`]].map(([key,label])=>(
            <button key={key} onClick={()=>setTab(key)} style={{ padding:"7px 16px", borderRadius:8, cursor:"pointer", fontSize:".82rem", fontWeight:600, background:tab===key?"rgba(129,140,248,.25)":"rgba(255,255,255,.04)", border:tab===key?"1px solid rgba(129,140,248,.5)":"1px solid rgba(255,255,255,.07)", color:tab===key?"#818cf8":"#7070a0" }}>{label}</button>
          ))}
        </div>

        {/* Filters */}
        <div style={{ display:"grid", gridTemplateColumns:"1fr repeat(4,auto)", gap:".6rem", marginBottom:"1.2rem", alignItems:"end" }}>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="🔍  搜尋名稱、品牌、標籤…"
            style={{ width:"100%", background:"rgba(255,255,255,.05)", border:"1px solid rgba(255,255,255,.1)", borderRadius:8, padding:"9px 12px", color:"#e0e0f0", fontSize:".88rem", outline:"none" }}
            onFocus={e=>e.target.style.borderColor="rgba(129,140,248,.6)"}
            onBlur={e=>e.target.style.borderColor="rgba(255,255,255,.1)"} />
          {FSel(fCat,      setFCat,      "全部分類", options.categories||[])}
          {FSel(fLoc,      setFLoc,      "全部位置", options.locations||[])}
          {FSel(fBrand,    setFBrand,    "全部品牌", options.brands||[])}
          {FSel(fPlatform, setFPlatform, "全部平台", options.platforms||[])}
        </div>

        {/* Grid */}
        {loading ? (
          <div style={{ textAlign:"center", padding:"4rem", color:"#6666aa" }}>
            <div style={{ fontSize:"2rem", marginBottom:".8rem" }}>⟳</div>載入中…
          </div>
        ) : filtered.length===0 ? (
          <div style={{ textAlign:"center", padding:"4rem", color:"#6666aa" }}>
            <div style={{ fontSize:"3rem", marginBottom:"1rem" }}>🗂️</div>
            <div>{items.length===0?"還沒有物品，點右上角新增吧！":"找不到符合條件的物品"}</div>
          </div>
        ) : (
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))", gap:"1rem" }}>
            {filtered.map(item=><ItemCard key={item.id} item={item} onEdit={setModal} onDelete={handleDelete} deleting={deletingId===item.id} />)}
          </div>
        )}

        <div style={{ marginTop:"2rem", textAlign:"center", fontSize:".7rem", color:"#333355" }}>
          資料儲存於本地 SQLite ✦ {API}
        </div>
      </div>

      {modal && <ItemModal item={modal} options={options} onAdd={handleAdd} onSave={handleSave} onClose={()=>!saving&&setModal(null)} saving={saving} />}
      {showManage && <ManageModal options={options} onUpdate={handleManageSave} onClose={()=>setShowManage(false)} />}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
