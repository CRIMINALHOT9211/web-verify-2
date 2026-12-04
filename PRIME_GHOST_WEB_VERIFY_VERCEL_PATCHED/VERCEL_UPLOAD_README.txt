PRIME GHOST FREE PASS - VERCEL PROJECT (PRECONFIGURED)

This ZIP is the Vercel project root. It includes api/, public/, package.json,
and vercel.json. Backend URL and shared proxy secret are already configured
inside api/proxy.js. No Vercel Environment Variables need to be entered.

DEPLOY
1. Extract this ZIP.
2. Upload its contents to a PRIVATE GitHub repository.
3. In Vercel, Import the repository.
4. Framework Preset: Other.
5. Build Command: leave empty.
6. Deploy.

EXPECTED FRONTEND
https://primeverifysrc.vercel.app

BACKEND TARGET
https://adopted-experimental-caribbean-layout.trycloudflare.com

SECURITY
- The proxy secret is embedded in api/proxy.js to meet the requested no-manual-
  configuration deployment. Keep this repository PRIVATE.
- Do not share the ZIP or commit it to a public repository.
- The Cloudflare Quick Tunnel URL is temporary; if it changes, update
  BACKEND_URL at the top of api/proxy.js and redeploy.
- Vercel may need a redeploy after every code/config change.
