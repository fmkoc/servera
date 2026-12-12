package server

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// An error is {"error": text}, with "code" only where clients tell the error apart: the dashboard
// offers to delete without the final backup when it reads final_backup_failed.
func TestAPIErrorBody(t *testing.T) {
	rec := httptest.NewRecorder()
	writeError(rec, http.StatusNotFound, "not found")
	if got, want := strings.TrimSpace(rec.Body.String()), `{"error":"not found"}`; got != want {
		t.Errorf("writeError wrote %s, want %s", got, want)
	}
	b, err := json.Marshal(finalBackupFailed(errors.New("the database is not running")))
	if err != nil {
		t.Fatal(err)
	}
	want := `{"error":"final backup failed, nothing was deleted: the database is not running","code":"final_backup_failed"}`
	if string(b) != want {
		t.Errorf("finalBackupFailed is %s, want %s", b, want)
	}
}
