const fs = require('node:fs/promises');

function loadSharp() {
  const candidates = [
    process.env.VISUAL_PRODUCTION_SHARP_MODULE,
    process.env.FK_SHARP_MODULE,
    require('node:path').resolve(__dirname, '../../fly-ai-universal/node_modules/sharp'),
    'sharp',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (error) {
      if (candidate === candidates[candidates.length - 1]) {
        throw new Error(`Sharp is unavailable. Install the sharp package or set VISUAL_PRODUCTION_SHARP_MODULE to its module path. Last error: ${error.message}`);
      }
    }
  }
  throw new Error('Sharp is unavailable. Install the sharp package or set VISUAL_PRODUCTION_SHARP_MODULE.');
}

const sharp = loadSharp();

async function main() {
  const [input, logo, output, widthRatio = '0.17', marginXRatio = '0.03', marginYRatio = '0.03'] = process.argv.slice(2);
  if (!input || !logo || !output) {
    throw new Error('Usage: node apply_logo.cjs INPUT LOGO OUTPUT [WIDTH_RATIO] [MARGIN_X_RATIO] [MARGIN_Y_RATIO]');
  }
  const inputMeta = await sharp(input).metadata();
  if (!inputMeta.width || !inputMeta.height) throw new Error('Input dimensions are unavailable');
  const renderedWidth = Math.round(inputMeta.width * Number(widthRatio));
  const left = Math.round(inputMeta.width * Number(marginXRatio));
  const top = Math.round(inputMeta.height * Number(marginYRatio));
  const trimmedLogo = await sharp(logo)
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .resize({ width: renderedWidth, withoutEnlargement: false })
    .png()
    .toBuffer({ resolveWithObject: true });
  if (left + trimmedLogo.info.width > inputMeta.width || top + trimmedLogo.info.height > inputMeta.height) {
    throw new Error('Rendered logo exceeds the image bounds');
  }
  await sharp(input)
    .composite([{ input: trimmedLogo.data, left, top, blend: 'over' }])
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toFile(output);
  const outputMeta = await sharp(output).metadata();
  await fs.writeFile(`${output}.manifest.json`, `${JSON.stringify({
    sourceFile: input,
    logoFile: logo,
    outputFile: output,
    canvas: { width: outputMeta.width, height: outputMeta.height },
    placement: {
      anchor: 'top-left',
      left,
      top,
      widthRatio: Number(widthRatio),
      marginXRatio: Number(marginXRatio),
      marginYRatio: Number(marginYRatio),
      renderedWidth: trimmedLogo.info.width,
      renderedHeight: trimmedLogo.info.height,
      opacity: 1,
      blend: 'over',
    },
    approvalStatus: 'pilot_pending_review',
  }, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ output, width: outputMeta.width, height: outputMeta.height, left, top, logoWidth: trimmedLogo.info.width, logoHeight: trimmedLogo.info.height }));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
