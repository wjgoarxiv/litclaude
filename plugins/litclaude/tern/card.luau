--!strict
-- Draws the LIT card above a chat's input and the status line below it, as a style sheet for that chat's pane. Tern gives a
-- plugin no place of its own inside a chat, but generated content stands in its flow: it moves with the input, covers
-- nothing, and is gone with the sheet. The card is made of pictures, because generated content has one colour for all of
-- its letters. Tern reads a picture with letters on the side, so only facts are in them; the clock that ticks is text.

local evening = require("./evening")
local fit = require("./fit")
local glow = require("./glow")
local grid = require("./grid")
local mark = require("./mark")

local cells, cut, plain = grid.cells, grid.cut, grid.plain
local CH, ROW = grid.CH, grid.ROW
local LEFT = -3.5 -- px, where the first cell of a row begins: the frame's line stands in the middle of it, on the card's edge
local RIGHT = 3.3 -- and how far the last one goes over the right edge
local PHONE = 41 -- cells; the words that fit in a row on a phone
local TITLE = 16 -- cells the next row's title keeps beside the number of blocked ones
local STAGES = 55 -- cells the row of the stages may take beside the sun in a chat of the usual width

-- `live` names a pill that moves while Claude works, or a rail a light walks along. A `chip` without colours is a quiet one.
type More = { live: string?, bold: boolean?, chip: boolean?, colours: { string }?, gauge: ((track: string) -> grid.Paint)? }
type Segment = { text: string, ink: string, at: number, wide: number } & More

local INK = {
	dark = {
		ink = "#e8ecf4", dim = "#767e89", said = "#a8a8a8", name = "#d787ff", rail = "#46505c", track = "#2a2340", chip = "#2b2f38", chipink = "#c3cad4", night = "#0b0f14",
		flame = "#ff6337", pink = "#ff2d95", violet = "#b48cff", cyan = "#5fd7ff", green = "#6bdb8f", amber = "#ffaf3c", red = "#ff5f5f",
		calm = "#2fd6a0", warm = "#ffcc44", hot = "#ff5566", -- the limits of the status line
	},
	light = {
		ink = "#1f2430", dim = "#5f6672", said = "#5f6672", name = "#8733b8", rail = "#c3cad4", track = "#ddd6ee", chip = "#e4e6ea", chipink = "#40474f", night = "#0b0f14",
		flame = "#bd3f0b", pink = "#c0186b", violet = "#6a3fd1", cyan = "#006f99", green = "#17783f", amber = "#9a5b00", red = "#c42f2f",
		calm = "#17783f", warm = "#9a5b00", hot = "#c42f2f",
	},
}
local BARS = { "#ff2d95", "#ff66bb", "#b48cff", "#8fb0ff", "#00c5dd" }
local METER = { calm = { "#2fd6a0", "#6bf0c8" }, warm = { "#ffcc44", "#ff8833" }, hot = { "#ff5566", "#ff2d95" }, ctx = { "#b48cff", "#d787ff" } }
local GAUGE = { task = { "#ff2d95", "#5fd7ff" }, ctx = { "#b48cff", "#d787ff" }, amber = { "#ffaf3c" }, red = { "#ff5f5f" } }

-- By look: the border from left to right, the leading ink, the pill of the stage at work, the LIT pill, the evening.
local COLD = { sun = { "#7dcfff", "#7aa2f7", "#c890dc" }, sea = { "#f7768e", "#bb9af7", "#7aa2f7", "#7dcfff", "#3d59a1" } }
local GOLD = { sun = { "#ffc95a", "#ffaf3c", "#e08a1e" }, sea = { "#ffd98a", "#ffaf3c", "#e08a1e", "#9a6420", "#5a4020" } }
local NIGHT = { stars = { "#466f82", "#6a5a90" }, sun = { "#466f82", "#46587f", "#6b5276" }, sea = { "#6b5276", "#5d5c86", "#46587f", "#466f82", "#30405e" } }
local DAWN = { stars = { "#bfe0ee", "#c7c2de" }, sun = { "#c7e4f0", "#c4d1ee", "#e4d2e9" }, sea = { "#e4d2e9", "#cfc6e6", "#c4d1ee", "#bfe0ee", "#c4d1ee" } }
local MINT = { sun = { "#d6f5aa", "#96e696", "#6bdb8f" }, sea = { "#d6f5aa", "#6bdb8f", "#5fd7ff", "#7aa2f7", "#3d59a1" } }
local LOOKS = {
	work = { moves = true, edge = { "#ff2d95", "#b48cff", "#5fd7ff" }, lead = "cyan", chip = { "#b48cff", "#5fd7ff" }, sun = COLD },
	idle = { edge = { "#82305a", "#67578c", "#3f7286" }, lead = "dim", chip = { "#b48cff", "#5fd7ff" }, sun = NIGHT, light = { edge = { "#d9a3bf", "#bca9d9", "#9cc4d4" }, sun = DAWN } }, -- pale by day as well
	turn = { edge = { "#ffaf3c", "#ffd080", "#ffaf3c" }, lead = "amber", chip = { "#ff9a3c", "#ffc95a" }, pill = { "#ffc95a", "#ffaf3c" }, sun = GOLD },
	paused = { edge = { "#ffaf3c", "#ffd080", "#ffaf3c" }, lead = "amber", chip = { "#8a7350", "#a58a5e" }, sun = GOLD },
	done = { edge = { "#5fd7ff", "#6bdb8f", "#5fd7ff" }, lead = "green", chip = { "#5fd7ff", "#6bdb8f" }, sun = MINT },
	review = { moves = true, edge = { "#ff2d95", "#b48cff", "#5fd7ff" }, lead = "cyan", chip = { "#b48cff", "#5fd7ff" }, sun = COLD },
	rewind = { moves = true, edge = { "#ff2d95", "#ffd23c", "#9b6bff" }, lead = "violet", chip = { "#ff2d95", "#5fd7ff" }, sun = COLD },
}
local PILL = { "#7dcfff", "#7aa2f7", "#bb9af7", "#f7768e" }
local HELPER = { running = { "●", "green" }, waiting = { "○", "dim" }, back = { "✓", "green" }, failed = { "✗", "red" }, blocked = { "!", "amber" } }
local SPIN = { "-", "\\\\", "|", "/" } -- as they stand in a sheet

