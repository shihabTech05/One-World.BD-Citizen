import { appConfig } from '../../app/configuration/env';
import type { ApiErrorCode, ApiErrorShape } from '../contracts/types';
import type { ApiOperationContract } from '../contracts/operations';

export type SessionInvalidationReason = 'EXPIRED' | 'REVOKED';

type SessionInvalidationListener = (reason: SessionInvalidationReason) => void;

const sessionInvalidationListeners = new Set<SessionInvalidationListener>();

export function subscribeToSessionInvalidation(listener: SessionInvalidationListener): () => void {
  sessionInvalidationListeners.add(listener);
  return () => {
    sessionInvalidationListeners.delete(listener);
  };
}

export function notifySessionInvalidated(reason: SessionInvalidationReason): void {
  for (const listener of sessionInvalidationListeners) {
    listener(reason);
  }
}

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
  readonly suppressSessionInvalidation?: boolean;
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

const KNOWN_ERROR_CODES = new Set<ApiErrorCode>([
  'UNAUTHORIZED',
  'SESSION_EXPIRED',
  'SESSION_REVOKED',
  'CONTACT_VERIFICATION_REQUIRED',
  'RECOVERY_INVALID_OR_EXPIRED',
  'RATE_LIMITED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT_REVISION',
  'DUPLICATE_PAYMENT',
  'DUPLICATE_APPLICATION',
  'VALIDATION_ERROR',
  'STATE_TRANSITION_DENIED',
  'BACKEND_UNCONFIGURED',
  'NETWORK_ERROR',
]);

export function normalizeApiErrorEnvelope(
  rawBody: unknown,
  statusCode: number,
  operationId: string
): ApiErrorShape {
  const obj = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const nested =
    obj.error && typeof obj.error === 'object' ? (obj.error as Record<string, unknown>) : obj;

  const rawCode = typeof nested.code === 'string' ? nested.code.toUpperCase() : '';
  const code: ApiErrorCode = KNOWN_ERROR_CODES.has(rawCode as ApiErrorCode)
    ? (rawCode as ApiErrorCode)
    : statusCode === 401
      ? 'UNAUTHORIZED'
      : statusCode === 403
        ? 'FORBIDDEN'
        : statusCode === 404
          ? 'NOT_FOUND'
          : statusCode === 409
            ? 'CONFLICT_REVISION'
            : statusCode === 429
              ? 'RATE_LIMITED'
              : statusCode >= 400 && statusCode < 500
                ? 'VALIDATION_ERROR'
                : 'NETWORK_ERROR';

  const message =
    (typeof nested.message === 'string' && nested.message.trim()) ||
    (typeof obj.message === 'string' && obj.message.trim()) ||
    (typeof obj.detail === 'string' && obj.detail.trim()) ||
    `Request failed (${statusCode})`;

  const rawFieldErrors = nested.fieldErrors ?? nested.errors;
  const fieldErrors =
    rawFieldErrors && typeof rawFieldErrors === 'object' && !Array.isArray(rawFieldErrors)
      ? Object.fromEntries(
          Object.entries(rawFieldErrors as Record<string, unknown>).map(([k, v]) => [k, String(v)])
        )
      : undefined;

  const requestId =
    typeof nested.requestId === 'string'
      ? nested.requestId
      : typeof obj.requestId === 'string'
        ? obj.requestId
        : undefined;

  const retryAfterSeconds =
    typeof nested.retryAfterSeconds === 'number' ? nested.retryAfterSeconds : undefined;

  return {
    code,
    message,
    operationId,
    statusCode,
    fieldErrors,
    requestId,
    retryAfterSeconds,
  };
}

export function unwrapApiResponseEnvelope<T>(rawBody: unknown): T {
  if (
    rawBody &&
    typeof rawBody === 'object' &&
    !Array.isArray(rawBody) &&
    'data' in rawBody &&
    Object.keys(rawBody as Record<string, unknown>).every(
      (k) => k === 'data' || k === 'meta' || k === 'requestId'
    )
  ) {
    return (rawBody as { data: T }).data;
  }
  return rawBody as T;
}

export function detectSessionInvalidationFromError(
  contract: ApiOperationContract,
  shape: ApiErrorShape
): SessionInvalidationReason | null {
  if (!contract.authRequired) {
    return null;
  }
  if (shape.code === 'SESSION_REVOKED') {
    return 'REVOKED';
  }
  if (shape.code === 'SESSION_EXPIRED' || shape.code === 'UNAUTHORIZED' || shape.statusCode === 401) {
    return 'EXPIRED';
  }
  return null;
}

export async function executeRemoteHttpRequest<TResponse, TBody = unknown>(
  options: RequestOptions<TBody>
): Promise<TResponse> {
  if (!appConfig.apiBaseUrl) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message:
        appConfig.configurationIssue ??
        'Authoritative Citizen API base URL (VITE_API_BASE_URL) is not configured for this environment.',
      operationId: options.contract.operationId,
      statusCode: 503,
    });
  }

  if (options.contract.requiresIdempotency && !options.idempotencyKey) {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      message: 'Idempotency key is required for this operation.',
      operationId: options.contract.operationId,
      statusCode: 400,
    });
  }

  if (options.contract.requiresRevisionCheck && options.expectedRevision === undefined) {
    throw new ApiClientError({
      code: 'VALIDATION_ERROR',
      message: 'Expected record revision is required for this operation.',
      operationId: options.contract.operationId,
      statusCode: 400,
    });
  }

  const resolvedPath = resolveEndpointPath(options.contract.path, options.pathParams, options.query);
  const url = `${appConfig.apiBaseUrl}${resolvedPath}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Operation-Id': options.contract.operationId,
    'X-Authoritative-Ref': options.contract.authoritativeRef,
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
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });

    if (!response.ok) {
      let rawErrorPayload: unknown = {};
      try {
        const rawErrText = await response.text();
        rawErrorPayload = rawErrText ? JSON.parse(rawErrText) : {};
      } catch {
        // Ignore non-JSON error body
      }
      const normalized = normalizeApiErrorEnvelope(
        rawErrorPayload,
        response.status,
        options.contract.operationId
      );
      if (!options.suppressSessionInvalidation) {
        const invalidationReason = detectSessionInvalidationFromError(options.contract, normalized);
        if (invalidationReason) {
          notifySessionInvalidated(invalidationReason);
        }
      }
      throw new ApiClientError(normalized);
    }

    if (response.status === 204) {
      return undefined as TResponse;
    }

    const rawText = await response.text();
    if (!rawText.trim()) {
      return undefined as TResponse;
    }
    const parsedBody = JSON.parse(rawText);
    return unwrapApiResponseEnvelope<TResponse>(parsedBody);
  } catch (error) {
    if (
      (error instanceof DOMException && error.name === 'AbortError') ||
      (error instanceof Error && error.name === 'AbortError')
    ) {
      throw error;
    }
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
