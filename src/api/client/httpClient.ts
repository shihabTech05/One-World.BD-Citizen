import { appConfig } from '../../app/configuration/env';
import type { ApiErrorShape } from '../contracts/types';
import type { ApiOperationContract } from '../contracts/operations';

export class ApiClientError extends Error {
  public readonly shape: ApiErrorShape;

  constructor(shape: ApiErrorShape) {
    super(shape.message);
    this.name = 'ApiClientError';
    this.shape = shape;
  }
}

export interface RequestOptions<TBody = unknown> {
  readonly contract: ApiOperationContract;
  readonly pathParams?: Record<string, string>;
  readonly query?: Record<string, string | undefined>;
  readonly body?: TBody;
  readonly accessToken?: string | null;
  readonly idempotencyKey?: string;
  readonly expectedRevision?: number;
  readonly signal?: AbortSignal;
}

export function resolveEndpointPath(
  template: string,
  pathParams?: Record<string, string>,
  query?: Record<string, string | undefined>
): string {
  let resolved = template;
  if (pathParams) {
    for (const [key, value] of Object.entries(pathParams)) {
      resolved = resolved.replace(`:${key}`, encodeURIComponent(value));
    }
  }
  if (query) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        searchParams.set(key, value);
      }
    }
    const qs = searchParams.toString();
    if (qs) {
      resolved = `${resolved}?${qs}`;
    }
  }
  return resolved;
}

export async function executeRemoteHttpRequest<TResponse, TBody = unknown>(
  options: RequestOptions<TBody>
): Promise<TResponse> {
  if (!appConfig.apiBaseUrl) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message:
        'Authoritative Citizen API base URL (VITE_API_BASE_URL) is not configured for this environment.',
      operationId: options.contract.operationId,
      statusCode: 503,
    });
  }

  const resolvedPath = resolveEndpointPath(options.contract.path, options.pathParams, options.query);
  const url = `${appConfig.apiBaseUrl}${resolvedPath}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Operation-Id': options.contract.operationId,
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }
  if (options.idempotencyKey) {
    headers['X-Idempotency-Key'] = options.idempotencyKey;
  }
  if (options.expectedRevision !== undefined) {
    headers['If-Match'] = String(options.expectedRevision);
  }

  try {
    const response = await fetch(url, {
      method: options.contract.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    if (!response.ok) {
      let errorPayload: Partial<ApiErrorShape> = {};
      try {
        errorPayload = (await response.json()) as Partial<ApiErrorShape>;
      } catch {
        // Ignore non-JSON error body
      }
      throw new ApiClientError({
        code: errorPayload.code ?? (response.status === 401 ? 'UNAUTHORIZED' : response.status === 403 ? 'FORBIDDEN' : 'NETWORK_ERROR'),
        message: errorPayload.message ?? `Request failed (${response.status})`,
        operationId: options.contract.operationId,
        statusCode: response.status,
        fieldErrors: errorPayload.fieldErrors,
      });
    }

    if (response.status === 204) {
      return undefined as TResponse;
    }

    return (await response.json()) as TResponse;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    throw new ApiClientError({
      code: 'NETWORK_ERROR',
      message: error instanceof Error ? error.message : 'Unable to reach Citizen API',
      operationId: options.contract.operationId,
      statusCode: 0,
    });
  }
}
