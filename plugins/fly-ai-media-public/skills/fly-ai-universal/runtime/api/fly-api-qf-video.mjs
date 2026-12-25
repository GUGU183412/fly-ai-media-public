// Request mapping shared with the current desktop client's QF video workflow.
export const buildQfVideoRequest = (input, references) => {
  const mode = input.qfVideoMode
  const ratios = {
    '1:1': '1:1 (Square)', '2:3': '2:3 (Portrait Photo)', '3:2': '3:2 (Photo)',
    '3:4': '3:4 (Portrait Standard)', '4:3': '4:3 (Standard)',
    '9:16': '9:16 (Portrait Widescreen)', '16:9': '16:9 (Widescreen)', '21:9': '21:9 (Ultrawide)',
  }
  const [ratioNode, resolutionNode, durationNode, promptNode] = mode === 'text-to-video'
    ? ['23', '402', '403', '25'] : mode === 'image-to-video'
      ? ['59', '413', '58', '55'] : ['349', '402', '346', '347']
  return {
    nodeInfoList: [
      { nodeId: ratioNode, fieldName: 'aspect_ratio', fieldValue: ratios[mode === 'text-to-video' ? input.aspectRatio : '16:9'] },
      { nodeId: resolutionNode, fieldName: 'select', fieldValue: { '480p': '1', '720p': '2', '1080p': '3' }[input.resolution] },
      { nodeId: durationNode, fieldName: 'value', fieldValue: String(input.duration) },
      ...references.map((ref, index) => ({ nodeId: index === 0 ? '61' : '73', fieldName: 'image', fieldValue: ref.url })),
      { nodeId: promptNode, fieldName: 'text', fieldValue: input.prompt },
    ],
    instanceType: 'default',
    usePersonalQueue: false,
  }
}
