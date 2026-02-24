# Contracts

Contracts are the single source of truth for communication between the Client and the Server (and potentially Plugin backends). They define the API routes, validation schemas (Request/Response), and shared types.

## Motivation
- **Type Safety**: Automatic type inference for both frontend (request/response) and backend (implementation).
- **Validation**: Runtime validation using Zod for Params, Query, Body, and Response.
- **Consistency**: Ensures the server implementation matches the agreed-upon contract.

## Defining a Contract

Use `createContract` to define your API surface.

```typescript
import { z } from "zod";
import { createContract } from "./create-contract";

export const myFeatureContract = createContract({
  routes: {
    getItems: {
      method: "GET",
      name: "List Items",
      description: "Retrieve a paginated list of items",
      path: "/items",
      body: null,
      query: z.object({
        page: z.string().transform(Number).default("1")
      }),
      data: z.array(z.object({ id: z.string(), name: z.string() })),
      errorCodes: [],
    },

    getItemDetail: {
      method: "GET",
      name: "Get Item",
      description: "Retrieve a single item by ID",
      path: "/items/:id",
      body: null,
      query: null,
      // Params are required when path has :param placeholders.
      // Keys must match the param names in the path.
      params: z.object({ id: z.string().uuid() }),
      data: z.object({ id: z.string(), name: z.string() }),
      errorCodes: ["NOT_FOUND"],
    },

    createItem: {
      method: "POST",
      name: "Create Item",
      description: "Create a new item",
      path: "/items",
      body: z.object({ name: z.string().min(3) }),
      query: null,
      data: z.object({ id: z.string() }),
      errorCodes: [],
    }
  },
});

// After processing, path becomes a function:
// myFeatureContract.routes.getItems.path() => "/items"
// myFeatureContract.routes.getItemDetail.path({ id: "abc" }) => "/items/abc"
//
// The original path template is preserved:
// myFeatureContract.routes.getItems.pathTemplate => "/items"
// myFeatureContract.routes.getItemDetail.pathTemplate => "/items/:id"
```

### Route Fields

| Field         | Type                       | Description                                                                 |
| ------------- | -------------------------- | --------------------------------------------------------------------------- |
| `method`      | `ContractRequestMethod`    | HTTP method: `"GET"`, `"POST"`, `"PUT"`, `"PATCH"`, `"DELETE"`              |
| `name`        | `string`                   | Human-readable route name (for docs generation)                             |
| `description` | `string`                   | Route description (for docs generation)                                     |
| `path`        | `string`                   | URL path with `:param` placeholders (e.g. `"/users/:id"`)                   |
| `body`        | `z.ZodType \| null`        | Request body schema (`null` for GET)                                        |
| `query`       | `z.ZodType \| null`        | Query params schema (`null` if none)                                        |
| `params`      | `z.ZodObject \| undefined` | Schema matching URL `:params` — required if path has params, omit otherwise |
| `data`        | `z.ZodType \| null`        | Success response data schema                                                |
| `errorCodes`  | `readonly string[]`        | Custom error codes (base codes like `NOT_FOUND` are always included)        |

### Params, Query, Body Rules
- **Schema (`z.object(...)`)**: The request must match this schema. 400 Bad Request if invalid.
- **`null` / omitted**: No validation is performed.
    - **Crucial for Params**: When your path has `:param` placeholders, you **must** provide a `params` schema with matching keys. TypeScript will enforce this at compile time.

## Server Implementation

`@BindContract` automatically applies the HTTP method, path, validation interceptor, and error filter. No manual `@Get()` / `@Post()` decorators needed.

```typescript
import { Controller, Body, Query, Param } from "@nestjs/common";
import { BindContract } from "@frogstep/sdk/server";
import { myFeatureContract } from "./my-contract";

@Controller()
export class MyController {

  @BindContract(myFeatureContract, "getItems")
  async getItems(@Query() query: any) {
    // query is validated and typed
    // Return data directly — the interceptor wraps it in { success: true, data: ... }
    return [{ id: "1", name: "Item 1" }];
  }

  @BindContract(myFeatureContract, "createItem")
  async createItem(@Body() body: any) {
    // body is validated
    return { id: "123" };
  }
}
```

### Automatic Behaviors
1. **HTTP Method & Path** — derived from the contract route (`method` + `pathTemplate`)
2. **Request Validation** — body, query, and params are validated against Zod schemas (400 on failure)
3. **Response Wrapping**: You return `T`. The client receives `{ success: true, data: T }`.
4. **Response Validation**: The server validates your return value against `contract.data`. If it doesn't match, it throws a 500 Error ("Invalid server response").
5. **Error Handling**: valid Exceptions are formatted as `{ success: false, error: { code, message } }`. Validation errors include detailed `issues`.

## Type Inference

You can infer types directly from the contract using utility types:

```typescript
import {
  InferContractBody,
  InferContractQuery,
  InferContractParams,
  InferContractData
} from "@frogstep/sdk/shared";

// Infer types for a specific route
type CreateItemBody = InferContractBody<typeof myFeatureContract, "createItem">;
type GetItemsQuery = InferContractQuery<typeof myFeatureContract, "getItems">;
type ItemDetailParams = InferContractParams<typeof myFeatureContract, "getItemDetail">;
type Item = InferContractData<typeof myFeatureContract, "getItemDetail">;
```
