import {
  APPROVED_PRODUCTION_SUPABASE_HOST,
  appConfig,
  isApprovedCandidateApiUrl,
  isApprovedProductionHost,
} from '../../app/configuration/env';
import type { AccountType, ApiErrorCode, ApiErrorShape } from '../contracts/types';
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

export interface RequestOptions<TBody = unknown, TResponse = unknown> {
  readonly contract: ApiOperationContract;
  readonly pathParams?: Record<string, string>;
  readonly query?: Record<string, string | undefined>;
  readonly body?: TBody;
  readonly accessToken?: string | null;
  /** Authoritative Citizen workspace context (INDIVIDUAL or COMPANY) for authenticated backend calls. */
  readonly accountContext?: AccountType;
  readonly idempotencyKey?: string;
  readonly expectedRevision?: number;
  readonly signal?: AbortSignal;
  readonly suppressSessionInvalidation?: boolean;
  /** Optional explicit base URL override (primarily for contract tests against public validation endpoints). */
  readonly baseUrlOverride?: string;
  /** Optional runtime schema validator executed against the unwrapped 2xx response payload. */
  readonly responseValidator?: (raw: unknown, operationId: string) => TResponse;
  /** Explicit flag permitting HTTP 204 / empty 2xx / void payloads when no DTO response is expected. */
  readonly expectVoid?: boolean;
  /** Narrowly scoped opt-in allowing non-production candidate v50 origin when explicitly enabled. */
  readonly allowCandidateSimulation?: boolean;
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
    const [basePath, existingQuery] = resolved.split('?');
    const searchParams = new URLSearchParams(existingQuery ?? '');
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        searchParams.set(key, value);
      }
    }
    const qs = searchParams.toString();
    resolved = qs ? `${basePath}?${qs}` : basePath;
  }
  return resolved;
}

const KNOWN_ERROR_CODES = new Set<ApiErrorCode>([
  'UNAUTHORIZED',
  'UNAUTHENTICATED',
  'SESSION_EXPIRED',
  'SESSION_REVOKED',
  'CONTACT_VERIFICATION_REQUIRED',
  'RECOVERY_INVALID_OR_EXPIRED',
  'RECOVERY_UNAVAILABLE',
  'RATE_LIMITED',
  'RATE_LIMIT',
  'PASSWORD_MISMATCH',
  'PASSWORD_POLICY',
  'SETUP_BUSY',
  'TEMPORARILY_UNAVAILABLE',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT_REVISION',
  'DUPLICATE_PAYMENT',
  'DUPLICATE_APPLICATION',
  'VALIDATION_ERROR',
  'STATE_TRANSITION_DENIED',
  'UNAVAILABLE',
  'UNEXPECTED_RESPONSE',
  'BACKEND_UNCONFIGURED',
  'NETWORK_ERROR',
]);

const ERROR_CODE_ALIASES: Readonly<Record<string, ApiErrorCode>> = {
  VALIDATION_FAILED: 'VALIDATION_ERROR',
  INVALID_CREDENTIALS: 'UNAUTHORIZED',
  INVALID_GRANT: 'UNAUTHORIZED',
  EMAIL_NOT_CONFIRMED: 'CONTACT_VERIFICATION_REQUIRED',
  PHONE_NOT_CONFIRMED: 'CONTACT_VERIFICATION_REQUIRED',
  USER_BANNED: 'SESSION_REVOKED',
  SESSION_NOT_FOUND: 'SESSION_REVOKED',
  TOKEN_REVOKED: 'SESSION_REVOKED',
  TOKEN_EXPIRED: 'RECOVERY_INVALID_OR_EXPIRED',
  OTP_EXPIRED: 'RECOVERY_INVALID_OR_EXPIRED',
  EXPIRED_TOKEN: 'RECOVERY_INVALID_OR_EXPIRED',
  INVALID_RECOVERY_TOKEN: 'RECOVERY_INVALID_OR_EXPIRED',
  CONFLICT: 'CONFLICT_REVISION',
  REVISION_CONFLICT: 'CONFLICT_REVISION',
  VERSION_CONFLICT: 'CONFLICT_REVISION',
  TOO_MANY_REQUESTS: 'RATE_LIMITED',
  OVER_REQUEST_RATE_LIMIT: 'RATE_LIMITED',
  OVER_EMAIL_SEND_RATE_LIMIT: 'RATE_LIMITED',
};

