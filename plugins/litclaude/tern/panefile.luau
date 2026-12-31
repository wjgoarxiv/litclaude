--!strict
-- Where the chats' hooks keep one small file per pane, and where the sheet for phones goes. The installer writes both,
-- and the tern program, into config.json beside this file.

local config: { [string]: any } = {}
pcall(function()
	config = tern.json.decode(tern.fs.read("config.json", 4096))
end)
local function text(key: string): string?
	local value = if type(config) == "table" then config[key] else nil
	return if type(value) == "string" then value else nil
end

-- True in Tern for Windows when LitClaude lives in WSL (bin/tern-windows.mjs). The folder is then a network path, and one
-- look at it starts a WSL that sleeps, so only the panes that run in WSL may cause one.
local wsl = type(config) == "table" and config.wsl == true

local folder = text("folder") or (tern.getenv("HOME") or tern.getenv("USERPROFILE") or "") .. "/.litclaude/tern"

return {
	folder = folder,
	phone = text("phone"),
	tern = text("tern") or "tern",
	version = text("version"),
	wsl = wsl,
	--- Whether the hooks here can know this pane: in WSL its folder is a Linux path.
	mine = function(info: { cwd: string? }): boolean
		return not wsl or string.sub(info.cwd or "", 1, 1) == "/"
	end,
	of = function(pane: number): string
		return folder .. "/" .. string.format("%d", pane) .. ".json"
	end,
}
