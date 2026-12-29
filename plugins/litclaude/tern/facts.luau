--!strict
-- Turns a pane file (lib/tern-pane.mjs writes it) into what card.luau draws. Every field is checked here, because the
-- file is data from outside. Nil means there is nothing to show.

type Facts = { [string]: any }

local LOOKS = { work = true, idle = true, turn = true, done = true, paused = true, review = true, rewind = true }
local MOST = 3 -- helper rows; the others become "+N more"
local DAY = 24 * 60 * 60
-- An interrupted turn tells no hook, so after this long without any news nothing moves and "thinking" is no longer said.
local QUIET = 30 * 60

local facts = {}

local function str(value: any): string?
	return if type(value) == "string" and value ~= "" then value else nil
end

local function num(value: any): number?
	return if type(value) == "number" and value == value and value >= 0 and value < 1e12 then math.floor(value) else nil
end

--- The entries of a list that `read` makes something of.
local function each(value: any, read: (any) -> any): { any }
	local out = {}
	if type(value) == "table" then
		for _, entry in ipairs(value) do
			local good = if type(entry) == "table" then read(entry) else nil
			if good then
				table.insert(out, good)
			end
		end
	end
	return out
end

local function clock(from: number, now: number): string
	local all = math.max(0, now - from)
	local h, m, s = all // 3600, all // 60 % 60, all % 60
	return if h > 0 then string.format("%d:%02d:%02d", h, m, s) else string.format("%d:%02d", m, s)
end

local function tool(record: Facts, now: number): Facts?
	local turn, at = num(record.turn), num(record.at) :: number
	if turn == nil then
		return nil
	end
	local live = record.tool
	local name = if type(live) == "table" then str(live.name) else nil
	local since = if name then num(live.at) else nil
	if name and since and now < (num(live["until"]) or math.huge) then
		return { name = name, time = clock(since, now) }
	end
	return if now - at < QUIET then { name = "thinking", time = clock(turn, now) } else nil
end

function facts.of(record: any, now: number, input: () -> Facts): Facts?
	if type(record) ~= "table" or record.version ~= 1 then
		return nil
	end
	local at, state, title = num(record.at), str(record.state), str(record.title)
	if at == nil or state == nil or title == nil or not LOOKS[record.look] or now - at >= DAY then
		return nil
	end
	local helpers = each(record.helpers, function(one)
		local name, state, since = str(one.name), str(one.state), num(one.at)
		return name and state and { name = name, state = state, time = if state == "running" and since and now - since >= 60 then string.format("%dm", (now - since) // 60) else nil }
	end)
	-- Who still works comes first, since only a few rows show.
	local order = {}
	for _, wanted in { true, false } do
		for _, helper in helpers do
			if (helper.state == "running") == wanted then
				table.insert(order, helper)
			end
		end
	end
	local stages = each(record.stages, function(one)
		return str(one.name) and { name = one.name, state = str(one.state) }
	end)
	local skills = each(record.skills, function(one)
		return str(one.id) and { id = one.id, now = one.now == true }
	end)
	local lanes = {}
	for _, lane in if type(record.lanes) == "table" then record.lanes else {} do
		table.insert(lanes, str(lane) or "todo")
	end
	local done, total, live = num(record.done), num(record.total), tool(record, now)
	local foot = each(record.foot, function(one)
		if one.kind == "ctx" then
			return num(one.percent) and { kind = "ctx", percent = num(one.percent), size = str(one.size) }
		end
		return str(one.kind) and str(one.text) and { kind = one.kind, text = one.text }
	end)
	local limits = input()
	local hud: Facts = { five = limits.five, week = limits.week, handoff = num(record.handoff), last = str(record.last) }
	for _, one in foot do
		if one.kind == "ctx" then
			hud.percent, hud.size = one.percent, one.size
		else
			hud[one.kind] = one.text
		end
	end
	return {
		hud = hud,
		still = now - at >= QUIET, -- an interrupted turn would move for a day
		look = record.look,
		state = state,
		title = title,
		stages = if #stages > 0 then stages else nil,
		done = if total then done or 0 else nil,
		total = total,
		unit = str(record.unit),
		next = str(record.next),
		waiting = str(record.waiting),
		note = str(record.note),
		tool = live,
		helpers = table.move(order, 1, math.min(#helpers, MOST), 1, {}),
		more = math.max(0, #helpers - MOST),
		skills = if #skills > 0 then skills else nil,
		lanes = lanes,
		foot = foot,
	}
end

return facts
