--!strict
-- Gives every Claude chat of the tab in front its LIT card and its status line, and lists the chats of all tabs in the
-- sidebar. The chats' hooks keep one small file per pane (panefile.luau); this reads them once a second and hands Tern one
-- style sheet and one list. Nothing here may fail loudly: a file that cannot be read is no file, and a chat without one
-- looks as Tern draws it.

local panefile = require("./panefile")
local facts = require("./facts")
local card = require("./card")
local fit = require("./fit")
local roster = require("./roster")
local marks = require("./marks")

local MAX_BYTES = 64 * 1024
local READ_MS = 150
local DRAW_SECONDS = 0.02 -- a look draws one new card and more only within this time; Tern stops a plugin for a while after 0.05
local INPUT_SECONDS = 5 -- how often the numbers in the chat's own input are looked up
local LIST_SECONDS = 15 -- how often Tern is asked for every chat's state, in case a change was missed
local TOLD_LOOKS = 5 -- then the other half hears the same again; one that started anew knows nothing

type Read = { raw: string?, record: any }
type Input = { at: number, five: number?, week: number?, five_ends: number?, week_ends: number?, model: string? }

local files: { [number]: Read } = {}
local inputs: { [number]: Input } = {}
local drawn: { [number]: { where: string, facts: string, css: string, pictures: { string } } } = {} -- the last card of each chat
local evenings: { [string]: string } = {} -- the evenings Tern has, by theme and look, and the font of their letters
local wanted: { [string]: boolean } = {}
local face: string? = nil -- the font of the terminal, when the user chose one
-- The badges each chat works at. The ones that came last open with a flash; every change begins a new round, because a
-- motion that runs already would go on over it.
type Work = { names: { [string]: boolean }, fresh: { [string]: boolean }, round: number }
local badges: { [number]: Work } = {}
local sheet, clock = "", ""
local told = { looks = 0, text = "" }
local waiting: string? = nil -- a sheet whose pictures Tern reads first

-- Tern puts no pane id on the page, but it marks which edges of the window a pane touches. Two chats that touch the same
-- ones cannot be told apart, so neither gets a card: better none than the card of another chat.
local EDGES = { "edge-l", "edge-t", "edge-r", "foot" }
local function places(tree: any, edges: { boolean }, out: { [number]: string }, zoomed: boolean)
	if tree.pane then
		local where = ".tn-pane.agent:not(.off)"
		for k, name in EDGES do
			where ..= if zoomed or edges[k] then "." .. name else ":not(." .. name .. ")"
		end
		out[tree.pane] = where
		return
	end
	local across = tree.split == "right"
	places(tree[1], { edges[1], edges[2], edges[3] and not across, edges[4] and across }, out, zoomed)
	places(tree[2], { edges[1] and not across, edges[2] and across, edges[3], edges[4] }, out, zoomed)
end

local function read(pane: number): any
	local ok, text = pcall(function()
		return tern.fs.read(panefile.of(pane), MAX_BYTES)
	end)
	local raw: string? = if ok then text else nil
	local known = files[pane]
	if known == nil or known.raw ~= raw then
		local good, decoded = pcall(tern.json.decode, raw or "null")
		known = { raw = raw, record = if good and type(decoded) == "table" then decoded else nil }
		files[pane] = known
	end
	return known.record
end

-- The words of a node and all below it; `tips` gets the help text that goes with some of them.
local function words(node: any, out: { string }, tips: { [string]: string })
	local p, first = node.p or {}, #out + 1
	if type(p.text) == "string" then
		table.insert(out, p.text)
	end
	for _, span in if type(p.spans) == "table" then p.spans else {} do
		if type(span) == "table" and type(span.t) == "string" then
			table.insert(out, span.t)
		end
	end
	for _, child in node.c or {} do
		words(child, out, tips)
	end
	if type(p.title) == "string" then
		tips[table.concat(out, " ", first)] = p.title
	end
end

