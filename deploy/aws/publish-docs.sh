#!/usr/bin/env bash
# Uploads the user guide, the walkthrough video and the landing page to the docs bucket
# under /mobile_app/, then clears the CloudFront cache for that path.
#
# Usage (from the repo root, AWS CLI signed in):
#   bash deploy/aws/publish-docs.sh <stack-name>        # reads bucket and distribution from the stack
#   bash deploy/aws/publish-docs.sh <bucket> <distribution-id>
set -euo pipefail

cd "$(dirname "$0")/../.."
PREFIX=mobile_app

if [ $# -eq 1 ]; then
  out() { aws cloudformation describe-stacks --stack-name "$1" --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue" --output text; }
  BUCKET=$(out "$1" BucketName)
  DIST=$(out "$1" DistributionId)
elif [ $# -eq 2 ]; then
  BUCKET=$1
  DIST=$2
else
  echo "usage: $0 <stack-name> | <bucket> <distribution-id>" >&2
  exit 1
fi

echo "Publishing to s3://$BUCKET/$PREFIX/ (distribution $DIST)"

aws s3 cp deploy/aws/landing/index.html "s3://$BUCKET/$PREFIX/index.html" \
  --content-type "text/html; charset=utf-8" --cache-control "max-age=300"

aws s3 sync docs/user-guide "s3://$BUCKET/$PREFIX/user-guide/" --delete --cache-control "max-age=300"

aws s3 sync docs/video "s3://$BUCKET/$PREFIX/video/" --delete --cache-control "max-age=3600" \
  --exclude "*.srt" --exclude "*.vtt" --exclude "*.md"
aws s3 cp docs/video/mobile_app-walkthrough.srt "s3://$BUCKET/$PREFIX/video/" --content-type "text/plain; charset=utf-8"
aws s3 cp docs/video/mobile_app-walkthrough.vtt "s3://$BUCKET/$PREFIX/video/" --content-type "text/vtt; charset=utf-8"
aws s3 cp docs/video/narration-script.md "s3://$BUCKET/$PREFIX/video/" --content-type "text/markdown; charset=utf-8"

aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/$PREFIX/*" --query "Invalidation.Id" --output text

DOMAIN=$(aws cloudfront get-distribution --id "$DIST" --query "Distribution.DomainName" --output text)
echo "Done: https://$DOMAIN/$PREFIX/"
