--!strict
-- The cells of a terminal, drawn as shapes. Every letter gets a place of its own, so the words stand on their pills in any
-- font: a cell is 7.8 px wide and 16.5 px high, the rows touch, and Hangul, Han and emoji take two cells. Lines, dots and
-- gauges are drawn and not written, because a font may lack them or give them another width.

local grid = {}

local CH, ROW = 7.8, 16.5
grid.CH, grid.ROW = CH, ROW
local BASE = 12.5 -- px from the top of a row to the foot of its letters

export type Paint = { cells: { string }, part: number?, tint: string? } -- a colour for each cell; where a finer edge stands inside a cell, and the colour before it

-- Emoji with a place among the signs of two bytes.
local SIGNS = { 0x231A, 0x231B, 0x23E9, 0x23EC, 0x23F0, 0x23F0, 0x23F3, 0x23F3, 0x25FD, 0x25FE, 0x2614, 0x2615, 0x2648, 0x2653, 0x267F, 0x267F, 0x2693, 0x2693, 0x26A1, 0x26A1, 0x26AA, 0x26AB, 0x26BD, 0x26BE, 0x26C4, 0x26C5, 0x26CE, 0x26CE, 0x26D4, 0x26D4, 0x26EA, 0x26EA, 0x26F2, 0x26F3, 0x26F5, 0x26F5, 0x26FA, 0x26FA, 0x26FD, 0x26FD, 0x2705, 0x2705, 0x270A, 0x270B, 0x2728, 0x2728, 0x274C, 0x274C, 0x274E, 0x274E, 0x2753, 0x2755, 0x2757, 0x2757, 0x2795, 0x2797, 0x27B0, 0x27B0, 0x27BF, 0x27BF, 0x2B1B, 0x2B1C, 0x2B50, 0x2B50, 0x2B55, 0x2B55 }

local function width(code: number): number
	if code < 0x300 then
		return 1
	elseif code <= 0x36F or code >= 0x1160 and code <= 0x11FF or code >= 0x200B and code <= 0x200F or code >= 0x20D0 and code <= 0x20FF or code >= 0xFE00 and code <= 0xFE0F or code >= 0x1F3FB and code <= 0x1F3FF then
		return 0 -- a mark on the letter before it
	elseif code >= 0x1F000 or code >= 0x1100 and code <= 0x115F or code >= 0x2E80 and code <= 0xA4CF and code ~= 0x303F or code >= 0xA960 and code <= 0xA97F or code >= 0xAC00 and code <= 0xD7A3 or code >= 0xF900 and code <= 0xFAFF or code >= 0xFE30 and code <= 0xFE4F or code >= 0xFF00 and code <= 0xFF60 or code >= 0xFFE0 and code <= 0xFFE6 then
		return 2
	elseif code >= 0x231A and code <= 0x2B55 then
		for k = 1, #SIGNS, 2 do
			if code >= SIGNS[k] and code <= SIGNS[k + 1] then
				return 2
			end
		end
	end
	return 1
end

function grid.cells(text: string): number
	local wide = 0
	for _, code in utf8.codes(text) do
		wide += width(code)
	end
	return wide
end

function grid.cut(text: string, most: number): string
	if grid.cells(text) <= most then
		return text
	end
	local out, wide = {}, 1
	for _, code in utf8.codes(text) do
		wide += width(code)
		if wide > most then
			break
		end
		table.insert(out, utf8.char(code))
	end
	return (string.gsub(table.concat(out), "%s+$", "")) .. "…"
end

local ESCAPES = { ["&"] = "&amp;", ["<"] = "&lt;", [">"] = "&gt;", ['"'] = "&quot;", ["'"] = "&apos;" }
function grid.plain(text: string): string
	return (string.gsub(string.gsub(text, "[%c]", " "), "[&<>\"']", ESCAPES))
end

local function rgb(hex: string): (number, number, number)
	return tonumber(string.sub(hex, 2, 3), 16) :: number, tonumber(string.sub(hex, 4, 5), 16) :: number, tonumber(string.sub(hex, 6, 7), 16) :: number
end
function grid.mix(a: string, b: string, k: number): string
	local r, g, c = rgb(a)
	local x, y, w = rgb(b)
	return string.format("#%02x%02x%02x", math.round(r + (x - r) * k), math.round(g + (y - g) * k), math.round(c + (w - c) * k))
