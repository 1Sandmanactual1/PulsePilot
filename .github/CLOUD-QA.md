# PulsePilot cloud web validation

This branch is QA-only. Vercel automatic deploys are disabled for it. GitHub Actions runs the standard Linux job with read-only repository access and no project secrets. It checks TypeScript, stages the public import assets and builds the web export. It does not publish, generate the production USDA database, run authenticated workflows or run on a personal PC.

Base application code: 48db00b87202765a04d76e691c7e204e27412cf8. Keep this branch separate from production; review a new base and the branch's no-deploy guard before future updates.
