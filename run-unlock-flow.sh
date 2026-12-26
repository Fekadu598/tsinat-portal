#!/bin/bash
BASE_URL="http://127.0.0.1:3000"
FAMILY_ID=1

TOKEN=$(curl -s -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"accountId":"acc-chair","password":"W12#Ch2026!","targetType":"oversight","targetKey":"chairperson","expectedRole":"CHAIRPERSON"}' | jq -r '.token // .accessToken // empty')

if [ -z "$TOKEN" ]; then
  echo "❌ Token retrieval failed"
  exit 1
fi
echo "✅ Token obtained"

for slot in 1 2 3; do
  echo "🔓 Unlocking slot $slot..."
  curl -s -X PATCH "$BASE_URL/api/families/$FAMILY_ID/meeting-minutes/$slot/review" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d '{"secure": false}' | jq .

  echo "🗑️ Deleting slot $slot..."
  curl -s -X DELETE "$BASE_URL/api/families/$FAMILY_ID/meeting-minutes/$slot" \
    -H "Authorization: Bearer $TOKEN" | jq .
done

echo "🔍 Checking remaining familyMeetingMinutes..."
curl -s "$BASE_URL/api/workspace" \
  -H "Authorization: Bearer $TOKEN" | jq '.familyMeetingMinutes'