/** biome-ignore-all lint/suspicious/noExplicitAny: <any type is required for this functionality> */
import { z } from "zod";
import { BAD_REQUEST_CODE, BASE_ERROR_CODES } from "./constants";

// ── General Utility Types ──────────────────────────────────────────

export type ZodSchemaRecord = Record<string, z.ZodType>;

type Join<K, P> = K extends string | number
  ? P extends string | number
    ? `${K}.${P}`
    : never
  : never;

type Prev = [never, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export type DotPathsLeafOnly<T, D extends number = 6> = [D] extends [never]
  ? never
  : T extends object
    ? {
        [K in keyof T & (string | number)]: T[K] extends object
          ? Join<K, DotPathsLeafOnly<T[K], Prev[D]>>
          : K;
      }[keyof T & string]
    : never;

// ── URL Param Extraction ───────────────────────────────────────────

/**
 * Extracts parameter names from a URL path template.
 * @example
 * ExtractRouteParams<"/users/:id"> // "id"
 * ExtractRouteParams<"/users/:id/posts/:postId"> // "id" | "postId"
 * ExtractRouteParams<"/users"> // never
 */
export type ExtractRouteParams<T extends string> =
  T extends `${string}:${infer Param}/${infer Rest}`
    ? Param | ExtractRouteParams<Rest>
    : T extends `${string}:${infer Param}`
      ? Param
      : never;

// ── Response Types ─────────────────────────────────────────────────

type SuccessResponse<D> = {
  success: true;
  data: D;
};

type BadRequestError = {
  code: typeof BAD_REQUEST_CODE;
  message: string;
  issues: Record<string, string> | null;
};

type OtherError<E extends readonly string[]> = {
  code: E[number] | typeof BASE_ERROR_CODES;
  message: string;
};

type ErrorResponse<E extends readonly string[]> = {
  success: false;
  error: BadRequestError | OtherError<E>;
};

type RawResponse<D, E extends readonly string[]> =
  | SuccessResponse<D>
  | ErrorResponse<E>;

// ── Route Types ────────────────────────────────────────────────────

export type ContractRequestMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Input route definition — what the user writes when defining a contract.
 * The `Path` generic captures the literal string type for param extraction.
 */
export type ContractRoute<
  Path extends string = string,
  B = any,
  Q = any,
  D = any,
  PA = any,
  E extends string = string,
> = {
  method: ContractRequestMethod;
  name: string;
  description: string;
  path: Path;
  body: z.ZodType<B> | null;
  query: z.ZodType<Q> | null;
  data: z.ZodType<D> | null;
  params: ExtractRouteParams<Path> extends never
    ? z.ZodType<PA> | null | undefined
    : z.ZodObject<Record<ExtractRouteParams<Path>, z.ZodType>>;
  errorCodes: readonly E[];
};

/**
 * A looser version of ContractRoute used as the constraint for the routes record.
 * This prevents TypeScript from widening literal path strings to `string`.
 */
type ContractRouteInput = {
  method: ContractRequestMethod;
  name: string;
  description: string;
  path: string;
  body: z.ZodType | null;
  query: z.ZodType | null;
  data: z.ZodType | null;
  params?: z.ZodType | null | undefined;
  errorCodes: readonly string[];
};

/**
 * Validates that a route input satisfies the param requirements for its path.
 * When the path has `:param` segments, params must be a ZodObject with matching keys.
 */
type ValidateRoute<R extends ContractRouteInput> = R extends {
  path: infer P extends string;
}
  ? ExtractRouteParams<P> extends never
    ? R
    : R & {
        params: z.ZodObject<Record<ExtractRouteParams<P>, z.ZodType>>;
      }
  : R;

export type ContractRouteInputRecord = {
  [K: string]: ContractRouteInput;
};

type ValidatedRouteRecord<R extends ContractRouteInputRecord> = {
  [K in keyof R]: ValidateRoute<R[K]>;
};

export type ContractRouteRecord = Record<string, ContractRoute>;

// ── Processed Route ────────────────────────────────────────────────

export type ProcessRoute<R extends ContractRouteInput> = {
  method: R["method"];
  name: R["name"];
  description: R["description"];
  pathTemplate: R["path"];
  path: R extends { path: infer P extends string }
    ? ExtractRouteParams<P> extends never
      ? () => string
      : (params: Record<ExtractRouteParams<P>, string>) => string
    : () => string;
  body: R["body"];
  query: R["query"];
  params: R extends { params: infer PA } ? PA : null;
  response: {
    raw: R["data"] extends z.ZodType
      ? z.ZodType<RawResponse<z.infer<R["data"]>, R["errorCodes"]>>
      : z.ZodType<RawResponse<unknown, R["errorCodes"]>>;
    data: R["data"];
    success: R["data"] extends z.ZodType
      ? z.ZodType<SuccessResponse<z.infer<R["data"]>>>
      : z.ZodType<SuccessResponse<unknown>>;
    error: z.ZodType<ErrorResponse<R["errorCodes"]>>;
  };
};

// ── WebSocket Types ────────────────────────────────────────────────

type WebSocketNamespace = `/${string}`;

export type ContractWebSocket<
  NS extends WebSocketNamespace = WebSocketNamespace,
  C extends ZodSchemaRecord | undefined = ZodSchemaRecord | undefined,
  S extends ZodSchemaRecord | undefined = ZodSchemaRecord | undefined,
> = {
  namespace: NS;
  client?: C;
  server?: S;
};

export type ContractWebSocketRecord = Record<string, ContractWebSocket>;

// ── Contract Types ─────────────────────────────────────────────────

export type CreateContractParams<
  R extends ContractRouteInputRecord | undefined = undefined,
  F extends ZodSchemaRecord | undefined = undefined,
  WS extends ContractWebSocketRecord | undefined = undefined,
> = {
  routes?: R &
    (R extends ContractRouteInputRecord ? ValidatedRouteRecord<R> : unknown);
  fields?: F;
  ws?: WS;
};

export type Contract<
  R extends ContractRouteInputRecord | undefined,
  F extends ZodSchemaRecord | undefined,
  WS extends ContractWebSocketRecord | undefined,
> = {
  routes: R extends ContractRouteInputRecord
    ? { [K in keyof R]: ProcessRoute<R[K]> }
    : undefined;
  fields: F;
  ws: WS;
};

export type ContractRouteKeys<C> =
  C extends Contract<infer R, any, any>
    ? R extends ContractRouteInputRecord
      ? keyof R
      : never
    : never;

// ── Inference Helpers ──────────────────────────────────────────────

export type InferContractBody<
  C extends Contract<any, any, any>,
  K extends ContractRouteKeys<C>,
> = C["routes"] extends object
  ? C["routes"][K]["body"] extends z.ZodType
    ? z.infer<C["routes"][K]["body"]>
    : undefined
  : never;

export type InferContractQuery<
  C extends Contract<any, any, any>,
  K extends ContractRouteKeys<C>,
> = C["routes"] extends object
  ? C["routes"][K]["query"] extends z.ZodType
    ? z.infer<C["routes"][K]["query"]>
    : undefined
  : never;

export type InferContractParams<
  C extends Contract<any, any, any>,
  K extends ContractRouteKeys<C>,
> = C["routes"] extends object
  ? C["routes"][K]["params"] extends z.ZodType
    ? z.infer<C["routes"][K]["params"]>
    : undefined
  : never;

export type InferContractData<
  C extends Contract<any, any, any>,
  K extends ContractRouteKeys<C>,
> = C["routes"] extends object
  ? C["routes"][K]["response"]["data"] extends z.ZodType
    ? z.infer<C["routes"][K]["response"]["data"]>
    : undefined
  : never;
