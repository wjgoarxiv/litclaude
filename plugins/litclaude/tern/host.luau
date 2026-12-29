--!strict
-- A chat that crashed or was closed leaves its file behind: when the pane's command or program ends, the file goes too.

local panefile = require("./panefile")

local function clear(ev: { pane: number })
	local path = panefile(ev.pane)
	if tern.fs.exists(path) then
		pcall(tern.fs.remove, path)
	end
end

tern.on("command_finished", clear)
tern.on("pane_exited", clear)