export function normalizeApiErrorEnvelope(
  rawBody: unknown,
  statusCode: number,
  operationId: string
): ApiErrorShape {
  const obj = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as Record<string, unknown>;
  const nested =
    obj.error && typeof obj.error === 'object' ? (obj.error as Record<string, unknown>) : obj;

  const rawCodeCandidates = [
    nested.code,
    obj.error_code,
    typeof obj.error === 'string' ? obj.error : undefined,
    nested.messageKey,
  ];
  const rawCode =
    rawCodeCandidates
      .find((c): c is string => typeof c === 'string' && c.trim().length > 0)
      ?.trim()
      .toUpperCase() ?? '';

  const mappedAlias = ERROR_CODE_ALIASES[rawCode];
  const code: ApiErrorCode = KNOWN_ERROR_CODES.has(rawCode as ApiErrorCode)
    ? (rawCode as ApiErrorCode)
    : mappedAlias
      ? mappedAlias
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

  const meta =
    obj.meta && typeof obj.meta === 'object' ? (obj.meta as Record<string, unknown>) : undefined;

  const message =
    (typeof nested.message === 'string' && nested.message.trim()) ||
    (typeof obj.msg === 'string' && obj.msg.trim()) ||
    (typeof obj.error_description === 'string' && obj.error_description.trim()) ||
    (typeof nested.messageKey === 'string' && nested.messageKey.trim()) ||
    (typeof obj.message === 'string' && obj.message.trim()) ||
    (typeof obj.detail === 'string' && obj.detail.trim()) ||
    `Request failed (${statusCode})`;

  const rawFieldErrors = nested.fieldErrors ?? nested.errors;
  let fieldErrors: Record<string, string> | undefined;
  if (Array.isArray(rawFieldErrors)) {
    const entries: [string, string][] = [];
    for (const item of rawFieldErrors) {
      if (item && typeof item === 'object') {
        const entry = item as Record<string, unknown>;
        const fieldName =
          typeof entry.field === 'string'
            ? entry.field
            : typeof entry.path === 'string'
              ? entry.path
              : '';
        const fieldMsg =
          (typeof entry.message === 'string' && entry.message) ||
          (typeof entry.messageKey === 'string' && entry.messageKey) ||
          (typeof entry.code === 'string' && entry.code) ||
          'validation.required';
        if (fieldName) {
          entries.push([fieldName, fieldMsg]);
        }
      }
    }
    if (entries.length > 0) {
      fieldErrors = Object.fromEntries(entries);
    }
  } else if (rawFieldErrors && typeof rawFieldErrors === 'object') {
    const mapped = Object.fromEntries(
      Object.entries(rawFieldErrors as Record<string, unknown>).map(([k, v]) => [k, String(v)])
    );
    if (Object.keys(mapped).length > 0) {
      fieldErrors = mapped;
    }
  }

  const requestId =
    typeof nested.requestId === 'string'
      ? nested.requestId
      : typeof obj.requestId === 'string'
        ? obj.requestId
        : meta && typeof meta.requestId === 'string'
          ? meta.requestId
          : undefined;

  const contractVersion =
    meta && typeof meta.contractVersion === 'string' ? meta.contractVersion : undefined;

  const serverTime = meta && typeof meta.serverTime === 'string' ? meta.serverTime : undefined;

  const retryAfterSeconds =
    typeof nested.retryAfterSeconds === 'number'
      ? nested.retryAfterSeconds
      : typeof obj.retryAfterSeconds === 'number'
        ? obj.retryAfterSeconds
        : undefined;

  const retryable = typeof nested.retryable === 'boolean' ? nested.retryable : undefined;

  return {
    code,
    message,
    operationId,
    statusCode,
    fieldErrors,
    requestId,
    contractVersion,
    serverTime,
    retryAfterSeconds,
    retryable,
  };
}

