--!strict
-- Draws the LIT card above a chat's input and the status line below it, as a style sheet for that chat's pane. Tern gives a
-- plugin no place of its own inside a chat, but generated content stands in its flow: it moves with the input, covers
-- nothing, and is gone with the sheet. The card is made of pictures, because generated content has one colour for all of
-- its letters. Tern reads a picture with letters on the side, so only facts are in them; the clock that ticks is text.

local evening = require("./evening")
local fit = require("./fit")
local glow = require("./glow")
local mark = require("./mark")

local CH = 7.2 -- px, a cell of the 12 px mono face
local ROW = 20
local PHONE = 43 -- cells; the words that fit in a row on a phone

-- `live` names a pill that moves while Claude works, or a rail a light walks along.
type More = { fill: string?, gauge: number?, live: string?, bold: boolean? }
type Segment = { text: string, ink: string, at: number, wide: number } & More

local INK = {
	dark = {
		ink = "#e8ecf4", dim = "#7d8590", rail = "#46505c", track = "#2a2340", chip = "#2b2f38", chipink = "#c3cad4", night = "#0b0f14",
		flame = "#ff6337", rose = "#ff4c66", pink = "#ff2d95", plum = "#d85cd0", violet = "#b48cff", cyan = "#5fd7ff", green = "#6bdb8f", amber = "#ffaf3c", red = "#ff5f5f",
	},
	light = {
		ink = "#1f2430", dim = "#5f6672", rail = "#c3cad4", track = "#ddd6ee", chip = "#e4e6ea", chipink = "#40474f", night = "#0b0f14",
		flame = "#bd3f0b", rose = "#c02a42", pink = "#c0186b", plum = "#93309e", violet = "#6a3fd1", cyan = "#006f99", green = "#17783f", amber = "#9a5b00", red = "#c42f2f",
	},
}
local FIRE = { "flame", "rose", "pink", "plum", "violet", "cyan" }

-- By look: the border from left to right, the leading ink, the pill of the stage at work, the LIT pill, the evening.
local COLD = { sun = { "#7dcfff", "#7aa2f7", "#c890dc" }, sea = { "#f7768e", "#bb9af7", "#7aa2f7", "#7dcfff", "#3d59a1" } }
local GOLD = { sun = { "#ffc95a", "#ffaf3c", "#e08a1e" }, sea = { "#ffd98a", "#ffaf3c", "#e08a1e", "#9a6420", "#5a4020" } }
local NIGHT = { sun = { "#466f82", "#46587f", "#6b5276" }, sea = { "#6b5276", "#5d5c86", "#46587f", "#466f82", "#30405e" } }
local MINT = { sun = { "#d6f5aa", "#96e696", "#6bdb8f" }, sea = { "#d6f5aa", "#6bdb8f", "#5fd7ff", "#7aa2f7", "#3d59a1" } }
local LOOKS = {
	work = { moves = true, edge = { "#ff2d95", "#b48cff", "#5fd7ff" }, lead = "cyan", chip = { "#b48cff", "#5fd7ff" }, sun = COLD },
	idle = { edge = { "#82305a", "#67578c", "#3f7286" }, lead = "dim", chip = { "#b48cff", "#5fd7ff" }, sun = NIGHT },
	turn = { edge = { "#ffaf3c", "#ffd080", "#ffaf3c" }, lead = "amber", chip = { "#ff9a3c", "#ffc95a" }, pill = { "#ffc95a", "#ffaf3c" }, sun = GOLD },
	paused = { edge = { "#ffaf3c", "#ffd080", "#ffaf3c" }, lead = "amber", chip = { "#8a7350", "#a58a5e" }, sun = GOLD },
	done = { edge = { "#5fd7ff", "#6bdb8f", "#5fd7ff" }, lead = "green", chip = { "#5fd7ff", "#6bdb8f" }, sun = MINT },
	review = { moves = true, edge = { "#ff2d95", "#b48cff", "#5fd7ff" }, lead = "cyan", chip = { "#b48cff", "#5fd7ff" }, sun = COLD },
	rewind = { moves = true, edge = { "#ff2d95", "#ffd23c", "#9b6bff" }, lead = "violet", chip = { "#ff2d95", "#5fd7ff" }, sun = COLD },
}
local PILL = { "#7dcfff", "#7aa2f7", "#bb9af7", "#f7768e" }
local HELPER = { running = { "●", "green" }, waiting = { "○", "dim" }, back = { "✓", "green" }, failed = { "✗", "red" }, blocked = { "!", "amber" } }
local SPIN = { "⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏" }

