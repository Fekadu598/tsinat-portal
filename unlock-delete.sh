#!/bin/bash

BASE_URL="http://127.0.0.1:3000"
PASSCODE='FH#2026!'

# 1. Token retrieval
TOKEN=$(curl -s -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"accountId\":\"acc-chair\",\"password\":\"$PASSCODE\",\"targetType\":\"oversight\",\"targetKey\":\"chairperson\",\"expectedRole\":\"CHAIRPERSON\"}" \
  | jq -r '.token // .accessToken // empty')

if [ -z "$TOKEN" ]; then
  echo "❌ Token retrieval failed"
  exit 1
fi
echo "✅ Token obtained"

# 2. Family ID detection for ህዳሴ
FAMILY_ID=$(curl -s "$BASE_URL/api/workspace" \
  -H "Authorization: Bearer $TOKEN" \
  | jq -r '(.families // [])[] | select(((.name // "") + " " + (.displayName // "") + " " + (.title // "")) | test("ሕዳሴ|hidase|hidasse"; "i")) | .id // .familyId // empty' \
  | head -n 1)

FAMILY_ID=${FAMILY_ID:-1}
echo "📌 Family ID: $FAMILY_ID"

# 3. Unlock and delete slots 1-3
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

# 4. Verification
echo "🔍 Checking remaining familyMeetingMinutes..."
curl -s "$BASE_URL/api/workspace" \
  -H "Authorization: Bearer $TOKEN" | jq '.familyMeetingMinutes'