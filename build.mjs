import { buildSync } from "esbuild";
import { copyFileSync } from "node:fs";
buildSync({
  define: { HOSTED: JSON.stringify(Boolean(process.env.VERCEL)) },
  entryPoints: ["app.tsx"],
  bundle: true,
  outfile: "public/app.js",
  minify: true,
  loader: { ".woff2": "file" },
});
copyFileSync("index.html", "public/index.html");
