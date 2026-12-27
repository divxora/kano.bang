import path from 'node:path';
import sharp from 'sharp';

const publicDir = path.resolve(process.cwd(), 'public');
const svgSource = path.join(publicDir, 'icon.svg');

const maskableSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#141517"/>
  <g transform="translate(86, 86) scale(0.664)">
    <path d="M168 136h44v112l116-112h58L264 252l128 124h-60L212 258v118h-44V136z" fill="#F6F6F5"/>
  </g>
</svg>
`);

async function run() {
  await Promise.all([
    sharp(svgSource).resize(192, 192).png().toFile(path.join(publicDir, 'pwa-192x192.png')),
    sharp(svgSource).resize(512, 512).png().toFile(path.join(publicDir, 'pwa-512x512.png')),
    sharp(svgSource).resize(180, 180).png().toFile(path.join(publicDir, 'apple-touch-icon.png')),
    sharp(maskableSvg)
      .resize(512, 512)
      .png()
      .toFile(path.join(publicDir, 'pwa-maskable-512x512.png')),
  ]);
  console.log('Generated PWA PNG icons.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