-- Hooks are not told how much of the 5-hour and weekly limits is used; the chat's own input shows it.
local function input(session: any, pane: number, now: number): Input
	local known = inputs[pane]
	if known and now - known.at < INPUT_SECONDS then
		return known
	end
	local fresh: Input = { at = 0 } -- a chat that has no input yet is asked again at the next look
	pcall(function()
		local list, tips = {}, {}
		words(session:surface(pane, { root = "dock" }).main, list, tips) -- a node asked for by its id comes back as `main`
		local text = table.concat(list, " ")
		fresh.five = tonumber(string.match(text, "5h%s+(%d+)%%"))
		fresh.week = tonumber(string.match(text, "7d%s+(%d+)%%") or string.match(text, "1w%s+(%d+)%%"))
		for said, tip in tips do
			if string.match(said, "^5h%s") then
				fresh.five_ends = facts.ends(tip, now)
			elseif string.match(said, "^7d%s") or string.match(said, "^1w%s") then
				fresh.week_ends = facts.ends(tip, now)
			end
		end
		fresh.at = now
	end)
	inputs[pane] = fresh
	return fresh
end

-- Tern greets with the program's name, and until the first prompt nothing else stands in the chat.
local function empty(session: any, pane: number): boolean
	local ok, found = pcall(function()
		local entries = session:surface(pane, { root = "main", nodes = 40 }).main.c
		for _, entry in entries do
			if entry.p.role ~= "omp.welcome" and entry.p.role ~= "omp.custom" then
				return false
			end
		end
		local list = {}
		words(entries[1], list, {})
		return list[1] == "Claude Code"
	end)
	return ok and found
end

-- The cards for phones are drawn by the other half, which sees neither a chat's input nor which chats are still empty.
local function tell(cx: any)
	local limits: Input = { at = 0 }
	for _, one in inputs do
		if one.five or one.week then
			limits = one
		end
	end
	local new = {}
	for _, info in cx.session:panes() do
		if info.kind == "agent" and empty(cx.session, info.pane) then
			table.insert(new, info.pane)
		end
	end
	local news = { five = limits.five, week = limits.week, five_ends = limits.five_ends, week_ends = limits.week_ends, new = new }
	local text = tern.json.encode(news)
	told.looks += 1
	if text ~= told.text or told.looks >= TOLD_LOOKS then
		told = { looks = 0, text = text }
		pcall(function()
			cx.hosts:send("local", news)
		end)
	end
end

local function at_work(pane: number, model: any): Work
	local before = badges[pane]
	local names, fresh, changed = {}, {}, before == nil
	for _, list in { model.stages or {}, model.skills or {} } do
		for _, badge in list do
			if badge.now or badge.state == "now" then
				local text = badge.name or badge.id
				local name = string.gsub(text, " %d+/%d+$", "") -- a count that goes on is no new badge
				names[name] = true
				if before and not before.names[name] then
					fresh[text], changed = true, true
				end
			end
		end
	end
	if changed then
		badges[pane] = { names = names, fresh = fresh, round = if before then before.round + 1 else 0 }
	else
		before.names = names
	end
	return badges[pane]
end

