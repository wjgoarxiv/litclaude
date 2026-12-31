--!strict
-- The LIT picture above the card: while nobody has typed in the chat yet, and for a moment after a `lit` prompt. It is the
-- small one of lib/synthwave-mark.mjs, two pixels of a terminal cell one above the other, each a square here.

local grid = require("./grid")

local mark = {}

mark.SECONDS = 6 -- how long it stays after a `lit` prompt
mark.GAP = 8 -- px to the card
local PIXEL = 8
local SHORE = 12 -- rows; after a `lit` prompt the picture ends where the ground starts

local ROWS = {
	"!!!!!!!%!!!!#!!!!!!!!!!!",
	"!%!!!!!!!!!!!!!!!!!!!!#!",
	"!!!!mm!!!mmmm!mmmmmm!!!!",
	"&&&&mc$&&&mc$$mccccc$&&&",
	"&&&&me$&&Ame$AA$me$$$&&&",
	"))#)mg$)--mg$---mg$)))))",
	"))))mh$)))mh$)))mh$)))%)",
	"))))mjmm11mj$111mj$)))))",
	"0000mlll$mllm333ml$00000",
	"00000$$$$0$$$$000$$00000",
	"555555555555555555555555",
	"6<66<6<6<66<6<66<6<6<66<",
	"6;6;;6;6;;6;6;6;;6;6;;6;",
	"6@@6@@6@@6@@6@@6@@6@@6@@",
}
local COLOURS = {
	["!"] = "#111122", ["#"] = "#88eeff", ["$"] = "#111111", ["%"] = "#ffffff", ["&"] = "#111133", [")"] = "#221133", ["-"] = "#ff8833",
	["0"] = "#331144", ["1"] = "#ff5555", ["3"] = "#ff4477", ["5"] = "#ffbbee", ["6"] = "#ff3399", [";"] = "#220033", ["<"] = "#ff55aa", ["@"] = "#ff77cc", ["A"] = "#ffaa44",
	m = "#ffffff", c = "#93ebfd", e = "#4984f2", g = "#c9d7fb", h = "#ffedf7", j = "#f98eca", l = "#c2185b",
}
local GLOW = { dark = { "#8be9fd", "#ff2d95", "#ffd23f" }, light = { "#006f99", "#c0186b", "#9a5b00" } }
local IGNITED = { dark = { "#ff6337", "#ff2d95", "#00e5ff" }, light = { "#bd3f0b", "#c0186b", "#006f99" } }

-- The pixels as one path a colour, with a run of the same ones as one piece.
local function scene(rows: number): string
	local paths: { [string]: { string } }, order = {}, {}
	for y = 1, rows do
		local row, x = ROWS[y], 1
		while x <= #row do
			local sign, from = string.sub(row, x, x), x
			while string.sub(row, x, x) == sign do
				x += 1
			end
			local colour = (COLOURS :: any)[sign]
			if not paths[colour] then
				paths[colour] = {}
				table.insert(order, colour)
			end
			table.insert(paths[colour], string.format("M%d %dh%dv1h-%dz", from - 1, y - 1, x - from, x - from))
		end
	end
	local out = { string.format("<g transform='scale(%d)' shape-rendering='crispEdges'>", PIXEL) }
	for _, colour in order do
		table.insert(out, string.format("<path fill='%s' d='%s'/>", colour, table.concat(paths[colour])))
	end
	return table.concat(out) .. "</g>"
end

local function glow(stops: { string }): string
	return string.format("<linearGradient id='glow'><stop stop-color='%s'/><stop offset='.5' stop-color='%s'/><stop offset='1' stop-color='%s'/></linearGradient>", stops[1], stops[2], stops[3])
end

--- The picture with the name of the program and the version under it, or with the name of the workflow that just began:
--- its width, its height and its shapes. `ink` is the colour of plain words.
function mark.draw(theme: string, ink: string, version: string?, began: string?): (number, number, { string })
	local wide = #ROWS[1] * PIXEL
	local rows = if began then SHORE else #ROWS
	local y = rows * PIXEL + 2.5
	local out = { scene(rows), glow((if began then IGNITED else GLOW :: any)[theme]) }
	if began then
		local name = "LIT IGNITED · " .. began
		local ends = (3 + grid.cells(name)) * grid.CH
		grid.letters(out, 0, y, "🔥", ink)
		grid.letters(out, 3 * grid.CH, y, name, "url(#glow)", true)
		grid.letters(out, ends + grid.CH, y, "🔥", ink)
		return math.max(wide, ends + 3 * grid.CH), y + grid.ROW, out
	end
	local function centred(text: string, top: number, colour: string)
		grid.letters(out, (wide - grid.cells(text) * grid.CH) / 2, top, text, colour)
	end
	centred("LIT · claude code", y, "url(#glow)")
	if version then
		centred("litclaude " .. version, y + grid.ROW, ink)
	end
	return wide, y + grid.ROW * (if version then 2 else 1), out
end

return mark
