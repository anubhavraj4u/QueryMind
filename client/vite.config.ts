// Next.js had its own build system. Vite is the replacement.
// Plugins: "react" lets Vite understand JSX, "tailwindcss" processes Tailwind v4.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
});
