--!strict
-- The evening of the LIT card: half a sun that glows, stars, a shooting star and the sea, moving as on the terminal's card
-- (lib/mod/sunset.mjs has the same waves). It is a film: every frame stands below the last one in one picture without
-- letters, and Tern moves the picture by itself. Nothing here runs while it plays.

local evening = {}

evening.WIDE, evening.HIGH = 290, 58 -- px of a frame
local FRAMES, SECONDS = 40, 4.8
local CELL = 7.2
local MID = evening.WIDE - 97 -- the middle of the sun
local TURN = 2 * math.pi

local SUN = {
	"M%d 20A62 52 0 0 1 %d 20Z", -- from and to, as distances from the middle
	"M%d 23H%dA62 52 0 0 1 %d 38H%dA62 52 0 0 1 %d 23Z",
	"M%d 41H%dA62 52 0 0 1 %d 55H%dA62 52 0 0 1 %d 41Z",
}
local EDGES = { { -46, 46 }, { -49, 49, 58, -58, -49 }, { -60, 60, 62, -62, -60 } }
local STARS = { { -73, 9, 4 }, { 74, 7, 4 }, { 64, 26, 2 }, { -63, 22, 1 }, { 81, 32, 1 }, { -120, 14, 2 }, { -152, 28, 1 } }

local function rgb(hex: string): (number, number, number)
	return tonumber(string.sub(hex, 2, 3), 16) :: number, tonumber(string.sub(hex, 4, 5), 16) :: number, tonumber(string.sub(hex, 6, 7), 16) :: number
end
-- In eight steps, so equal neighbours share one path.
local function mixed(a: string, b: string, k: number): string
	local n = math.clamp(math.round(k * 8), 0, 8) / 8
	local r, g, c = rgb(a)
	local x, y, w = rgb(b)
	return string.format("#%02x%02x%02x", r + (x - r) * n, g + (y - g) * n, c + (w - c) * n)
end

local function frame(k: number, sun: { string }, sea: { string }, faint: string, still: boolean, out: { string })
	local t = k / FRAMES
	local top = k * evening.HIGH
	-- Every wave comes round a whole number of times, so the film has no seam.
	local lines: { [string]: { string } } = {}
	for cell = -math.floor(MID / CELL), math.floor((evening.WIDE - 12 - MID) / CELL) do
		local far = math.abs(cell)
		local wave = math.sin(far * 0.62 - 2 * TURN * t) + 0.8 * math.sin(cell * 0.31 + TURN * t) + 0.6 * math.sin(cell * 1.37 - TURN * t)
		local level = wave * 0.62 + 1.05 - far / 34
		if level >= 0.22 and far * CELL > 64 then
			local hue = math.min(3.99, far / 13)
			local colour = mixed(faint, mixed(sea[math.floor(hue) + 1], sea[math.floor(hue) + 2], hue % 1), math.min(1, 0.35 + level * 0.6))
			local x = MID + cell * CELL
			lines[colour] = lines[colour] or {}
			table.insert(lines[colour], string.format(if level > 1 then "M%.1f %dq1.7 -3 3.2 0t3.2 0" elseif level > 0.55 then "M%.1f %dh4.6" else "M%.1f %dh.8", x, top + 48))
		end
	end
	for colour, paths in lines do
		table.insert(out, string.format('<path fill="none" stroke="%s" stroke-width="1.4" stroke-linecap="round" d="%s"/>', colour, table.concat(paths)))
	end
	for n, star in STARS do
		local light = 0.5 + 0.5 * math.sin(TURN * t + star[1] * 2.1)
		local x, y, size = MID + star[1], top + star[2], star[3] * (0.55 + 0.45 * light)
		table.insert(out, string.format('<path fill="none" stroke="%s" stroke-width="1.2" stroke-linecap="round" d="M%.1f %.1fv%.1fM%.1f %.1fh%.1f"/>', mixed(faint, if n % 2 == 1 then "#bb9af7" else "#7dcfff", 0.35 + 0.65 * light), x, y - size, 2 * size, x - size, y, 2 * size))
	end
	-- One shooting star a round, behind the sun.
	local dash = t * SECONDS / 1.1
	if k > 0 and dash < 1 then
		local x = evening.WIDE - 14 - dash * (evening.WIDE - 60)
		table.insert(out, string.format('<path fill="none" stroke="#a9b6e8" stroke-width="1.3" stroke-linecap="round" stroke-opacity=".5" d="M%.1f %dh18"/><circle cx="%.1f" cy="%d" r="1.5" fill="#dfe6ff"/>', x, top + 5, x, top + 5))
	end
	for row = 1, 3 do
		-- Light runs up the sun.
		local heat = 0.5 + 0.5 * math.sin(2 * TURN * t + (row - 1) * 1.5)
		local place = {}
		for n, x in EDGES[row] do
			place[n] = MID + x
		end
		local shape = string.gsub(string.format(SUN[row], table.unpack(place)), " (%d+)([AHZ])", function(y, letter)
			return string.format(" %d%s", tonumber(y) :: number + top, letter)
		end)
		table.insert(out, string.format('<path fill="%s" d="%s"/>', mixed(sun[row], "#ffffff", if still then 0 else 0.4 * heat), shape))
	end
end

--- The film in these colours, `still` with its first frame alone.
function evening.film(sun: { string }, sea: { string }, faint: string, still: boolean): (number, number, { string })
	local out = {}
	for k = 0, if still then 0 else FRAMES - 1 do
		frame(k, sun, sea, faint, still, out)
	end
	return evening.WIDE, evening.HIGH * (if still then 1 else FRAMES), out
end

evening.PLAY = string.format("animation: litclaude-evening %.1fs steps(%d) infinite;", SECONDS, FRAMES)
evening.KEYFRAMES = string.format("@keyframes litclaude-evening { from { background-position: 0 0; } to { background-position: 0 -%dpx; } }", FRAMES * evening.HIGH)

return evening
