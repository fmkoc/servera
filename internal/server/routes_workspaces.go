package server

import (
	"net/http"

	"github.com/google/uuid"
)

var workspaceRoutes = []route{
	{Method: http.MethodPost, Path: "/workspaces", Access: accessSignedIn,
		Description: "Only an instance admin can create a workspace. Restricted tokens cannot create workspaces. The creator becomes the workspace owner.",
		Request:     createWorkspaceRequest{}, Response: Workspace{}, Status: http.StatusCreated, Handler: (*Server).createWorkspace},
	{Method: http.MethodPatch, Path: "/workspaces/{workspaceID}", Access: accessAdmin,
		Request: renameWorkspaceRequest{}, Status: http.StatusNoContent, Handler: (*Server).renameWorkspace},
	{Method: http.MethodDelete, Path: "/workspaces/{workspaceID}", Access: accessOwner,
		Description: "The workspace must be empty and the caller must belong to another workspace.",
		Request:     workspaceParams{}, Status: http.StatusNoContent, Handler: (*Server).deleteWorkspace},
	{Method: http.MethodGet, Path: "/workspaces/{workspaceID}/logo", Access: accessViewer,
		Request: workspaceLogoParams{}, ResponseContentType: logoContentTypes, Handler: (*Server).workspaceLogo},
	{Method: http.MethodPut, Path: "/workspaces/{workspaceID}/logo", Access: accessAdmin,
		Description: "Uploads a square PNG or JPEG, 16 to 1024 pixels per side and at most 256 KiB.",
		Request:     workspaceParams{}, RequestContentType: logoContentTypes,
		Status: http.StatusNoContent, Handler: (*Server).setWorkspaceLogo},
	{Method: http.MethodDelete, Path: "/workspaces/{workspaceID}/logo", Access: accessAdmin,
		Request: workspaceParams{}, Status: http.StatusNoContent, Handler: (*Server).deleteWorkspaceLogo},
	{Method: http.MethodPut, Path: "/workspaces/{workspaceID}/github", Access: accessInstanceAdmin,
		Description: "Replaces the accounts and Git connections the workspace may use.",
		Request:     setWorkspaceGitHubRequest{}, Status: http.StatusNoContent, Handler: (*Server).setWorkspaceGitHub},
	{Method: http.MethodGet, Path: "/workspaces/{workspaceID}/members", Access: accessViewer,
		Description: "Only workspace admins and owners receive pending invitations.",
		Request:     workspaceParams{}, Response: workspaceMembersResponse{}, Handler: (*Server).listMembers},
	{Method: http.MethodPatch, Path: "/workspaces/{workspaceID}/members/{userID}", Access: accessAdmin,
		Description: "Only an owner can grant or remove the owner role. The workspace must keep at least one owner.",
		Request:     setMemberRoleRequest{}, Status: http.StatusNoContent, Handler: (*Server).setMemberRole},
	{Method: http.MethodDelete, Path: "/workspaces/{workspaceID}/members/{userID}", Access: accessViewer,
		Description: "Anyone can leave. Removing another member requires an admin, or an owner when the other member is an owner. The workspace must keep at least one owner.",
		Request:     workspaceMemberParams{}, Status: http.StatusNoContent, Handler: (*Server).removeMember},
	{Method: http.MethodPost, Path: "/workspaces/{workspaceID}/invites", Access: accessAdmin,
		Description: "Only an owner can invite another owner.",
		Request:     createInviteRequest{}, Response: createInviteResponse{}, Status: http.StatusCreated, Handler: (*Server).createInvite},
	{Method: http.MethodDelete, Path: "/workspaces/{workspaceID}/invites/{inviteID}", Access: accessAdmin,
		Request: workspaceInviteParams{}, Status: http.StatusNoContent, Handler: (*Server).revokeInvite},
	{Method: http.MethodPost, Path: "/projects/{projectID}/move", Access: accessAdmin,
		Description: "Requires an admin role in both workspaces. Restricted tokens cannot move projects.",
		Request:     moveProjectRequest{}, Status: http.StatusNoContent, Handler: (*Server).moveProject},
}

// logoContentTypes are what checkLogo accepts.
const logoContentTypes = logoPNG + "," + logoJPEG

type workspaceParams struct {
	WorkspaceID uuid.UUID `path:"workspaceID" json:"-"`
}

type workspaceLogoParams struct {
	workspaceParams
	Version string `query:"v" json:"-" description:"Version used to cache the logo URL."`
}

type workspaceMemberParams struct {
	workspaceParams
	UserID uuid.UUID `path:"userID" json:"-"`
}

type workspaceInviteParams struct {
	workspaceParams
	InviteID uuid.UUID `path:"inviteID" json:"-"`
}

type createWorkspaceRequest struct {
	Name   string   `json:"name"`
	GitHub []string `json:"github,omitempty" description:"GitHub logins, Git connection identifiers, @token, or *; defaults to no accounts."`
}

type renameWorkspaceRequest struct {
	workspaceParams
	Name string `json:"name"`
}

type setWorkspaceGitHubRequest struct {
	workspaceParams
	Accounts []string `json:"accounts,omitempty" description:"GitHub logins, Git connection identifiers, @token, or *; defaults to no accounts."`
}

type workspaceMembersResponse struct {
	Members []Member `json:"members" nullable:"false"`
	Invites []Invite `json:"invites" nullable:"false"`
}

type setMemberRoleRequest struct {
	workspaceMemberParams
	Role string `json:"role" enum:"owner,admin,member,viewer"`
}

type createInviteRequest struct {
	workspaceParams
	Email string `json:"email" format:"email"`
	Role  string `json:"role" enum:"owner,admin,member,viewer"`
}

type createInviteResponse struct {
	Invite     Invite  `json:"invite"`
	Token      string  `json:"token"`
	Emailed    bool    `json:"emailed"`
	EmailError *string `json:"emailError,omitempty"`
}

type moveProjectRequest struct {
	projectParams
	WorkspaceID uuid.UUID `json:"workspaceId"`
}
