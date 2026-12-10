# Deployment

## On your computer

`npm install`, `npm run build`, `npm start`, then open <http://127.0.0.1:8787>.

Settings (see `.env.example`): `HOST`, `PORT`, `DATA_DIR`, `STATIC_DIR`, `LOG_LEVEL`.

## On your home network

Set `HOST=0.0.0.0` and open `http://<your-computer>:8787` from other devices. Browsers only allow some features
(such as copying to the clipboard) on HTTPS or localhost; the game still runs over plain HTTP.

Everyone who can reach the server can see the shared gallery and library and add to them. Uploads are capped at
25 MB each and 30 a minute per client, but there is no total storage quota.

## Docker

```powershell
docker compose up --build
```

The image runs as an unprivileged user, stores data in the `mountain-data` volume and has a health check. The
compose file publishes the port to this machine only.

## On the internet

Not recommended as is: there is no authentication. If you do:

1. Put it behind a reverse proxy that terminates TLS and requires sign-in.
2. Add `trustProxy` to the Fastify options so rate limiting sees real client addresses.
3. Back up the data directory.

The client alone (`apps/web/dist`) can be hosted on any static host. Sharing codes work without a server; the
gallery, library and journal sync show a short notice instead.

## Backups

Copy the data directory while the server is stopped (SQLite database plus the `photos` folder).
