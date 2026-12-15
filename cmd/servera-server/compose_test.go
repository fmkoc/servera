package main

import (
	"os"
	"path/filepath"
	"regexp"
	"testing"
)

// Every server setting the guides tell people to change must reach the server: the production
// compose file passes the control plane only the variables it names, so one it leaves out is
// silently ignored (SERVERA_VOLUME_GC_GRACE was, and a soak test's disk filled up for it).
func TestComposePassesDocumentedSettings(t *testing.T) {
	read := func(path string) string {
		b, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	key := regexp.MustCompile(`SERVERA_[A-Z0-9_]+`)
	server := map[string]bool{}
	for _, f := range []string{"main.go", "../../internal/server/logs.go"} {
		for _, k := range regexp.MustCompile(`"(SERVERA_[A-Z0-9_]+)"`).FindAllStringSubmatch(read(f), -1) {
			server[k[1]] = true
		}
	}
	guides, err := filepath.Glob("../../docs/guides/*.md")
	if err != nil || len(guides) == 0 {
		t.Fatalf("no guides: %v", err)
	}
	documented := map[string]bool{}
	for _, g := range guides {
		for _, k := range key.FindAllString(read(g), -1) {
			documented[k] = true
		}
	}
	compose := map[string]bool{}
	for _, k := range key.FindAllString(read("../../deploy/production/compose.yaml"), -1) {
		compose[k] = true
	}
	for k := range server {
		if documented[k] && !compose[k] {
			t.Errorf("%s is read by the server and described in the guides, but deploy/production/compose.yaml does not pass it", k)
		}
	}
}