-- How many cells a text takes: Hangul and Han come from a narrower face than two cells, an emoji from a wider one than one.
local function cells(text: string): number
	local wide = 0
	for _, code in utf8.codes(text) do
		wide += if code >= 0x1F000 then 1.667 elseif code >= 0x1100 and (code <= 0x11FF or code >= 0x2E80 and code <= 0xD7A3 or code >= 0xF900 and code <= 0xFAFF or code >= 0xFF00 and code <= 0xFF60) then 1.445 else 1
	end
	return wide
end

local function cut(text: string, most: number): string
	if cells(text) <= most then
		return text
	end
	local out, wide = {}, 1
	for _, code in utf8.codes(text) do
		local letter = utf8.char(code)
		wide += cells(letter)
		if wide > most then
			break
		end
		table.insert(out, letter)
	end
	return table.concat(out) .. "…"
end

-- One line of letters. Every part starts on a whole cell, so colours and pills meet their letters.
local Line = {}
Line.__index = Line
local function line()
	return setmetatable({ parts = {} :: { Segment }, text = {} :: { string }, at = 0 }, Line)
end
function Line.pad(self: any, to: number)
	-- A blank is one cell, so what follows a wide text stands less than a cell off; its colour is laid where it stands.
	while self.at + 0.5 < to do
		table.insert(self.text, " ")
		self.at += 1
	end
	return self
end
function Line.put(self: any, text: string, ink: string, more: More?)
	local wide = cells(text)
	table.insert(self.parts, { text = text, ink = ink, at = self.at, wide = wide, fill = more and more.fill, gauge = more and more.gauge, live = more and more.live, bold = more and more.bold })
	table.insert(self.text, text)
	self.at += wide
	return self
end
function Line.gap(self: any, n: number)
	return self:pad(self.at + n)
end
function Line.chip(self: any, text: string, ink: string, fill: string, live: string?)
	return self:gap(1):put(text, ink, { fill = fill, live = live, bold = ink == "night" }):gap(1)
end
function Line.gauge(self: any, percent: number?, wide: number, fill: string)
	return self:put(string.rep(" ", wide), "ink", { fill = fill, gauge = percent or 0 })
end
-- Words with `commands` between backticks: those lead.
function Line.words(self: any, text: string, ink: string, bright: string)
	for plain, command in string.gmatch(text .. "``", "([^`]*)`([^`]*)`") do
		if plain ~= "" then
			self:put(plain, ink)
		end
		if command ~= "" then
			self:put(command, bright)
		end
	end
	return self
end

local ESCAPES = { ["&"] = "&amp;", ["<"] = "&lt;", [">"] = "&gt;", ['"'] = "&quot;" }
local function plain(text: string): string
	return (string.gsub(string.gsub(text, "[%c]", " "), '[&<>"]', ESCAPES))
end

local URL = { ["%"] = "%25", ["#"] = "%23", ['"'] = "'" } -- letters come here with their quotes escaped
local function picture(wide: number, high: number, body: { string }): string
	local svg = string.format('<svg xmlns="http://www.w3.org/2000/svg" width="%.1f" height="%d" font-family="Ioskeley Mono Term, SF Mono, Menlo, Consolas, monospace" font-size="12" font-weight="500" xml:space="preserve">%s</svg>', wide, high, table.concat(body))
	return 'url("data:image/svg+xml,' .. string.gsub(svg, '[%%#"]', URL) .. '")'
end

