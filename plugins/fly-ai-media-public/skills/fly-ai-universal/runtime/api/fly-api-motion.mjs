export const buildMotionRequest = ([image, video], duration) => {
  return {
    nodeInfoList: [
      { nodeId: '97', fieldName: 'image', fieldValue: image.url, description: null },
      { nodeId: '135', fieldName: 'video', fieldValue: video.url, description: null },
      { nodeId: '84', fieldName: 'value', fieldValue: String(duration), description: null },
    ],
    instanceType: 'default',
    usePersonalQueue: 'false',
  }
}
