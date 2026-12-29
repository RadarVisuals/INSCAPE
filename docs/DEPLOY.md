# Deploying (Netlify)

`netlify.toml` sets up the build (`npm run build`), the `dist` folder and the
server functions in `netlify/functions`. Netlify uses the Node version from
`.node-version`; check in the deploy logs that it really is Node 24.

## Environment variables

Set them in Netlify → Site configuration → Environment variables.

**Secret** (tick "Contains secret values", never with a `VITE_` prefix):

| Variable | What |
| --- | --- |
| `PINATA_JWT` | Pinata key with write access to files only |
| `INSCAPE_UPLOAD_AUTH_SECRET` | 64 hex characters from 32 random bytes (`openssl rand -hex 32`) |
| `INSCAPE_FEEDBACK_PASSWORD` | Password of the feedback inbox, at least 16 characters; it has no other lock, so let a password manager make it |

**Public** (they end up in the browser code, so no secrets):

| Variable | What |
| --- | --- |
| `VITE_PROFILE_DOCUMENT_IPFS_GATEWAY_URL` | Public IPFS gateway, ends in `/ipfs/` |
| `VITE_PROFILE_DOCUMENT_IPFS_GATEWAY_FALLBACK_URLS` | Fallback gateways for profile documents |
| `VITE_LUKSO_RPC_URL`, `VITE_LUKSO_RPC_FALLBACK_URLS` | Optional: your own LUKSO RPC |
| `VITE_LUKSO_INDEXER_URL` | Optional: your own LUKSO indexer |
| `VITE_LUKSO_WSS_RPC_URL` | Optional: the LUKSO websocket address the site may connect to |
| `VITE_IPFS_GATEWAY_URL` | Gateway for artwork |
| `VITE_IPFS_GATEWAY_FALLBACK_URLS` | Fallback gateways, comma-separated |
| `VITE_PUBLICATION_SERVICE_ORIGIN` | Optional: which hosted upload service `localhost` uses (the live site by default; it must run the same code as `localhost`) |

**Limits** (optional, these are the defaults):

| Variable | Default | Meaning |
| --- | ---: | --- |
| `INSCAPE_UPLOAD_HOURLY_PER_PROFILE` | 12 | Uploads per profile per hour |
| `INSCAPE_UPLOAD_MONTHLY_LIMIT` | 1000 | Uploads per month for the whole site |
| `INSCAPE_UPLOAD_MONTHLY_BYTES` | 128 MiB | Total upload size per month |
| `INSCAPE_UPLOAD_PROFILES` | everyone | Which profiles may upload: their addresses, separated by commas |

During the alpha, set `INSCAPE_UPLOAD_PROFILES`: the whole site shares one
monthly allowance. Put in the full `0x…` address of every invited profile, your own included, and
deploy again after each change. Studio tells anyone who is not on the list
before they start. A mistyped address stops all uploads until it is corrected.

If a secret is missing or invalid, the upload returns a 503 and the rest of
the app keeps working.

## How publishing works

1. The browser turns the composition into a public document.
2. The server hands out a short-lived challenge; the wallet signs it.
3. The server function checks the signature against the Universal Profile
   (ERC-1271) and the limits (Netlify Blobs), then uploads to Pinata. With an
   article, one upload holds both files: first the article goes to Pinata, then
   the document that lists it.
4. The browser checks that the returned CID matches the bytes, and that the
   article can be read.
5. Only then does the wallet ask for the real transaction on the profile.

So an upload to IPFS is not yet a publication: that only happens at step 5.
What is on IPFS is public and permanent.

## Feedback

**Send feedback** stores each message in Netlify Blobs (`inscape-feedback`),
at most 500. Read and delete them at `/api/feedback/inbox` on the live site:
the browser asks for a name (anything will do) and `INSCAPE_FEEDBACK_PASSWORD`.
Without that variable messages are still stored, but the inbox stays closed.

On localhost the same form and inbox work with password `inscape-localhost`.
Those messages stay in memory until the server restarts.

## When something goes wrong

- If the Pinata key leaks: revoke it at Pinata and replace it in Netlify right away.
- Old deploys keep their old functions. Delete or restrict old deploys that
  still use an old key.
- If there is already a transaction hash, don't send a second publication.
  First check in the wallet activity what happened to the first one.
