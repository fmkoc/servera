package server

import (
	"io"
	"net/http"
)

// GET /projects/{projectID}/logo: the project's logo, for anyone who sees the project.
func (s *Server) projectLogo(w http.ResponseWriter, r *http.Request) {
	p, err := s.projectFromURL(r, routeAccess(r))
	if err != nil {
		s.fail(w, err)
		return
	}
	data, ct, err := s.store.ProjectLogo(r.Context(), p.ID)
	if err != nil {
		s.fail(w, err)
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Security-Policy", "default-src 'none'")
	// Its address changes with every upload (?v=), so a copy never goes stale.
	w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
	_, _ = w.Write(data)
}

// PUT /projects/{projectID}/logo: a square PNG or JPEG of at most 256 KiB, as for workspaces;
// project admins and owners set it.
func (s *Server) setProjectLogo(w http.ResponseWriter, r *http.Request) {
	p, err := s.projectFromURL(r, routeAccess(r))
	if err != nil {
		s.fail(w, err)
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxLogoBytes+1))
	if err != nil || len(data) > maxLogoBytes {
		writeError(w, http.StatusRequestEntityTooLarge, "the logo must be at most 256 KiB")
		return
	}
	ct, err := checkLogo(data)
	if err != nil {
		s.fail(w, err)
		return
	}
	if err := s.store.SetProjectLogo(r.Context(), p.ID, data, ct); err != nil {
		s.fail(w, err)
		return
	}
	s.audit(r, &p.ID, "project.logo", "project", &p.ID, nil)
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /projects/{projectID}/logo: back to the placeholder.
func (s *Server) deleteProjectLogo(w http.ResponseWriter, r *http.Request) {
	p, err := s.projectFromURL(r, routeAccess(r))
	if err != nil {
		s.fail(w, err)
		return
	}
	if err := s.store.SetProjectLogo(r.Context(), p.ID, nil, ""); err != nil {
		s.fail(w, err)
		return
	}
	s.audit(r, &p.ID, "project.logo.delete", "project", &p.ID, nil)
	w.WriteHeader(http.StatusNoContent)
}
