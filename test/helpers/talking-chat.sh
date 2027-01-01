#!/bin/sh
# Stands in for a chat in Tern that has given an answer: the JSON text in the file `$1`, whose name is the chat's title.
# Each word in `$1.first`, and in `$1.state` whenever that file comes, is told to Tern as the chat's state: working,
# blocked (waits for the user), error or idle.
stty -echo # what Tern tells the chat must not come back between two of its own words
esc=$(printf '\033')
send() { printf '%s_tsp;%s;%s%s\\' "$esc" "$1" "$2" "$esc"; }
tell() { for state in $(cat "$1"); do printf '%s]7501;state=%s%s\\' "$esc" "$state" "$esc"; done; }
send o '{"id":"s1","mode":"inline","chat":true,"title":"'"$(basename "$1")"'"}'
[ -f "$1.first" ] && tell "$1.first" # before the first picture, which a scene can wait for
send f '{"sf":"s1","s":1,"ops":[["add","main","s1",null,{"id":"main","k":"col","c":[{"id":"a","k":"col","p":{"chatPart":"reply"},"c":[{"id":"t","k":"md","p":{"text":'"$(cat "$1")"'}}]}]}],["add","dock","s1",null,{"id":"dock","k":"col","c":[{"id":"input","k":"text","p":{"text":"Ask"}}]}]]}'
while :; do
	if [ -s "$1.state" ]; then
		tell "$1.state"
		rm "$1.state"
	fi
	sleep 0.1
done
