# Portrait Direct production web service

This serves a compiled browser preview, not the Vite dev server. It does not control the Mac's physical Looking Glass display. The native packaging command (`npm run build:app`) still uses `dist/`; the web service only uses `dist-web/`.

## Register in Alpha Bro

Create a production service for **lg-portrait** on this Mac. Use a persistent checkout containing these changes, with the repository root as the working directory. If Alpha Bro deploys from a Git ref, land these changes on that ref before deploying. Use Node.js 22.12 or newer (verified with 26.15.0).

| Setting | Value |
| --- | --- |
| Service name | Portrait Direct Web |
| Install | `npm ci --include=dev` |
| Build | `npm run build:web` |
| Start | `npm run start:web` |
| Listen address and port | `127.0.0.1:4180` (`PORT=4180` if the service manager sets the port) |
| HTTP health check | `GET http://127.0.0.1:4180/healthz` (expects `200` and `ok`) |
| Local browser URL | `http://127.0.0.1:4180/` |

No secrets, `.env` file or backend are required. The health check verifies the built entry page is readable. Start and stop the process through Alpha Bro once registered. To test manually before registering, run the install, build and start commands in order from the repository root, then use `curl -fsS http://127.0.0.1:4180/healthz` from another terminal. Stop the manual process before asking Alpha Bro to start on the same port.

## Private Tailscale access

The deployment Mac already has a tailnet-only HTTPS listener on `9443` forwarding to `http://127.0.0.1:4180`. Use `tailscale serve status` on the Mac to see its exact `https://<mac-tailnet-name>:9443/` URL. The Mac must be online and connected to Tailscale, the web process must be running, and the client must be permitted to reach that port by tailnet policy. The listener stays configured even when the web process is stopped.

To recreate the mapping if it is removed, first check that `9443` is unused in Tailscale Serve and that the backend is healthy, then run:

```sh
tailscale serve --bg --https=9443 http://127.0.0.1:4180
```

To remove only this mapping, run `tailscale serve --https=9443 off`. Do not reset Serve, enable Funnel, or advertise subnet routes for this service.

## Verification on the deployment Mac

- `npm test`: 24 passed, none failed or skipped. The TypeScript checks in `npm run build:web` and `npm run build:app` passed. Both builds succeeded, and `codesign --verify --deep --strict` passed for `build/Portrait Direct.app`.
- The service listened only on `127.0.0.1:4180`. Health returned `200 ok`; the page, stylesheet, entry module and model-import bundle returned HTTP `200`, with the expected MIME types and bytes identical to the browser build. HEAD `/` returned `200`, unserved paths returned `404`, and POST `/` returned `405`.
- Chrome on this Mac rendered the compiled app and imported an STL fixture with no WebGL errors. Both loopback HTTP and the Tailscale HTTPS endpoint worked; each served `index-H4OcTQYf.css`, `index-BjohvRd6.js` and `model-worker-DJg88ce8.js` with HTTP `200`. HTTPS passed certificate verification. Existing Tailscale listeners and Funnel state were unchanged.
- The temporary smoke-test process was stopped. Alpha Bro registration and a check from a separate authorized tailnet device are still pending. After registration and startup, open the HTTPS URL from that device or request `/healthz` and confirm `200 ok`.
