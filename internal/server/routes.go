package server

import (
	"context"
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"github.com/tayfunerbilen/servera/internal/model"
)

// A described route is declared once, in declaredRoutes: the router mounts it from there and the
// OpenAPI document (docs/api/openapi.json) is built from the same list (ADR 0046). TestOpenAPI
// keeps the document in step; TestRoutesDescribed fails on a route under /api/v1 that is neither
// declared nor on its allowlist.

// access is who may call a declared route. A project role is checked by the handler, which loads
// the resource to find its project: it takes the role from routeAccess(r) and never writes it again.
type access string

const (
	accessViewer access = "viewer"
	accessMember access = "member"
	accessAdmin  access = "admin" // the project's admin
)

type route struct {
	Method string
	Path   string // under /api/v1
	Access access
	// Description says what the path does not: a stricter check that depends on the request, an
	// error a client branches on.
	Description string
	Request     any // a value of the request type: its path, query and body
	Response    any // a value of the response type; nil when the route answers 204
	Status      int // the status of a success; 0 means 200
	Handler     func(*Server, http.ResponseWriter, *http.Request)
}

func (rt route) status() int {
	if rt.Status == 0 {
		return http.StatusOK
	}
	return rt.Status
}

var declaredRoutes = []route{
	// Services.
	{Method: http.MethodPost, Path: "/projects/{projectID}/services", Access: accessMember,
		Description: "A database or a bucket is deployed at once in every environment; an app when deploy is true.",
		Request:     createServiceRequest{}, Response: Service{}, Status: http.StatusCreated, Handler: (*Server).createService},
	{Method: http.MethodGet, Path: "/services/{serviceID}", Access: accessViewer,
		Request: serviceParams{}, Response: Service{}, Handler: (*Server).getService},
	{Method: http.MethodPatch, Path: "/services/{serviceID}", Access: accessMember,
		Request: updateServiceRequest{}, Response: Service{}, Handler: (*Server).updateService},
	{Method: http.MethodDelete, Path: "/services/{serviceID}", Access: accessAdmin,
		Description: "A running database is backed up first. When that backup fails, nothing is deleted: 409 with the code final_backup_failed.",
		Request:     deleteServiceRequest{}, Status: http.StatusNoContent, Handler: (*Server).deleteService},

	// Service config.
	{Method: http.MethodGet, Path: "/services/{serviceID}/config", Access: accessViewer,
		Request: serviceEnvParams{}, Response: model.ServiceConfig{}, Handler: (*Server).getConfig},
	{Method: http.MethodPut, Path: "/services/{serviceID}/config", Access: accessMember,
		Description: "Changing a database's image or start command needs the project's admin.",
		Request:     putConfigRequest{}, Response: model.ServiceConfig{}, Handler: (*Server).putConfig},

	// Deployments.
	{Method: http.MethodGet, Path: "/services/{serviceID}/deployments", Access: accessViewer,
		Request: listDeploymentsRequest{}, Response: []Deployment{}, Handler: (*Server).listDeployments},
	{Method: http.MethodPost, Path: "/services/{serviceID}/deployments", Access: accessMember,
		Request: deployRequest{}, Response: Deployment{}, Status: http.StatusCreated, Handler: (*Server).deploy},
	{Method: http.MethodGet, Path: "/deployments/{deploymentID}", Access: accessViewer,
		Request: deploymentParams{}, Response: deploymentDetail{}, Handler: (*Server).getDeployment},
	{Method: http.MethodPost, Path: "/deployments/{deploymentID}/redeploy", Access: accessMember,
		Request: redeployRequest{}, Response: Deployment{}, Status: http.StatusCreated, Handler: (*Server).redeploy},
	{Method: http.MethodPost, Path: "/deployments/{deploymentID}/cancel", Access: accessMember,
		Description: "Stops a deployment on its way, or takes a running one offline. 409 when it is neither.",
		Request:     deploymentParams{}, Status: http.StatusNoContent, Handler: (*Server).cancelDeployment},
	{Method: http.MethodPost, Path: "/deployments/{deploymentID}/restart", Access: accessMember,
		Description: "Restarts a running deployment's containers without building. 409 when it is not running.",
		Request:     deploymentParams{}, Status: http.StatusNoContent, Handler: (*Server).restartDeployment},
}

// The addresses the declared routes take. Their fields are not in the body (json:"-"): the handler
// reads them from the URL, and decode still refuses them in a body.
type (
	projectParams struct {
		ProjectID uuid.UUID `path:"projectID" json:"-"`
	}
	serviceParams struct {
		ServiceID uuid.UUID `path:"serviceID" json:"-"`
	}
	// serviceEnvParams is a service in one of its project's environments.
	serviceEnvParams struct {
		serviceParams
		Environment uuid.UUID `query:"environment" required:"true" json:"-"`
	}
	deploymentParams struct {
		DeploymentID uuid.UUID `path:"deploymentID" json:"-"`
	}
)

type routeAccessKey struct{}

// declaredHandler serves a declared route, with its access in the request's context.
type declaredHandler struct {
	s  *Server
	rt route
}

func (h declaredHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h.rt.Handler(h.s, w, r.WithContext(context.WithValue(r.Context(), routeAccessKey{}, h.rt.Access)))
}

// mountDeclared mounts the declared routes on r.
func (s *Server) mountDeclared(r chi.Router) {
	for _, rt := range declaredRoutes {
		r.Method(rt.Method, rt.Path, declaredHandler{s, rt})
	}
}

// routeAccess is the project role the declared route needs, for serviceCtx, projectFromURL and
// deploymentFromURL. Outside a declared route it is empty, which no role satisfies.
func routeAccess(r *http.Request) string {
	a, _ := r.Context().Value(routeAccessKey{}).(access)
	return string(a)
}
