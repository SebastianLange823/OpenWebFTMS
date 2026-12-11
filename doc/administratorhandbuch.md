# Administratorhandbuch — OpenWebFTMS

Dieses Handbuch richtet sich an Systemadministratoren und Self-Hoster, die **OpenWebFTMS** als Container oder statische Web-App (z. B. im Heimnetzwerk für Indoor-Trainer oder öffentlich) betreiben, aktualisieren und absichern.

---

## 1. Architektur aus Betriebssicht

**OpenWebFTMS** ist eine **100 % statische Progressive Web App (PWA)** ohne Backend-Datenbank, ohne Session-Store auf dem Server und ohne Benutzerkonten:
- Beim Build (`next build` mit `output: "export"`) entsteht das rein statische Verzeichnis `out/` (inkl. `/`, `/anleitung`, `/impressum`, `/manifest.webmanifest`, `/sw.js` und allen unter `workouts/` abgelegten `.zwo`-Standard-Workouts).
- Im Container-Betrieb liefert **Nginx (`nginx:1.30-alpine`)** diese statischen Dateien über HTTP und HTTPS aus.
- Alle Trainingsdaten verbleiben ausschließlich clientseitig in der **IndexedDB** und dem **`localStorage`** des Endgeräts.

---

## 2. Container-Deployment (Docker & Docker Compose)

### Voraussetzungen
- Docker Engine inkl. Docker Compose Plugin (`docker compose`)
- Offene Host-Ports gemäß [docker-compose.yml](../docker-compose.yml):
  - **`3444`** → Container-Port **`443`** (**HTTPS** — empfohlen/erforderlich für Web Bluetooth & Service Worker im LAN)
  - **`3003`** → Container-Port **`80`** (**HTTP** — z. B. hinter einem externen TLS-Terminierungs-Reverse-Proxy)

### Start & Build
```bash
docker compose up -d --build
```
Die Anwendung ist anschließend erreichbar unter:
- `https://<server-ip-oder-hostname>:3444/`
- `http://<server-ip-oder-hostname>:3003/`

### Container-Dateien im Überblick
- **[Dockerfile](../Dockerfile):** Zweistufiges Multi-Stage-Build:
  1. `builder` (`node:26-alpine`): Führt `npm ci` und `npm run build` aus.
  2. `runner` (`nginx:1.30-alpine`): Installiert `openssl`, kopiert [nginx.conf](../nginx.conf), das Entrypoint-Skript [docker/10-ensure-certs.sh](../docker/10-ensure-certs.sh) sowie die gebauten Artefakte `/app/out`.
- **[docker-compose.yml](../docker-compose.yml):** Konfiguriert Container `web-ftms`, Port-Mappings, Read-only-Mount `./certs:/etc/nginx/certs:ro`, `restart: unless-stopped` sowie den HTTPS-Healthcheck (`wget --no-check-certificate https://127.0.0.1:443/` alle `30s`).
- **[.dockerignore](../.dockerignore):** Schließt `node_modules`, `.next`, `out`, `.git`, `certs` und Logs aus dem Build-Kontext aus.

---

## 3. HTTPS / TLS-Zertifikate konfigurieren

Da Browser die **Web Bluetooth API (`navigator.bluetooth`)**, **Screen Wake Lock** und **Service Worker** ausschließlich in einem **Secure Context** (`https://` oder `localhost`) zulassen, ist für den Zugriff von Tablets/Smartphones im LAN **HTTPS** erforderlich:

### Variante A: Eigene oder Let’s-Encrypt-/LAN-CA-Zertifikate (Empfohlen für Produktivbetrieb)
Lege folgende zwei PEM-Dateien auf dem Host im Verzeichnis `./certs/` ab (durch `.gitignore` vom Git-Commit ausgeschlossen):
- `./certs/fullchain.pem`
- `./certs/privkey.pem`

`docker/10-ensure-certs.sh` erkennt beide Dateien beim Container-Start über den Read-only-Mount `/etc/nginx/certs` automatisch und übernimmt sie nach `/run/nginx-certs/`.

