# Security

## Reporting

This is a private repository: report problems to the owner (@0thernes) rather than in a public place.

## Model

- The server binds to `127.0.0.1` by default and has no accounts. Do not expose it to the internet without
  authentication in front of it.
- Uploads must be complete PNG files; they are stored under UUID names and served as `image/png`.
- Requests are validated against schemas, bodies are size-limited and rate-limited, and security headers
  (including a content security policy) are set.
- Delete tokens are stored only as hashes and compared in constant time.
- The client never parses stored text as HTML.