export function unwrapApiResponseEnvelope<T = unknown>(
  rawBody: unknown,
  operationId = 'OW_CIT_HTTP'
): T {
  if (
    rawBody &&
    typeof rawBody === 'object' &&
    !Array.isArray(rawBody) &&
    'data' in rawBody &&
    Object.keys(rawBody as Record<string, unknown>).every(
      (k) => k === 'data' || k === 'meta' || k === 'requestId'
    )
  ) {
    const obj = rawBody as { data: T; meta?: unknown; requestId?: unknown };

    if ('requestId' in obj && obj.requestId !== undefined) {
      if (typeof obj.requestId !== 'string' || !obj.requestId.trim()) {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Response envelope contains invalid top-level requestId.',
          operationId,
          statusCode: 502,
          retryable: false,
        });
      }
    }

    if ('meta' in obj && obj.meta !== undefined) {
      if (!obj.meta || typeof obj.meta !== 'object' || Array.isArray(obj.meta)) {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Response envelope meta must be an object.',
          operationId,
          statusCode: 502,
          retryable: false,
        });
      }
      const meta = obj.meta as Record<string, unknown>;
      if (typeof meta.contractVersion !== 'string' || !meta.contractVersion.trim()) {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Response envelope meta is missing valid contractVersion.',
          operationId,
          statusCode: 502,
          retryable: false,
        });
      }
      if (typeof meta.serverTime !== 'string' || Number.isNaN(Date.parse(meta.serverTime))) {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Response envelope meta is missing valid serverTime.',
          operationId,
          statusCode: 502,
          retryable: false,
        });
      }
      const resolvedRequestId =
        typeof meta.requestId === 'string' && meta.requestId.trim()
          ? meta.requestId.trim()
          : typeof obj.requestId === 'string' && obj.requestId.trim()
            ? obj.requestId.trim()
            : '';
      if (!resolvedRequestId) {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Response envelope meta is missing valid requestId.',
          operationId,
          statusCode: 502,
          retryable: false,
        });
      }
    }

    return obj.data;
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
  if (
    shape.code === 'SESSION_EXPIRED' ||
    shape.code === 'UNAUTHORIZED' ||
    shape.code === 'UNAUTHENTICATED' ||
    shape.statusCode === 401
  ) {
    return 'EXPIRED';
  }
  return null;
}

/**
 * Builds CORS-compliant headers for the target backend.
 * Live Supabase Edge Functions (kxnwyeqyutuedowmrjll) expose:
 *   Access-Control-Allow-Origin: *
 *   Access-Control-Allow-Headers: authorization, apikey, content-type, x-client-info, x-owbd-context
 * And strictly validate `x-owbd-context` as the workspace context enum (`INDIVIDUAL` or `COMPANY`),
 * rejecting arbitrary JSON objects with HTTP 400 VALIDATION_FAILED.
 * Public unauthenticated endpoints omit `x-owbd-context`.
 */
export function isAcceptanceOrCandidateApiUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (!/\.supabase\.co$/i.test(parsed.hostname)) {
      return false;
    }
    return /\/functions\/v1\/owbd-api-(acceptance|candidate)(\/|$)/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function assertSafeRemoteRequestOrigin(
  baseUrl: string,
  options: {
    authRequired: boolean;
    hasBearerToken: boolean;
    operationId: string;
    allowUnauthenticatedProbe?: boolean;
    allowCandidateSimulation?: boolean;
  }
): void {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Configured Citizen API URL is invalid.',
      operationId: options.operationId,
      statusCode: 503,
    });
  }

  if (parsed.username || parsed.password) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Citizen API URL must not embed credentials.',
      operationId: options.operationId,
      statusCode: 503,
    });
  }

  const isLocalDevHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  const isLocalDevHttp = !appConfig.isProduction && parsed.protocol === 'http:' && isLocalDevHost;

  if (parsed.protocol !== 'https:' && !isLocalDevHttp) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Remote Citizen API requests require HTTPS.',
      operationId: options.operationId,
      statusCode: 503,
    });
  }

  // Strictly block foreign Supabase project refs on all requests (never leak apikey or tokens).
  if (
    /\.supabase\.co$/i.test(parsed.hostname) &&
    parsed.hostname.toLowerCase() !== APPROVED_PRODUCTION_SUPABASE_HOST
  ) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Remote Citizen API requests cannot target an unapproved Supabase project ref.',
      operationId: options.operationId,
      statusCode: 503,
    });
  }

  const candidatePermitted =
    !appConfig.isProduction &&
    (options.allowCandidateSimulation ?? appConfig.simulationIntegrationMode) &&
    isApprovedCandidateApiUrl(baseUrl);

  const blockNonProdOrigin =
    options.hasBearerToken || (options.authRequired && !options.allowUnauthenticatedProbe);
  if (blockNonProdOrigin && isAcceptanceOrCandidateApiUrl(baseUrl) && !candidatePermitted) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Authenticated Citizen API requests cannot target acceptance or candidate endpoints.',
      operationId: options.operationId,
      statusCode: 503,
    });
  }

  if (
    options.hasBearerToken &&
    !isLocalDevHost &&
    !isApprovedProductionHost(parsed.hostname)
  ) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message: 'Authenticated Citizen bearer tokens may only be transmitted to approved One World.BD origins.',
      operationId: options.operationId,
      statusCode: 503,
    });
  }
}

