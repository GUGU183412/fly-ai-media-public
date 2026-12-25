export const buildFlyApiAudioCloneRequest = ({ text, voiceUrl }) => ({
  nodeInfoList: [
    {
      nodeId: '4',
      fieldName: 'audio',
      fieldValue: voiceUrl,
      description: 'audio',
    },
    {
      nodeId: '7',
      fieldName: 'text',
      fieldValue: text,
      description: 'text',
    },
  ],
  instanceType: 'default',
  usePersonalQueue: 'false',
})
