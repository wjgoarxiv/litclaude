--!strict
-- Gives every Claude chat of the tab in front its LIT card and its status line. The chats' hooks keep one small file per
-- pane (panefile.luau); this reads them once a second and hands Tern one style sheet. Nothing here may fail loudly: a file
-- that cannot be read is no file, and a chat without one looks as Tern draws it.

local panefile = require("./panefile")
local facts = require("./facts")
local card = require("./card")
local fit = require("./fit")

local MAX_BYTES = 64 * 1024
local READ_MS = 150
local INPUT_SECONDS = 5 -- how often the numbers in the chat's own input are looked up
local TOLD_LOOKS = 5 -- then the other half hears the same again; one that started anew knows nothing

type Read = { raw: string?, record: any }
type Input = { at: number, five: number?, week: number?, five_ends: number?, week_ends: number?, model: string? }

local files: { [number]: Read } = {}
local inputs: { [number]: Input } = {}
local drawn: { [number]: { facts: string, css: string, pictures: { string } } } = {} -- the last card of each chat
local evenings: { [string]: boolean } = {} -- the evenings Tern has, by theme and look
local wanted: { [string]: boolean } = {}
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
	if layout then
		local size = fit.read(cx.settings)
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
				table.insert(chats, pane)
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
				if last == nil or last.facts ~= facts_now then
					local css, own = card.chat(where[pane], model, string.format("litclaude-%d-%d", pane, work.round), work.fresh)
					last = { facts = facts_now, css = css, pictures = own }
					drawn[pane] = last
				end
				table.insert(out, last.css)
				looks[model.look] = true
				table.insert(ticks, card.tick(where[pane], model, now))
				table.move(last.pictures, 1, #last.pictures, #pictures + 1, pictures)
			end
		end
	end
	for pane in files do
		if not where[pane] then
			files[pane], inputs[pane], badges[pane], drawn[pane] = nil, nil, nil, nil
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

-- A film takes a while to draw, and Tern gives a plugin little time at once: one film each second, until all are there.
local function dusk()
	for name in wanted do
		for _, theme in { "dark", "light" } do
			local key = theme .. "-" .. name
			if not evenings[key] then
				evenings[key] = true
				tern.css("night-" .. key, (card.night(name, theme)))
				return
			end
		end
	end
end

local function tick(cx: any)
	pcall(look, cx)
	tern.timer(20, dusk)
	tern.timer(40, function(later)
		pcall(tell, later)
	end)
	tern.timer(1000, tick)
end

for _, name in { "focus", "split_resized" } do
	tern.on(name, function(_, cx)
		pcall(look, cx)
	end)
end
tern.timer(0, tick)
