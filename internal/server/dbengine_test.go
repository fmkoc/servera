package server

import (
	"strings"
	"testing"

	"github.com/tayfunerbilen/servera/internal/dbengine"
)

func TestEveryTemplateHasEngineFacts(t *testing.T) {
	for _, tpl := range templates {
		if facts := dbengine.Of(tpl.Key); facts.Engine == "" || facts.Port == 0 || tpl.Port != facts.Port {
			t.Errorf("%s (port %d): %+v", tpl.Key, tpl.Port, facts)
		}
		if _, err := dbShell(tpl.Key); err != nil {
			t.Errorf("%s: %v", tpl.Key, err)
		}
	}
	if _, err := dbShell(""); err == nil {
		t.Error("an app got a database shell")
	}
}

// MariaDB's newer images have no mysql, and a MySQL image has no mariadb.
func TestMySQLClientPerTemplate(t *testing.T) {
	for template, first := range map[string]string{"mysql": `"$(command -v mysql ||`, "mariadb": `"$(command -v mariadb ||`} {
		shell, err := dbShell(template)
		if err != nil {
			t.Fatal(err)
		}
		rotate, _ := rotateCommand(template, "pw")
		for _, cmd := range [][]string{shell, rotate, mysqlCmd(template)} {
			if !strings.Contains(cmd[2], first) {
				t.Errorf("%s: %s", template, cmd[2])
			}
		}
	}
}

func TestDatabaseSupport(t *testing.T) {
	for _, tpl := range templates {
		d := databaseSupport(tpl.Key, false)
		if d == nil || d.Engine != engineOf(tpl.Key) || !d.ImportFromURL || d.PointInTimeRecovery != (d.Engine != "redis" && d.Engine != "mongo") {
			t.Errorf("%s: %+v", tpl.Key, d)
		}
	}
	if d := databaseSupport("postgres", true); d == nil || d.Engine != "postgres" || d.ImportFromURL || d.PointInTimeRecovery {
		t.Errorf("standby: %+v", d)
	}
	for _, template := range []string{"", "bucket"} {
		if d := databaseSupport(template, false); d != nil {
			t.Errorf("%q: %+v", template, d)
		}
	}
}
