# SwimLine4 su Cloudflare

Stato al 10/12/2026: codice pronto e provato sul PC, **non ancora online**. Vercel resta acceso com'è.

## Pezzi
- `wrangler.jsonc`: configurazione
- `cloudflare/worker.js` e `adattatore.js`: fanno girare le funzioni di `api/` senza modificarle
- `public/_headers`: le intestazioni di sicurezza che stavano in `vercel.json`

## Pubblicare dal PC
Sul PC ci sono le variabili `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`: **prima toglierle dalla finestra**
(da controllare a chi appartengono), così si usa l'account personale.

    Remove-Item Env:CLOUDFLARE_API_TOKEN, Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue
    npx wrangler@4.172.0 login

Poi, con `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` del database vero nella finestra (valori pubblici):

    npm run build
    npx wrangler@4.172.0 deploy --var VITE_SUPABASE_URL:$env:VITE_SUPABASE_URL --var VITE_SUPABASE_ANON_KEY:$env:VITE_SUPABASE_ANON_KEY

## Da fare quando si conosce l'indirizzo nuovo
1. Provare online: accesso, "password dimenticata", ricarica di una pagina interna, calendario, registro fogli.
2. **Lettura PDF gare FIN** (serve 140-560 ms di calcolo): provarla online. Se Cloudflare la blocca,
   impostare la variabile `FIN_ESTERNO=https://swim-line4.vercel.app`.
3. Supabase > Authentication > URL Configuration: **aggiungere** l'indirizzo nuovo (non togliere il vecchio), poi Site URL.
4. Cambiare indirizzo in: `index.html`, `public/robots.txt`, `public/sitemap.xml`,
   `supabase/functions/calendario-fin/index.ts` (LETTORE), `supabase/functions/notifiche/index.ts`,
   `strumenti/registro-fogli/importa-da-mauri.gs`.
5. `src/pages/Privacy.jsx`: "l'app è servita da Vercel" diventa Cloudflare.
6. Non seguono il nuovo indirizzo, vanno rifatti a mano: app aggiunta alla Home, accesso e notifiche su ogni telefono,
   formule `IMPORTDATA` nei Fogli Google, script di Mauri, calendari collegati.
