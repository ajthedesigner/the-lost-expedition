#!/bin/sh
# Bakes sheets in parallel, 6 at a time: sh tools/bake/run.sh <workdir> [names...]   (no names = everything), then packs them.
cd "$(dirname "$0")"; W="$1"; mkdir -p "$W"; shift; [ $# = 0 ] && set -- 0 1 2 3 4 5 6 7 8 9 10 11 bark litter stone moss wood
for i in "$@"; do case $i in [0-9]*) echo leaves.mjs $i;; *) echo tiles.mjs $i;; esac; done | xargs -P 6 -L1 sh -c 'node $0 $1 "'"$W"'"'
node pack.mjs "$W" ../../../engine-repos ../../assets/pbr
