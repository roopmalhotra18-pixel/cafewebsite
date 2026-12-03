# CAFETINA — Italian Pasticceria & Caffè

Full-stack React + Vite + Express application ready for GitHub upload and Render deployment.

## Deploying to Render

### Option A: Render Web Service (Recommended — Full API + Live Gemini AI)
Use the included `render.yaml` Blueprint or configure manually in Render:
- **Environment:** `Node`
- **Build Command:** `npm install --include=dev && npm run build`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health`
- **Environment Variables:**
  - `NODE_VERSION` = `22` (also pinned in `.node-version` & `.nvmrc`)
  - `NODE_ENV` = `production`
  - `GEMINI_API_KEY` = *(optional — enables live Gemini AI replies in CAFIE; when unset, CAFIE automatically uses CAFETINA's built-in menu assistant)*
  - `VITE_GOOGLE_MAPS_API_KEY` = *(optional — enables interactive Google Map embed in the Visit section)*
  - `ADMIN_PASSCODE` = *(optional — if unset, claim your Owner Console passcode on first run)*

### Option B: Render Static Site
If deploying as a Static Site:
- **Build Command:** `npm install --include=dev && npm run build`
- **Publish Directory:** `dist`

All 12 Italian menu creations, photography (`/src/assets/images/`), 3D Dish Viewer, Add to Cart, Order Bag, Checkout, Live Order Tracker, Table Reservations, and CAFIE menu assistant work out of the box even before external API keys are connected.