-- One line of cells.
local Line = {}
Line.__index = Line
local function line(from: number?)
	return setmetatable({ parts = {} :: { Segment }, at = from or 0 }, Line)
end
function Line.pad(self: any, to: number)
	self.at = math.max(self.at, to)
	return self
end
function Line.gap(self: any, n: number)
	self.at += n
	return self
end
function Line.put(self: any, text: string, ink: string, more: More?)
	local one: Segment = { text = text, ink = ink, at = self.at, wide = cells(text) }
	for key, value in (more or {}) :: any do
		(one :: any)[key] = value
	end
	one.wide += if one.chip then 2 else 0 -- its round ends
	table.insert(self.parts, one)
	self.at += one.wide
	return self
end
-- Where the row can be cut: the ends of its letters and pills.
function Line.ends(self: any): { number }
	local out = { 0 }
	for _, one in self.parts :: { Segment } do
		if one.chip or one.gauge then
			table.insert(out, one.at + one.wide)
			continue
		end
		local at = one.at
		for _, code in utf8.codes(one.text) do
			at += cells(utf8.char(code))
			if code ~= 32 then
				table.insert(out, at)
			end
		end
	end
	return out
end
function Line.chip(self: any, text: string, ink: string, colours: { string }?, live: string?)
	return self:put(text, ink, { chip = true, colours = colours, live = live, bold = ink ~= "chipink" })
end
function Line.gauge(self: any, percent: number, wide: number, colours: { string }, meter: boolean?)
	return self:put(string.rep(" ", wide), "ink", { gauge = function(track)
		return (if meter then grid.meter else grid.gauge)(percent, wide, colours, track)
	end })
end
-- Words with `commands` between backticks: those lead.
function Line.words(self: any, text: string, ink: string, bright: string)
	for quiet, command in string.gmatch(text .. "``", "([^`]*)`([^`]*)`") do
		if quiet ~= "" then
			self:put(quiet, ink)
		end
		if command ~= "" then
			self:put(command, bright)
		end
	end
	return self
end

local URL = { ["%"] = "%25", ["#"] = "%23", ["\\"] = "%5C" } -- the marks have no quotes of the other kind, and letters come here escaped
local function picture(wide: number, high: number, body: { string }, face: string?): string
	local svg = string.format("<svg xmlns='http://www.w3.org/2000/svg' width='%.1f' height='%.1f' font-family='%s' font-size='13'>%s</svg>", wide, high, plain((if face then face .. ", " else "") .. "Ioskeley Mono Term, SF Mono, Menlo, Consolas, monospace"), table.concat(body))
	return 'url("data:image/svg+xml,' .. string.gsub(svg, '[%%#\\]', URL) .. '")'
end

-- A colour's name, a colour, or `map:` with a place along the way from the first stage to the last one.
local function shade(palette: any, ink: string): string
	local place = tonumber(string.match(ink, "^map:(.+)$"))
	return if place then grid.along({ palette.flame, palette.pink, palette.cyan }, place) else palette[ink] or ink
end