export function buildContractRequestHeaders(options: {
  contract: ApiOperationContract;
  baseUrl: string;
  hasBody: boolean;
  isMultipartBody?: boolean;
  accessToken?: string | null;
  accountContext?: AccountType;
  idempotencyKey?: string;
  expectedRevision?: number;
  supabaseAnonKey?: string;
}): Record<string, string> {
  const isSupabaseEdge = /\.supabase\.co(\/|$)/i.test(options.baseUrl);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-client-info': `owbd-citizen/${appConfig.appVersion}`,
  };

  if (
    options.contract.authRequired &&
    (options.accountContext === 'INDIVIDUAL' || options.accountContext === 'COMPANY')
  ) {
    headers['x-owbd-context'] = options.accountContext;
  }

  if (options.supabaseAnonKey) {
    headers.apikey = options.supabaseAnonKey;
  }
  if (options.hasBody && !options.isMultipartBody) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  // Only emit gateway-only headers on non-Supabase origins whose CORS allowlist includes them.
  if (!isSupabaseEdge) {
    headers['X-Operation-Id'] = options.contract.operationId;
    headers['X-Authoritative-Ref'] = options.contract.authoritativeRef;
    if (options.idempotencyKey) {
      headers['X-Idempotency-Key'] = options.idempotencyKey;
    }
    if (options.expectedRevision !== undefined) {
      headers['If-Match'] = String(options.expectedRevision);
    }
  }

  return headers;
}

function isPlainJsonRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  if (typeof FormData !== 'undefined' && value instanceof FormData) return false;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return false;
  if (value instanceof Uint8Array || value instanceof ArrayBuffer) return false;
  return true;
}

/**
 * Prepares wire-level transport for revision checks (`expectedVersion`) and idempotency
 * (`requestKey`) so Supabase Edge Functions — whose CORS allowlist omits `If-Match` and
 * `X-Idempotency-Key` — always receive authoritative mutation safety parameters on the wire.
 */
export function buildWireTransportPayload<TBody>(
  contract: ApiOperationContract,
  body: TBody | undefined,
  query: Record<string, string | undefined> | undefined,
  idempotencyKey: string | undefined,
  expectedRevision: number | undefined
): {
  effectiveBody: unknown;
  effectiveQuery: Record<string, string | undefined> | undefined;
} {
  const needsIdempotency = contract.requiresIdempotency && Boolean(idempotencyKey);
  const needsRevision = contract.requiresRevisionCheck && expectedRevision !== undefined;

  if (!needsIdempotency && !needsRevision) {
    return { effectiveBody: body, effectiveQuery: query };
  }

  const isBinaryOrMultipart =
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    body instanceof Uint8Array ||
    body instanceof ArrayBuffer;

  if (isBinaryOrMultipart) {
    const nextQuery: Record<string, string | undefined> = { ...(query ?? {}) };
    if (needsIdempotency && idempotencyKey && !nextQuery.requestKey) {
      nextQuery.requestKey = idempotencyKey;
    }
    if (needsRevision && expectedRevision !== undefined && !nextQuery.expectedVersion) {
      nextQuery.expectedVersion = String(expectedRevision);
    }
    return { effectiveBody: body, effectiveQuery: nextQuery };
  }

  if (contract.method === 'DELETE' && body === undefined) {
    const nextQuery: Record<string, string | undefined> = { ...(query ?? {}) };
    if (needsIdempotency && idempotencyKey && !nextQuery.requestKey) {
      nextQuery.requestKey = idempotencyKey;
    }
    if (needsRevision && expectedRevision !== undefined && !nextQuery.expectedVersion) {
      nextQuery.expectedVersion = String(expectedRevision);
    }
    return { effectiveBody: undefined, effectiveQuery: nextQuery };
  }

  if (body === undefined && (contract.method === 'POST' || contract.method === 'PUT' || contract.method === 'PATCH')) {
    const injected: Record<string, unknown> = {};
    if (needsIdempotency && idempotencyKey) {
      injected.requestKey = idempotencyKey;
    }
    if (needsRevision && expectedRevision !== undefined) {
      injected.expectedVersion = expectedRevision;
    }
    return { effectiveBody: injected, effectiveQuery: query };
  }

  if (isPlainJsonRecord(body)) {
    const cloned: Record<string, unknown> = { ...body };
    if (needsIdempotency && idempotencyKey && cloned.requestKey === undefined) {
      cloned.requestKey = idempotencyKey;
    }
    if (needsRevision && expectedRevision !== undefined && cloned.expectedVersion === undefined) {
      cloned.expectedVersion = expectedRevision;
    }
    return { effectiveBody: cloned, effectiveQuery: query };
  }

  return { effectiveBody: body, effectiveQuery: query };
}

