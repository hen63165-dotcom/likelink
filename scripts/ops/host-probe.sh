#!/usr/bin/env bash
# An outside look from a GitHub runner: every address with curl, redirects NOT followed, status and Location printed.
# Read only. Usage: scripts/ops/host-probe.sh
set -u
UA="Mozilla/5.0 (compatible; LikeLinkHostProbe/1.0)"
probe() { # method url [body]
  local m="$1" u="$2" b="${3:-}" out
  if [ -n "$b" ]; then out=$(curl -sS -o /tmp/probe-body -w "%{http_code}|%{redirect_url}|%{time_total}" -A "$UA" -X "$m" -H 'content-type: application/json' --data "$b" "$u" 2>&1)
  else out=$(curl -sS -o /tmp/probe-body -w "%{http_code}|%{redirect_url}|%{time_total}" -A "$UA" -X "$m" "$u" 2>&1); fi
  printf '%-5s %-60s %s | %s\n' "$m" "$u" "$out" "$(head -c 160 /tmp/probe-body | tr '\n' ' ')"
}
for h in https://likelink.ai https://www.likelink.ai https://likelink2.vercel.app; do
  for p in / /keys /api-keys /magic /v2 /radar /.well-known/mcp-registry-auth /robots.txt /sitemap.xml /admin /v2-account /k/Zi86ZuVU; do probe GET "$h$p"; done
  probe GET "$h/mcp"
  probe POST "$h/mcp" '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
done
for p in / /keys /api-keys /v2 /magic; do printf 'canonical %-40s %s\n' "https://likelink.ai$p" "$(curl -sS -A "$UA" "https://likelink.ai$p" | grep -o '<link rel="canonical"[^>]*>' | head -1) $(curl -sS -A "$UA" "https://likelink.ai$p" | grep -o '<title>[^<]*</title>' | head -1)"; done
echo "=== RAW 1: curl -sI https://likelink2.vercel.app/"; curl -sI https://likelink2.vercel.app/ | grep -iE "^(HTTP|location)"
echo "=== RAW 2: curl -sI https://likelink.ai/keys"; curl -sI https://likelink.ai/keys | grep -iE "^(HTTP|location|content-type)"
echo "=== RAW 3: tools/list"; curl -s -X POST https://likelink.ai/mcp -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'; echo
echo "=== RAW 4: home first paint"; curl -s https://likelink.ai/ | grep -o 'href="/api-keys"\|₪149\|LikeLink2\|likelink2.vercel.app' | sort | uniq -c