local function gradient(id: string, colours: { string }): string
	local stops = {}
	for k, colour in colours do
		stops[k] = string.format('<stop offset="%.2f" stop-color="%s"/>', (k - 1) / math.max(1, #colours - 1), colour)
	end
	return string.format('<linearGradient id="%s">%s</linearGradient>', id, table.concat(stops))
end

-- The letters of the rows on their pills and gauges.
local function draw(rows: { any }, theme: string, look: any, moving: boolean?): { string }
	local palette = INK[theme]
	local letters, shapes = {}, {}
	local gradients: { [string]: { string } } = { lit = look.pill or PILL, now = look.chip, task = { "#ff2d95", "#b48cff", "#5fd7ff" }, ctx = { "#8f6bff", "#b48cff" } }
	for k, row in rows do
		local y = (k - 1) * ROW
		for _, one in row.parts do
			local x, wide = one.at * CH, one.wide * CH
			if string.find(one.text, "%S") then
				table.insert(letters, string.format('<text x="%.1f" y="%d" fill="%s"%s>%s</text>', x, y + 14, palette[one.ink] or one.ink, if one.bold then ' font-weight="700"' else "", plain(one.text)))
			end
			local fill = one.fill
			if fill then
				fill = palette[fill] or fill
				local id = string.match(fill, "^url%(#(%a+)%)$")
				if id and gradients[id] then
					table.insert(shapes, gradient(id, gradients[id])) -- once, and only where a pill uses it
					gradients[id] = nil :: any
				end
				if one.gauge then
					table.insert(shapes, string.format('<clipPath id="g%d-%d"><rect x="%.1f" y="%d" width="%.1f" height="11" rx="5.5"/></clipPath><g clip-path="url(#g%d-%d)"><rect x="%.1f" y="%d" width="%.1f" height="11" fill="%s"/><rect x="%.1f" y="%d" width="%.1f" height="11" fill="%s"/></g>',
						k, one.at, x, y + 5, wide, k, one.at, x, y + 5, wide, palette.track, x, y + 5, wide * math.clamp(one.gauge, 0, 100) / 100, fill))
				elseif not (moving and one.live) then
					table.insert(shapes, string.format('<rect x="%.1f" y="%d" width="%.1f" height="18" rx="9" fill="%s"/>', x - CH * 0.9, y + 1, wide + CH * 1.8, fill))
				end
			end
		end
	end
	return table.move(letters, 1, #letters, #shapes + 1, shapes)
end

local function heat(percent: number, calm: string): string
	return if percent >= 90 then "red" elseif percent >= 70 then "amber" else calm
end

local STAGE = { done = " ✓" }
-- The stages in their order. On a phone what does not fit in a row goes on in the next row.
local function path(m: any): { any }
	local row = line():pad(2)
	local rows = { row }
	if not m.stages then
		row:put("○ PLAN", "dim"):gap(1):put("──", "rail"):gap(1):put("○ WORK", "dim"):gap(1):put("──", "rail"):gap(1):put("○ REVIEW", "dim")
		return rows
	end
	for k, stage in m.stages do
		local colour = FIRE[(k - 1) % #FIRE + 1]
		if k > 1 then
			local before = m.stages[k - 1].state
			if m.phone and row.at + 4 + cells(stage.name) + (if stage.state == "now" or stage.state == "done" then 2 else 0) > PHONE then
				row = line():pad(2)
				table.insert(rows, row)
			else
				row:gap(1)
			end
			row:put(if before == "done" then "━━" else "──", if before == "done" then FIRE[(k - 2) % #FIRE + 1] else "rail", { live = if stage.state == "now" then "rail" else nil }):gap(1)
		end
		if stage.state == "now" then
			row:chip(stage.name, "night", "url(#now)", "stage")
		else
			row:put(stage.name .. (STAGE[stage.state] or ""), if stage.state == "done" then colour else "dim")
		end
	end
	return rows
end

local function skills(row: any, m: any)
	if m.skills then
		row:put("skills", "dim"):gap(1)
		for k, skill in m.skills do
			row:gap(if k > 1 then 1 else 0):chip(skill.id, if skill.now then "night" else "chipink", if skill.now then (if m.look == "turn" then "#ffc95a" else "#5fd7ff") else "chip", if skill.now then "skill" else nil)
		end
	elseif m.note then
		row:words(m.note, "dim", "cyan")
	end
	return row
end

-- The rows of the card's left side, between its two edges.
local function body(m: any, lead: string): { any }
	local rows = path(m)
	local task = line():pad(2)
	if m.total or m.waiting or m.next or (m.note and m.skills) then
		task:put("└ ", "dim")
		if m.total then
			task:put(m.unit or "task", "dim"):gap(1):put(string.format("%d/%d", m.done, m.total), "ink", { bold = true }):gap(1):gauge(100 * m.done / math.max(1, m.total), 6, "url(#task)"):gap(1)
		end
		if m.waiting then
			task:words(m.waiting, "ink", lead)
		elseif m.next then
			task:put(if m.phone then "▸ " else "next ▸ ", "dim"):put(if m.phone then cut(m.next, PHONE + 3 - task.at) else m.next, "ink")
		elseif m.note then
			task:words(m.note, "dim", lead)
		end
		table.insert(rows, task)
	elseif m.tool then
		table.insert(rows, task)
	end
	for k, one in m.helpers do
		local sign = HELPER[one.state] or HELPER.running
		local row = line():pad(2):put(if k == #m.helpers then "└─ " else "├─ ", "dim"):put(sign[1] .. " ", sign[2]):put(cut(one.name, 20), "ink")
		row:pad(28)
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
	local last = skills(line():pad(2), m)
	if m.whose then
		local whose = if m.phone then cut(m.whose, PHONE) else m.whose
		if #last.parts > 0 and m.phone and last.at + 3 + cells(whose) > PHONE then
			table.insert(rows, last)
			last = line():pad(2)
		end
		last:put((if #last.parts > 0 then " · " else "") .. whose, "dim")
	end
	table.insert(rows, last)
	if #rows == 2 then
		table.insert(rows, line()) -- the sun needs three rows
	end
	return rows
end

local function facts(row: any, m: any, most: number)
	for k = 1, most do
		local one = m.foot[k]
		if k > 1 then
			row:put(" · ", "dim")
		end
		if one.kind == "ctx" then
			row:put("ctx ", "dim"):put(string.format("%d%%", one.percent), heat(one.percent, "cyan")):gap(1):gauge(one.percent, 6, if one.percent >= 70 then heat(one.percent, "cyan") else "url(#ctx)")
			if one.size then
				row:gap(1):put(one.size, "dim")
			end
		elseif one.kind == "git" then
			row:put("git ", "dim"):put(cut(one.text, 28), "cyan")
		else
			row:put(one.text, if one.kind == "version" then "dim" else "ink")
		end
	end
	return row
end

-- The status line below the input: the same facts in the same order as on the terminal's. They go on in a
-- second line where one is too narrow for all of them, and with `short` in as many as they need.
local function status(m: any, narrow: boolean, short: boolean?): { any }
	local hud = m.hud
	local rows = { line():chip("🔥LIT" .. (if hud.version then " " .. hud.version else ""), "night", "url(#lit)") }
	local turn = 0
	-- On a phone, and in a short line, a part that finds no place in its row begins the next one.
	local function part(wide: number)
		turn += 1
		if narrow and (m.phone or short) and rows[#rows].at + 3 + wide > PHONE + 5 then
			table.insert(rows, line():pad(1))
		end
		if #rows[#rows].parts == 0 then
			return rows[#rows]
		end
		return rows[#rows]:put(" │ ", FIRE[(turn - 1) % #FIRE + 1])
	end
	if hud.model then
		part(cells(hud.model)):put(hud.model, "violet")
	end
	local percent = hud.percent
	local ctx = part(16):put("ctx ", "violet")
	if percent then
		ctx:gauge(percent, 4, if percent >= 70 then heat(percent, "violet") else "url(#ctx)"):gap(1)
	end
	ctx:put((if percent then string.format("%d%%", percent) else "--%") .. (if hud.size then "/" .. hud.size else ""), if percent then heat(percent, "violet") else "violet")
	if hud.handoff then
		part(11):put(string.format("handoff@%d%%", hud.handoff), "violet")
	end
	if narrow and not m.phone and not short then
		table.insert(rows, line():pad(1))
	end
	for _, one in { { "5h", hud.five, hud.five_left }, { "1w", hud.week, hud.week_left } } do
		local used, left = one[2] :: number?, if one[3] then " ↻ " .. one[3] else ""
		local own = part(11 + cells(left)):put(one[1] .. " ", "violet")
		if used then
			own:gauge(used, 4, if used >= 70 then heat(used, "green") else "green"):gap(1)
		end
		own:put(if used then string.format("%d%%", used) else "--%", if used then heat(used, "green") else "violet"):put(left, "dim")
	end
	if hud.git then
		part(4 + cells(cut(hud.git, 28))):put("git ", "dim"):put(cut(hud.git, 28), "cyan")
	end
	if hud.last then
		table.insert(rows, line():put("  └─ ", "dim"):put(cut(hud.last, if m.phone then PHONE else 90), "dim"))
	end
	return rows
end

local BOX = "content: \"\"; display: block; box-sizing: border-box; background-repeat: no-repeat;"
local SPAN = 380 -- px, the right picture
local HIGH = 560 -- px of the chat; a lower one has no place for the LIT picture
local LOW = 460 -- px of the pane; under that one row stays above the input and one below

-- A length on the page. The input's part is zoomed (fit.luau), and so are these; a phone's card keeps its size.
local function plainly(px: number): string
	return string.format("%.1fpx", px)
end
local function unzoomed(px: number): string
	return string.format("calc(%.1fpx / var(--sf-zoom, 1))", px)
end

--- The evening of a look by day or by night, for the whole window: it is the same in every chat.
local function night(name: string, theme: string): (string, string)
	local look = LOOKS[name] or LOOKS.work
	local film = picture(evening.film(look.sun.sun, look.sun.sea, if theme == "light" then "#d5dae2" else "#30363d", not look.moves))
	return string.format("html { --lit-night-%s-%s: %s; }\n%s", theme, name, film, evening.KEYFRAMES), film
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
	-- The card and the input take less than 300 px of a pane before the zoom.
	local lowest = string.format("%.0fpx", math.max(LOW, 300 * size.zoom))
	local top = line():pad(2):chip("🔥 LIT", "night", "url(#lit)", "brand"):gap(1):put("· ", "dim"):put(cut(m.title, 40), look.lead, { bold = true }):gap(1)
	local rows = body(m, look.lead)
	table.insert(rows, 1, top)
	table.insert(rows, line())
	local high = #rows * ROW
	local foot = high - ROW
	local wide = 0
	for _, row in rows do
		wide = math.max(wide, row.at)
	end
	wide = wide * CH + 40
	-- The facts in the lower edge, all of them first. In a narrow chat the last ones go, each as a whole.
	local feet = {}
	for most = #m.foot, math.min(1, #m.foot), -1 do
		table.insert(feet, facts(line():pad(2), m, most):gap(1))
	end

	local state = m.state .. (if string.sub(m.state, -2) == "||" then "" elseif m.look == "idle" then " ○" elseif m.look == "done" then " ✓" else " ●")
	local ends = (cells(state) + 3.4) * CH
	local hud, tight, short_hud = status(m, m.phone == true), status(m, true), status(m, true, true)
	local low = #hud * ROW
	local function reach(lines: { any }): number
		local far = 0
		for _, row in lines do
			far = math.max(far, row.at)
		end
		return far * CH + 40
	end
	local span, span_tight, span_short = reach(hud), reach(tight), reach(short_hud)
	-- The chat width under which the facts take two lines. Facts that one line never holds always do.
	local need = hud[1].at * CH + 24
	local two = if need > size.most then 99999 else need - 20 + size.beside
	-- And the one under which two are not enough. A phone folds them by itself.
	local many = if m.phone then 0 else math.max(tight[1].at, tight[2].at) * CH + 4 + size.beside

	-- A picture is named once, as a property of the chat, and used by its name: some rules below use the same ones.
	local pictures, names, light = {}, { {}, {} }, 1
	local function own(wide: number, high: number, shapes: { string }): string
		local url = picture(wide, high, shapes)
		local name = "--lit-p" .. #pictures
		table.insert(pictures, url)
		table.insert(names[light], name .. ": " .. url .. ";")
		return "var(" .. name .. ")"
	end
	local short = line():chip("🔥 LIT", "night", "url(#lit)"):gap(1):put("· ", "dim"):put(cut(m.title, 40), look.lead)
	if m.waiting then
		short:put(" · ", "dim"):words(m.waiting, "ink", look.lead)
	elseif m.total then
		short:put(string.format(" %d/%d", m.done, m.total), "ink")
	end
	local function themed(theme: string): { string }
		local palette = INK[theme]
		local left = draw(rows, theme, look, moves)
		table.insert(left, string.format('<path fill="none" stroke="%s" stroke-width="1.5" d="M13 10H10A9 9 0 0 0 1 19V%dA9 9 0 0 0 10 %dH13"/>', look.edge[1], high - 19, high - 10))
		local right = { string.format('<path fill="none" stroke="%s" stroke-width="1.5" d="M%d 10H%dA9 9 0 0 1 %d 19V%dA9 9 0 0 1 %d %dH%d"/>', look.edge[3], SPAN - 13, SPAN - 10, SPAN - 1, high - 19, SPAN - 10, high - 10, SPAN - 13) }
		table.insert(right, string.format('<text x="%.1f" y="14" text-anchor="end" font-weight="700" fill="%s">%s</text>', SPAN - 2.6 * CH, palette[look.lead], plain(state)))
		return {
			own(wide, high, left), own(SPAN, high, right), own(span, low, draw(hud, theme, look)), own(span_tight, #tight * ROW, draw(tight, theme, look)),
			own(short.at * CH + 40, ROW, draw({ short }, theme, look)), own(SPAN, ROW, { string.format('<text x="%.1f" y="14" text-anchor="end" font-weight="700" fill="%s">%s</text>', SPAN - CH, palette[look.lead], plain(state)) }),
			if m.phone then nil else own(span_short, #short_hud * ROW, draw(short_hud, theme, look)),
		}
	end

	-- Where the words of a row end: before the state, the live tool or the evening. The edges are never cut.
	local parts, sizes, spots = {}, {}, {}
	local function let(size: string, spot: string, fade: boolean?)
		table.insert(parts, if fade then "linear-gradient(90deg, #000 calc(100% - 24px), transparent)" else "linear-gradient(#000, #000)")
		table.insert(sizes, size)
		table.insert(spots, spot)
	end
	let("100% " .. z(20), "0 0")
	let("100% " .. z(20), "0 " .. z(foot))
	let(z(1.6) .. " 100%", "100% 0")
	for k = 2, #rows - 1 do
		local free = if (k - 1) * ROW >= foot - 60 then "var(--lit-aside)" else "16px"
		if k == 3 and m.tool then
			free = string.format("(var(--lit-aside) + %.1fpx)", (cells(m.tool.name) + 12) * CH)
		end
		let(string.format(if m.fit then "calc(100%% - %s) %s" else "calc(100%% - %s / var(--sf-zoom, 1)) %s", free, z(20)), "0 " .. z((k - 1) * ROW), true)
	end

	local bar = string.format("linear-gradient(90deg, %s, %s 45%%, %s)", look.edge[1], look.edge[2], look.edge[3])
	local from = top.at * CH
	local a, b, c, d = where .. " .sf-dock::before", where .. " .tv-dock::before", where .. " .sf-dock::after", where .. " .tv-dock::after"
	-- What moves: the badges with their films, the lights on the rails and the comet of the edges.
	local badges: { glow.Badge }, lights: { glow.Light } = {}, {}
	if moves then
		for k, row in rows do
			for _, one in row.parts do
				local x, y = one.at * CH, (k - 1) * ROW
				if one.live == "rail" then
					table.insert(lights, { x = x, y = y + 9, wide = CH, cells = math.round(one.wide), late = k * 0.17 })
				elseif one.live then
					local fill = if one.live == "brand" then look.pill or PILL elseif one.live == "stage" then look.chip else { "#5fd7ff", "#5fd7ff" }
					table.insert(badges, { x = x - CH * 0.9, y = y + 1, wide = one.wide * CH + CH * 1.8, fill = fill, breath = if one.live == "brand" then 0.26 elseif one.live == "stage" then 0.22 else 0, sweep = one.live ~= "brand", fresh = fresh[one.text] == true })
				end
			end
		end
	end
	local moving, sizes_moving, spots_moving = {}, {}, {}
	for _, badge in badges do
		local wide, tall, shapes = glow.film(badge, high)
		table.insert(moving, own(wide, tall, shapes))
		table.insert(sizes_moving, z(wide) .. " " .. z(tall))
		table.insert(spots_moving, z(badge.x) .. " " .. z(badge.y))
	end
	for _, light in lights do
		table.insert(moving, "linear-gradient(rgba(255, 255, 255, 0.85), rgba(255, 255, 255, 0.85))")
		table.insert(sizes_moving, z(light.wide) .. " 2px")
		table.insert(spots_moving, "-20px 0")
	end
	if moves then
		table.move(glow.COMETS, 1, 2, #moving + 1, moving)
		for _ = 1, 2 do
			table.insert(sizes_moving, z(glow.COMET) .. " 2px")
			table.insert(spots_moving, "-200px 0")
		end
	end
	local function listed(first: { string }, last: { string }, middle: { string }): string
		local all = table.clone(first)
		table.move(middle, 1, #middle, #all + 1, all)
		table.move(last, 1, #last, #all + 1, all)
		return table.concat(all, ", ")
	end
	local still_first = { "0 0", "100% 0", "0 " .. z(foot) }
	local still_last = { z(from) .. " " .. z(9.2), "var(--lit-base) " .. z(foot + 9.2) }
	local opens = false
	for _, badge in badges do
		opens = opens or badge.fresh
	end

	local rise = if m.fit then "var(--lit-rise, 0px)" else "calc(var(--lit-rise, 0px) / var(--sf-zoom, 1))"
	local function images(theme: string): string
		light = if theme == "light" then 2 else 1
		local now, out = themed(theme), {}
		for k, row in feet do
			local rule = string.format("%s { background-image: %s; } %s .sf-dock { --lit-base: %s; }", a, listed({ now[1], now[2], own(row.at * CH, ROW, draw({ row }, theme, look)) }, { bar, bar }, moving), where, z(if #m.foot == 0 then 12 else row.at * CH))
			table.insert(out, if k == 1 then rule else string.format("@container lit (width < %s) { %s }", pane(feet[k - 1].at * CH + 4 + size.beside), rule))
		end
		table.insert(out, string.format("%s { background-image: var(--lit-night-%s-%s); } %s { background-image: %s; }", b, theme, m.look, c, now[3]))
		table.insert(out, string.format("@container lit (width < %s) and (height >= %s) { %s { background-image: %s; } }", pane(two), lowest, c, now[4]))
		if now[7] then
			table.insert(out, string.format("@container lit (width < %s) and (height >= %s) { %s { background-image: %s; } }", pane(many), lowest, c, now[7]))
		end
		table.insert(out, string.format("@container lit (height < %s) { %s { background-image: %s, %s; } }", lowest, a, now[5], now[6]))
		-- The LIT picture stands above the card, in the padding of the input's part. A phone's own rule for that
		-- padding would win without the mark.
		if m.new or m.began then
			local across, tall, shapes = mark.draw(theme, INK[theme].ink, m.hud.version, if m.new then nil else plain(m.began))
			-- It begins where the card does. For a place 100% is the width without the picture, so that is added.
			local whole = string.format("(100%% + %s)", z(across))
			local free = string.format(if size.right == "auto" then "calc((100%% - %s) / 2)" else "calc(100%% - %s - %s)", size.inner, size.right)
			local left = string.gsub(free, "100%%", { ["100%"] = whole })
			table.insert(out, string.format("@container lit (height >= %s) { %s .tv-dock { --lit-rise: %dpx; } %s .sf-dock { padding-top: %s !important; background: %s %s calc(-1 * %s) / %s %s no-repeat content-box border-box; } }",
				pane(HIGH), where, tall + mark.GAP, where, rise, own(across, tall, shapes), left, rise, z(across), z(tall)))
		end
		return table.concat(out, "\n")
	end

	-- The evening shows where no words are: every row of it begins behind the words of the card's row.
	local dusk, dusk_sizes, dusk_spots = {}, {}, {}
	for k = 1, 3 do
		local row = #rows - 4 + k
		local words = if row == 3 and m.tool then 2000 else rows[row].at * CH + 10
		dusk[k] = string.format("linear-gradient(90deg, transparent min(%.0fpx, calc(100%% - %dpx)), #000 min(%.0fpx, calc(100%% - %dpx)))", words, evening.SIDE - 10, words + 14, evening.SIDE - 20)
		dusk_sizes[k] = "100% 20px"
		dusk_spots[k] = string.format("0 %dpx", (k - 1) * 20)
	end
	return table.concat({
		-- Tern leaves 24 px above the input's part; the card stands there, so both of its halves start at the same height.
		string.format("%s .tn-body { container: lit / size; } %s .tv-dock { --lit-aside: %dpx; } %s .sf-dock { padding-top: %s; }", where, where, evening.SIDE, where, rise),
		string.format("%s { %s width: %s; height: %s; margin: 0 %s %s auto;", a, BOX, size.inner, z(high), size.right, z(14)),
		-- Words that are longer than the card end before its right edge.
		string.format("border-right: %s solid transparent; background-origin: border-box; background-clip: padding-box%s;", z(2), string.rep(", border-box", 4 + #sizes_moving)),
		string.format("background-size: %s; background-position: %s; %s",
			listed({ z(wide) .. " " .. z(high), z(SPAN) .. " " .. z(high), "var(--lit-base) " .. z(ROW) }, { string.format("calc(100%% - %s) 1.5px", z(from + ends)), string.format("calc(100%% - var(--lit-base) - %s) 1.5px", z(12)) }, sizes_moving),
			listed(still_first, still_last, spots_moving), if moves then glow.play(name, opens) else ""),
		string.format("mask-image: %s; mask-size: %s; mask-position: %s; mask-repeat: no-repeat; }", table.concat(parts, ", "), table.concat(sizes, ", "), table.concat(spots, ", ")),
		string.format("%s { %s position: absolute; zoom: %.4f; pointer-events: none; top: calc(%dpx + var(--lit-rise, 0px)); right: calc((100%% - %s) / 2); width: %s; height: %dpx; background-size: %dpx; background-position: 100%% 0; mask-image: %s; mask-size: %s; mask-position: %s; mask-repeat: no-repeat; %s }",
			b, BOX, size.zoom, foot - 60, size.wide, size.wide, evening.HIGH, evening.WIDE, table.concat(dusk, ", "), table.concat(dusk_sizes, ", "), table.concat(dusk_spots, ", "), if moves then evening.PLAY else ""),
		string.format("@media (prefers-reduced-motion: reduce) { %s, %s { animation: none; } }", a, b),
		if moves then glow.keyframes(name, still_first, badges, lights, still_last, high, { from = from, ends = ends, foot = foot }, z) else "",
		string.format("%s { %s width: %s; height: %s; margin: %s %s 0 auto; background-size: %s %s; mask-image: linear-gradient(90deg, #000 calc(100%% - 24px), transparent); }", c, BOX, size.inner, z(low), z(6), size.right, z(span), z(low)),
		string.format("@container lit (width < %s) { %s { height: %s; background-size: %s %s; } }", pane(two), c, z(#tight * ROW), z(span_tight), z(#tight * ROW)),
		string.format("@container lit (width < %s) { %s { height: %s; background-size: %s %s; } }", pane(many), c, z(#short_hud * ROW), z(span_short), z(#short_hud * ROW)),
		-- Little width: no evening. Little height: one row for the card and one for the status line.
		string.format("@container lit (width < %s) { %s .tv-dock { --lit-aside: 16px; } %s { display: none; } }", pane(556 + size.beside), where, b),
		string.format("@container lit (height < %s) { %s { height: %s; background-size: %s %s, %s %s; background-position: 0 0, 100%% 0; mask-image: none; animation: none; } %s { height: %s; background-size: %s %s; } %s, %s { display: none; } }",
			lowest, a, z(ROW), z(short.at * CH + 40), z(ROW), z(SPAN), z(ROW), c, z(ROW), z(span), z(low), b, d),
		images("dark"),
		string.format("@media (prefers-color-scheme: light) { %s }", images("light")),
		string.format("%s .tv-dock { %s }", where, table.concat(names[1], " ")),
		string.format("@media (prefers-color-scheme: light) { %s .tv-dock { %s } }", where, table.concat(names[2], " ")),
	}, "\n"), pictures
end

--- The live tool with its clock, beside the task. One line of text, coloured along its length.
local function tick(where: string, m: any, now: number): string
	if not m.tool then
		return ""
	end
	local name, time = string.gsub(m.tool.name, "%c", " "), m.tool.time
	local function ink(theme: string): string
		local p = INK[theme]
		return string.format("linear-gradient(90deg, %s 0 2ch, %s 2ch %.2fch, %s %.2fch)", p.cyan, p.ink, 2 + cells(name), p.dim, 2 + cells(name))
	end
	local at, size = where .. " .tv-dock::after", (m.fit or fit.PHONE) :: fit.Fit
	return string.format('%s { content: "%s %s · %s"; position: absolute; zoom: %.4f; z-index: 1; pointer-events: none; top: calc(40px + var(--lit-rise, 0px)); right: calc((100%% - %s) / 2 + var(--lit-aside)); white-space: pre; font: 500 12px/20px var(--mono); color: transparent; background: %s; background-clip: text; } @media (prefers-color-scheme: light) { %s { background: %s; background-clip: text; } }',
		at, SPIN[now % #SPIN + 1], string.gsub(name, '[\\"]', "\\%0"), time, size.zoom, size.wide, ink("dark"), at, ink("light"))
end

return { chat = chat, tick = tick, night = night }
