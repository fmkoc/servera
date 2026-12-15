package server

import (
	"context"
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"
)

// routesOutOfScope answer as a stream (text/event-stream) or a WebSocket, which the document does
// not describe (ADR 0046). The two log routes stream unless asked for JSON (follow=false,
// format=json); that answer may be described with the logs.
var routesOutOfScope = []string{
	"GET /changes",
	"GET /deployments/{deploymentID}/logs",
	"GET /services/{serviceID}/exec",
	"GET /services/{serviceID}/logs",
}

// routesNotDescribedYet are mounted by hand, not yet declared. Each route group that moves to
// declaredRoutes leaves this list.
var routesNotDescribedYet = []string{
	"POST /auth/login",
	"POST /auth/login/two-step",
	"POST /auth/logout",
	"POST /backups/{backupID}/restore",
	"POST /cli/login",
	"GET /cli/login-info",
	"POST /cli/login/approve",
	"GET /cli/login/{deviceCode}",
	"POST /compose/preview",
	"DELETE /domains/{domainID}",
	"POST /domains/{domainID}/check",
	"GET /domains/{domainID}/cloudflare",
	"POST /domains/{domainID}/cloudflare",
	"POST /domains/{domainID}/cloudflare/proxy",
	"POST /domains/{domainID}/cloudflare/revert",
	"GET /git/branches",
	"GET /git/connections",
	"POST /git/connections",
	"DELETE /git/connections/{connectionID}",
	"GET /git/repos",
	"POST /git/{connectionID}/push",
	"DELETE /github",
	"GET /github",
	"GET /github/branches",
	"POST /github/manifest",
	"GET /github/manifest/callback",
	"GET /github/repos",
	"GET /github/setup",
	"POST /image-updates/check",
	"POST /import/railway",
	"POST /import/railway/plan",
	"POST /import/railway/projects",
	"GET /invites/{token}",
	"POST /invites/{token}/accept",
	"GET /me",
	"POST /me/password",
	"GET /me/security",
	"DELETE /me/sessions/{sessionID}",
	"PATCH /me",
	"POST /me/two-step/disable",
	"POST /me/two-step/enable",
	"POST /me/two-step/recovery-codes",
	"POST /me/two-step/setup",
	"DELETE /monitors/{monitorID}",
	"PATCH /monitors/{monitorID}",
	"GET /nodes",
	"POST /nodes",
	"DELETE /nodes/{nodeID}",
	"PATCH /nodes/{nodeID}",
	"POST /nodes/{nodeID}/drain",
	"GET /nodes/{nodeID}/metrics",
	"GET /nodes/{nodeID}/services",
	"POST /nodes/{nodeID}/token",
	"DELETE /settings/backup-target",
	"GET /settings/backup-target",
	"PUT /settings/backup-target",
	"POST /settings/backup-target/host-key",
	"GET /settings/backups/overview",
	"DELETE /settings/cloudflare",
	"GET /settings/cloudflare",
	"PUT /settings/cloudflare",
	"GET /settings/control-plane-backups",
	"POST /settings/control-plane-backups",
	"GET /settings/notifications",
	"POST /settings/notifications",
	"DELETE /settings/notifications/{channelID}",
	"PATCH /settings/notifications/{channelID}",
	"POST /settings/notifications/{channelID}/test",
	"GET /settings/recovery-key",
	"POST /settings/recovery-key/saved",
	"PUT /settings/smtp",
	"GET /setup",
	"POST /setup",
	"GET /setup/checklist",
	"PUT /setup/checklist",
	"GET /stacks",
	"GET /stacks/{key}/icon.svg",
	"POST /system/image-gc",
	"GET /system/upgrade",
	"POST /system/upgrade",
	"POST /system/upgrade/nodes",
	"GET /system/version",
	"POST /system/version/check",
	"POST /system/volume-gc",
	"DELETE /tcp-proxies/{proxyID}",
	"PATCH /tcp-proxies/{proxyID}",
	"GET /templates",
	"GET /tokens",
	"POST /tokens",
	"GET /tokens/current",
	"DELETE /tokens/{tokenID}",
	"DELETE /webhooks/{webhookID}",
	"PATCH /webhooks/{webhookID}",
	"GET /webhooks/{webhookID}/deliveries",
	"POST /webhooks/{webhookID}/test",
}

