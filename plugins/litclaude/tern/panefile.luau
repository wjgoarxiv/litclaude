--!strict
-- Where the chat's hooks keep one small file per pane. The installer writes the folder into config.json beside this file.

local folder = (tern.getenv("HOME") or tern.getenv("USERPROFILE") or "") .. "/.litclaude/tern"
local ok, config = pcall(function()
	return tern.json.decode(tern.fs.read("config.json", 4096))
end)
if ok and type(config) == "table" and type(config.folder) == "string" then
	folder = config.folder
end

return function(pane: number): string
	return folder .. "/" .. string.format("%d", pane) .. ".json"
end
