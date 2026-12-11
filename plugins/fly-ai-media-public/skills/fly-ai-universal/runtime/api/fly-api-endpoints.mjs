import { banana3Endpoints } from './workbench-037/models.mjs'

export const flyApiEndpoints = Object.freeze({
  upload: 'https://www.runninghub.ai/openapi/v2/media/upload/binary',
  query: 'https://www.runninghub.ai/openapi/v2/query',
  cancel: 'https://www.runninghub.ai/task/openapi/cancel',
  image: Object.freeze({
    banana3: Object.freeze(banana3Endpoints),
    seedream55: Object.freeze({ edit: 'https://www.runninghub.ai/openapi/v2/dola-Seedream-5.5/image-to-image' }),
    banana21: Object.freeze({
      generate: 'https://www.runninghub.ai/openapi/v2/rhart-image-n-nb21/text-to-image',
      edit: 'https://www.runninghub.ai/openapi/v2/rhart-image-n-nb21/image-to-image',
    }),
    flare: Object.freeze({
      generate: 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2.5/flare/text-to-image',
      edit: 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2.5/flare/image-to-image',
    }),
    sunburst: Object.freeze({
      generate: 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2.5/sunburst/text-to-image',
      edit: 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2.5/sunburst/image-to-image',
    }),
    fast: Object.freeze({
      generate: 'https://www.runninghub.ai/openapi/v2/rhart-image-n-g31-flash/text-to-image',
      edit: 'https://www.runninghub.ai/openapi/v2/rhart-image-n-g31-flash/image-to-image',
    }),
    quality: Object.freeze({
      generate: 'https://www.runninghub.ai/openapi/v2/rhart-image-n-pro/text-to-image',
      edit: 'https://www.runninghub.ai/openapi/v2/rhart-image-n-pro/edit',
    }),
    design: Object.freeze({
      generate: 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2/text-to-image',
      edit: 'https://www.runninghub.ai/openapi/v2/rhart-image-g-2/image-to-image',
    }),
  }),
  video: Object.freeze({
    happywan: Object.freeze({ reference: 'https://www.runninghub.ai/openapi/v2/alibaba/happywan-standard/reference-to-video' }),
    h3: Object.freeze({
      text: 'https://www.runninghub.ai/openapi/v2/minimax/hailuo-h3/text-to-video',
      image: 'https://www.runninghub.ai/openapi/v2/minimax/hailuo-h3/image-to-video',
      multimodal: 'https://www.runninghub.ai/openapi/v2/minimax/hailuo-h3/multimodal-to-video',
    }),
    h3qf: Object.freeze({
      text: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2097522036057956354',
      image: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2089618609279025154',
      frames: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2089615642378215425',
    }),
    fast: Object.freeze({
      text: 'https://www.runninghub.ai/openapi/v2/rhart-video/sparkvideo-2.0-mini/text-to-video',
      image: 'https://www.runninghub.ai/openapi/v2/rhart-video/sparkvideo-2.0-mini/image-to-video',
      multimodal: 'https://www.runninghub.ai/openapi/v2/rhart-video/sparkvideo-2.0-mini/multimodal-video',
    }),
    quality: Object.freeze({
      text: 'https://www.runninghub.ai/openapi/v2/bytedance/seedance-2.0-global/text-to-video',
      image: 'https://www.runninghub.ai/openapi/v2/bytedance/seedance-2.0-global/image-to-video',
      multimodal: 'https://www.runninghub.ai/openapi/v2/bytedance/seedance-2.0-global/multimodal-video',
    }),
  }),
  audio: Object.freeze({
    clone: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2017445975316500481',
    generate: 'https://www.runninghub.ai/openapi/v2/bytedance/dola-seed-audio-1.5/audio-generation',
  }),
  music: 'https://www.runninghub.ai/openapi/v2/rhart-audio/suno-v5.5/custom',
  operations: Object.freeze({
    decompose: Object.freeze({
      url: 'https://www.runninghub.ai/openapi/v2/dola-Seedream-5.0-pro/layer-decomposition',
    }),
    cutout: Object.freeze({
      url: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2016789954139004930',
      nodeId: '2',
      fieldName: 'image',
    }),
    upscale: Object.freeze({
      url: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2016889908392108033',
      nodeId: '7',
      fieldName: 'image',
    }),
    erase: Object.freeze({
      url: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2077569940097376257',
      nodeId: '22',
      fieldName: 'image',
    }),
    outpaint: Object.freeze({
      url: 'https://www.runninghub.ai/openapi/v2/run/ai-app/2077569916396777473',
      nodeId: '29',
      fieldName: 'image',
    }),
  }),
})
