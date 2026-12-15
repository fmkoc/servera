package server

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"net"
	"strings"
	"testing"

	"golang.org/x/crypto/ssh"
)

// hostKeyOf reads the key an SSH server presents, without signing in, in the format the off-site
// target pins.
func TestHostKeyOf(t *testing.T) {
	_, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	signer, err := ssh.NewSignerFromKey(priv)
	if err != nil {
		t.Fatal(err)
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	go func() {
		c, err := ln.Accept()
		if err != nil {
			return
		}
		cfg := &ssh.ServerConfig{NoClientAuth: false, PasswordCallback: func(ssh.ConnMetadata, []byte) (*ssh.Permissions, error) {
			t.Error("the client tried to sign in")
			return nil, nil
		}}
		cfg.AddHostKey(signer)
		_, _, _, _ = ssh.NewServerConn(c, cfg)
		c.Close()
	}()

	key, err := hostKeyOf(context.Background(), ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	if string(key.Marshal()) != string(signer.PublicKey().Marshal()) {
		t.Fatal("got another key than the server's")
	}
	line := strings.TrimSpace(string(ssh.MarshalAuthorizedKey(key)))
	if !strings.HasPrefix(line, "ssh-ed25519 ") {
		t.Errorf("authorized_keys line = %q", line)
	}
	if fp := fingerprint(key); !strings.HasPrefix(fp, "SHA256:") || len(fp) != 50 {
		t.Errorf("fingerprint = %q", fp)
	}
}

func TestHostKeyOfRefused(t *testing.T) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	ln.Close()
	if _, err := hostKeyOf(context.Background(), addr); err == nil {
		t.Fatal("no error for a closed port")
	}
}
