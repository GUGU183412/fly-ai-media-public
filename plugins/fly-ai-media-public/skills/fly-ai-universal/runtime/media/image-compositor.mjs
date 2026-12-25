import sharp from 'sharp'
import { FlyError } from '../core/errors.mjs'

const createEraseOverlay = async (maskPath, width, height) => {
  const mask = await sharp(maskPath)
    .resize(width, height, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer()
  const overlay = Buffer.alloc(width * height * 4)
  for (let index = 0; index < mask.length; index += 1) {
    const offset = index * 4
    overlay[offset] = 255
    overlay[offset + 1] = 255
    overlay[offset + 2] = 255
    overlay[offset + 3] = mask[index]
  }
  return sharp(overlay, {
    raw: { width, height, channels: 4 },
  }).png().toBuffer()
}

export const composeImageOperation = async ({
  operation,
  sourcePath,
  maskPath,
  canvas,
}) => {
  const source = sharp(sourcePath)
  const metadata = await source.metadata()
  const width = Number(metadata.width)
  const height = Number(metadata.height)
  if (!width || !height) {
    throw new FlyError('IMAGE_SOURCE_INVALID', 'Source image dimensions are invalid.', {
      statusCode: 400,
    })
  }

  if (operation === 'erase') {
    if (!maskPath) {
      throw new FlyError('ERASE_MASK_REQUIRED', 'Erase requires a mask image.', {
        statusCode: 400,
      })
    }
    const overlay = await createEraseOverlay(maskPath, width, height)
    return source
      .ensureAlpha()
      .composite([{ input: overlay, blend: 'dest-out' }])
      .png()
      .toBuffer()
  }

  if (operation === 'outpaint') {
    const canvasWidth = Number(canvas?.width)
    const canvasHeight = Number(canvas?.height)
    const left = Number(canvas?.x)
    const top = Number(canvas?.y)
    const valid =
      Number.isInteger(canvasWidth) &&
      Number.isInteger(canvasHeight) &&
      Number.isInteger(left) &&
      Number.isInteger(top) &&
      canvasWidth > 0 &&
      canvasHeight > 0 &&
      left >= 0 &&
      top >= 0 &&
      left + width <= canvasWidth &&
      top + height <= canvasHeight
    if (!valid) {
      throw new FlyError(
        'OUTPAINT_CANVAS_INVALID',
        'Outpaint canvas must contain the complete source image.',
        { statusCode: 400 },
      )
    }
    return sharp({
      create: {
        width: canvasWidth,
        height: canvasHeight,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([{ input: await source.png().toBuffer(), left, top }])
      .png()
      .toBuffer()
  }

  throw new FlyError(
    'IMAGE_OPERATION_INVALID',
    'The requested image composition operation is invalid.',
    { statusCode: 400 },
  )
}