### Variante B: Automatischer Self-Signed-Fallback (Schnellstart)
Sind `./certs/fullchain.pem` oder `./certs/privkey.pem` nicht vorhanden, erzeugt [docker/10-ensure-certs.sh](../docker/10-ensure-certs.sh) beim Container-Start automatisch ein selbstsigniertes RSA-2048-Zertifikat (`CN=localhost`, SAN `DNS:localhost,IP:127.0.0.1`) unter `/run/nginx-certs/`. Im Browser muss das selbstsignierte Zertifikat einmalig akzeptiert bzw. das eigene CA-Zertifikat auf dem Endgerät installiert werden.

---

## 4. Nginx-Konfiguration & PWA-Caching (`nginx.conf`)

Die Auslieferung ist in [nginx.conf](../nginx.conf) speziell auf Next.js Static Export und PWA-Offlinefähigkeit abgestimmt:
- **`location = /sw.js`:** `Cache-Control: no-cache, no-store, must-revalidate` – stellt sicher, dass Browser Service-Worker-Updates nach Container-Neubauten sofort erkennen.
- **`location /_next/static/`:** `Cache-Control: public, max-age=31536000, immutable` – aggressives Caching für gehashte Build-Assets.
- **`location /`:** `try_files $uri $uri.html $uri/ /index.html;` – sauberes Routing für statische Unterseiten wie `/impressum`.
- **`gzip on`:** Komprimierung für HTML, CSS, JS, JSON und SVG ab `1024` Bytes.

Bei Betrieb hinter einem externen Reverse Proxy (z. B. Traefik, Caddy, Nginx Proxy Manager) kann Port `3003` (`HTTP`) intern weitergeleitet werden; `Upgrade`/`HTTPS`-Umleitung und TLS übernimmt dann der Proxy.

---

## 5. Cloud-Deployment als statische Website auf AWS S3 & CloudFront

Da `npm run build` mit `output: "export"` ein reines statisches Artefaktverzeichnis (`out/`) ohne Node.js-Server erzeugt, lässt sich **OpenWebFTMS** ideal serverlos über **Amazon S3** (als privates Origin-Bucket) und **Amazon CloudFront** (HTTPS, CDN, Komprimierung und Clean-URL-Rewrite) veröffentlichen.

### Voraussetzungen
- AWS-Konto und konfigurierte **AWS CLI v2** (`aws configure`)
- Für eine eigene Domain (z. B. `training.example.org`):
  - **ACM-Zertifikat** zwingend in der Region **`us-east-1` (N. Virginia)** ausgestellt (CloudFront-Anforderung)
  - DNS-Eintrag (z. B. Route 53 Alias `A`/`AAAA` auf die CloudFront-Distribution)
- Alternativ stellt CloudFront automatisch `https://<distribution-id>.cloudfront.net` inklusive gültigem TLS-Zertifikat bereit (**HTTPS** ist für Web Bluetooth, Wake Lock und Service Worker zwingend erforderlich).

### Schritt 1: Statisches Export-Paket (`out/`) bauen
```bash
npm ci
npm run verify   # Typecheck, Lint, Tests und `next build` -> erzeugt `out/`
```
Im Ordner `out/` liegen anschließend u. a. `index.html`, `anleitung.html`, `impressum.html`, `404.html`, `manifest.webmanifest`, `sw.js`, `icon.svg` sowie die gehashten Assets unter `out/_next/static/`.

### Schritt 2: Privates S3-Bucket erstellen & PWA-konform synchronisieren
Verwende **kein** öffentliches S3 Static Website Hosting, sondern ein **privates S3-Bucket** (alle *Block Public Access*-Optionen aktiviert), auf das ausschließlich CloudFront per **Origin Access Control (OAC)** zugreift:

