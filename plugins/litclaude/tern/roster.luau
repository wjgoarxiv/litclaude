--!strict
-- Who works for you: every Claude chat of this window and the helpers it sent out, as crew.luau lists them in the sidebar.
-- The facts come from the chats' own files; what Tern itself knows of a chat (it asks, it rests) goes before them, because
-- an interrupted turn tells no hook.

local facts = require("./facts")
local question = require("./question")
local str, num = facts.str, facts.num

local MOST = 6 -- helpers shown under one chat; the others become "+N more"
local STALE = 2 * 60 * 60 -- a helper whose end was never heard is no longer shown at work after this
local FULL = 80 -- percent of the context, from which on a chat has a warning
local RANK = { ask = 1, failed = 2, done = 3, work = 4, rest = 5 }

local roster = {}

function roster.since(at: number?, now: number): string?
	local minutes = if at then math.max(0, now - at) // 60 else nil
	if not minutes then
		return nil
	end
	return if minutes >= 60 then string.format("%dh%02dm", minutes // 60, minutes % 60) elseif minutes > 0 then string.format("%dm", minutes) else "<1m"
end

local function helpers(record: any, now: number): ({ any }, number)
	local out, working = {}, 0
	for _, one in ipairs(if type(record.helpers) == "table" then record.helpers else {}) do
		local name = if type(one) == "table" then str(one.name) else nil
		if name then
			local at = num(one.at)
			local runs = one.state == "running" and now - (at or now) < STALE
			if runs then
				working += 1
			end
			table.insert(out, { id = str(one.id) or name, name = name, task = str(one.task), runs = runs, tool = if runs then str(one.tool) else nil, time = if runs then roster.since(at, now) else nil })
		end
	end
	table.sort(out, function(a, b)
		return a.runs and not b.runs
	end)
	return out, working
end

--- The title Tern gives a chat, or its folder while that is only the command that began it.
local function name(info: any): string?
	local title = str(info.title)
	if title and not string.match(title, "^claude%f[%W]") then
		return title
	end
	return str(string.match(info.cwd or "", "([^/\\]+)[/\\]*$")) or title
end

local function percent(record: any): number?
	for _, one in if type(record.foot) == "table" then record.foot else {} do
		if type(one) == "table" and one.kind == "ctx" then
			return num(one.percent)
		end
	end
	return nil
end

-- What the user has to type goes before a question. In the middle of a turn the last answer is an old one.
local function asks(record: any, said: string?): string
	return str(record.parked) or (if said and num(record.turn) == nil then question(said) else nil) or str(record.waiting) or "it asks you something"
end

--- One chat of the list. `state` is Tern's word for it, `ended` how its last turn ended while nobody looked, `said` its last answer.
function roster.chat(info: any, record: any, state: string?, ended: string?, said: string?, now: number): any
	if type(record) ~= "table" or record.version ~= 1 then
		return nil
	end
	local all, working = helpers(record, now)
	local waiting = str(record.waiting)
	local busy = if state then state == "working" else num(record.turn) ~= nil
	local runs = if not busy and type(record.runs) == "table" then #record.runs else nil
	local mood = if state == "waiting_input" or (waiting and not busy) then "ask" elseif busy or working > 0 or (runs or 0) > 0 then "work" elseif ended then ended else "rest"
	local done, total, blocked = num(record.done), num(record.total), num(record.blocked)
	local title = str(record.title)
	local stage = str(record.state)
	-- A turn that was interrupted left its clock behind; it says nothing about now.
	local whose = if busy or num(record.turn) == nil then facts.whose(record, now) else nil
	local context = percent(record)
	local line = if mood == "ask" then asks(record, said)
		elseif mood == "failed" then "its last turn failed"
		elseif mood == "work" and not busy and whose then whose
		elseif title and title ~= "ready" then (if stage and stage ~= "idle" then string.lower(stage) .. " · " else "") .. title
		elseif mood == "done" then "finished"
		else nil
	local shown = table.move(all, 1, math.min(#all, MOST), 1, {})
	return { pane = info.pane, name = name(info) or title or "Claude", mood = mood, line = line, full = if context and context >= FULL then context else nil, usual = if busy and mood == "work" then whose else nil, quiet = mood ~= "work" and mood ~= "ask" and runs == 0 and record.wakes ~= true, count = if total and total > 0 then string.format("%d/%d", done or 0, total) else nil, stuck = if total and blocked and blocked > 0 then string.format("%d blocked", blocked) else nil, helpers = shown, more = #all - #shown, working = working }
end

--- Who needs you comes first; the others keep the order of their panes.
function roster.sort(chats: { any })
	table.sort(chats, function(a, b)
		if RANK[a.mood] ~= RANK[b.mood] then
			return RANK[a.mood] < RANK[b.mood]
		end
		return a.pane < b.pane
	end)
	return chats
end

--- The chat after the one in front that asks, failed or finished, in the order of the list and round again.
function roster.next(chats: { any }): any
	local first, passed = nil, false
	for _, chat in roster.sort(chats) do
		if chat.here then
			passed = true
		elseif RANK[chat.mood] < RANK.work then
			if passed then
				return chat
			end
			first = first or chat
		end
	end
	return first
end

return roster
