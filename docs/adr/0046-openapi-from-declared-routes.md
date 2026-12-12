# 0046. The OpenAPI document, built from declared routes

- **Status:** Accepted
- **Date:** 2026-12-12

## Context

[ADR 0003](0003-language-and-stack.md) says the API under `/api/v1` is described by an OpenAPI
document, and the dashboard, the CLI and the MCP server all use it. There is no document yet. The
API's shapes are written by hand in several places, and nothing checks them against each other:

- in the handlers, often as anonymous structs and `map` literals;
- in the dashboard's `web/src/lib/types.ts`;
- in the CLI.

They have drifted. The dashboard's `ServiceConfig` had no `database`, so saving a service's
settings dropped its Postgres extensions (#63); #65 lists more cases.

The 197 routes under `/api/v1` are mounted in one chi router (`api.go`). Access is checked in four
ways:

- some routes are public;
- the others sit in a group behind `requireAuth`;
- an instance admin is checked with `isInstanceAdmin`;
- a project role (viewer, member, admin) is checked with `serviceCtx` or `authorizeProject`, once
  the handler knows which project the resource belongs to.

Four handlers check two roles. For example, saving a service's settings needs a member, but an
admin when a database's image or start command changes.

Moving the handlers onto a framework that produces the document, such as Huma, was ruled out in
#65:

- it would rewrite about 220 handlers and the access checks;
- its error model and validation would run next to ours until the last route group moved.

## Decision

1. **A described route is declared once:** its method, path, access, request type, response type
   and handler. The router mounts the declared routes from that list, and the document is built
   from the same list, so the two cannot disagree. Handlers keep their signature. They decode into
   the declared request type and answer with the declared response type, both named Go types.

   ```go
   {Method: "PUT", Path: "/services/{serviceID}/config", Access: member,
       Request: putConfigRequest{}, Response: model.ServiceConfig{}, Handler: (*Server).putConfig},
   ```

2. **Access is checked from the declaration.**
   - **Public and signed-in routes:** the router mounts the route in the matching group.
   - **Instance-admin routes:** the router checks before the handler runs.
   - **Project roles:** the role needs the resource, so the handler still checks it with
     `serviceCtx` or `authorizeProject`. It takes the role from the declaration (`routeAccess(r)`)
     instead of writing it a second time.
   - **A stricter check that depends on the request**, such as the admin for a database's image,
     stays in the handler and is named in the route's description.

   The document carries each route's access as `x-servera-access`.
3. **The document is reflected from the Go types with
   [swaggest/openapi-go](https://github.com/swaggest/openapi-go)**, as OpenAPI 3.1. Path and query
   parameters come from struct tags on the request type (`path:"serviceID"`); the body comes from
   its JSON fields. A few rules are set once on the reflector:
   - **Required or optional:** a field without `omitempty` is required; one with it is optional.
   - **Null:** a pointer, slice or map without `omitempty` may be null, since that is what Go
     sends for nil.
   - **UUIDs:** `uuid.UUID` is a string with format `uuid`.
   - **Names:** a schema is named after its Go type, without the package.
   - **Enums** come from an `Enum()` method on the type (for example `DeploymentStatus`, #67) or
     from an `enum` tag.
   - **Descriptions** come from a `description` tag where the field's name is not enough.
4. **Only a test runs the generator.** A test in `internal/server` builds the document and compares
   it with the committed `docs/api/openapi.json`; with `UPDATE_OPENAPI=1` it rewrites the file. No
   binary imports the library.
5. **The dashboard's types are generated from the document.** `openapi-typescript`, a pinned
   devDependency of `web/`, writes `web/src/lib/openapi.gen.ts`. As each route group moves,
   `types.ts` re-exports its types from there instead of writing them by hand. `make openapi` runs
   both steps. CI runs it too and fails if the result differs from what is committed.
6. **Every route is either described or on an allowlist.** A test walks chi's routes (`chi.Walk`)
   and fails on any route under `/api/v1` that is neither declared nor on the allowlist. The
   allowlist starts with every route and shrinks by one route group per pull request. The first
   group is service config, services and deployments.
7. **Errors:** every operation names the error body, `error` with an optional `code` (#75), as its
   default response.

**Out of scope:**

- **Streams:** answers sent as `text/event-stream` (`/changes`, logs being followed) and the exec
  WebSocket.
- **Outside `/api/v1`:** the agent API (`/api/agent/…`) and the Git webhooks.
- **The CLI's `map[string]any` decoding:** its own step, once generated types exist.
- **`servera-config.d.ts`:** it describes the `servera.ts` SDK, which is its functions and their own
  input shapes (`RepoSource | ImageSource`), not an API type. It stays written by hand.

## Alternatives considered

**kin-openapi's generator (`openapi3gen`).** Both libraries described the same four routes:

- `GET /services/{serviceID}`;
- `GET` and `PUT /services/{serviceID}/config`;
- `GET /services/{serviceID}/deployments`.

| | swaggest/openapi-go v0.2.61 | kin-openapi v0.154.0 |
|---|---|---|
| Operations and parameters | Reflected from the request type's tags | Built by hand for each route (operation, path parameter, request body) |
| What it reads from a type | `json`, `required`, `enum`, `description`, `format`, `default`, `pattern`, limits; methods such as `Enum()` | `json` and `yaml` names only. The rest needs a customizer we write, or a `SetSchema` method that imports `openapi3` into the type's package (`internal/model` is shared with the agent) |
| `uuid.UUID` | A string with format `uuid` | `[16]byte`, an array of integers, unless customized |
| Required fields | None by default; one interceptor | None by default; one customizer |
| A pointer that may be null | Nullable, except a pointer to a named scalar type such as `*uuid.UUID`; one nullability hook fixes it | Nullable, but written as OpenAPI 3.0's `nullable`, also in a 3.1 document (openapi-typescript 7.13 still reads it) |
| Its own check of the result | Not applicable | `Validate` reports an unresolved `$ref` until the document is loaded back through its loader |
| Modules added to the generator's build | 4 (`openapi-go`, `jsonschema-go`, `refl`, `yaml.v2`) | 2 (`kin-openapi`, `jsonpointer`) |
| Project | Before 1.0; 360 stars; nearly all commits from one maintainer; last release 2026-04 | Before 1.0; 3,300 stars; several maintainers; last release 2026-12. Also validates requests and responses against a document |

swaggest describes a route from its Go types alone, so a declaration is only types. With
kin-openapi we would write and own the operation builder and the tag handling. The library runs
only in a test, and the declarations and the committed document are ours. Changing library later
means rewriting that test, not the handlers.

**Other approaches:**

- **A hand-written document checked by tests:** it is one more copy to keep in step, which is the
  drift this ADR removes.
- **Generating the server from a spec (oapi-codegen):** the generated interfaces would rewrite the
  handlers, as Huma would.
- **Comment annotations (swaggo):** the comments are a second copy of each route.

## Consequences

- Each route group that moves gets named request and response types, and its handlers take the
  project role from the declaration. The handlers' access checks keep their shape.
- `docs/api/openapi.json` becomes the API's reference, and its changes are reviewed with the code.
- The dashboard's types for the moved groups are generated, so the `| string` widenings and missing
  fields in `types.ts` go away one group at a time.
- The library is a test-only dependency at a pinned version, and an upgrade shows up as a diff in
  `openapi.json`.
