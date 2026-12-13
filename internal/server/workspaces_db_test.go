package server

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/google/uuid"
)

func TestWorkspaceMemberRemoval(t *testing.T) {
	t.Parallel()
	store := newTestStore(t)
	ctx := t.Context()
	owner, workspace, err := store.CreateOwner(ctx, "owner@example.com", "Owner", "unused-password-hash")
	if err != nil {
		t.Fatal(err)
	}
	addMember := func(role string) *User {
		t.Helper()
		email := role + "@example.com"
		invite, err := store.CreateInvite(ctx, workspace.ID, email, role, owner.ID, hashToken(email))
		if err != nil {
			t.Fatal(err)
		}
		user, err := store.CreateInvitedUser(ctx, invite, role, "unused-password-hash")
		if err != nil {
			t.Fatal(err)
		}
		return user
	}
	admin, viewer := addMember("admin"), addMember("viewer")
	mux := (&Server{store: store}).routes()
	for _, tc := range []struct {
		name          string
		actor, target uuid.UUID
		status        int
	}{
		{"viewer cannot remove another member", viewer.ID, admin.ID, http.StatusForbidden},
		{"admin cannot remove an owner", admin.ID, owner.ID, http.StatusForbidden},
		{"viewer can leave", viewer.ID, viewer.ID, http.StatusNoContent},
		{"last owner cannot leave", owner.ID, owner.ID, http.StatusConflict},
	} {
		t.Run(tc.name, func(t *testing.T) {
			token, hash := newToken(tokenPrefix)
			if _, err := store.CreateAPIToken(ctx, tc.actor, tc.name, hash, token[:8]); err != nil {
				t.Fatal(err)
			}
			path := "/api/v1/workspaces/" + workspace.ID.String() + "/members/" + tc.target.String()
			req := httptest.NewRequestWithContext(t.Context(), http.MethodDelete, path, nil)
			req.Header.Set("Authorization", "Bearer "+token)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != tc.status {
				t.Errorf("DELETE returned %d, want %d: %s", rec.Code, tc.status, rec.Body.String())
			}
		})
	}
}
