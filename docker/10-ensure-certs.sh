#!/bin/sh
set -eu

RUNTIME_CERTS_DIR="/run/nginx-certs"
MOUNTED_CERTS_DIR="/etc/nginx/certs"

mkdir -p "$RUNTIME_CERTS_DIR"

if [ -s "$MOUNTED_CERTS_DIR/fullchain.pem" ] && [ -s "$MOUNTED_CERTS_DIR/privkey.pem" ]; then
  cp "$MOUNTED_CERTS_DIR/fullchain.pem" "$RUNTIME_CERTS_DIR/fullchain.pem"
  cp "$MOUNTED_CERTS_DIR/privkey.pem" "$RUNTIME_CERTS_DIR/privkey.pem"
else
  echo "[web-ftms] Keine Zertifikate unter $MOUNTED_CERTS_DIR gefunden – erzeuge selbstsigniertes TLS-Zertifikat für lokalen HTTPS-Betrieb."
  openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -keyout "$RUNTIME_CERTS_DIR/privkey.pem" \
    -out "$RUNTIME_CERTS_DIR/fullchain.pem" \
    -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"
fi
