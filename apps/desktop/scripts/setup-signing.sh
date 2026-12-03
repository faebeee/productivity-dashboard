#!/usr/bin/env bash
# Creates a self-signed code-signing certificate in the login keychain (once).
#
# Why: an unsigned (ad-hoc) build's identity is the hash of its binary, which
# changes with every build. The Keychain only lets the build that created an
# item read it, so each new build lost access to the encryption keys (and so
# to the OAuth client secrets, LLM keys and tokens they protect). Signed with
# this certificate, every build has the same identity and keeps access.
#
# Prints the certificate's SHA-1, which `codesign --sign` accepts.
set -euo pipefail

NAME="${SIGNING_IDENTITY_NAME:-Productivity Dashboard Local Signing}"
KEYCHAIN="$HOME/Library/Keychains/login.keychain-db"

find_hash() {
	# Not -v: a self-signed certificate isn't "trusted", codesign uses it anyway.
	security find-identity -p codesigning "$KEYCHAIN" 2>/dev/null |
		awk -v name="\"$NAME\"" 'index($0, name) { print $2; exit }'
}

hash="$(find_hash)"
if [[ -n "$hash" ]]; then
	echo "$hash"
	exit 0
fi

echo "==> Creating the code-signing certificate \"$NAME\" in your login keychain" >&2
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cat >"$tmp/cert.cnf" <<EOF
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = $NAME
[ext]
basicConstraints = critical, CA:false
keyUsage = critical, digitalSignature
extendedKeyUsage = critical, codeSigning
EOF

# macOS's own openssl (LibreSSL) writes a PKCS#12 that `security` can import.
/usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
	-config "$tmp/cert.cnf" -keyout "$tmp/key.pem" -out "$tmp/cert.pem" 2>/dev/null
pass="$(/usr/bin/openssl rand -hex 16)"
/usr/bin/openssl pkcs12 -export -inkey "$tmp/key.pem" -in "$tmp/cert.pem" \
	-name "$NAME" -passout "pass:$pass" -out "$tmp/identity.p12"
# -T: codesign may use the private key without asking.
security import "$tmp/identity.p12" -k "$KEYCHAIN" -P "$pass" \
	-T /usr/bin/codesign >/dev/null

hash="$(find_hash)"
[[ -n "$hash" ]] || { echo "Could not create the signing certificate" >&2; exit 1; }
echo "$hash"
