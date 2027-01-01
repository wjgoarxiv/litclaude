--!strict
-- Turns a pane file (lib/tern-pane.mjs writes it) into what card.luau draws. Every field is checked here, because the
-- file is data from outside. Nil means there is nothing to show.

local mark = require("./mark")

type Facts = { [string]: any }

local LOOKS = { work = true, idle = true, turn = true, done = true, paused = true, review = true, rewind = true }
local MOST = 3 -- helper rows; the others become "+N more"
local DAY = 24 * 60 * 60
-- An interrupted turn tells no hook, so after this long without any news nothing moves and "thinking" is no longer said.
local QUIET = 30 * 60

local facts = {}

--- What stands in for the file of a chat nobody has typed in: Claude Code may run its first hook only with the first prompt.
function facts.blank(now: number, version: string?): Facts
	return { version = 1, at = now, look = "idle", state = "idle", title = "ready", note = "no skill yet · type `lit <task>` to start one", foot = { { kind = "version", text = version } } }
end

local function str(value: any): string?
	return if type(value) == "string" and value ~= "" then value else nil
end
facts.str = str

local function num(value: any): number?
	return if type(value) == "number" and value == value and value >= 0 and value < 1e12 then math.floor(value) else nil
end
facts.num = num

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
	return if now - at < QUIET then { name = str(record.word) or "thinking", time = clock(turn, now) } else nil
end

local DAYS = { Sun = 1, Mon = 2, Tue = 3, Wed = 4, Thu = 5, Fri = 6, Sat = 7 }
--- When a limit starts again, in seconds. Tern tells it with the limit as a time of this computer: `Resets at Sat 22:00`.
function facts.ends(tip: string, now: number): number?
	local hour, minute = string.match(tip, "(%d%d?):(%d%d)")
	if not hour then
		return nil
	end
	local clock, half = tonumber(hour) :: number, string.match(tip, ":%d%d%s*([AaPp])%.?[Mm]")
	if half then
		clock = clock % 12 + (if string.lower(half) == "p" then 12 else 0)
	end
	local today, day = os.date("*t", now), nil
	for word in string.gmatch(tip, "%a+") do
		day = day or DAYS[word]
	end
	local ahead = (clock - today.hour) * 60 + (tonumber(minute) :: number) - today.min + (if day then (day - today.wday) % 7 * 1440 else 0)
	if ahead <= 0 then
		ahead += if day then 7 * 1440 else 1440
	end
	return now - today.sec + ahead * 60
end

-- The time until then: `3d6h`, `2h5m` or `45m`. A phone gets it in steps of ten minutes.
local function left(ends: number?, now: number, step: number): string?
	if not ends or ends <= now then
		return nil
	end
	local minutes = math.ceil((ends - now) // 60 / step) * step
	if minutes >= 1440 then
		return string.format("%dd%dh", minutes // 1440, minutes % 1440 // 60)
	end
	return if minutes >= 60 then string.format("%dh%dm", minutes // 60, minutes % 60) else string.format("%dm", minutes)
end

-- `4-8 min` or `2-3 h`, of two numbers of seconds.
local function span(times: any): string?
	local low, high = if type(times) == "table" then num(times[1]) else nil, if type(times) == "table" then num(times[2]) else nil
	if not low or not high then
		return nil
	end
	local from, to, unit = math.max(1, low // 60), math.max(1, math.ceil(high / 60)), "min"
	if to >= 90 then
		from, to, unit = math.max(1, math.round(from / 60)), math.round(to / 60), "h"
	end
	return if from >= to then string.format("%d %s", to, unit) else string.format("%d–%d %s", from, to, unit)
end

--- Whose turn it is, when it is not the user's: how long the work usually takes, what goes on without the chat, or that
--- nothing runs. Nil when nobody told.
function facts.whose(record: any, now: number): string?
	if str(record.waiting) then
		return nil
	elseif num(record.turn) then
		local left, usual, asked = span(record.left), span(record.usual), if type(record.asked) == "table" then num(record.asked.at) else nil
		if left then
			return "about " .. left .. " left"
		elseif usual and asked then
			return if now - asked > record.usual[2] then "longer than usual" else "usually " .. usual
		end
		return nil
	end
	local helps = false
	for _, one in if type(record.helpers) == "table" then record.helpers else {} do
		helps = helps or type(one) == "table" and one.state == "running"
	end
	local runs = if type(record.runs) == "table" then record.runs else nil
	if runs and str(runs[1]) then
		return "still runs: " .. runs[1] .. (if #runs > 1 then string.format(" +%d", #runs - 1) else "")
	elseif helps then
		return "helpers still work"
	elseif record.wakes == true then
		return "goes on by itself later"
	end
	return if runs and record.look ~= "paused" then "nothing runs · nothing for you" else nil
end

--- `new`: the chat is still empty.
function facts.of(record: any, now: number, input: () -> Facts, new: boolean?): Facts?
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
	local done, total, blocked, live = num(record.done), num(record.total), num(record.blocked), tool(record, now)
	local foot = each(record.foot, function(one)
		if one.kind == "ctx" then
			return num(one.percent) and { kind = "ctx", percent = num(one.percent), size = str(one.size) }
		end
		return str(one.kind) and str(one.text) and { kind = one.kind, text = one.text }
	end)
	local limits = input()
	local hud: Facts = { five = limits.five, week = limits.week, five_left = left(limits.five_ends, now, limits.step or 1), week_left = left(limits.week_ends, now, limits.step or 1), handoff = num(record.handoff), last = str(record.last) }
	for _, one in foot do
		if one.kind == "ctx" then
			hud.percent, hud.size = one.percent, one.size
		else
			hud[one.kind] = one.text
		end
	end
	local lit = if type(record.lit) == "table" then record.lit else {}
	local lit_at = num(lit.at)
	return {
		hud = hud,
		new = new == true and hud.last == nil,
		began = if lit_at and now - lit_at < mark.SECONDS then str(lit.name) else nil, -- the workflow a prompt just started
		still = now - at >= QUIET, -- an interrupted turn would move for a day
		look = record.look,
		state = if state == "idle" then "READY" else state,
		title = title,
		stages = if #stages > 0 then stages else nil,
		done = if total then done or 0 else nil,
		total = total,
		blocked = if total and blocked and blocked > 0 then blocked else nil, -- rows of the plan that wait for something
		unit = str(record.unit),
		next = str(record.next),
		waiting = str(record.waiting),
		note = str(record.note),
		whose = facts.whose(record, now),
		tool = live,
		helpers = table.move(order, 1, math.min(#helpers, MOST), 1, {}),
		more = math.max(0, #helpers - MOST),
		skills = if #skills > 0 then skills else nil,
		lanes = lanes,
		foot = foot,
	}
end

return facts
