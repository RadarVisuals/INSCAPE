# Online zetten (Netlify)

`netlify.toml` regelt de build (`npm run build`), de map `dist` en de
serverfuncties in `netlify/functions`. Netlify gebruikt de Node-versie uit
`.node-version`; controleer in de deploy-logs dat het echt Node 24 is.

## Omgevingsvariabelen

Stel in via Netlify → Site configuration → Environment variables.

**Geheim** (vink "Contains secret values" aan, nooit met `VITE_`-prefix):

| Variabele | Wat |
| --- | --- |
| `PINATA_JWT` | Pinata-sleutel met enkel schrijfrechten voor bestanden |
| `INSCAPE_UPLOAD_AUTH_SECRET` | 64 hex-tekens uit 32 willekeurige bytes (`openssl rand -hex 32`) |

**Publiek** (komen in de browsercode terecht, dus geen geheimen):

| Variabele | Wat |
| --- | --- |
| `VITE_PROFILE_DOCUMENT_IPFS_GATEWAY_URL` | Publieke IPFS-gateway, eindigt op `/ipfs/` |
| `VITE_PROFILE_DOCUMENT_IPFS_GATEWAY_FALLBACK_URLS` | Reserve-gateways voor profieldocumenten |
| `VITE_LUKSO_RPC_URL`, `VITE_LUKSO_RPC_FALLBACK_URLS` | Optioneel: eigen LUKSO RPC |
| `VITE_LUKSO_INDEXER_URL` | Optioneel: eigen LUKSO-indexer |
| `VITE_IPFS_GATEWAY_URL` | Gateway voor artwork |
| `VITE_IPFS_GATEWAY_FALLBACK_URLS` | Reserve-gateways, komma-gescheiden |
| `VITE_PUBLICATION_SERVICE_ORIGIN` | Optioneel: welke gehoste uploadservice `localhost` gebruikt (standaard de deploy-preview) |

**Limieten** (optioneel, dit zijn de standaarden):

| Variabele | Standaard | Betekenis |
| --- | ---: | --- |
| `INSCAPE_UPLOAD_HOURLY_PER_PROFILE` | 12 | Uploads per profiel per uur |
| `INSCAPE_UPLOAD_MONTHLY_LIMIT` | 1000 | Uploads per maand voor de hele site |
| `INSCAPE_UPLOAD_MONTHLY_BYTES` | 128 MiB | Totale uploadgrootte per maand |

Ontbreekt een geheim of is het ongeldig, dan geeft de upload een 503 terug en
werkt de rest van de app gewoon.

## Hoe publiceren werkt

1. De browser maakt een publiek document van de compositie.
2. De server geeft een kortlevende uitdaging; de wallet ondertekent die.
3. De serverfunctie controleert de handtekening op het Universal Profile
   (ERC-1271), de limieten (Netlify Blobs) en uploadt dan naar Pinata.
4. De browser controleert dat de teruggegeven CID klopt met de bytes.
5. Pas daarna vraagt de wallet om de echte transactie op het profiel.

Een upload naar IPFS is dus nog geen publicatie: dat is pas stap 5.
Wat op IPFS staat is publiek en blijvend.

## Als er iets misloopt

- Lekt de Pinata-sleutel uit: trek hem in bij Pinata en vervang hem meteen in Netlify.
- Oude deploys behouden hun oude functies. Verwijder of beperk oude deploys
  die nog een oude sleutel gebruiken.
- Is er al een transactie-hash, stuur dan geen tweede publicatie. Kijk eerst
  in de wallet-activiteit wat er met de eerste gebeurd is.
