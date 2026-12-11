# Security

## Reporting

Please keep the details of a security problem out of public issues. Use **Report a vulnerability** on the
repository's Security tab if it is shown. If it is not, open an issue that says only that you have a security report,
and the owner (@0thernes) will arrange a private way to receive it.

## Model

- The server binds to `127.0.0.1` by default and has no accounts. Do not expose it to the internet without
  authentication in front of it.
- Uploads must be complete PNG files; they are stored under UUID names and served as `image/png`.
- Requests are validated against schemas, bodies are size-limited and rate-limited, and security headers
  (including a content security policy) are set.
- Delete tokens are stored only as hashes and compared in constant time.
- The client never parses stored text as HTML.
