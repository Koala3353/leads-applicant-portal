#!/bin/bash
# Renders everything the page plays into film/out/. Needs Google Chrome, node, ffmpeg, python3 + numpy.   bash build.sh
set -e; cd "$(dirname "$0")"; mkdir -p out; T=$(mktemp -d)
python3 sound.py "$T/film.wav"; python3 sound.py "$T/calm.wav" calm
for n in room home; do python3 sound.py "$T/$n.wav" $n; ffmpeg -v error -y -i "$T/$n.wav" -c:a aac -b:a 80k -movflags +faststart out/$n.m4a; done   # under the form; when the letter lands
[ "$1" = music ] && { for n in tall wide; do ffmpeg -v error -y -i out/$n.mp4 -i "$T/film.wav" -map 0:v -map 1:a -c:v copy -af loudnorm=I=-16:TP=-1.5:LRA=14 -ar 48000 -c:a aac -b:a 96k -movflags +faststart "$T/$n.mp4"; mv "$T/$n.mp4" out/$n.mp4
  ffmpeg -v error -y -i out/$n-calm.mp4 -i "$T/calm.wav" -map 0:v -map 1:a -c:v copy -af volume=-6dB,afade=t=out:st=12:d=2 -t 14.2 -ar 48000 -c:a aac -b:a 96k -movflags +faststart "$T/$n.mp4"; mv "$T/$n.mp4" out/$n-calm.mp4; done; exit; }   # bash build.sh music = new music, same pictures
V="-c:v libx264 -preset veryslow -pix_fmt yuv420p -color_primaries bt709 -color_trc bt709 -colorspace bt709 -movflags +faststart"; A="-ar 48000 -c:a aac -b:a 96k"
one() { # name  render size  final size  crf
  node render.js $2 $3 "$T/$1.mp4" 30 0 18
  ffmpeg -v error -y -i "$T/$1.mp4" -i "$T/film.wav" -vf "fps=24,scale=$4:flags=area:out_color_matrix=bt709" $V -crf $5 -af loudnorm=I=-16:TP=-1.5:LRA=14 $A out/$1.mp4
  ffmpeg -v error -y -i "$T/$1.mp4" -frames:v 1 -vf scale=$4 -q:v 8 out/$1.jpg
  # reduced motion: five still pictures that dissolve into each other
  local i=0 in=""; for t in 3.2 7.9 10.25 16.9 18.7; do node render.js $2 $3 "$T/$1$i.png" times=$t sw=${4%:*} caps=0; in="$in -loop 1 -t 4 -i $T/$1$i.png"; i=$((i+1)); done
  ffmpeg -v error -y $in -i "$T/calm.wav" -filter_complex "[0]fps=24,format=yuv420p[a];[1]fps=24,format=yuv420p[b];[2]fps=24,format=yuv420p[c];[3]fps=24,format=yuv420p[d];[4]fps=24,format=yuv420p[e];[a][b]xfade=duration=0.8:offset=3.2[x];[x][c]xfade=duration=0.8:offset=6.4[y];[y][d]xfade=duration=0.8:offset=9.6[z];[z][e]xfade=duration=0.8:offset=12.8[v];[5]volume=-6dB,afade=t=out:st=12:d=2[s]" -map "[v]" -map "[s]" -t 14.2 $V -crf $5 $A out/$1-calm.mp4
  ffmpeg -v error -y -i "$T/${1}0.png" -q:v 8 out/$1-calm.jpg
}
one tall 720 1280 540:960 32; one wide 1280 720 1280:720 32
rm -rf "$T"; du -k out/*
