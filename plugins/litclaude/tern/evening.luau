--!strict
-- The evening of the LIT card, in the cells of a terminal as on the terminal's card (lib/mod/sunset.mjs has the same sun,
-- waves, stars and light): half a sun of blocks, and letters for the stars, a shooting star and the sea. It is a film: every
-- frame stands below the last one in one picture, and Tern moves the picture by itself. Nothing here runs while it plays.

local grid = require("./grid")

local evening = {}

local CH, ROW = grid.CH, grid.ROW
local CELLS, SUN = 66, 18
local RIGHT = 18 -- cells right of the sun: the tool at work and its clock have room there
evening.EDGE = 12.3 -- px from the last cell to the end of the card
evening.WIDE = CELLS * CH + evening.EDGE
evening.SIDE = (SUN + RIGHT) * CH + evening.EDGE -- px from the sun's left edge to the end of the card
evening.CELLS = SUN + RIGHT + 2 -- the same in cells, with those of the edge
local PITCH = 54 -- px from one frame to the next; a frame is three rows high
local FRAMES, SECONDS = 40, 4.8
local FROM = CELLS - RIGHT - SUN -- the first cell of the sun
local TURN = 2 * math.pi

-- How many eighths of each of its cells the sun fills: the dome's outline, with a thin gap over the second row and a wider
-- one over the third.
local BLOCKS: { { number } } = {}
for row = 1, 3 do
	BLOCKS[row] = {}
	for x = 0, SUN - 1 do
		local d = (x - (SUN - 1) / 2) / (SUN / 2)
		BLOCKS[row][x + 1] = math.clamp(math.round(math.sqrt(1 - d * d) * 24) - (3 - row) * 8, 0, 9 - row)
	end
end
-- In cells from the sun's left edge, with their row.
local STARS = { { 0, -30 }, { 1, -24 }, { 0, -18 }, { 1, -13 }, { 0, -9 }, { 1, -5 }, { 0, 21 }, { 1, 25 }, { 0, 28 }, { 1, 31 }, { 0, 34 } }

-- In eight steps, so equal cells share one path.
local kept: { [string]: string } = {}
local function mixed(a: string, b: string, k: number): string
	local n = math.clamp(math.round(k * 8), 0, 8)
	local key = a .. b .. n
	kept[key] = kept[key] or grid.mix(a, b, n / 8)
	return kept[key]
end

--- The film in these colours; `still` has its first frame alone.
function evening.film(sun: { string }, sea: { string }, stars: { string }, faint: string, still: boolean): (number, number, { string })
	local blocks: { [string]: { string } }, letters: { [string]: { text: { string }, x: { string }, y: { string } } } = {}, {}
	for k = 0, if still then 0 else FRAMES - 1 do
		local t, top = k / FRAMES, k * PITCH
		local function letter(cell: number, row: number, sign: string, colour: string, bold: boolean?)
			local key = if bold then colour .. "' font-weight='700" else colour
			local all = letters[key]
			if not all then
				all = { text = {}, x = {}, y = {} }
				letters[key] = all
			end
			table.insert(all.text, sign)
			table.insert(all.x, string.format("%.5g", cell * CH))
			table.insert(all.y, string.format("%.5g", top + row * ROW + 12.5))
		end
		-- Every wave comes round a whole number of times, so the film has no seam.
		for cell = 0, CELLS - 1 do
			if cell < FROM or cell >= FROM + SUN then
				local dx = cell - FROM - (SUN - 1) / 2
				local far = math.abs(dx)
				local level = 1.05 - far / 34 + 0.62 * (math.sin(far * 0.62 - 2 * TURN * t) + 0.8 * math.sin(dx * 0.31 + TURN * t) + 0.6 * math.sin(dx * 1.37 - TURN * t))
				if level >= 0.22 then
					local hue = math.min(3.99, far / 13)
					local colour = mixed(sea[math.floor(hue) + 1], sea[math.floor(hue) + 2], hue % 1)
					letter(cell, 2, if level > 1 then "~" elseif level > 0.55 then "-" else ".", mixed(faint, colour, math.min(1, 0.18 + level * 0.55)), level > 1.5)
				end
			end
		end
		for _, star in STARS do
			local glow = 0.5 + 0.5 * math.sin(TURN * t + star[2] * 2.1)
			letter(FROM + star[2], star[1], if glow > 0.85 then "*" elseif glow > 0.45 then "+" else ".", mixed(faint, stars[star[2] % 2 + 1], 0.35 + 0.65 * glow))
		end
		-- One shooting star a round, behind the sun: its head, two dashes and a point.
		local dash = (t * SECONDS - 0.4) / 1.1
		if not still and dash >= 0 and dash < 1 then
			for n, sign in { "*", "-", "-", "." } do
				local cell = CELLS - 1 - math.round(dash * 36) + n - 1
				if cell < CELLS and (cell < FROM or cell >= FROM + SUN or BLOCKS[1][cell - FROM + 1] == 0) then
					letter(cell, 0, sign, mixed("#c0caf5", "#7aa2f7", (n - 1) / 3), n == 1)
				end
			end
		end
		for row, fills in BLOCKS do
			-- Light runs up the sun and ripples across it. Cells of one look are one piece, a little longer than they are,
			-- so no line shows between two pieces.
			local from, look, eighths = 1, "", 0
			for x = 1, SUN + 1 do
				local fill = fills[x] or 0
				local heat = if still then 0.12 else 0.5 + 0.5 * math.sin(2 * TURN * t + (row - 1) * 1.5 + 0.55 * math.sin((x - 1) * 0.8 + TURN * t))
				local colour = if x > SUN then "" else mixed(sun[row], "#ffffff", 0.45 * heat)
				if colour ~= look or fill ~= eighths then
					if eighths > 0 then
						blocks[look] = blocks[look] or {}
						local wide, high = (x - from) * CH + (if fill >= eighths then 0.3 else 0), eighths * ROW / 8
						table.insert(blocks[look], string.format("M%.5g %.6gh%.5gv%.5gh%.5gz", (FROM + from - 1) * CH, top + row * ROW - high, wide, high, -wide))
					end
					from, look, eighths = x, colour, fill
				end
			end
		end
	end
	local out = {}
	for colour, all in letters do
		table.insert(out, string.format("<text fill='%s' x='%s' y='%s'>%s</text>", colour, table.concat(all.x, " "), table.concat(all.y, " "), table.concat(all.text)))
	end
	for colour, pieces in blocks do
		table.insert(out, string.format("<path fill='%s' d='%s'/>", colour, table.concat(pieces)))
	end
	return evening.WIDE, if still then 3 * ROW else PITCH * FRAMES, out
end

evening.PLAY = string.format("animation: litclaude-evening %.1fs steps(%d) infinite;", SECONDS, FRAMES)
evening.KEYFRAMES = string.format("@keyframes litclaude-evening { from { background-position: 100%% 0; } to { background-position: 100%% -%dpx; } }", FRAMES * PITCH)

return evening