// TestRoutesDescribed walks the router: every route under /api/v1 is declared and mounted from
// declaredRoutes, or is on one of the lists above.
func TestRoutesDescribed(t *testing.T) {
	listed := map[string]string{}
	for _, k := range routesOutOfScope {
		listed[k] = "routesOutOfScope"
	}
	for _, k := range routesNotDescribedYet {
		listed[k] = "routesNotDescribedYet"
	}
	declared := map[string]bool{}
	for _, rt := range declaredRoutes {
		key := rt.Method + " " + rt.Path
		if declared[key] {
			t.Errorf("duplicate route %s", key)
		}
		switch rt.Access {
		case accessPublic, accessSignedIn, accessInstanceAdmin, accessViewer, accessMember, accessAdmin, accessOwner:
		default:
			t.Errorf("unknown access %q for %s", rt.Access, key)
		}
		declared[key] = true
	}
	mounted := map[string]bool{}
	err := chi.Walk((&Server{}).routes().(chi.Routes), func(method, pattern string, h http.Handler, _ ...func(http.Handler) http.Handler) error {
		path, ok := strings.CutPrefix(pattern, "/api/v1")
		if !ok {
			return nil
		}
		k := method + " " + path
		mounted[k] = true
		_, fromList := h.(declaredHandler)
		switch {
		case declared[k] && !fromList:
			t.Errorf("%s is declared but mounted by hand too: remove its line in routes()", k)
		case !declared[k] && listed[k] == "":
			t.Errorf("%s is neither declared nor listed: declare it in declaredRoutes (ADR 0046)", k)
		case declared[k] && listed[k] != "":
			t.Errorf("%s is declared: take it off %s", k, listed[k])
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	for k, list := range listed {
		if !mounted[k] {
			t.Errorf("%s is on %s but not mounted", k, list)
		}
	}
	for k := range declared {
		if !mounted[k] {
			t.Errorf("%s is declared but not mounted", k)
		}
	}
}

// TestDeclaredRoutesMatch asks the router for each declared route's path: no other pattern may
// answer it, as it did before the route moved.
func TestDeclaredRoutesMatch(t *testing.T) {
	mux := (&Server{}).routes().(chi.Routes)
	param := regexp.MustCompile(`\{[^}]+\}`)
	for _, rt := range declaredRoutes {
		path := "/api/v1" + param.ReplaceAllString(rt.Path, "01a26bd2-ffac-7a15-a152-50278f2f0265")
		rctx := chi.NewRouteContext()
		if !mux.Match(rctx, rt.Method, path) {
			t.Errorf("%s %s: no route matches", rt.Method, path)
			continue
		}
		if got := rctx.RoutePattern(); got != "/api/v1"+rt.Path {
			t.Errorf("%s %s is answered by %s, not %s", rt.Method, path, got, rt.Path)
		}
	}
}

// Every non-public declared route must still pass through requireAuth.
func TestDeclaredRoutesRequireAuth(t *testing.T) {
	mux := (&Server{}).routes()
	for _, rt := range declaredRoutes {
		if rt.Access == accessPublic {
			continue
		}
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(rt.Method, "/api/v1"+rt.Path, nil))
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s without credentials: got %d, want 401", rt.Method, rt.Path, rec.Code)
		}
	}
}

// TestDeclaredHandlersTakeTheirRole reads the declared handlers' code: each loads its resource
// with a loader that takes routeAccess(r) as the role. The declaration is the only place
// the role is written. A stricter check of its own
// (authorizeProject with "admin") is named in the route's description.
func TestDeclaredHandlersTakeTheirRole(t *testing.T) {
	loaders := map[string]bool{
		"serviceCtx": true, "projectFromURL": true, "deploymentFromURL": true,
		"dbTarget": true, "standbyTarget": true,
		"obsContext": true, "logScope": true,
		"actorRole": true, "workspaceFromURL": true,
	}
	bodies := map[string]*ast.BlockStmt{}
	files, _ := filepath.Glob("*.go")
	fset := token.NewFileSet()
	for _, name := range files {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		src, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		f, err := parser.ParseFile(fset, name, src, 0)
		if err != nil {
			t.Fatal(err)
		}
		for _, d := range f.Decls {
			if fn, ok := d.(*ast.FuncDecl); ok && fn.Recv != nil && isServer(fn.Recv.List[0].Type) {
				bodies[fn.Name.Name] = fn.Body
			}
		}
	}
	for _, rt := range declaredRoutes {
		if rt.Access == accessPublic || rt.Access == accessSignedIn || rt.Access == accessInstanceAdmin {
			continue
		}
		name := handlerName(rt.Handler)
		body := bodies[name]
		if body == nil {
			t.Errorf("%s: no method %s found", rt.Path, name)
			continue
		}
		checks := 0
		var visit func(ast.Node) bool
		visit = func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok {
				if isIdent(call.Fun, "can") && len(call.Args) == 2 && isRouteAccess(call.Args[1]) {
					checks++
				}
				return true
			}
			// These handlers delegate the project lookup to a shared helper.
			if sel.Sel.Name == "setFavorite" || sel.Sel.Name == "migrationCtx" {
				ast.Inspect(bodies[sel.Sel.Name], visit)
			}
			if !loaders[sel.Sel.Name] || len(call.Args) < 2 {
				return true
			}
			checks++
			if !isRouteAccess(call.Args[1]) {
				t.Errorf("%s: %s takes its role from routeAccess(r), not %s", name, sel.Sel.Name, fset.Position(call.Args[1].Pos()))
			}
			return true
		}
		ast.Inspect(body, visit)
		if checks == 0 {
			t.Errorf("%s does not pass the declared role to a resource loader", name)
		}
	}
}

func isRouteAccess(expr ast.Expr) bool {
	call, ok := expr.(*ast.CallExpr)
	return ok && isIdent(call.Fun, "routeAccess") && len(call.Args) == 1 && isIdent(call.Args[0], "r")
}

func isServer(recv ast.Expr) bool {
	star, ok := recv.(*ast.StarExpr)
	return ok && isIdent(star.X, "Server")
}

func isIdent(e ast.Expr, name string) bool {
	id, ok := e.(*ast.Ident)
	return ok && id.Name == name
}

// A restricted token with the admin project role cannot set a workspace's Git access.
func TestWorkspaceGitHubRejectsRestrictedTokens(t *testing.T) {
	const path = "/workspaces/{workspaceID}/github"
	for _, rt := range declaredRoutes {
		if rt.Method != http.MethodPut || rt.Path != path {
			continue
		}
		rt.Handler = func(*Server, http.ResponseWriter, *http.Request) {
			t.Error("a restricted token reached the handler")
		}
		req := httptest.NewRequest(http.MethodPut, path, nil)
		caller := &Principal{Kind: "token", Scope: &TokenScope{Role: "admin"}}
		req = req.WithContext(context.WithValue(req.Context(), userKey, caller))
		rec := httptest.NewRecorder()
		declaredHandler{&Server{}, rt}.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Errorf("PUT %s returned %d, want 403", path, rec.Code)
		}
		return
	}
	t.Fatalf("PUT %s is missing from declaredRoutes", path)
}