const inFlightRequests = new Map<string, Promise<unknown>>();
const validatorIdentities = new WeakMap<Function, number>();
let nextValidatorIdentity = 1;

function responseValidatorIdentity(
  validator: ((raw: unknown, operationId: string) => unknown) | undefined
): number | null {
  if (!validator) return null;
  const existing = validatorIdentities.get(validator);
  if (existing !== undefined) return existing;
  const id = nextValidatorIdentity++;
  validatorIdentities.set(validator, id);
  return id;
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        reject(new DOMException('Request aborted', 'AbortError'));
        return;
      }
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('Request aborted', 'AbortError'));
        },
        { once: true }
      );
    }
  });
}

async function performSingleHttpFetch<TResponse, TBody>(
  url: string,
  options: RequestOptions<TBody, TResponse>,
  effectiveBody: unknown,
  headers: Record<string, string>,
  credentialsMode: RequestCredentials
): Promise<TResponse> {
  const maxAttempts = options.contract.method === 'GET' ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const isFormDataBody =
        typeof FormData !== 'undefined' && effectiveBody instanceof FormData;
      const serializedBody =
        effectiveBody === undefined
          ? undefined
          : isFormDataBody
            ? (effectiveBody as FormData)
            : JSON.stringify(effectiveBody);
      const requireNoRedirect =
        options.contract.authRequired ||
        Boolean(options.accessToken) ||
        options.contract.path.startsWith('/account/simulation/');
      const response = await fetch(url, {
        method: options.contract.method,
        headers,
        credentials: credentialsMode,
        ...(requireNoRedirect ? { redirect: 'error' as const } : {}),
        body: serializedBody,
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

        const canRetryTransient =
          attempt < maxAttempts &&
          !options.signal?.aborted &&
          (normalized.retryable === true || response.status === 503 || response.status === 502);

        if (canRetryTransient) {
          await sleepWithAbort(200, options.signal);
          continue;
        }

        if (!options.suppressSessionInvalidation) {
          const invalidationReason = detectSessionInvalidationFromError(
            options.contract,
            normalized
          );
          if (invalidationReason) {
            notifySessionInvalidated(invalidationReason);
          }
        }
        throw new ApiClientError(normalized);
      }

      if (response.status === 204) {
        if (options.expectVoid) {
          if (options.responseValidator) {
            return options.responseValidator(undefined, options.contract.operationId);
          }
          return undefined as TResponse;
        }
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'HTTP 204 No Content returned for an operation that requires a response payload.',
          operationId: options.contract.operationId,
          statusCode: response.status,
          retryable: false,
        });
      }

      const rawText = await response.text();
      if (!rawText.trim()) {
        if (options.expectVoid) {
          if (options.responseValidator) {
            return options.responseValidator(undefined, options.contract.operationId);
          }
          return undefined as TResponse;
        }
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Empty 2xx response body returned for an operation that requires a response payload.',
          operationId: options.contract.operationId,
          statusCode: response.status,
          retryable: false,
        });
      }
      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        throw new ApiClientError({
          code: 'UNEXPECTED_RESPONSE',
          message: 'Response payload is not valid JSON.',
          operationId: options.contract.operationId,
          statusCode: response.status,
          retryable: false,
        });
      }
      const unwrapped = unwrapApiResponseEnvelope<unknown>(
        parsedBody,
        options.contract.operationId
      );
      if (options.responseValidator) {
        return options.responseValidator(unwrapped, options.contract.operationId);
      }
      if (options.expectVoid) {
        if (
          unwrapped !== undefined &&
          unwrapped !== null &&
          (typeof unwrapped !== 'object' || Array.isArray(unwrapped))
        ) {
          throw new ApiClientError({
            code: 'UNEXPECTED_RESPONSE',
            message: 'Void operation returned an invalid response payload.',
            operationId: options.contract.operationId,
            statusCode: response.status,
            retryable: false,
          });
        }
        return undefined as TResponse;
      }
      throw new ApiClientError({
        code: 'UNEXPECTED_RESPONSE',
        message: 'Remote API operation must define a runtime responseValidator or expectVoid.',
        operationId: options.contract.operationId,
        statusCode: response.status,
        retryable: false,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      if (error instanceof ApiClientError) {
        throw error;
      }
      if (attempt < maxAttempts && !options.signal?.aborted) {
        await sleepWithAbort(200, options.signal);
        continue;
      }
      throw new ApiClientError({
        code: 'NETWORK_ERROR',
        message: error instanceof Error ? error.message : 'Unable to reach Citizen API',
        operationId: options.contract.operationId,
        statusCode: 0,
        retryable: true,
      });
    }
  }

  throw new ApiClientError({
    code: 'NETWORK_ERROR',
    message: 'Unable to reach Citizen API',
    operationId: options.contract.operationId,
    statusCode: 0,
  });
}

