import { SaxesParser } from 'saxes'

export const svgMimeType = 'image/svg+xml'
export const svgMaxBytes = 16 * 1024 * 1024

const svgNamespace = 'http://www.w3.org/2000/svg'
const xlinkNamespace = 'http://www.w3.org/1999/xlink'
const elements = new Set(`svg g defs symbol use path rect circle ellipse line polyline polygon
  text tspan textPath title desc image linearGradient radialGradient stop pattern clipPath mask marker
  filter feBlend feColorMatrix feComponentTransfer feComposite feDropShadow feFlood feFuncA feFuncB feFuncG
  feFuncR feGaussianBlur feMerge feMergeNode feMorphology feOffset feTurbulence`.split(/\s+/))
const presentation = new Set(`fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap
  stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity color display visibility
  font-family font-size font-weight font-style text-anchor text-decoration letter-spacing word-spacing
  dominant-baseline alignment-baseline baseline-shift vector-effect paint-order shape-rendering
  stop-color stop-opacity flood-color flood-opacity color-interpolation-filters clip-path clip-rule mask
  mask-type filter marker-start marker-mid marker-end`.split(/\s+/))
const attributes = new Set(`id class viewBox preserveAspectRatio width height x y x1 x2 y1 y2 cx cy r rx ry fx fy fr
  d points pathLength transform translate rotate dx dy textLength lengthAdjust startOffset offset
  gradientUnits gradientTransform spreadMethod patternUnits patternContentUnits patternTransform clipPathUnits
  maskUnits maskContentUnits markerUnits markerWidth markerHeight refX refY orient filterUnits primitiveUnits
  in in2 result type stdDeviation values operator k1 k2 k3 k4 mode scale radius slope intercept amplitude
  exponent tableValues baseFrequency numOctaves seed stitchTiles`.split(/\s+/))
const referenceAttrs = new Set(['fill', 'stroke', 'clip-path', 'mask', 'filter', 'marker-start', 'marker-mid', 'marker-end'])
const localFragment = /^#[A-Za-z0-9_.:-]+$/
const localPaint = /^url\(\s*(['"]?)#[A-Za-z0-9_.:-]+\1\s*\)(?:\s+[A-Za-z0-9#.,%() -]+)?$/i
const rasterData = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i
const escapeXml = value => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[character]))

const safePresentation = (name, value) => {
  if (referenceAttrs.has(name) && localPaint.test(value)) return true
  return !/url\s*\(|[\\;{}@:/]/i.test(value)
}

export const svgResultError = (message = 'SVG 分层完成，但没有返回有效的 SVG 文件。') =>
  Object.assign(new Error(message), { code: 'INVALID_SVG_RESULT', statusCode: 502 })

const unwrapSvg = text => String(text ?? '').trim().replace(/^```(?:svg|xml)?\s*\r?\n([\s\S]*?)\r?\n```$/i, '$1')

export const findBanana3SvgResult = (results = []) => {
  const svg = results.find(item => item?.url && (/^(?:image\/)?svg(?:\+xml)?$/i.test(item.outputType ?? '') || /\.svg(?:[?#]|$)/i.test(item.url)))
  if (svg) return svg
  const inline = results.find(item => /^\s*(?:<\?xml[^>]*>\s*)?<svg(?:\s|>)/i.test(unwrapSvg(item?.text)))
  if (inline) return { text: unwrapSvg(inline.text) }
  return results.find(item => item?.url && (!item.outputType || /^(?:(?:application\/)?octet-stream|txt|text\/plain)$/i.test(item.outputType)))
}

// Generated SVG can also be opened as a standalone document. Serialize only inert SVG nodes and local references.
export function sanitizeSvgResult(input) {
  if (Buffer.byteLength(input) > svgMaxBytes) throw svgResultError('SVG 文件超过 16 MB。')
  const parser = new SaxesParser({ xmlns: true })
  const output = []
  let depth = 0
  let skippedDepth = 0
  parser.on('doctype', () => { throw svgResultError() })
  parser.on('error', () => { throw svgResultError() })
  parser.on('opentag', tag => {
    depth++
    if (depth > 128) throw svgResultError()
    const isSvg = !tag.uri || tag.uri === svgNamespace
    if (depth === 1 && (!isSvg || tag.local !== 'svg')) throw svgResultError()
    if (skippedDepth || !isSvg || !elements.has(tag.local)) {
      skippedDepth++
      return
    }
    const values = new Map()
    for (const { local, uri, value } of Object.values(tag.attributes)) {
      if (local === 'href' && (!uri || uri === xlinkNamespace)) {
        if (localFragment.test(value) || (tag.local === 'image' && rasterData.test(value))) values.set('href', value)
      } else if (!uri && (attributes.has(local) || (presentation.has(local) && safePresentation(local, value)))) {
        values.set(local, value)
      }
    }
    for (const declaration of (tag.attributes.style?.value ?? '').split(';')) {
      const [name, ...parts] = declaration.split(':')
      const key = name.trim().toLowerCase()
      const value = parts.join(':').trim()
      if (value && presentation.has(key) && safePresentation(key, value)) values.set(key, value)
    }
    if (depth === 1) values.set('xmlns', svgNamespace)
    output.push(`<${tag.local}${Array.from(values, ([name, value]) => ` ${name}="${escapeXml(value)}"`).join('')}>`)
  })
  parser.on('closetag', tag => {
    depth--
    if (skippedDepth) skippedDepth--
    else output.push(`</${tag.local}>`)
  })
  const writeText = value => { if (depth && !skippedDepth) output.push(escapeXml(value)) }
  parser.on('text', writeText)
  parser.on('cdata', writeText)
  parser.write(unwrapSvg(input.toString())).close()
  if (!output.length) throw svgResultError()
  const buffer = Buffer.from(output.join(''))
  if (buffer.length > svgMaxBytes) throw svgResultError('SVG 文件超过 16 MB。')
  return buffer
}
