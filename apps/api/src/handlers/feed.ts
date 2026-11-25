import type { APIGatewayProxyHandlerV2 } from 'aws-lambda';

export const handler: APIGatewayProxyHandlerV2 = async event => {
  console.log('EVENT', event.body, event.routeKey);
  return {
    statusCode: 200,
    body: event.body
  };
};
