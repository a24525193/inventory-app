from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import sqlite3
import os

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(title="個人物品庫 API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # 正式上線可改成你的 GitHub Pages 網址
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── DB ────────────────────────────────────────────────────────────────────────
DB_PATH = os.path.join(os.path.dirname(__file__), "inventory.db")

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    conn.execute("""
        CREATE TABLE IF NOT EXISTS items (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            name        TEXT NOT NULL,
            category    TEXT DEFAULT '',
            location    TEXT DEFAULT '',
            brand       TEXT DEFAULT '',
            platform    TEXT DEFAULT '',
            tags        TEXT DEFAULT '',
            value       REAL,
            purchase_date TEXT DEFAULT '',
            warranty_date TEXT DEFAULT '',
            photo_url   TEXT DEFAULT '',
            notes       TEXT DEFAULT '',
            created_at  TEXT DEFAULT (datetime('now','localtime'))
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS options (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    """)
    # 預設選項
    defaults = {
        "categories": "3C 電子,家電,傢俱,衣物,書籍,廚房,運動,收藏,文具,其他",
        "locations":  "客廳,臥室,書房,廚房,浴室,倉庫,玄關,其他",
        "brands":     "Apple,Sony,Samsung,LG,IKEA,無印良品,其他",
        "platforms":  "蝦皮,PChome,momo,Yahoo購物,博客來,實體店面,Apple Store,其他",
    }
    for k, v in defaults.items():
        conn.execute("INSERT OR IGNORE INTO options (key, value) VALUES (?, ?)", (k, v))
    conn.commit()
    conn.close()

init_db()

# ── Models ────────────────────────────────────────────────────────────────────
class Item(BaseModel):
    name:          str
    category:      Optional[str] = ""
    location:      Optional[str] = ""
    brand:         Optional[str] = ""
    platform:      Optional[str] = ""
    tags:          Optional[str] = ""
    value:         Optional[float] = None
    purchase_date: Optional[str] = ""
    warranty_date: Optional[str] = ""
    photo_url:     Optional[str] = ""
    notes:         Optional[str] = ""

class OptionsUpdate(BaseModel):
    categories: list[str]
    locations:  list[str]
    brands:     list[str]
    platforms:  list[str]

# ── Items CRUD ────────────────────────────────────────────────────────────────
@app.get("/items")
def list_items():
    conn = get_db()
    rows = conn.execute("SELECT * FROM items ORDER BY id DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/items", status_code=201)
def create_item(item: Item):
    conn = get_db()
    cur = conn.execute(
        """INSERT INTO items (name, category, location, brand, platform, tags, value, purchase_date, warranty_date, photo_url, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (item.name, item.category, item.location, item.brand, item.platform,
         item.tags, item.value, item.purchase_date, item.warranty_date, item.photo_url, item.notes)
    )
    conn.commit()
    row = conn.execute("SELECT * FROM items WHERE id = ?", (cur.lastrowid,)).fetchone()
    conn.close()
    return dict(row)

@app.put("/items/{item_id}")
def update_item(item_id: int, item: Item):
    conn = get_db()
    existing = conn.execute("SELECT id FROM items WHERE id = ?", (item_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="物品不存在")
    conn.execute(
        """UPDATE items SET name=?, category=?, location=?, brand=?, platform=?, tags=?,
           value=?, purchase_date=?, warranty_date=?, photo_url=?, notes=? WHERE id=?""",
        (item.name, item.category, item.location, item.brand, item.platform,
         item.tags, item.value, item.purchase_date, item.warranty_date, item.photo_url, item.notes, item_id)
    )
    conn.commit()
    row = conn.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
    conn.close()
    return dict(row)

@app.delete("/items/{item_id}")
def delete_item(item_id: int):
    conn = get_db()
    existing = conn.execute("SELECT id FROM items WHERE id = ?", (item_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="物品不存在")
    conn.execute("DELETE FROM items WHERE id = ?", (item_id,))
    conn.commit()
    conn.close()
    return {"ok": True}

# ── Options ───────────────────────────────────────────────────────────────────
@app.get("/options")
def get_options():
    conn = get_db()
    rows = conn.execute("SELECT key, value FROM options").fetchall()
    conn.close()
    return {r["key"]: r["value"].split(",") for r in rows}

@app.put("/options")
def update_options(opts: OptionsUpdate):
    conn = get_db()
    for key, values in opts.dict().items():
        conn.execute("INSERT OR REPLACE INTO options (key, value) VALUES (?, ?)", (key, ",".join(values)))
    conn.commit()
    conn.close()
    return {"ok": True}

# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/")
def health():
    return {"status": "ok", "message": "個人物品庫 API 運行中 🚀"}
