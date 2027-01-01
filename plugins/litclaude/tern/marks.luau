--!strict
-- How the last turn of a chat ended while nobody looked, and since when a chat waits. Tern keeps a copy on disk, so
-- the list knows it again after a new start of the plugin. A window reads the copy once, when it starts.

local KEY = "crew-marks"
local DAY = 24 * 60 * 60

export type Mark = { how: string, at: number } -- `how`: ask, failed or done

local function saved(now: number): { [string]: Mark }
	local good, all = pcall(tern.kv.get, KEY)
	local out = {}
	for pane, mark in if good and type(all) == "table" then all else {} do
		if type(mark) == "table" and type(mark.how) == "string" and type(mark.at) == "number" and now - mark.at < DAY then
			out[tostring(pane)] = { how = mark.how, at = mark.at }
		end
	end
	return out
end

local known = saved(os.time())
local marks = {}

function marks.of(pane: number, now: number): Mark?
	local mark = known[string.format("%d", pane)]
	return if mark and (mark.how == "ask" or now - mark.at < DAY) then mark else nil
end

--- Notes `how` for a pane, or nothing any more. The same word again leaves the time as it is.
function marks.put(pane: number, how: string?, at: number?)
	local key = string.format("%d", pane)
	local before = known[key]
	if (before and before.how) == how then
		return
	end
	known[key] = if how and at then { how = how, at = at } else nil
	pcall(function()
		local all = saved(os.time())
		all[key] = known[key]
		tern.kv.set(KEY, if next(all) then all else nil)
	end)
end

return marks