-- The rows as shapes, the pills under the letters.
local function draw(rows: { any }, theme: string, moving: boolean?, left: number?): { string }
	local palette = INK[theme]
	local letters, shapes = {}, {}
	for k, row in rows do
		local y = (k - 1) * ROW
		for _, one in row.parts :: { Segment } do
			local x = one.at * CH + (left or 0)
			if one.gauge then
				grid.pill(shapes, x, y, one.gauge(palette.track))
			elseif one.chip then
				local paint = grid.badge(one.text, one.colours or { palette.chip })
				if not (moving and one.live) then
					grid.pill(shapes, x, y, paint)
				end
				if one.ink == "tone" then
					grid.toned(letters, x + CH, y, one.text, paint)
				else
					grid.letters(letters, x + CH, y, one.text, palette[one.ink], one.bold)
				end
			else
				grid.letters(letters, x, y, one.text, shade(palette, one.ink), one.bold)
			end
		end
	end
	return table.move(letters, 1, #letters, #shapes + 1, shapes)
end

local function heat(percent: number, calm: string): string
	return if percent >= 90 then "red" elseif percent >= 70 then "amber" else calm
end

-- The stages with the rails between them, `rail` cells long. On a phone what does not fit in a row goes on in the next one.
local function track(m: any, rail: number, dots: boolean): { any }
	local row = line(2)
	local rows, last = { row }, math.max(1, #m.stages - 1)
	for k, stage in m.stages do
		local now = stage.state == "now"
		local name = stage.name .. (if stage.state == "done" then " ✓" elseif dots and not now then " ·" else "")
		local before = m.stages[k - 1]
		if before and m.phone and row.at + 4 + cells(name) + (if now then 2 else 0) > PHONE + 2 then
			row = line(2)
			table.insert(rows, row)
		elseif before then
			row:gap(1)
			if rail > 0 and (now or stage.state == "done") then
				for cell = 1, rail do
					row:put("━", string.format("map:%.3f", (k - 2 + (cell - 0.5) / rail) / last))
				end
			elseif rail > 0 then
				local leaves = before.state == "now"
				row:put(string.rep(if leaves then "━" else "─", rail), "rail", { live = if leaves then "rail" else nil })
			end
			row:gap(math.min(rail, 1))
		end
		if now then
			row:chip(stage.name, "night", LOOKS[m.look].chip, "stage")
			row.now = row.at
		else
			row:put(name, if stage.state == "done" then string.format("map:%.3f", (k - 1) / last) else "dim")
		end
	end
	return rows
end

-- The rails become shorter where the stages would stand under the sun, as on the terminal.
local function path(m: any): { any }
	if not m.stages then
		return { line(2):put("○ PLAN", "dim"):gap(1):put("━━", "rail"):gap(1):put("○ WORK", "dim"):gap(1):put("━━", "rail"):gap(1):put("○ REVIEW", "dim") }
	end
	local rows
	for _, form in if m.phone then { { 2, false } } else { { 2, true }, { 2, false }, { 1, false }, { 0, false } } do
		rows = track(m, form[1] :: number, form[2] :: boolean)
		if rows[1].at <= STAGES then
			break
		end
	end
	return rows
end

local function skills(row: any, m: any)
	if m.skills then
		row:put("skills", "dim")
		for _, skill in m.skills do
			row:gap(1):chip(skill.id, if skill.now then "night" else "chipink", if skill.now then { if m.look == "turn" then "#ffc95a" else "#5fd7ff" } else nil, if skill.now then "skill" else nil)
		end
	elseif m.note then
		row:words(m.note, "dim", "cyan")
	end
	return row
end

-- The rows of the card's left side, between its two edges, and which of them has the task. Where the plan has blocked rows
-- the third number is how many cells that row needs to say so and still name the next one; `slim` leaves them out.
local function body(m: any, lead: string, slim: boolean?): ({ any }, number?, number?)
	local rows, at, needs = path(m), nil, nil
	local task = line(2)
	if m.total or m.waiting or m.next or (m.note and m.skills) then
		task:put("└ ", "dim")
		if m.total then
			task:put((m.unit or "task") .. " ", "dim"):put(tostring(m.done), "ink", { bold = true }):put(string.format("/%d ", m.total), "dim")
			task:gauge(100 * m.done / math.max(1, m.total), if m.phone then 5 else 8, GAUGE.task)
			if m.blocked and not slim then
				local said, after = string.format("%d blocked", m.blocked), m.waiting or m.next or m.note
				local label = if m.waiting or not m.next then 0 elseif m.phone then 2 else 7
				local least = task.at + 3 + cells(said) + (if after then 3 + label + math.min(TITLE, cells(after)) else 0)
				if not m.phone or least <= PHONE + 2 then
					task:put(" · ", "dim"):put(said, "ink")
					needs = least
				end
			end
			if m.waiting or m.next or m.note then
				task:put(" · ", "dim")
			end
		end
		if m.waiting then
			task:words(m.waiting, "ink", lead)
		elseif m.next then
			task:put(if m.phone then "" else "next ", "dim"):put("▸ ", lead):put(m.next, "ink")
		elseif m.note then
			task:words(m.note, "dim", lead)
		end
		table.insert(rows, task)
		at = #rows
	elseif m.tool then
		table.insert(rows, task)
		at = #rows
	end
	local longest = 0
	for _, one in m.helpers do
		longest = math.max(longest, cells(cut(one.name, 20)))
	end
	for k, one in m.helpers do
		local sign = HELPER[one.state] or HELPER.running
		local row = line(2):put(if k == #m.helpers then "└─ " else "├─ ", "dim"):put(sign[1] .. " ", sign[2]):put(cut(one.name, 20), "ink"):pad(8 + longest)
		if not m.phone then
			row:put("━━━━", if one.state == "back" then "green" else "rail", { live = if one.state == "running" then "rail" else nil }):gap(1)
		end
		row:put(one.state, sign[2])
		if one.time and not m.phone then
			row:put(" · " .. one.time, "dim")
		end
		if k == #m.helpers and m.more > 0 then
			row:gap(2):put(string.format("+%d more", m.more), "dim")
		end
		table.insert(rows, row)
	end
	local last = skills(line(2), m)
	if m.whose then
		if #last.parts > 0 and m.phone and last.at + 3 + cells(m.whose) > PHONE + 2 then
			table.insert(rows, last)
			last = line(2)
		end
		last:put((if #last.parts > 0 then " · " else "") .. m.whose, "dim")
	end
	table.insert(rows, last)
	if #rows == 2 then
		table.insert(rows, 2, line(2)) -- the sun needs three rows
	end
	-- Nothing goes on past a phone's edge: there the words are cut here.
	for _, row in if m.phone then rows else {} do
		for k, one in row.parts :: { Segment } do
			local room = PHONE + 2 - one.at
			if one.wide > room and not one.gauge then
				one.text = if room > (if one.chip then 3 else 0) then cut(one.text, room - (if one.chip then 2 else 0)) else ""
				one.chip = one.chip and one.text ~= ""
				for n = #row.parts, k + 1, -1 do
					row.parts[n] = nil
				end
				row.at = PHONE + 2
				break
			end
		end
	end
	return rows, at, needs
end

-- What stands in the lower edge, and what goes first where it is too long.
local GOES = { "version", "model", "week", "five", "git" }
local function footing(m: any): { { any } }
	local all = table.clone(m.foot)
	local place = if all[1] and all[1].kind == "ctx" then 2 else 1
	for _, one in if m.phone then {} else { { kind = "week", name = "1w", percent = m.hud.week }, { kind = "five", name = "5h", percent = m.hud.five } } do
		if one.percent then
			table.insert(all, place, one)
		end
	end
	local out = if #all > 0 then { all } else {}
	for _, kind in if #all > 1 then GOES else {} do
		local less = {}
		for _, one in out[#out] do
			if one.kind ~= kind then
				table.insert(less, one)
			end
		end
		if #less > 0 and #less < #out[#out] then
			table.insert(out, less)
		end
	end
	return out
end

local function facts(list: { any }): any
	local row = line(3)
	for k, one in list do
		if k > 1 then
			row:put(" · ", "dim")
		end
		if one.kind == "ctx" then
			row:put("ctx ", "dim"):put(string.format("%d%%", one.percent), heat(one.percent, "name")):gap(1):gauge(one.percent, 5, GAUGE[heat(one.percent, "ctx")])
			if one.size then
				row:gap(1):put(one.size, "dim")
			end
		elseif one.percent then
			row:put(grid.quarter(one.percent) .. " ", heat(one.percent, "green")):put(one.name .. " ", "dim"):put(string.format("%d%%", one.percent), heat(one.percent, "green"))
		elseif one.kind == "git" then
			row:put("⑂ ", "dim"):put(cut(one.text, 28), "cyan")
		else
			row:put(one.text, if one.kind == "version" then "dim" else "ink")
		end
	end
	return row:gap(1)
end

-- The status line below the input: the same facts in the same order as on the terminal's. They go on in a
-- second line where one is too narrow for all of them, and with `short` in as many as they need.
local function status(m: any, narrow: boolean, short: boolean?): { any }
	local hud = m.hud
	local rows = { line():chip("🔥LIT" .. (if hud.version then " " .. hud.version else ""), "tone", PILL) }
	local turn = 0
	-- On a phone, and in a short line, a part that finds no place in its row begins the next one.
	local function part(wide: number)
		turn += 1
		if narrow and (m.phone or short) and rows[#rows].at + 3 + wide > PHONE + 2 then
			table.insert(rows, line())
		end
		if #rows[#rows].parts == 0 then
			return rows[#rows]
		end
		return rows[#rows]:gap(1):put("│", if turn == 1 then "name" else BARS[(turn - 2) % #BARS + 1]):gap(1)
	end
	if hud.model then
		part(cells(hud.model)):put(hud.model, "name")
	end
	local percent = hud.percent
	local ctx = part(18):put("ctx ", "name")
	if percent then
		ctx:gauge(percent, 5, METER[if percent >= 90 then "hot" elseif percent >= 70 then "warm" else "ctx"], true)
	end
	ctx:put((if percent then string.format("%d%%", percent) else "--%") .. (if hud.size then "/" .. hud.size else ""), "name")
	if hud.handoff then
		part(11):put(string.format("handoff@%d%%", hud.handoff), "name")
	end
	if narrow and not m.phone and not short then
		table.insert(rows, line())
	end
	for _, one in { { "5h", hud.five, hud.five_left }, { "1w", hud.week, hud.week_left } } do
		local used, left = one[2] :: number?, if one[3] then " ↻ " .. one[3] else ""
		local level = if not used or used < 70 then "calm" elseif used < 90 then "warm" else "hot"
		part(10 + cells(left)):put(one[1] .. " ", "name"):gauge(used or 0, 4, METER[level], true):put(if used then string.format("%d%%", used) else "--%", if used then level else "name"):put(left, "name")
	end
	if hud.git then
		part(4 + cells(cut(hud.git, 28))):put("git " .. cut(hud.git, 28), "name")
	end
	if hud.last then
		table.insert(rows, line():put("└─ " .. cut(hud.last, if m.phone then PHONE else 88), "said"))
	end
	return rows
end

local BOX = "content: \"\"; display: block; box-sizing: border-box; background-repeat: no-repeat;"
local SPAN = 380 -- px, the right picture
local HIGH = 560 -- px of the chat; a lower one has no place for the LIT picture
local LOW = 460 -- px of the pane; under that one row stays above the input and one below
local NARROW = 72 -- cells; a narrower card has no evening

-- A length on the page. The input's part is zoomed (fit.luau), and so are these; a phone's card keeps its size.
local function plainly(px: number): string
	return string.format("%.1fpx", px)
end
local function unzoomed(px: number): string
	return string.format("calc(%.1fpx / var(--sf-zoom, 1))", px)
end

--- The evening of a look by day or by night, for the whole window: it is the same in every chat.
local function night(name: string, theme: string, face: string?): (string, string)
	local look = LOOKS[name] or LOOKS.work
	local sky = if theme == "light" and look.light then look.light.sun else look.sun
	local wide, high, shapes = evening.film(sky.sun, sky.sea, sky.stars or { "#7dcfff", "#bb9af7" }, if theme == "light" then "#d5dae2" else "#30363d", not look.moves)
	local film = picture(wide, high, shapes, face)
	return string.format("html { --lit-night-%s-%s: %s; }\n%s", theme, name, film, evening.KEYFRAMES), film
end

-- A long tool name is cut: the tool and its clock stand at the right end of the task's row, beside the sun.
local function toolname(m: any): string
	return cut(string.gsub(m.tool.name, "%c", " "), if #m.helpers > 2 then 24 else 11)
end

--- The sheet of one pane, its pictures (Tern should have read them before the sheet comes), and what ticks.
--- `where` selects the pane.
local function chat(where: string, m: any, name: string, fresh: { [string]: boolean }): (string, { string })
	local look = LOOKS[m.look] or LOOKS.work
	local moves = look.moves and not m.still
	local size: fit.Fit = m.fit or fit.PHONE
	local z = if m.fit then plainly else unzoomed
	-- A width or a height of the pane, which Tern does not zoom.
	local function pane(px: number): string
		return string.format("%.0fpx", px * size.zoom)
	end
	-- The pane in which the card is so many cells wide.
	local function holds(wide: number): string
		return pane(wide * CH - LEFT - RIGHT + size.beside)
	end
	-- The card and the input take less than 300 px of a pane before the zoom.
	local lowest = string.format("%.0fpx", math.max(LOW, 300 * size.zoom))
	local brand = if look.pill then "night" else "tone"
	local top = line(3):chip("🔥 LIT", brand, look.pill or PILL, "brand"):put(" · ", "dim"):put(cut(m.title, 40), look.lead, { bold = m.look ~= "idle" }):gap(1)
	local rows, task, needs = body(m, look.lead)
	-- The rows of a chat too narrow for the blocked ones. On a phone, whose width is known, `body` has decided already.
	local slim = if needs and not m.phone then (body(m, look.lead, true)) else nil
	for _, all in { rows, slim :: any } do
		table.insert(all, 1, top)
		table.insert(all, line())
	end
	local high = #rows * ROW
	local foot = high - ROW
	local function reach(lines: { any }): number
		local far = 0
		for _, row in lines do
			far = math.max(far, row.at)
		end
		return far * CH + 8
	end
	local wide = reach(rows)
	-- The facts in the lower edge, all of them first. In a narrow chat some go, each as a whole.
	local feet = {}
	for k, list in footing(m) do
		feet[k] = facts(list)
	end

	local state = m.state .. (if string.sub(m.state, -2) == "||" then "" elseif m.look == "idle" then " ○" elseif m.look == "done" then " ✓" else " ●")
	local ends = (cells(state) + 4) * CH - RIGHT -- a blank, the state, a blank, a dash and the corner
	local hud, tight, short_hud = status(m, m.phone == true), status(m, true), status(m, true, true)
	local low = #hud * ROW
	local span, span_tight, span_short = reach(hud), reach(tight), reach(short_hud)
	-- The chat width under which the facts take two lines. A phone's line stays as wide as the input.
	local need, need_tight = hud[1].at * CH, math.max(tight[1].at, tight[2].at) * CH
	local two = if not m.phone then need + size.row elseif need > size.most then 99999 else need + size.beside
	-- And the one under which two are not enough. A phone folds them by itself.
	local many = if m.phone then 0 else math.min(two, need_tight + size.beside)
	-- Where the card begins in the input's part. The status line begins there too; one row of facts that is wider than the
	-- card grows to both sides, so the input stays in its middle.
	local start = string.format(if size.right == "auto" then "calc((100%% - %s) / 2)" else "calc(100%% - %s - %s)", size.inner, size.right)
	local function stands(left: string): string
		return string.format("width: %s; margin: %s 0 0 %s;", if m.phone then size.inner else string.format("calc(100%% - %s - %.1fpx)", left, size.past), z(6), left)
	end
	-- A last request that is too long fades out, but no fact does.
	local function fade(facts: number): string
		return string.format("mask-image: linear-gradient(90deg, #000 max(%s, calc(100%% - 24px)), transparent);", z(facts))
	end

	-- How many cells a row keeps free at its right end for the sun; the dome is narrower in the upper rows.
	local function under(k: number): number
		return evening.CELLS + 2 + k - #rows
	end

	-- A picture is named once, as a property of the chat, and used by its name: some rules below use the same ones.
	local pictures, names, light = {}, { {}, {} }, 1
	local function own(wide: number, high: number, shapes: { string }): string
		local url = picture(wide, high, shapes, size.face)
		local name = "--lit-p" .. #pictures
		table.insert(pictures, url)
		table.insert(names[light], name .. ": " .. url .. ";")
		return "var(" .. name .. ")"
	end
	local short = line():chip("🔥 LIT", brand, look.pill or PILL):put(" · ", "dim"):put(cut(m.title, 40), look.lead)
	if m.waiting then
		short:put(" · ", "dim"):words(m.waiting, "ink", look.lead)
	elseif m.total then
		short:put(string.format(" %d/%d", m.done, m.total), "ink")
	end
	local function edges(theme: string): { string }
		return if theme == "light" and look.light then look.light.edge else look.edge
	end
	local function themed(theme: string): { string }
		local edge = edges(theme)
		local function lefts(list: { any }): string
			local left = draw(list, theme, moves, LEFT)
			table.insert(left, string.format("<path fill='none' stroke='%s' d='M12.1 8.5H4.5A4 4 0 0 0 .5 12.5V%.1fA4 4 0 0 0 4.5 %.1fH12.1'/>", edge[1], high - 12, high - 8))
			return own(wide, high, left)
		end
		local right = { string.format("<path fill='none' stroke='%s' d='M%.1f 8.5H%.1fA4 4 0 0 1 %.1f 12.5V%.1fA4 4 0 0 1 %.1f %.1fH%.1f'/>", edge[3], SPAN - 12.1, SPAN - 4.5, SPAN - 0.5, high - 12, SPAN - 4.5, high - 8, SPAN - 12.1) }
		local said = line():put(state, look.lead, { bold = m.look ~= "idle" })
		table.move(draw({ said }, theme, false, SPAN - ends + CH), 1, 9, 2, right)
		return {
			lefts(rows), own(SPAN, high, right), own(span, low, draw(hud, theme)), own(span_tight, #tight * ROW, draw(tight, theme)),
			own(short.at * CH + 8, ROW, draw({ short }, theme)), own(SPAN, ROW, draw({ said }, theme, false, SPAN - (cells(state) + 1) * CH)),
			if m.phone then nil else own(span_short, #short_hud * ROW, draw(short_hud, theme)),
			if slim then lefts(slim) else nil,
		}
	end

	-- Words that are too long end with … before the sun, the live tool or the right edge, and never inside a letter or a pill.
	-- Only the sheet knows the width of the chat, so it has a step for every second cell.
	local tool = if m.tool then cells(toolname(m)) + 8 else 0 -- the sign, the name, the clock of `12:34`
	local cuts, steps, evens, thin = {}, {}, NARROW, nil :: number?
	if not m.phone then
		local most = 0
		for _, k in { 2, (task or 0) + 1, #rows - 1 } do
			if k == 1 or cuts[k] then
				continue
			end
			local at, bare = rows[k].at, 2 + (if task and k == task + 1 and tool > 0 then tool + 1 else 0)
			cuts[k] = { at = at, ends = rows[k]:ends(), bare = bare, sunny = if k > #rows - 4 then under(k) else bare }
			most = math.max(most, at + bare, at + cuts[k].sunny)
			if slim and task and k == task + 1 then
				cuts[k].slim = { at = slim[k].at, ends = slim[k]:ends() }
				-- A width the card never gets counts as none, because the pane can be wider than the card.
				local function from(wide: number): number
					return if wide > (size.most + LEFT + RIGHT) // CH then 99999 else wide
				end
				thin = from((needs :: number) + bare)
				evens = math.max(evens, from((needs :: number) + cuts[k].sunny))
			end
		end
		-- The evening stays away where the stage at work, the blocked rows or a helper would stand under the sun.
		for k = math.max(2, #rows - 3), #rows - 1 do
			evens = math.max(evens, (if cuts[k] then rows[k].now or 0 else rows[k].at) + under(k))
		end
		local widths = { evens }
		if thin and thin ~= evens then
			table.insert(widths, thin)
		end
		for n = math.min(most, (size.most + LEFT + RIGHT) // CH), 24, -2 do
			if n ~= evens and n ~= thin then
				table.insert(widths, n)
			end
		end
		table.sort(widths, function(one, other)
			return one > other
		end)
		for n, wide in widths do
			local set = {}
			for k, one in cuts do
				local row = if one.slim and wide < (thin :: number) then one.slim else one
				local room, last = wide - (if wide >= evens then one.sunny else one.bare), #row.ends
				while last > 1 and row.ends[last] > room - 1 do
					last -= 1
				end
				table.insert(set, string.format("--lit-cut-%d: %s;", k, if row.at <= room then "9999px" else z(row.ends[last] * CH + LEFT)))
			end
			local rule = string.format("%s .tv-dock { %s }", where, table.concat(set, " "))
			table.insert(steps, if n == 1 then rule else string.format("@container lit (width < %s) { %s }", holds(widths[n - 1]), rule))
		end
	end

	-- What shows of the left picture: the rows as far as they go, and the edge at the right.
	local sizes, spots = { z(1.6) .. " 100%" }, { "100% 0" }
	for k = 1, #rows do
		if cuts[k] then
			table.insert(sizes, string.format("var(--lit-cut-%d) %s", k, z(ROW + 0.5)))
			table.insert(spots, "0 " .. z((k - 1) * ROW))
		else
			local from = k
			while from > 1 and not cuts[from - 1] do
				from -= 1
			end
			if k == #rows or cuts[k + 1] then
				table.insert(sizes, "100% " .. z((k - from + 1) * ROW + (if k == #rows then 0 else 0.5)))
				table.insert(spots, "0 " .. z((from - 1) * ROW))
			end
		end
	end

	local from = top.at * CH + LEFT
	local a, b, c, d = where .. " .sf-dock::before", where .. " .tv-dock::before", where .. " .sf-dock::after", where .. " .tv-dock::after"
	-- What moves: the badges with their films, the lights on the rails and the comet of the edges.
	local badges: { glow.Badge }, lights: { glow.Light } = {}, {}
	if moves then
		for k, row in rows do
			for _, one in row.parts :: { Segment } do
				local x, y = one.at * CH + LEFT, (k - 1) * ROW
				if one.live == "rail" then
					table.insert(lights, { x = x, y = y + 7.5, wide = CH, cells = one.wide, late = k * 0.17 })
				elseif one.live then
					table.insert(badges, { x = x, y = y, paint = grid.badge(one.text, one.colours :: { string }), breath = if one.live == "brand" then 0.26 elseif one.live == "stage" then 0.22 else 0, sweep = one.live ~= "brand", fresh = fresh[one.text] == true })
				end
			end
		end
	end
	local moving, sizes_moving, spots_moving = {}, {}, {}
	for _, badge in badges do
		local wide, tall, shapes = glow.film(badge, high + 8)
		table.insert(moving, own(wide, tall, shapes))
		table.insert(sizes_moving, z(wide) .. " " .. z(tall))
		table.insert(spots_moving, z(badge.x) .. " " .. z(badge.y))
	end
	for _, light in lights do
		table.insert(moving, "linear-gradient(rgba(255, 255, 255, 0.75), rgba(255, 255, 255, 0.75))")
		table.insert(sizes_moving, z(light.wide) .. " " .. z(2))
		table.insert(spots_moving, "-20px 0")
	end
	if moves then
		table.move(glow.COMETS, 1, 2, #moving + 1, moving)
		table.insert(sizes_moving, z(glow.COMET) .. " " .. z(1))
		table.insert(sizes_moving, string.format("min(%s, calc(100%% - var(--lit-base) - %s)) %s", z(glow.COMET), z(12.1), z(1)))
		table.insert(spots_moving, "-200px 0")
		table.insert(spots_moving, "-200px 0")
	end
	local function listed(first: { string }, last: { string }, middle: { string }): string
		local all = table.clone(first)
		table.move(middle, 1, #middle, #all + 1, all)
		table.move(last, 1, #last, #all + 1, all)
		return table.concat(all, ", ")
	end
	local still_first = { "0 0", "100% 0", "0 " .. z(foot) }
	local still_last = { z(from) .. " " .. z(8), "var(--lit-base) " .. z(foot + 8) }
	local opens = false
	for _, badge in badges do
		opens = opens or badge.fresh
	end

	local rise = if m.fit then "var(--lit-rise, 0px)" else "calc(var(--lit-rise, 0px) / var(--sf-zoom, 1))"
	local function images(theme: string): string
		light = if theme == "light" then 2 else 1
		local now, out = themed(theme), {}
		if thin then
			table.insert(out, string.format("%s .tv-dock { --lit-left: %s; } @container lit (width < %s) { %s .tv-dock { --lit-left: %s; } }", where, now[1], holds(thin), where, now[8]))
			now[1] = "var(--lit-left)"
		end
		local edge = edges(theme)
		local bar = string.format("linear-gradient(90deg, %s, %s 45%%, %s)", edge[1], edge[2], edge[3])
		for k, row in feet do
			local rule = string.format("%s { background-image: %s; } %s .sf-dock { --lit-base: %s; }", a, listed({ now[1], now[2], own(row.at * CH + LEFT, ROW, draw({ row }, theme, false, LEFT)) }, { bar, bar }, moving), where, z(row.at * CH + LEFT))
			-- The edge goes on behind them for a cell at least, and ends in the corner.
			table.insert(out, if k == 1 then rule else string.format("@container lit (width < %s) { %s }", holds(feet[k - 1].at + 3), rule))
		end
		if #feet == 0 then
			table.insert(out, string.format("%s { background-image: %s; } %s .sf-dock { --lit-base: %s; }", a, listed({ now[1], now[2], "none" }, { bar, bar }, moving), where, z(12.1)))
		end
		table.insert(out, string.format("%s { background-image: var(--lit-night-%s-%s); } %s { background-image: %s; }", b, theme, m.look, c, now[3]))
		table.insert(out, string.format("@container lit (width < %s) and (height >= %s) { %s { background-image: %s; } }", pane(two), lowest, c, now[4]))
		if now[7] then
			table.insert(out, string.format("@container lit (width < %s) and (height >= %s) { %s { background-image: %s; } }", pane(many), lowest, c, now[7]))
		end
		table.insert(out, string.format("@container lit (height < %s) { %s { background-image: %s, %s; } }", lowest, a, now[5], now[6]))
		if next(cuts) then
			local dots = own(CH, ROW, draw({ line():put("…", "dim") }, theme))
			table.insert(out, string.format("%s { background-image: var(--lit-tool-ink, none)%s; }", d, string.rep(", " .. dots, 3)))
		end
		-- The LIT picture stands above the card, in the padding of the input's part. A phone's own rule for that
		-- padding would win without the mark.
		if m.new or m.began then
			local across, tall, shapes = mark.draw(theme, INK[theme].ink, m.hud.version, if m.new then nil else m.began)
			-- It begins where the card does. For a place 100% is the width without the picture, so that is added.
			local whole = string.format("(100%% + %s)", z(across))
			local left = string.gsub(start, "100%%", { ["100%"] = whole })
			table.insert(out, string.format("@container lit (height >= %s) { %s .tv-dock { --lit-rise: %.1fpx; } %s .sf-dock { padding-top: %s !important; background: %s %s calc(-1 * %s) / %s %s no-repeat content-box border-box; } }",
				pane(HIGH), where, tall + mark.GAP, where, rise, own(across, tall, shapes), left, rise, z(across), z(tall)))
		end
		return table.concat(out, "\n")
	end

	local out = {
		-- Tern leaves 24 px above the input's part; the card stands there, so both of its halves start at the same height.
		string.format("%s .tn-body { container: lit / size; } %s .sf-dock { padding-top: %s; }", where, where, rise),
		string.format("%s { %s width: %s; height: %s; margin: 0 %s %s auto;", a, BOX, size.inner, z(high), size.right, z(14)),
		-- Words that are longer than the card end before its right edge.
		string.format("border-right: %s solid transparent; background-origin: border-box; background-clip: padding-box%s;", z(2), string.rep(", border-box", 4 + #sizes_moving)),
		string.format("background-size: %s; background-position: %s; %s",
			listed({ z(wide) .. " " .. z(high), z(SPAN) .. " " .. z(high), "var(--lit-base) " .. z(ROW) }, { string.format("calc(100%% - %s) %s", z(from + ends), z(1)), string.format("calc(100%% - var(--lit-base) - %s) %s", z(12.1), z(1)) }, sizes_moving),
			listed(still_first, still_last, spots_moving), if moves then glow.play(name, opens) else ""),
		string.format("mask-image: linear-gradient(#000, #000)%s; mask-size: %s; mask-position: %s; mask-repeat: no-repeat; }", string.rep(", linear-gradient(#000, #000)", #sizes - 1), table.concat(sizes, ", "), table.concat(spots, ", ")),
		string.format("@media (prefers-reduced-motion: reduce) { %s, %s { animation: none; } }", a, b),
		if moves then glow.keyframes(name, still_first, badges, lights, still_last, high + 8, { from = from, ends = ends, foot = foot }, z) else "",
		-- A chat with background jobs or helpers has its input at `order: 1`, and the line stands below that.
		string.format("%s { %s order: 2; %s height: %s; background-size: %s %s; %s }",
			c, BOX, stands(if m.phone then start else string.format("calc(%s + min(0px, (%s - %s) / 2))", start, size.inner, z(need))), z(low), z(span), z(low), fade(if m.phone then 0 else need)),
		string.format("@container lit (width < %s) { %s { %s height: %s; background-size: %s %s; %s } }", pane(two), c, stands(start), z(#tight * ROW), z(span_tight), z(#tight * ROW), fade(if m.phone then 0 else need_tight)),
		string.format("@container lit (width < %s) { %s { height: %s; background-size: %s %s; %s } }", pane(many), c, z(#short_hud * ROW), z(span_short), z(#short_hud * ROW), fade(0)),
		table.concat(steps, "\n"),
	}
	if not m.phone then
		-- The evening shows where no words are: every row of it begins behind the words of the card's row, and the tool at
		-- work has the end of its row.
		local dusk, dusk_spots = {}, {}
		for k = 1, 3 do
			local row = #rows - 4 + k
			local words, sun = rows[row].at * CH + LEFT + (if size.inset then 12 else 0), evening.SIDE - (3 - k) * CH
			local ends = if task and row == task + 1 and tool > 0 then string.format(", #000 calc(100%% - %.1fpx), transparent calc(100%% - %.1fpx)", (tool + 1) * CH + evening.EDGE, (tool + 1) * CH + evening.EDGE) else ""
			dusk[k] = string.format("linear-gradient(90deg, transparent min(%.0fpx, calc(100%% - %.1fpx)), #000 min(%.0fpx, calc(100%% - %.1fpx))%s)", words + 6, sun, words + 20, sun, ends)
			dusk_spots[k] = string.format("0 %.1fpx", (k - 1) * ROW)
		end
		local place = string.format("position: absolute; zoom: %.4f; pointer-events: none; right: calc((100%% - %s) / 2); width: %s;", size.zoom, size.wide, size.wide)
		table.insert(out, string.format("%s { %s %s top: calc(%.1fpx + var(--lit-rise, 0px)); height: %.1fpx; background-size: %.1fpx; background-position: 100%% 0; mask-image: %s; mask-size: 100%% %.1fpx; mask-position: %s; mask-repeat: no-repeat; %s }",
			b, BOX, place, foot - 3 * ROW, 3 * ROW, evening.WIDE, table.concat(dusk, ", "), ROW, table.concat(dusk_spots, ", "), if moves then evening.PLAY else ""))
		-- The last layer has the tool at work, one line of text coloured along its length, and the dots of the words that were cut.
		local dots = { string.format("calc(100%% - %.1fpx) %.1fpx", evening.EDGE, ((task or 1) - 1) * ROW) }
		for _, k in { 2, (task or 1) + 1, #rows - 1 } do
			table.insert(dots, string.format("calc(var(--lit-cut-%d, 9999px) + %s) %.1fpx", k, size.inset or "0px", (k - 2) * ROW))
		end
		table.insert(out, string.format("%s { %s %s z-index: 1; content: var(--lit-tool, \"\"); top: calc(%.1fpx + var(--lit-rise, 0px)); height: %.1fpx; padding: %.1fpx %.1fpx 0 0; text-align: right; white-space: pre; font: 13px/16.5px var(--tv-font, var(--mono)); letter-spacing: calc(7.8px - 1ch); color: transparent; background-origin: border-box; background-clip: text, border-box, border-box, border-box; background-size: %.1fpx 16.5px, 7.8px 16.5px, 7.8px 16.5px, 7.8px 16.5px; background-position: %s; }",
			d, BOX, place, ROW, foot - ROW, ((task or 1) - 1) * ROW, evening.EDGE, 40 * CH, table.concat(dots, ", ")))
		table.insert(out, string.format("@container lit (width < %s) { %s { display: none; } }", holds(evens), b))
	end
	for _, more in {
		-- Little height: one row for the card and one for the status line.
		string.format("@container lit (height < %s) { %s { height: %s; background-size: %s %s, %s %s; background-position: 0 0, 100%% 0; mask-image: none; animation: none; } %s { height: %s; background-size: %s %s; } %s, %s { display: none; } }",
			lowest, a, z(ROW), z(short.at * CH + 8), z(ROW), z(SPAN), z(ROW), c, z(ROW), z(span), z(low), b, d),
		images("dark"),
		string.format("@media (prefers-color-scheme: light) { %s }", images("light")),
		string.format("%s .tv-dock { %s }", where, table.concat(names[1], " ")),
		string.format("@media (prefers-color-scheme: light) { %s .tv-dock { %s } }", where, table.concat(names[2], " ")),
	} do
		table.insert(out, more)
	end
	return table.concat(out, "\n"), pictures
end

--- The live tool with its clock, at the right end of the task's row: its words, and their colours along the line.
local function tick(where: string, m: any, now: number): string
	if not m.tool then
		return ""
	end
	local name = toolname(m)
	local all = 40 * CH
	local tail, words = (cells(m.tool.time) + 1) * CH, cells(name) * CH
	local function ink(theme: string): string
		local p = INK[theme]
		return string.format("%s .tv-dock { --lit-tool-ink: linear-gradient(90deg, %s 0 %.1fpx, %s 0 %.1fpx, %s 0); }", where, p.cyan, all - tail - words, p.ink, all - tail, p.dim)
	end
	return string.format('%s .tv-dock { --lit-tool: "%s %s %s"; } %s @media (prefers-color-scheme: light) { %s }',
		where, SPIN[now % #SPIN + 1], string.gsub(name, '[\\"]', "\\%0"), m.tool.time, ink("dark"), ink("light"))
end

return { chat = chat, tick = tick, night = night }
