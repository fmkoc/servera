package server

import (
	"strings"
	"testing"
)

func TestRotateCommands(t *testing.T) {
	for _, tpl := range templates {
		key := passwordVariable(engineOf(tpl.Key))
		cmd, stdin := rotateCommand(tpl.Key, "NEWpw123")
		if key == "" || len(cmd) != 3 || !strings.Contains(stdin, "NEWpw123") {
			t.Errorf("%s: key %q cmd %v stdin %q", tpl.Key, key, cmd, stdin)
		}
		if strings.Contains(strings.Join(cmd, " "), "NEWpw123") {
			t.Errorf("%s: new password on the command line", tpl.Key)
		}
	}
	if passwordVariable("") != "" {
		t.Error("non-database has a password variable")
	}
	if cmd, _ := rotateCommand("", "x"); cmd != nil {
		t.Error("non-database got a command")
	}
}
