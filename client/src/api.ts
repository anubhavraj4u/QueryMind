// One place that knows the API address.
// Next.js:  process.env.NEXT_PUBLIC_API_URL
// Vite:     import.meta.env.VITE_API_URL   (replaced with the real value at build time)
export const API_URL: string = (
  import.meta.env.VITE_API_URL ?? "http://localhost:8000"
).replace(/\/+$/, "");
