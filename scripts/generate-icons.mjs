import { mkdir } from "node:fs/promises"
import sharp from "sharp"

const anyIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#fbbc04"/>
  <rect x="108" y="84" width="296" height="344" rx="28" fill="#ffffff"/>
  <rect x="156" y="148" width="150" height="28" rx="14" fill="#202124"/>
  <rect x="156" y="204" width="200" height="18" rx="9" fill="#5f6368"/>
  <rect x="156" y="240" width="168" height="18" rx="9" fill="#5f6368"/>
  <circle cx="186" cy="332" r="22" fill="none" stroke="#188038" stroke-width="10"/>
  <path d="M174 332 l10 12 22-26" fill="none" stroke="#188038" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`

const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#fbbc04"/>
  <rect x="146" y="116" width="220" height="280" rx="24" fill="#ffffff"/>
  <rect x="178" y="164" width="110" height="20" rx="10" fill="#202124"/>
  <rect x="178" y="206" width="150" height="14" rx="7" fill="#5f6368"/>
  <rect x="178" y="234" width="124" height="14" rx="7" fill="#5f6368"/>
  <circle cx="202" cy="312" r="16" fill="none" stroke="#188038" stroke-width="8"/>
  <path d="M193 312 l8 9 16-20" fill="none" stroke="#188038" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`

await mkdir("public/icons", { recursive: true })
await sharp(Buffer.from(anyIcon)).png().toFile("public/icons/icon-512.png")
await sharp(Buffer.from(anyIcon)).resize(192, 192).png().toFile("public/icons/icon-192.png")
await sharp(Buffer.from(maskable)).png().toFile("public/icons/icon-maskable-512.png")
await sharp(Buffer.from(anyIcon)).resize(180, 180).png().toFile("public/icons/apple-touch-icon.png")
