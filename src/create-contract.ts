import { z } from "zod";
import { BAD_REQUEST_CODE, BASE_ERROR_CODES } from "./constants";
import type {
  Contract,
  ContractRouteInputRecord,
  ContractWebSocketRecord,
  CreateContractParams,
  DotPathsLeafOnly,
  ZodSchemaRecord,
} from "./types";

function processRoute(route: Record<string, any>): Record<string, any> {
  const {
    method,
    name,
    description,
    path: pathTemplate,
    body = null,
    data = null,
    query = null,
    params = null,
    errorCodes = [],
  } = route;

  const errorMessageSchema = z.string().min(1).max(255);

  const errorCodesWithoutBadRequestSchema = z.enum([
    ...errorCodes,
    ...BASE_ERROR_CODES,
  ]);

  const success = z.object({
    success: z.literal(true),
    data: data ?? z.any(),
  });

  type BodySchema = Exclude<typeof body, null>;
  type B = BodySchema extends z.ZodType ? z.infer<BodySchema> : any;

  type SchemaForB = z.ZodType<
    Partial<Record<DotPathsLeafOnly<Exclude<B, null>>, string>>
  >;

  const error = z.object({
    success: z.literal(false),
    error: z.union([
      z.object({
        code: z.literal(BAD_REQUEST_CODE),
        message: errorMessageSchema,
        issues:
          body !== null
            ? (z.record(z.string(), z.string()) as SchemaForB)
            : z.null(),
      }),
      z.object({
        code: errorCodesWithoutBadRequestSchema,
        message: errorMessageSchema,
      }),
    ]),
  });

  const raw = z.discriminatedUnion("success", [success, error]);

  // Auto-generate path function from the string template
  const hasParams = pathTemplate.includes(":");
  const pathFn = hasParams
    ? (p: Record<string, string>) =>
        pathTemplate.replace(
          /:([\w]+)/g,
          (_match: string, key: string) => p[key],
        )
    : () => pathTemplate;

  return {
    method,
    name,
    description,
    pathTemplate,
    path: pathFn,
    body,
    query,
    params,
    response: {
      raw,
      data,
      success,
      error,
    },
  } as unknown as Record<string, any>;
}

/**
 * Creates a unified contract for a plugin or feature, combining routes, fields, and WebSocket events.
 *
 * @example
 * ```typescript
 * const crmContract = createContract({
 *   routes: {
 *     getAll: {
 *       method: "GET",
 *       name: "Get All Leads",
 *       description: "Retrieve a paginated list of leads",
 *       path: "/leads",
 *       body: z.never(),
 *       query: z.object({ page: z.number().optional() }),
 *       data: z.array(leadSchema),
 *       errorCodes: [],
 *     },
 *     getById: {
 *       method: "GET",
 *       name: "Get Lead by ID",
 *       description: "Retrieve a single lead by its ID",
 *       path: "/leads/:id",
 *       body: null,
 *       query: null,
 *       params: z.object({ id: z.uuid() }),
 *       data: leadSchema,
 *       errorCodes: ["NOT_FOUND"],
 *     },
 *   },
 *   fields: {
 *     lead: leadSchema,
 *   },
 *   ws: {
 *     main: {
 *       namespace: "/crm",
 *       client: {
 *         subscribe: z.object({ entity_type: z.enum(["lead", "deal"]) }),
 *       },
 *       server: {
 *         entity_created: z.object({ type: z.string(), id: z.uuid() }),
 *       },
 *     },
 *     notifications: {
 *       namespace: "/crm/notifications",
 *       server: {
 *         notify: z.object({ message: z.string() }),
 *       },
 *     },
 *   },
 * });
 *
 * // Usage:
 * // crmContract.routes.getAll.path() => "/leads"
 * // crmContract.routes.getById.path({ id: "abc" }) => "/leads/abc"
 * // crmContract.routes.getAll.response.raw
 * // crmContract.fields.lead
 * // crmContract.ws.main.namespace
 * // crmContract.ws.main.server.entity_created
 * // crmContract.ws.notifications.namespace
 * ```
 */
export function createContract<
  R extends ContractRouteInputRecord | undefined = undefined,
  F extends ZodSchemaRecord | undefined = undefined,
  WS extends ContractWebSocketRecord | undefined = undefined,
>(params: CreateContractParams<R, F, WS>): Contract<R, F, WS> {
  const { routes, fields, ws } = params;

  // Validate all ws namespaces
  if (ws) {
    for (const [key, contract] of Object.entries(ws)) {
      if (!contract.namespace.startsWith("/")) {
        throw new Error(
          `Invalid WebSocket namespace '${contract.namespace}' for '${key}': must start with '/'`,
        );
      }
    }
  }

  // Process routes
  const processedRoutes = routes
    ? (Object.fromEntries(
        Object.entries(routes).map(([key, route]) => [
          key,
          processRoute(route),
        ]),
      ) as Contract<R, F, WS>["routes"])
    : undefined;

  return {
    routes: processedRoutes,
    fields,
    ws,
  } as Contract<R, F, WS>;
}
