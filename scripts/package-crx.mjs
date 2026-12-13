import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const release = path.join(root, "release");
const keyDir = path.join(root, ".keys");
const keyFile = path.join(keyDir, "extension.pem");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const baseName = `bookmark-start-page-extension-v${pkg.version}`;

if (!existsSync(path.join(dist, "manifest.json"))) {
  throw new Error("dist/manifest.json 不存在，请先运行 npm run build。");
}

const candidates = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
].filter(Boolean);
const chrome = candidates.find((candidate) => existsSync(candidate));
if (!chrome) throw new Error("找不到 Chrome，可用 CHROME_PATH 指定 chrome.exe。");

mkdirSync(release, { recursive: true });
mkdirSync(keyDir, { recursive: true });

if (!existsSync(keyFile)) {
  const generated = path.join(root, "dist.pem");
  if (existsSync(generated)) renameSync(generated, keyFile);
}

const args = [`--pack-extension=${dist}`, "--no-message-box"];
if (existsSync(keyFile)) args.push(`--pack-extension-key=${keyFile}`);
execFileSync(chrome, args, { stdio: "inherit" });

const generatedCrx = path.join(root, "dist.crx");
if (!existsSync(generatedCrx)) throw new Error("Chrome 没有生成 dist.crx。");
const crx = path.join(release, `${baseName}.crx`);
rmSync(crx, { force: true });
renameSync(generatedCrx, crx);

// 第一次打包时 Chrome 会生成 dist.pem；后续复用同一把密钥，扩展 ID 才稳定。
const generatedPem = path.join(root, "dist.pem");
if (existsSync(generatedPem) && !existsSync(keyFile)) renameSync(generatedPem, keyFile);
if (existsSync(generatedPem)) rmSync(generatedPem, { force: true });

const zip = path.join(release, `${baseName}.zip`);
rmSync(zip, { force: true });
execFileSync(
  "powershell",
  [
    "-NoProfile",
    "-Command",
    `Compress-Archive -Path '${dist}\\*' -DestinationPath '${zip}' -Force`,
  ],
  { stdio: "inherit" },
);

console.log(`\nCRX: ${crx}`);
console.log(`ZIP: ${zip}`);
console.log("安装：chrome://extensions → 开发者模式 → 加载已解压的扩展程序 → 选择 dist 目录。");
