# DBSynaptix client (React + Vite)

Port of the Next.js `frontend/` of the original project.

## Run

```
npm install
cp .env.example .env      # Windows PowerShell: copy .env.example .env
npm run dev               # http://localhost:5173  (API must be running on VITE_API_URL)
npm run build             # type-checks, then writes the static site to dist/
```

## Next.js to Vite file map

| Next.js | Vite |
|---------|------|
| `app/layout.tsx` (fonts, title) | `index.html` (title, meta), `src/main.tsx` (fonts), `src/index.css` (font variables) |
| `app/page.tsx` | `src/pages/LandingPage.tsx` |
| `app/connect/page.tsx` | `src/pages/ConnectPage.tsx` |
| `app/workspace/page.tsx` | `src/pages/WorkspacePage.tsx` |
| `app/benchmarks/page.tsx` | `src/pages/BenchmarksPage.tsx` |
| folder = route | `src/App.tsx` lists the routes |
| `next/link` `<Link href>` | `react-router-dom` `<Link to>` |
| `next/image` `<Image>` | plain `<img>` |
| `useRouter().push()` | `useNavigate()` |
| `process.env.NEXT_PUBLIC_API_URL` | `import.meta.env.VITE_API_URL` (read once in `src/api.ts`) |
| `next/font/google` Geist | `@fontsource-variable/geist` and `geist-mono` |
| `"use client"` | not needed, everything runs in the browser |

The page bodies (the JSX and Tailwind classes) are unchanged, so the look is the same.

## Hosting note

This is a single-page app: `/workspace` and `/benchmarks` are handled by the browser, not by files on the server.
A static host must send every unknown path to `index.html`. Stage 7 sets that up.
`VITE_API_URL` is baked in at build time, so set it before `npm run build`.
