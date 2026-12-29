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

local folder = text("folder") or (tern.getenv("HOME") or tern.getenv("USERPROFILE") or "") .. "/.litclaude/tern"

return {
	folder = folder,
	phone = text("phone"),
	tern = text("tern") or "tern",
	version = text("version"),
	of = function(pane: number): string
		return folder .. "/" .. string.format("%d", pane) .. ".json"
	end,
}