```bash
export AWS_REGION="eu-central-1"
export S3_BUCKET="openwebftms-static-prod"

# 1. Privates Bucket anlegen
aws s3api create-bucket \
  --bucket "$S3_BUCKET" \
  --region "$AWS_REGION" \
  --create-bucket-configuration LocationConstraint="$AWS_REGION"

aws s3api put-public-access-block \
  --bucket "$S3_BUCKET" \
  --public-access-block-configuration \
  "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

# 2. Gehashte Next.js-Assets mit langem Cache (immutable) hochladen
aws s3 sync out/_next/static "s3://$S3_BUCKET/_next/static" \
  --delete \
  --cache-control "public, max-age=31536000, immutable"

# 3. Restliche statische Dateien ohne immutable-Cache hochladen
aws s3 sync out "s3://$S3_BUCKET" \
  --delete \
  --exclude "_next/static/*" \
  --exclude "sw.js" \
  --exclude "manifest.webmanifest" \
  --cache-control "public, max-age=0, must-revalidate"

# 4. Service Worker & Web App Manifest mit exaktem Content-Type und Revalidierung
aws s3 cp out/sw.js "s3://$S3_BUCKET/sw.js" \
  --content-type "application/javascript; charset=utf-8" \
  --cache-control "no-cache, no-store, must-revalidate"

aws s3 cp out/manifest.webmanifest "s3://$S3_BUCKET/manifest.webmanifest" \
  --content-type "application/manifest+json; charset=utf-8" \
  --cache-control "public, max-age=0, must-revalidate"
```

### Schritt 3: CloudFront-Distribution mit OAC & Clean-URLs einrichten
1. **Origin anlegen:**
   - Origin Domain: REST-Endpoint des S3-Buckets (`<bucket>.s3.<region>.amazonaws.com`, **nicht** das `s3-website`-Endpoint-Format).
   - **Origin Access:** *Origin access control settings (recommended)* → neue OAC erstellen (`Sign requests: Always`).
   - Die von CloudFront angezeigte **S3-Bucket-Policy** (`Service: cloudfront.amazonaws.com` mit `AWS:SourceArn` der Distribution) in den S3-Bucket-Berechtigungen speichern.
2. **HTTPS, Kompression & Root-Objekt:**
   - **Viewer Protocol Policy:** `Redirect HTTP to HTTPS`
   - **Compress objects automatically:** `Yes` (liefert automatisch Gzip/Brotli aus)
   - **Default Root Object:** `index.html`
   - Optional unter *Alternate domain name (CNAME)* die eigene Domain plus das ACM-Zertifikat (`us-east-1`) hinterlegen.
3. **Cache-Behaviors für PWA & Next.js Assets:**
   - **`/_next/static/*`:** Cache Policy `CachingOptimized` (nutzt `max-age=31536000, immutable`).
   - **`/sw.js`:** Cache Policy `CachingDisabled` (damit `no-cache, no-store, must-revalidate` direkt durchgereicht wird und Clients Service-Worker-Updates sofort erhalten).
   - **`Default (*)`:** Cache Policy `UseOriginCacheControlHeaders` (oder eigene Policy mit `Min TTL = 0`, sodass HTML-Seiten sofort nach Invalidierung aktuell bleiben).
4. **CloudFront Function (`viewer-request`) für statische Unterseiten (`/anleitung`, `/impressum`):**
   Da Next.js mit `output: "export"` Unterseiten als `anleitung.html` bzw. `impressum.html` ablegt und ein privater S3-OAC-Origin keine automatische `.html`-Auflösung durchführt, folgende **CloudFront Function** (`cloudfront-js-2.0`) auf `Viewer request` im Default-Behavior verknüpfen:

   ```javascript
   function handler(event) {
     var request = event.request;
     var uri = request.uri;

     if (uri.endsWith("/")) {
       request.uri += "index.html";
     } else if (!uri.includes(".")) {
       request.uri += ".html";
     }

     return request;
   }
   ```
