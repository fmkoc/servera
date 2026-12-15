package agent

import (
	"testing"

	"github.com/tayfunerbilen/servera/internal/dbengine"
)

// What the facts promise, the agent can do.
func TestImportCommandPerEngine(t *testing.T) {
	for _, engine := range []string{dbengine.Postgres, dbengine.MySQL, dbengine.Redis, dbengine.Mongo} {
		if _, err := importCommand(engine); (err == nil) != dbengine.Of(engine).ImportFromURL {
			t.Errorf("%s: import error %v, facts %+v", engine, err, dbengine.Of(engine))
		}
	}
}
