import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { emptyReturn } from '../../../common/http';

export const handler = async (event: APIGatewayProxyEventV2) => {
  console.log("EVENT", event);
  return emptyReturn(404);
};
