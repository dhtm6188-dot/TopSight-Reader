#!/bin/zsh
cd "$(dirname "$0")"
exec python3 -B serve.py --ask-key