export async function executeRemoteHttpRequest<TResponse, TBody = unknown>(
  options: RequestOptions<TBody, TResponse>
): Promise<TResponse> {
  const targetBaseUrl = (options.baseUrlOverride ?? appConfig.apiBaseUrl).trim().replace(/\/+$/, '');
  if (!targetBaseUrl) {
    throw new ApiClientError({
      code: 'BACKEND_UNCONFIGURED',
      message:
        appConfig.configurationIssue ??
        'Authoritative Citizen API base URL (VITE_API_BASE_URL) is not configured for this environment.',
      operationId: options.contract.operationId,
      statusCode: 503,
    });
  }

  assertSafeRemoteRequestOrigin(targetBaseUrl, {
    authRequired: options.contract.authRequired,
    hasBearerToken: Boolean(options.accessToken),
    operationId: options.contract.operationId,
    allowUnauthenticatedProbe: Boolean(options.baseUrlOverride && !options.accessToken),
    allowCandidateSimulation: options.allowCandidateSimulation,
  });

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

  const { effectiveBody, effectiveQuery } = buildWireTransportPayload(
    options.contract,
    options.body,
    options.query,
    options.idempotencyKey,
    options.expectedRevision
  );

  const resolvedPath = resolveEndpointPath(
    options.contract.authoritativePath ?? options.contract.path,
    options.pathParams,
    effectiveQuery
  );
  const url = `${targetBaseUrl}${resolvedPath}`;
  const isFormDataBody = typeof FormData !== 'undefined' && effectiveBody instanceof FormData;

  const headers = buildContractRequestHeaders({
    contract: options.contract,
    baseUrl: targetBaseUrl,
    hasBody: effectiveBody !== undefined,
    isMultipartBody: isFormDataBody,
    accessToken: options.accessToken,
    accountContext: options.accountContext,
    idempotencyKey: options.idempotencyKey,
    expectedRevision: options.expectedRevision,
    supabaseAnonKey: appConfig.supabaseAnonKey || undefined,
  });

  const isSupabaseEdge = /\.supabase\.co(\/|$)/i.test(targetBaseUrl);
  const credentialsMode: RequestCredentials = isSupabaseEdge ? 'omit' : appConfig.credentialsMode;

  // Share only identical requests from the same authorization context, workspace context,
  // and response validator contract. Different bearer tokens, contexts, payloads, revisions,
  // or validators must never share results.
  const eligibleForSharing =
    !options.signal &&
    !isFormDataBody &&
    Boolean(options.responseValidator || options.expectVoid) &&
    (options.contract.method === 'GET' || Boolean(options.idempotencyKey));
  const dedupeKey = eligibleForSharing
    ? JSON.stringify([
        options.contract.operationId,
        options.contract.method,
        url,
        options.accessToken || null,
        options.accountContext ?? null,
        options.idempotencyKey ?? null,
        options.expectedRevision ?? null,
        effectiveBody === undefined ? null : JSON.stringify(effectiveBody),
        Boolean(options.suppressSessionInvalidation),
        responseValidatorIdentity(options.responseValidator),
        Boolean(options.expectVoid),
      ])
    : null;

  if (dedupeKey && inFlightRequests.has(dedupeKey)) {
    return inFlightRequests.get(dedupeKey) as Promise<TResponse>;
  }

  const promise = performSingleHttpFetch<TResponse, TBody>(
    url,
    options,
    effectiveBody,
    headers,
    credentialsMode
  );

  if (dedupeKey) {
    inFlightRequests.set(dedupeKey, promise);
    const cleanup = () => {
      inFlightRequests.delete(dedupeKey);
    };
    promise.then(cleanup, cleanup);
  }

  return promise;
}
