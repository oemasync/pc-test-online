#!/usr/bin/env bash
# Generate a self-signed dev certificate so the app can be tested over HTTPS
# on localhost and on the LAN (https://192.168.1.68:5173). Browsers only expose
# camera, microphone, motion sensors, clipboard and other secure-context APIs on
# HTTPS (or localhost), so plain http over a LAN IP cannot run those tests.
#
#   ./scripts/dev-cert.sh                                  # .certs/dev-cert.pem + .certs/dev-key.pem
#   ./scripts/dev-cert.sh 192.168.1.68 mybox.lan           # extra SANs
#   ./scripts/dev-cert.sh --out /tmp/certs 192.168.1.68    # write somewhere else
#   ./scripts/dev-cert.sh --force                          # overwrite existing files
#
# The certificate is self-signed and must never be committed: .certs/ is ignored.
set -euo pipefail

CN="pc-test-online dev"
DAYS=825
OUT_DIR=".certs"
FORCE=0
HOSTS=()

usage() {
    cat <<'EOF'
Usage: dev-cert.sh [--force] [--out <dir>] [host|ip ...]

Writes <dir>/dev-cert.pem and <dir>/dev-key.pem (default dir: .certs).
The certificate always covers localhost, 127.0.0.1 and ::1; every extra
argument is added as a subjectAltName (DNS name, or IP when it parses as one).

  --force        overwrite an existing cert/key pair
  --out <dir>    write into <dir> instead of .certs
  -h, --help     show this help
EOF
}

if ! command -v openssl >/dev/null 2>&1; then
    echo "error: openssl is required to generate the dev certificate but was not found on PATH." >&2
    echo "       Install it (Debian/Ubuntu: sudo apt install openssl) and run this again." >&2
    exit 1
fi

while [ $# -gt 0 ]; do
    case "$1" in
        --force)
            FORCE=1
            ;;
        --out)
            if [ $# -lt 2 ]; then
                echo "error: --out needs a directory argument" >&2
                exit 2
            fi
            OUT_DIR="$2"
            shift
            ;;
        --out=*)
            OUT_DIR="${1#--out=}"
            ;;
        -h | --help)
            usage
            exit 0
            ;;
        --)
            shift
            HOSTS+=("$@")
            break
            ;;
        -*)
            echo "error: unknown option '$1'" >&2
            usage >&2
            exit 2
            ;;
        *)
            HOSTS+=("$1")
            ;;
    esac
    shift
done

CERT_PATH="$OUT_DIR/dev-cert.pem"
KEY_PATH="$OUT_DIR/dev-key.pem"

if [ -e "$CERT_PATH" ] || [ -e "$KEY_PATH" ]; then
    if [ "$FORCE" -ne 1 ]; then
        echo "error: $CERT_PATH or $KEY_PATH already exists." >&2
        echo "       Pass --force to overwrite, or --out <dir> to write elsewhere." >&2
        exit 1
    fi
fi

# localhost / 127.0.0.1 / ::1 are always present, so an extra host that repeats
# one of them (or an earlier argument) is dropped instead of duplicated.
DNS_NAMES=()
IP_ADDRS=()
seen=" localhost 127.0.0.1 ::1 "
for host in ${HOSTS[@]+"${HOSTS[@]}"}; do
    [ -z "$host" ] && continue
    case "$seen" in
        *" $host "*) continue ;;
    esac
    seen="$seen$host "
    if [[ "$host" == *:* ]]; then
        # IPv6 literal (contains a colon).
        IP_ADDRS+=("$host")
    elif [[ "$host" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]]; then
        IP_ADDRS+=("$host")
    else
        DNS_NAMES+=("$host")
    fi
done

mkdir -p "$OUT_DIR"

TMP_CONF="$(mktemp)"
trap 'rm -f "$TMP_CONF"' EXIT

{
    echo "[req]"
    echo "prompt = no"
    echo "distinguished_name = dn"
    echo "x509_extensions = v3"
    echo "[dn]"
    echo "CN = $CN"
    echo "[v3]"
    echo "basicConstraints = critical,CA:FALSE"
    echo "keyUsage = critical,digitalSignature,keyEncipherment"
    echo "extendedKeyUsage = serverAuth"
    echo "subjectAltName = @alt_names"
    echo "[alt_names]"
    n=0
    n=$((n + 1))
    echo "DNS.$n = localhost"
    n=$((n + 1))
    echo "IP.$n = 127.0.0.1"
    n=$((n + 1))
    echo "IP.$n = ::1"
    for name in ${DNS_NAMES[@]+"${DNS_NAMES[@]}"}; do
        n=$((n + 1))
        echo "DNS.$n = $name"
    done
    for addr in ${IP_ADDRS[@]+"${IP_ADDRS[@]}"}; do
        n=$((n + 1))
        echo "IP.$n = $addr"
    done
} >"$TMP_CONF"

openssl req -x509 -newkey rsa:2048 -sha256 -days "$DAYS" -nodes \
    -keyout "$KEY_PATH" -out "$CERT_PATH" -config "$TMP_CONF" >/dev/null 2>&1

chmod 600 "$KEY_PATH"
chmod 644 "$CERT_PATH"

echo "wrote $CERT_PATH"
echo "wrote $KEY_PATH"
echo "valid for $DAYS days, CN=$CN"
openssl x509 -in "$CERT_PATH" -noout -ext subjectAltName | sed 's/^/  /'