local function look(cx: any)
	local session = cx.session
	local focused = session:focused()
	local tab = if focused then session:tab_of(focused) else nil
	local layout = if tab then session:layout(tab) else nil
	local out, ticks, pictures, looks = {}, {}, {}, {}
	local where: { [number]: string } = {}
	local began, late = os.clock(), false
	if layout then
		local size = fit.read(cx.settings)
		face = size.face
		local now = os.time()
		local all = { true, true, true, true }
		if layout.zoomed then
			places({ pane = focused }, all, where, true)
		else
			places(layout.root, all, where, false)
		end
		local chats, seen = {}, {}
		for pane, selector in where do
			local info = session:pane(pane)
			if info and info.kind == "agent" then
				seen[selector] = (seen[selector] or 0) + 1
				if panefile.mine(info) then
					table.insert(chats, pane)
				end
			end
		end
		table.sort(chats)
		for _, pane in chats do
			local record = read(pane)
			local new = (record == nil or type(record.last) ~= "string") and empty(session, pane)
			if new and not record then
				record = facts.blank(now, panefile.version)
			end
			local model = if seen[where[pane]] == 1 then facts.of(record, now, function()
				return input(session, pane, now)
			end, new) else nil
			if model then
				model.fit = size
				local work = at_work(pane, model)
				local live = model.tool
				model.tool = live and { name = live.name }
				local facts_now = where[pane] .. tern.json.encode(model) .. work.round
				model.tool = live
				local last = drawn[pane]
				if (last == nil or last.facts ~= facts_now) and not late then
					local css, own = card.chat(where[pane], model, string.format("litclaude-%d-%d", pane, work.round), work.fresh)
					last = { where = where[pane], facts = facts_now, css = css, pictures = own }
					drawn[pane] = last
					late = os.clock() - began > DRAW_SECONDS
				end
				if last and last.where == where[pane] then -- or it comes with the next look
					table.insert(out, last.css)
					looks[model.look] = true
					table.insert(ticks, card.tick(where[pane], model, now))
					table.move(last.pictures, 1, #last.pictures, #pictures + 1, pictures)
				end
			end
		end
	end
	for pane in files do
		if not where[pane] then
			inputs[pane], badges[pane], drawn[pane] = nil, nil, nil
			if not session:pane(pane) then -- the list below the tabs reads the chats of every tab
				files[pane] = nil
			end
		end
	end
	local css = table.concat(out, "\n")
	wanted = looks
	-- New pictures go into a corner nobody sees first; the sheet follows when they are read, or the card would blink.
	if css ~= sheet and css ~= waiting then
		waiting = css
		tern.css("next", if #pictures == 0 then "" else string.format('.tn-stage::after { content: ""; position: absolute; width: 1px; height: 1px; opacity: 0.01; pointer-events: none; background-image: %s; }', table.concat(pictures, ", ")))
		tern.timer(READ_MS, function()
			if waiting == css then
				sheet, waiting = css, nil
				tern.css("chats", css)
			end
		end)
	end
	local live = table.concat(ticks, "\n")
	if live ~= clock then
		clock = live
		tern.css("clock", live)
	end
end

-- A film takes a while to draw, and Tern gives a plugin little time at once: one film each second, until all are there in
-- the font of now.
local function dusk()
	for name in wanted do
		for _, theme in { "dark", "light" } do
			local key = theme .. "-" .. name
			if evenings[key] ~= (face or "") then
				evenings[key] = face or ""
				tern.css("night-" .. key, (card.night(name, theme, face)))
				return
			end
		end
	end
end

-- The list in the sidebar.
local crew = { mounted = false, off = false, text = "", folded = tern.kv.get("crew-folded") == true, listed = 0 }
local states: { [number]: string } = {} -- Tern's word for each chat; it tells every change
local said: { [number]: string? } = {} -- the last answer of each chat

local function shown(cx: any, pane: number): boolean
	local focused = cx.session:focused()
	return focused ~= nil and cx.session:tab_of(focused) == cx.session:tab_of(pane)
end

-- One chat of the list with its mark: how a turn ended leaves with a look or new work, a wait with its end.
local function member(cx: any, info: any, now: number): any
	local pane = info.pane
	local mark = marks.of(pane, now)
	local ended = if mark and mark.how ~= "ask" then mark.how else nil
	if ended and (states[pane] == "working" or shown(cx, pane)) then
		ended = nil
		marks.put(pane, nil)
	end
	local record = if panefile.mine(info) then read(pane) else nil
	local chat = roster.chat(info, record, states[pane], ended, said[pane], now)
	if chat then
		if chat.mood == "ask" then
			marks.put(pane, "ask", if facts.num(record.turn) then now else facts.num(record.at) or now)
		elseif not ended then
			marks.put(pane, nil)
		end
		mark = marks.of(pane, now)
		chat.time = if mark and mark.how == chat.mood then roster.since(mark.at, now) else nil
		chat.here = pane == cx.session:focused()
	end
	return chat
end

local function gather(cx: any, now: number): ({ any }, boolean)
	if now - crew.listed >= LIST_SECONDS then
		crew.listed = now
		for _, agent in cx.agents:list() do
			states[agent.pane] = agent.state
			said[agent.pane] = agent.last_message
		end
	end
	local chats, quiet = {}, true
	for _, info in cx.session:panes() do
		if info.kind == "agent" then
			local chat = member(cx, info, now)
			quiet = quiet and chat ~= nil and chat.quiet
			if chat then
				table.insert(chats, chat)
			end
		elseif info.kind == "terminal" and info.busy then
			quiet = false
		end
	end
	return chats, quiet
end

local function list(cx: any)
	local chats, quiet = gather(cx, os.time())
	local working, asks = 0, 0
	for _, chat in chats do
		working += chat.working + (if chat.mood == "work" then 1 else 0)
		asks += if chat.mood == "ask" then 1 else 0
	end
	if #chats == 0 or crew.off then
		if crew.mounted then
			tern.ui.unmount("crew")
			crew.mounted, crew.text = false, ""
		end
		return
	end
	local rests = asks + working == 0 and quiet
	local model = {
		chats = roster.sort(chats),
		folded = crew.folded,
		font = face,
		asks = asks,
		sum = if asks > 0 then asks .. " for you" elseif working > 0 then working .. " at work" elseif rests then "nothing runs" else "",
		tip = if rests then "No chat, helper, background task or command runs in this window. It is safe to close." else nil,
	}
	local text = tern.json.encode(model)
	if text == crew.text then
		return
	end
	crew.text = text
	if crew.mounted then
		tern.ui.update("crew", model)
		return
	end
	crew.mounted = true
	tern.ui.mount("crew", { ui = "crew", slot = "sidebar.panel", model = model, event = function(ev, later)
		if ev.ev == "go" then
			local pane = tonumber(ev.value)
			if pane and later.session:pane(pane) then
				later.layout:focus(pane)
			end
		elseif ev.ev == "fold" then
			crew.folded = not crew.folded
			tern.kv.set("crew-folded", crew.folded)
			pcall(list, later)
		end
	end, closed = function(reason)
		crew.mounted, crew.text = false, ""
		crew.off = reason ~= "detached" -- put away by the user, or broken: not again in this window
	end })
end

tern.command({ id = "next-chat", title = "Next Claude chat that needs me", run = function(cx)
	local chat = roster.next((gather(cx, os.time())))
	if chat then
		cx.layout:focus(chat.pane)
	else
		cx:toast("info", "No other Claude chat needs you")
	end
end })

tern.on("agent_state", function(ev, cx)
	states[ev.pane] = ev.new
	crew.listed = 0 -- its last answer is another one now
	if ev.new == "working" then
		marks.put(ev.pane, nil)
	elseif ev.old == "working" and ev.new == "idle" and not marks.of(ev.pane, os.time()) and not shown(cx, ev.pane) then
		marks.put(ev.pane, "done", os.time()) -- `agent_finished` does not tell every end
	end
end)
tern.on("agent_finished", function(ev, cx)
	if (ev.result == "done" or ev.result == "failed") and not shown(cx, ev.pane) then
		marks.put(ev.pane, ev.result, os.time())
	end
end)
tern.on("pane_closed", function(ev)
	states[ev.pane], said[ev.pane] = nil, nil
	marks.put(ev.pane, nil)
end)

local function tick(cx: any)
	pcall(look, cx)
	tern.timer(20, dusk)
	tern.timer(40, function(later)
		pcall(tell, later)
	end)
	tern.timer(60, function(later)
		pcall(list, later)
	end)
	tern.timer(1000, tick)
end

for _, name in { "focus", "split_resized" } do
	tern.on(name, function(_, cx)
		pcall(look, cx)
	end)
end
tern.timer(0, tick)
