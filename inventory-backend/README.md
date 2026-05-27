# 個人物品庫後端

## 安裝與啟動

### 1. 安裝依賴
```bash
poetry install
```

### 2. 啟動伺服器
```bash
poetry run uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 3. 查看 API 文件
打開瀏覽器：http://localhost:8000/docs

## API 端點

| 方法   | 路徑            | 說明         |
|--------|-----------------|--------------|
| GET    | /items          | 取得所有物品 |
| POST   | /items          | 新增物品     |
| PUT    | /items/{id}     | 更新物品     |
| DELETE | /items/{id}     | 刪除物品     |
| GET    | /options        | 取得所有選項 |
| PUT    | /options        | 更新選項     |

## 搭配 Cloudflare Tunnel

```bash
# 下載後執行（把 8000 port 暴露到外網）
cloudflared tunnel --url http://localhost:8000
```
