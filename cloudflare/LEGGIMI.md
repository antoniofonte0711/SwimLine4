# SwimLine4 su Cloudflare

L'app vive solo qui: https://swimline4.swimline.workers.dev

## Pezzi
- `wrangler.jsonc`: configurazione
- `cloudflare/worker.js` e `adattatore.js`: fanno girare le funzioni di `api/` senza modificarle
- `public/_headers`: le intestazioni di sicurezza

## Pubblicare dal PC
Sul PC ci sono le variabili `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`: **prima toglierle dalla finestra**
(da controllare a chi appartengono), così si usa l'account personale.

    Remove-Item Env:CLOUDFLARE_API_TOKEN, Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue
    npx wrangler@4.172.0 login

Poi, con `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` del database vero nella finestra (valori pubblici):

    npm run build
    npx wrangler@4.172.0 deploy --var VITE_SUPABASE_URL:$env:VITE_SUPABASE_URL --var VITE_SUPABASE_ANON_KEY:$env:VITE_SUPABASE_ANON_KEY
