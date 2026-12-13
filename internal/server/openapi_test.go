package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"os"
	"reflect"
	"runtime"
	"strings"
	"testing"
	"unicode"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/swaggest/jsonschema-go"
	openapi "github.com/swaggest/openapi-go"
	"github.com/swaggest/openapi-go/openapi31"
)

// openAPIFile is the committed document: TestOpenAPI fails when it differs from declaredRoutes,
// and UPDATE_OPENAPI=1 (make openapi) writes it instead.
const openAPIFile = "../../docs/api/openapi.json"

func TestOpenAPI(t *testing.T) {
	got, err := openAPIDocument()
	if err != nil {
		t.Fatal(err)
	}
	if os.Getenv("UPDATE_OPENAPI") == "1" {
		if err := os.WriteFile(openAPIFile, got, 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	want, err := os.ReadFile(openAPIFile)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Fatalf("%s is not the document declaredRoutes make: run `make openapi` and commit the result", openAPIFile)
	}
}

// openAPIDocument reflects the declared routes' Go types into OpenAPI 3.1, with the rules of ADR 0046.
func openAPIDocument() ([]byte, error) {
	r := openapi31.NewReflector()
	r.SpecEns().Info.
		WithTitle("Servera API").
		WithVersion("v1").
		WithDescription("The routes described so far (ADR 0046). Each operation's x-servera-access is the least project role that may call it.")
	r.SpecEns().WithServers(openapi31.Server{URL: "/api/v1"})
	// UUIDs: a string with format uuid, written in place.
	r.JSONSchemaReflector().AddTypeMapping(uuid.UUID{}, uuidSchema(""))
	r.JSONSchemaReflector().InlineDefinition(uuidSchema(""))
	r.DefaultOptions = append(r.DefaultOptions,
		// Names: a schema is named after its Go type, without the package, starting upper case.
		jsonschema.InterceptDefName(func(t reflect.Type, _ string) string {
			first, size := utf8.DecodeRuneInString(t.Name())
			return string(unicode.ToUpper(first)) + t.Name()[size:]
		}),
		// Required or optional: a field without omitempty is required.
		jsonschema.InterceptProp(func(p jsonschema.InterceptPropParams) error {
			if !p.Processed || p.ParentSchema == nil {
				return nil
			}
			if tag, ok := p.Field.Tag.Lookup("json"); ok && !strings.Contains(tag, "omitempty") {
				p.ParentSchema.Required = append(p.ParentSchema.Required, p.Name)
			}
			return nil
		}),
		// Null: a pointer, slice or map without omitempty may be null, as Go sends nil; with
		// omitempty a nil is left out, never null.
		jsonschema.InterceptNullability(func(p jsonschema.InterceptNullabilityParams) {
			switch {
			case p.OmitEmpty:
				p.Schema.RemoveType(jsonschema.Null)
			case p.Type.Kind() == reflect.Ptr && p.Schema.Ref != nil && !p.NullAdded:
				ref := *p.Schema
				*p.Schema = jsonschema.Schema{AnyOf: []jsonschema.SchemaOrBool{jsonschema.Null.ToSchemaOrBool(), ref.ToSchemaOrBool()}}
			}
		}),
		func(rc *jsonschema.ReflectContext) { rc.EnvelopNullability = true },
	)
	for _, rt := range declaredRoutes {
		oc, err := r.NewOperationContext(rt.Method, rt.Path)
		if err != nil {
			return nil, err
		}
		oc.SetID(handlerName(rt.Handler))
		oc.SetDescription(rt.Description)
		oc.AddReqStructure(rt.Request)
		oc.AddRespStructure(rt.Response, openapi.WithHTTPStatus(rt.status()))
		oc.AddRespStructure(apiError{}, func(cu *openapi.ContentUnit) { cu.IsDefault = true })
		oc.(openapi31.OperationExposer).Operation().WithMapOfAnythingItem("x-servera-access", string(rt.Access))
		if err := r.AddOperation(oc); err != nil {
			return nil, err
		}
	}
	b, err := json.MarshalIndent(r.Spec, "", "  ")
	if err != nil {
		return nil, err
	}
	return append(b, '\n'), nil
}

// uuidSchema describes a uuid.UUID without the sample value the library gives it.
type uuidSchema string

func (uuidSchema) PrepareJSONSchema(s *jsonschema.Schema) error {
	s.WithFormat("uuid")
	return nil
}

// handlerName is a declared handler's method name, such as putConfig: the operation's id.
func handlerName(h func(*Server, http.ResponseWriter, *http.Request)) string {
	name := runtime.FuncForPC(reflect.ValueOf(h).Pointer()).Name()
	return name[strings.LastIndex(name, ".")+1:]
}
