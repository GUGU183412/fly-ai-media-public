import { FlyError } from '../core/errors.mjs'

export const buildFlyApiImageOperationRequest = ({ config, imageUrl }) => {
  if (!config?.url || !config.nodeId || !config.fieldName) {
    throw new FlyError(
      'CAPABILITY_UNAVAILABLE',
      'The selected FLY API image operation is unavailable.',
      { statusCode: 400 },
    )
  }
  return {
    nodeInfoList: [{
      nodeId: config.nodeId,
      fieldName: config.fieldName,
      fieldValue: imageUrl,
      description: config.fieldName,
    }],
    instanceType: 'default',
    usePersonalQueue: 'false',
  }
}
