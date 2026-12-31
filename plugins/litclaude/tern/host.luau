--!strict
-- The half that runs where the chats run. A chat that crashed or was closed leaves its file behind: when the pane's command
-- or program ends, the file goes too. And it draws the cards for phones: a phone runs no plugin of this computer, but Tern
-- hands it the style files of each one. So the cards go into the style file of a second, tiny plugin (litclaude-phone, see
-- bin/tern-card.mjs), and Tern reads that one again.

local panefile = require("./panefile")
local facts = require("./facts")
local card = require("./card")

local MAX_BYTES = 64 * 1024
local LOOK_MS = 5000
local ALONE_SECONDS = 60 -- between two sheets while no phone looks on
local MOST_BYTES = 240 * 1024 -- Tern takes 256 KB of styles from a plugin; a chat takes about 30
local STEP = 10 -- minutes; a time that runs would send the sheet each minute
local SLOTS = 6 -- a phone numbers the computers it is connected to; this one can be any of the first ones
local HIGH, LOW = 72057594, 37927936 -- 2^56 in two parts, for a number holds only 2^53

local function clear(ev: { pane: number })
	local path = panefile.of(ev.pane)
	if tern.fs.exists(path) then
		pcall(tern.fs.remove, path)
	end
end
if panefile.wsl then
	-- Tern gives every shell its pane's number, but WSL hands on only what WSLENV names, and without it the hooks write nothing.
	local inside: { [number]: boolean } = {} -- the panes that run in WSL
	local gone: { { pane: number } } = {}
	local function is_wsl(program: string?): boolean
		return string.find(string.lower(program or ""), "wsl", 1, true) ~= nil
	end
	tern.on("spawn", function(spec: any): any
		if not is_wsl(spec.program) then
			return nil
		end
		inside[tonumber(spec.env.TERN_PANE) or 0] = true
		local names = spec.env.WSLENV or tern.getenv("WSLENV") or ""
		if string.find(":" .. names .. ":", ":TERN_PANE[/:]") then
			return nil
		end
		spec.env.WSLENV = "TERN_PANE/u" .. (if names == "" then "" else ":" .. names)
		return spec
	end)
	pcall(function()
		for _, info in tern.pane.list() do
			inside[info.pane] = is_wsl(info.program) or nil
		end
	end)
	-- A pane that closes may be the end of WSL itself, so its file waits for the next command that ends there.
	tern.on("pane_exited", function(ev: { pane: number })
		if inside[ev.pane] then
			inside[ev.pane] = nil
			table.insert(gone, { pane = ev.pane })
		end
	end)
	tern.on("command_finished", function(ev: { pane: number })
		if inside[ev.pane] then
			clear(ev)
			for _, one in gone do
				clear(one)
			end
			gone = {}
		end
	end)
else
	tern.on("command_finished", clear)
	tern.on("pane_exited", clear)
end

-- The window half reads how much of the limits is used from a chat's input; they are the same for every chat.
local limits: { [string]: number? } = {}
local new: { [number]: boolean } = {} -- the chats nobody has typed in yet
tern.on("message", function(ev: any)
	local data = if type(ev.data) == "table" then ev.data else {}
	new = {}
	for _, pane in if type(data.new) == "table" then data.new else {} do
		new[pane] = true
	end
	limits = { five = tonumber(data.five), week = tonumber(data.week), five_ends = tonumber(data.five_ends), week_ends = tonumber(data.week_ends), step = STEP }
	return true
end)

-- A phone shows one pane, whose number stands on the icon at the top: the computer's number times 2^56 plus the pane's own.
local function where(pane: number): string
	local ids = {}
	for slot = 1, SLOTS do
		local low = slot * LOW + pane
		table.insert(ids, string.format('[data-pane="%d%09d"]', slot * HIGH + low // 1e9, low % 1e9))
	end
	return string.format("html.tn-phone:has(#tn-ph-dk .d0:is(%s)) .tn-pane.agent:not(.off)", table.concat(ids, ","))
end

local function sheet(now: number): string
	local chats, seen = {}, {}
	local function add(pane: number, record: any)
		seen[pane] = true
		local model = facts.of(record, now, function() return limits end, new[pane])
		if model then
			table.insert(chats, { pane = pane, at = record.at, model = model })
		end
	end
	for _, name in tern.fs.list(panefile.folder) do
		local pane = tonumber(string.match(name, "^(%d+)%.json$"))
		local ok, record = pcall(function()
			return tern.json.decode(tern.fs.read(panefile.of(pane :: number), MAX_BYTES))
		end)
		if pane and ok then
			add(pane, record)
		end
	end
	for pane in new do
		if not seen[pane] then
			add(pane, facts.blank(now, panefile.version))
		end
	end
	table.sort(chats, function(a, b)
		return a.at > b.at
	end)
	local out, bytes = {}, 0
	for _, chat in chats do
		local model = chat.model
		-- Each change sends the whole sheet to the phone, so it says what changes seldom, once, and holds still.
		model.phone, model.still, model.tool, model.began, model.foot = true, true, nil, nil, { model.foot[1] }
		local css = string.format("@scope (%s) {\n%s\n}", where(chat.pane), (card.chat(":scope", model, "", {})))
		bytes += #css
		if bytes > MOST_BYTES then
			break
		end
		table.insert(out, css)
	end
	return table.concat(out, "\n")
end

local function phone(answer: any): boolean
	for _, client in answer.clients do
		if client.kind == "remote" or client.identity.hops[1].method ~= "local" then
			return true
		end
	end
	return false
end

-- Only news costs anything. It goes out at once while a phone looks on, and else now and then, so one that comes later
-- does not begin with an old card.
local shown: string? = nil
local sent = 0
local function send(css: string)
	tern.fs.write(panefile.phone, css)
	shown, sent = css, os.time()
	tern.process.run({ panefile.tern, "plugin", "reload", "litclaude-phone" }, { timeout_ms = 20000 }, function() end)
end

local function look()
	tern.timer(LOOK_MS, look)
	pcall(function()
		local css = sheet(os.time())
		if css == shown then
			return
		elseif os.time() - sent >= ALONE_SECONDS then
			send(css)
			return
		end
		tern.process.run({ panefile.tern, "inspect", "--json" }, { timeout_ms = 4000 }, function(result)
			pcall(function()
				if phone(tern.json.decode(result.stdout)) then
					send(css)
				end
			end)
		end)
	end)
end
if panefile.phone then
	tern.timer(0, look)
end
