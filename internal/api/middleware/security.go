package middleware

import (
	"net/http"
	"strings"
)

// contentSecurityPolicy allows the Cloudflare Insights script and its beacon
// endpoint while keeping all other third-party sources blocked.
const contentSecurityPolicy = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; " +
	"style-src 'self' 'unsafe-inline'; script-src 'self' https://static.cloudflareinsights.com; " +
	"connect-src 'self' https://cloudflareinsights.com; " +
	"frame-ancestors 'none'; base-uri 'self'; form-action 'self'"

// SecurityHeaders adds the security headers and the default cache policy of
// API responses. Static files choose their own Cache-Control (an "immutable"
// header must only ever accompany a file that really exists, so it is not set
// here); handlers may override the API defaults.
func SecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", contentSecurityPolicy)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("X-Frame-Options", "DENY")

		path := r.URL.Path
		switch {
		case strings.HasPrefix(path, "/api/public/"):
			h.Set("Cache-Control", "no-cache")
		case strings.HasPrefix(path, "/api/"):
			h.Set("Cache-Control", "private, no-store")
			h.Set("Vary", "Cookie")
		}
		next.ServeHTTP(w, r)
	})
}
