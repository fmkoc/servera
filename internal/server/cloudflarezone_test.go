package server

import "testing"

func TestZoneOf(t *testing.T) {
	zones := []string{"example.com", "shop.example.com", "example.org"}
	for host, want := range map[string]string{
		"example.com":          "example.com",
		"api.example.com":      "example.com",
		"cdn.shop.example.com": "shop.example.com", // the longest zone that holds it
		"API.Example.COM.":     "example.com",
		"notexample.com":       "",
		"example.net":          "",
	} {
		if got := zoneOf(host, zones); got != want {
			t.Errorf("zoneOf(%q) = %q, want %q", host, got, want)
		}
	}
}