5. **Fehlerseiten & Sicherheitsheader:**
   - **Custom Error Responses:** HTTP `403` und `404` (falls ein unbekannter Pfad auf S3 trifft) optional auf `/404.html` mit Response-Code `404` mappen.
   - **Response Headers Policy (Wichtig für Web Bluetooth):** Wenn eigene Sicherheitsheader (`Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) gesetzt werden, darf eine etwaige `Permissions-Policy` **`bluetooth` nicht deaktivieren** (also z. B. `bluetooth=(self)` erlauben oder weglassen).

### Schritt 4: Updates & CloudFront-Invalidierung (auch für CI/CD)
Nach jeder Codeänderung oder neuen `.zwo`-Workouts in `workouts/` neu bauen, nach S3 synchronisieren und die Einstiegs-/PWA-Pfade invalidieren:

```bash
npm run verify
# (Sync-Befehle aus Schritt 2 wiederholen)
aws cloudfront create-invalidation \
  --distribution-id "$CLOUDFRONT_DIST_ID" \
  --paths "/" "/anleitung" "/impressum" "/sw.js" "/manifest.webmanifest" "/*.html"
```

> **Automatisierung über GitHub Actions:** Für automatische Deployments bei Push auf `main` empfiehlt sich eine AWS IAM OIDC-Rolle mit minimalen Rechten (`s3:PutObject`, `s3:DeleteObject`, `s3:ListBucket` auf dem Ziel-Bucket sowie `cloudfront:CreateInvalidation` auf der Distribution).

---

## 6. Cloud-Deployment als statische Website auf Google Cloud (GCP)

Auch auf der **Google Cloud Platform (GCP)** lässt sich das statische Next.js-Exportverzeichnis `out/` vollständig serverlos mit HTTPS, globalem Caching und Clean-URLs betreiben. Dafür stehen zwei etablierte Varianten bereit:
- **Variante A (Cloud-nativ / CLI):** **Google Cloud Storage** als Backend Bucket hinter einem **Global External Application Load Balancer** mit **Cloud CDN** und automatisch verwaltetem **Google-managed SSL-Zertifikat**.
- **Variante B (Schnellstart):** **Firebase Hosting** (nutzt intern Google Cloud CDN, automatisches TLS und native `cleanUrls`-Unterstützung).

### Variante A: Cloud Storage + Application Load Balancer + Cloud CDN

#### Voraussetzungen
- GCP-Projekt mit aktivierter Abrechnung und installierter **Google Cloud CLI (`gcloud`)**
- Aktivierte APIs (`storage.googleapis.com`, `compute.googleapis.com`)
- Eigene Domain (z. B. `training.example.org`), deren DNS `A`-Eintrag auf die reservierte globale Load-Balancer-IP zeigt (**HTTPS** ist für Web Bluetooth, Wake Lock und Service Worker Pflicht)

#### Schritt 1: Statisches Export-Paket (`out/`) bauen
```bash
npm ci
npm run verify   # Erzeugt das vollständige statische Verzeichnis `out/`
```

#### Schritt 2: Cloud Storage Bucket konfigurieren & PWA-konform synchronisieren
Zunächst werden die Haupt-Dateien synchronisiert und anschließend die endungslosen Next.js-Routen (`/anleitung`, `/impressum`), der Service Worker (`/sw.js`) sowie das Manifest (`/manifest.webmanifest`) mit expliziten Header-Metadaten hochgeladen (in dieser Reihenfolge, damit `--delete-unmatched-destination-objects` die Zusatzpfade nicht entfernt):

```bash
export GCP_PROJECT="mein-openwebftms-projekt"
export GCP_REGION="EUROPE-WEST3"
export GCS_BUCKET="openwebftms-static-prod"

gcloud config set project "$GCP_PROJECT"

# 1. Bucket mit einheitlichem Bucket-Level-Zugriff anlegen und Index-/404-Routing aktivieren
gcloud storage buckets create "gs://$GCS_BUCKET" \
  --location="$GCP_REGION" \
  --uniform-bucket-level-access

gcloud storage buckets update "gs://$GCS_BUCKET" \
  --web-main-page-suffix=index.html \
  --web-error-page=404.html

# Lesezugriff für das Backend Bucket über Cloud CDN freigeben
gcloud storage buckets add-iam-policy-binding "gs://$GCS_BUCKET" \
  --member="allUsers" \
  --role="roles/storage.objectViewer"

# 2. Gehashte Next.js-Assets mit langem Cache (immutable) synchronisieren
gcloud storage rsync out/_next/static "gs://$GCS_BUCKET/_next/static" \
  --recursive \
  --delete-unmatched-destination-objects \
  --cache-control="public, max-age=31536000, immutable"

# 3. Übrige statische Dateien ohne immutable-Cache synchronisieren
gcloud storage rsync out "gs://$GCS_BUCKET" \
  --recursive \
  --delete-unmatched-destination-objects \
  --exclude="^_next/static/.*|^sw\.js$|^manifest\.webmanifest$|^anleitung$|^impressum$" \
  --cache-control="public, max-age=0, must-revalidate"

# 4. Endungslose Next.js-Routen direkt als HTML unter /anleitung und /impressum ablegen
gcloud storage cp out/anleitung.html "gs://$GCS_BUCKET/anleitung" \
  --content-type="text/html; charset=utf-8" \
  --cache-control="public, max-age=0, must-revalidate"

gcloud storage cp out/impressum.html "gs://$GCS_BUCKET/impressum" \
  --content-type="text/html; charset=utf-8" \
  --cache-control="public, max-age=0, must-revalidate"

# 5. Service Worker & Web App Manifest mit korrektem MIME-Type und Revalidierung hochladen
gcloud storage cp out/sw.js "gs://$GCS_BUCKET/sw.js" \
  --content-type="application/javascript; charset=utf-8" \
  --cache-control="no-cache, no-store, must-revalidate"

gcloud storage cp out/manifest.webmanifest "gs://$GCS_BUCKET/manifest.webmanifest" \
  --content-type="application/manifest+json; charset=utf-8" \
  --cache-control="public, max-age=0, must-revalidate"
```

#### Schritt 3: Global External Application Load Balancer, Cloud CDN & SSL einrichten
Cloud CDN muss mit `--cache-mode=USE_ORIGIN_HEADERS` betrieben werden, damit `no-cache, no-store, must-revalidate` von `/sw.js` nicht überschrieben wird:

```bash
export DOMAIN="training.example.org"

# 1. Globale statische IPv4-Adresse reservieren (Wert danach im DNS als A-Record setzen)
gcloud compute addresses create openwebftms-ip --ip-version=IPV4 --global
gcloud compute addresses describe openwebftms-ip --global --format="value(address)"

# 2. Backend Bucket mit Cloud CDN anlegen
gcloud compute backend-buckets create openwebftms-backend \
  --gcs-bucket-name="$GCS_BUCKET" \
  --enable-cdn \
  --cache-mode=USE_ORIGIN_HEADERS

# 3. URL Map, Google-managed SSL-Zertifikat, HTTPS Proxy und Forwarding Rule (Port 443)
gcloud compute url-maps create openwebftms-https-lb \
  --default-backend-bucket=openwebftms-backend

gcloud compute ssl-certificates create openwebftms-cert \
  --domains="$DOMAIN" \
  --global

gcloud compute target-https-proxies create openwebftms-https-proxy \
  --url-map=openwebftms-https-lb \
  --ssl-certificates=openwebftms-cert

gcloud compute forwarding-rules create openwebftms-https-rule \
  --load-balancing-scheme=EXTERNAL_MANAGED \
  --network-tier=PREMIUM \
  --address=openwebftms-ip \
  --global \
  --target-https-proxy=openwebftms-https-proxy \
  --ports=443
```

> **Hinweise für den Produktivbetrieb:**
> - **HTTP → HTTPS-Weiterleitung:** Über eine zusätzliche URL Map mit `defaultUrlRedirect.httpsRedirect=True`, einen Target HTTP Proxy und eine Forwarding Rule auf Port `80` lassen sich unverschlüsselte Aufrufe automatisch auf HTTPS umleiten.
> - **Sicherheitsheader & Web Bluetooth:** Wenn auf dem Backend Bucket `--custom-response-headers` (z. B. `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`) ergänzt werden, darf eine optionale `Permissions-Policy` **`bluetooth` nicht deaktivieren** (`bluetooth=(self)` erlauben oder weglassen).
> - **SSL-Aktivierung prüfen:** Nach Setzen des DNS-`A`-Eintrags wechselt `gcloud compute ssl-certificates describe openwebftms-cert --global` nach einigen Minuten in den Status `ACTIVE`.

#### Schritt 4: Updates & Cloud CDN Cache-Invalidierung
Nach erneuter Synchronisierung über Schritt 2 den Cloud-CDN-Cache gezielt leeren:
```bash
gcloud compute url-maps invalidate-cdn-cache openwebftms-https-lb \
  --path="/*" \
  --async
```

> **Automatisierung über GitHub Actions:** Über **Workload Identity Federation** (`google-github-actions/auth`) und einen dedizierten Service Account (Rollen `roles/storage.objectAdmin` auf dem Bucket + `roles/compute.loadBalancerAdmin` bzw. eng gefasste Custom Role für `compute.urlMaps.invalidateCache`) erfolgt das Deployment ohne langlebige JSON-Keys.

### Variante B: Firebase Hosting (Google Cloud ohne Load-Balancer-Konfiguration)
Falls im GCP-Projekt bereits Firebase genutzt wird, liefert **Firebase Hosting** direkt HTTPS, globales CDN und `cleanUrls` über eine minimale `firebase.json`:

```json
{
  "hosting": {
    "public": "out",
    "cleanUrls": true,
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "headers": [
      {
        "source": "/sw.js",
        "headers": [{ "key": "Cache-Control", "value": "no-cache, no-store, must-revalidate" }]
      },
      {
        "source": "/_next/static/**",
        "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
      }
    ]
  }
}
```
Bereitstellung nach `npm run verify`:
```bash
firebase deploy --only hosting
```

---

## 7. Pflichtangaben vor öffentlicher Bereitstellung (Impressum & Lizenz)

Vor einer öffentlichen Bereitstellung müssen die Betreiber-Platzhalter in folgenden Dateien angepasst und das Image neu gebaut werden:
1. [src/presentation/components/ImpressumView.tsx](../src/presentation/components/ImpressumView.tsx): Name/Organisation, Anschrift (§ 5 DDG / § 18 Abs. 2 MStV), Kontakt-E-Mail und Repository-Link.
2. [LICENSE](../LICENSE) und [CLA.md](../CLA.md): Name/Organisation des Projekt-Maintainers.
3. Optional in [LICENSE](../LICENSE): Den vollständigen englischen FSF-Vertragstext der GNU AGPLv3 beilegen, falls nicht nur per Link (`https://www.gnu.org/licenses/agpl-3.0.txt`) referenziert werden soll.

---

## 8. Standard-Workouts ohne Codeänderungen pflegen (`workouts/`)

Weitere Standard-Workouts können Administratoren ohne Anpassung des Anwendungscodes bereitstellen:
1. Beliebige `.zwo`-Dateien (auch in Unterordnern) in den Projektordner [workouts/](../workouts/) kopieren.
2. Container bzw. Build neu erzeugen:
   ```bash
   docker compose up -d --build
   ```
3. Beim statischen Next.js-Build liest `BundledZwoWorkoutLoader` alle `.zwo`-Dateien ein und bündelt sie offline-fähig in die PWA. Ungültige `.zwo`-Dateien werden geloggt und übersprungen, ohne den Build abzubrechen.

---

## 9. Wartung, Updates & Sicherheit (`Spec 011`)

### Automatisierte Wartung (GitHub / CI)
- **[.github/dependabot.yml](../.github/dependabot.yml):** Erstellt wöchentlich Pull Requests für `npm`-Pakete, `docker`-Basis-Images (`node`/`nginx`) und `github-actions`.
- **[.github/workflows/ci-verify.yml](../.github/workflows/ci-verify.yml):** Verifiziert jeden Push/PR mittels `npm ci`, `npm run deps:audit`, `npm run verify` und `docker build --pull`.
- **[.github/workflows/dependency-maintenance.yml](../.github/workflows/dependency-maintenance.yml):** Wöchentlicher Audit- und Outdated-Statusbericht.

### Manuelle Update- & Security-Prüfung auf dem Host
```bash
npm run deps:check    # Veraltete Pakete und npm audit anzeigen
npm run deps:update   # Kompatible Updates + npm audit fix + npm run verify
docker compose build --pull --no-cache
docker compose up -d
```

### Datensicherung & Datenschutz
- **Serverseitig:** Keine Benutzerdatenbank – es fallen keine serverseitigen Trainings-Backups an. Gesichert werden müssen lediglich ggf. angepasste `./certs/*.pem`, eigene `workouts/*.zwo` sowie die angepasste Impressums-Datei.
- **Clientseitig:** Endanwender können Fahrten jederzeit als `.tcx` oder `.csv` aus der Trainingshistorie exportieren.
