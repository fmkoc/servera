package agent

import (
	"errors"
	"testing"
)

func TestTransientPullError(t *testing.T) {
	for _, c := range []struct {
		err  string
		want bool
	}{
		// What CI met on lscr.io while pulling several images at once.
		{"error from registry: retry-after: 973.284µs, allowed: 44000/minute", true},
		{"toomanyrequests: You have reached your pull rate limit.", true},
		{"received unexpected HTTP status: 503 Service Unavailable", true},
		{"Get \"https://registry-1.docker.io/v2/\": net/http: TLS handshake timeout", true},
		{"read tcp 10.0.0.2:41234->1.2.3.4:443: read: connection reset by peer", true},
		{"manifest for library/postgres:99 not found: manifest unknown", false},
		{"pull access denied for example/private, repository does not exist or may require 'docker login'", false},
		{"unauthorized: authentication required", false},
		{"no matching manifest for linux/arm64/v8 in the manifest list entries", false},
	} {
		if got := transientPullError(errors.New(c.err)); got != c.want {
			t.Errorf("%q: transient = %v, want %v", c.err, got, c.want)
		}
	}
}
