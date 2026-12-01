#!/bin/zsh
set -e
cd -- "${0:A:h}"
if curl --noproxy '*' -fsS http://127.0.0.1:8767/api/workbench >/dev/null 2>&1; then
  open 'http://127.0.0.1:8767'
  exit
fi
(sleep 1; open 'http://127.0.0.1:8767') &
exec python3 run.py