end
--- The colour `k` (0 to 1) of the way along these.
function grid.along(colours: { string }, k: number): string
	local at = math.clamp(k, 0, 1) * (#colours - 1)
	local from = math.min(math.floor(at), #colours - 2)
	return if #colours == 1 then colours[1] else grid.mix(colours[from + 1], colours[from + 2], at - from)
end

-- The brand's letters are a deep tone of their own cell, as in the terminal (lib/mod/brand-ink.mjs): its hue, darker until
-- it reads at 4.5:1.
local function light(r: number, g: number, b: number): number
	local function part(v: number): number
		return if v <= 0.03928 then v / 12.92 else ((v + 0.055) / 1.055) ^ 2.4
	end
	return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b)
end
local tones: { [string]: string } = {}
local function tone(cell: string, start: number): string
	local key = cell .. start
	if not tones[key] then
		local r, g, b = rgb(cell)
		r, g, b = r / 255, g / 255, b / 255
		local most = math.max(r, g, b)
		local span = most - math.min(r, g, b)
		local hue = if span == 0 then 0 elseif most == r then ((g - b) / span) % 6 elseif most == g then (b - r) / span + 2 else (r - g) / span + 4
		local under = light(r, g, b) + 0.05
		tones[key] = "#000000"
		for step = 0, 39 do
			local l = start - step * 0.01
			local a = 0.95 * math.min(l, 1 - l)
			local function f(n: number): number
				local k = (n + hue * 2) % 12
				return l - a * math.max(-1, math.min(k - 3, 9 - k, 1))
			end
			local x, y, w = f(0), f(8), f(4)
			if under / (light(x, y, w) + 0.05) >= 4.5 then
				tones[key] = string.format("#%02x%02x%02x", math.round(x * 255), math.round(y * 255), math.round(w * 255))
				break
			end
		end
	end
	return tones[key]
end

-- Signs drawn in their cell, at its left edge `x` and the top of its row `y`.
local function box(x: number, y: number, wide: number, high: number): string
	return string.format("M%.5g %.5gh%.5gv%.5gh%.5gz", x, y, wide, high, -wide)
end
-- A disc; a `hole` turns the other way round and takes its part out of the disc before it.
local function dot(x: number, y: number, r: number, hole: boolean?): string
	local turn = if hole then 0 else 1
	return string.format("M%.5g %.5ga%g %g 0 1 %d %g 0a%g %g 0 1 %d %g 0z", x + 3.9 - r, y + 8.4, r, r, turn, 2 * r, r, r, turn, -2 * r)
end
local SHAPES: { [string]: (number, number) -> string } = {
	["─"] = function(x, y) return box(x, y + 8, CH, 1) end,
	["━"] = function(x, y) return box(x, y + 7.5, CH, 2) end,
	["│"] = function(x, y) return box(x + 3.5, y, 1, ROW) end,
	["└"] = function(x, y) return box(x + 3.5, y, 1, 9) .. box(x + 3.5, y + 8, 4.3, 1) end,
	["├"] = function(x, y) return box(x + 3.5, y, 1, ROW) .. box(x + 3.5, y + 8, 4.3, 1) end,
	["●"] = function(x, y) return dot(x, y, 3.2) end,
	["○"] = function(x, y) return dot(x, y, 3.1) .. dot(x, y, 2.2, true) end,
	["▸"] = function(x, y) return string.format("M%.5g %.5gl4.6 2.7l-4.6 2.7z", x + 1.8, y + 5.7) end,
	["⑂"] = function(x, y)
		-- the sign of a branch: a stem, and an arm that leaves it below and ends in a knot
		return box(x + 1.4, y + 3.4, 0.9, 10) .. string.format("M%.5g %.5gc2.6 0 3.4 -1.2 3.4 -5.4h.9c0 4.8 -1.2 6.3 -4.3 6.3z", x + 1.9, y + 11.2) .. string.format("M%.5g %.5ga1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0z", x + 4.7, y + 4.6)
	end,
}
-- How much of a limit is used, by quarters.
for quarters, sign in { "◔", "◑", "◕", "◉" } do
	SHAPES[sign] = function(x, y)
		if quarters == 4 then
			return dot(x, y, 3.2)
		end
		local cx, cy, r = x + 3.9, y + 8.4, 2.4
		local ends = ({ { r, 0 }, { 0, r }, { -r, 0 } })[quarters]
		return dot(x, y, 3.2) .. dot(x, y, 2.3, true) .. string.format("M%.5g %.5gv%gA%g %g 0 %d 1 %.5g %.5gz", cx, cy, -r, r, r, if quarters == 3 then 1 else 0, cx + ends[1], cy + ends[2])
	end
end
function grid.quarter(percent: number): string
	return ({ "◔", "◑", "◕", "◉" })[math.clamp(math.ceil(percent / 25), 1, 4)]
end

--- Words from `x` on in the row that begins at `y`.
function grid.letters(out: { string }, x: number, y: number, text: string, ink: string, bold: boolean?)
	local words, places, shapes = {}, {}, {}
	local style = string.format("fill='%s'%s", ink, if bold then " font-weight='700'" else "")
	local at, base = 0, nil :: { text: string, x: number }?
	-- What takes two cells is narrower than they are, and stands in their middle. A letter with marks stays one text.
	local function close()
		if base then
			table.insert(out, string.format("<text x='%.5g' y='%.5g' %s>%s</text>", base.x, y + BASE, style, grid.plain(base.text)))
			base = nil
		end
	end
	local codes = {}
	for _, code in utf8.codes(text) do
		table.insert(codes, code)
	end
	for k, code in codes do
		local letter, wide = utf8.char(code), width(code)
		if wide == 0 then
			if base then
				base.text ..= letter
			end
			continue
		end
		close()
		local place = x + at * CH + (if wide == 2 then 1.3 else 0)
		if SHAPES[letter] then
			table.insert(shapes, SHAPES[letter](place, y))
		elseif code >= 0x10000 or codes[k + 1] and width(codes[k + 1]) == 0 then
			base = { text = letter, x = place }
		elseif not string.find(letter, "^[%s%c]$") then
			table.insert(words, letter)
			table.insert(places, string.format("%.5g", place))
		end
		at += wide
	end
	close()
	if #words > 0 then
		table.insert(out, string.format("<text y='%.5g' %s x='%s'>%s</text>", y + BASE, style, table.concat(places, " "), grid.plain(table.concat(words))))
	end
	if #shapes > 0 then
		table.insert(out, string.format("<path fill='%s' d='%s'/>", ink, table.concat(shapes)))
	end
end

--- A pill from the cell at `x` on, one colour a cell; its two ends are round. No light shows between two cells, because each
--- colour is laid from its cell to the end of the pill.
function grid.pill(out: { string }, x: number, y: number, paint: Paint)
	local cells = paint.cells
	local n = #cells
	table.insert(out, string.format("<path fill='%s' d='M%.5g %.5ga7.8 8.25 0 0 0 0 16.5h.5v-16.5z'/>", cells[1], x + CH, y))
	for k = 2, n - 1 do
		if k == 2 or cells[k] ~= cells[k - 1] then
			table.insert(out, string.format("<path fill='%s' d='%s'/>", cells[k], box(x + (k - 1) * CH, y, (n - k) * CH, ROW)))
		end
		if paint.part and paint.tint and k == math.floor(paint.part) + 1 then
			table.insert(out, string.format("<path fill='%s' d='%s'/>", paint.tint, box(x + (k - 1) * CH, y, paint.part % 1 * CH, ROW)))
		end
	end
	table.insert(out, string.format("<path fill='%s' d='M%.5g %.5ga7.8 8.25 0 0 1 0 16.5h-.5v-16.5z'/>", cells[n], x + (n - 1) * CH, y))
end

--- The colours of a badge around `text`: the first and the last one also on its round ends.
function grid.badge(text: string, colours: { string }): Paint
	local letters = {}
	for _, code in utf8.codes(text) do
		if width(code) > 0 then
			table.insert(letters, width(code))
		end
	end
	local out = {}
	for k, wide in letters do
		local colour = grid.along(colours, if #letters < 2 then 0 else (k - 1) / (#letters - 1))
		for _ = 1, wide + (if k == 1 then 1 else 0) + (if k == #letters then 1 else 0) do
			table.insert(out, colour)
		end
	end
	return { cells = out }
end

--- The brand's letters, each in the deep tone of its cell.
function grid.toned(out: { string }, x: number, y: number, text: string, paint: Paint)
	local at = 0
	for _, code in utf8.codes(text) do
		local letter = utf8.char(code)
		if letter ~= " " then
			grid.letters(out, x + at * CH, y, letter, tone(paint.cells[at + 2], if letter == "." then 0.48 else 0.4), true)
		end
		at += width(code)
	end
end

--- A gauge that fills cell by cell; the last one is partly mixed with the empty track.
function grid.gauge(percent: number, wide: number, colours: { string }, track: string): Paint
	local out = {}
	for k = 0, wide - 1 do
		out[k + 1] = grid.mix(track, grid.along(colours, k / math.max(1, wide - 1)), math.clamp(percent / 100 * wide - k, 0, 1))
	end
	return { cells = out }
end

--- The narrow gauge of the status line: only the cells between its ends count, and the first end shines as soon as there is something.
function grid.meter(percent: number, wide: number, colours: { string }, track: string): Paint
	local inner = wide - 2
	local full = math.clamp(percent, 0, 100) / 100 * inner
	local head = math.floor(full)
	local out: Paint = { cells = { if percent > 0 then colours[1] else track } }
	for k = 0, inner - 1 do
		local colour = grid.along(colours, k / math.max(1, inner - 1))
		table.insert(out.cells, if k < head then colour else track)
		if k == head and full > head then
			out.part, out.tint = head + 1 + math.clamp(math.round((full - head) * 8), 1, 7) / 8, colour
		end
	end
	table.insert(out.cells, if head >= inner then colours[#colours] else track)
	return out
end

return grid
