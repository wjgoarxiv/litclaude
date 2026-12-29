#!/bin/sh
# Stands in for a chat in Tern: a surface with a transcript, and an input that shows the limits as Tern's own chats do.
# With a program's name it is a new chat: nothing but the greeting stands in it.
esc=$(printf '\033')
send() { printf '%s_tsp;%s;%s%s\\' "$esc" "$1" "$2" "$esc"; }
# The day and the time in so many minutes, as Tern writes them: `Sat 22:00`.
later() { LC_ALL=C date -v+"$1"M '+%a %H:%M' 2>/dev/null || LC_ALL=C date -d "+$1 minutes" '+%a %H:%M'; }
said='{"id":"a","k":"text","p":{"text":"hello"}}'
[ -n "$1" ] && said='{"id":"a","k":"card","p":{"role":"omp.welcome"},"c":[{"id":"name","k":"text","p":{"role":"omp.welcome.wordmark","spans":[{"s":"strong","t":"'"$*"'"}]}}]}'
send o '{"id":"s1","mode":"inline","chat":true}'
send f '{"sf":"s1","s":1,"ops":[["add","main","s1",null,{"id":"main","k":"col","c":['"$said"']}],["add","dock","s1",null,{"id":"dock","k":"col","c":[{"id":"input","k":"text","p":{"text":"Ask"}},{"id":"limits","k":"status","c":[{"id":"five","k":"seg","p":{"spans":[{"t":"5h 12%","s":""}],"title":"Resets at '"$(later 130)"'"}},{"id":"week","k":"seg","p":{"spans":[{"t":"7d 34%","s":""}],"title":"'"$(later 4710)"'에 초기화"}}]}]}]]}'
exec sleep 600
