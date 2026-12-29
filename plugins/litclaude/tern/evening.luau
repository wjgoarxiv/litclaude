--!strict
-- The evening of the LIT card: half a sun that glows, stars, a shooting star and the sea, moving as on the terminal's card
-- (lib/mod/sunset.mjs has the same waves, stars and light). It is a film: every frame stands below the last one in one
-- picture without letters, and Tern moves the picture by itself. Nothing here runs while it plays.

local evening = {}

evening.WIDE, evening.HIGH = 480, 58 -- px of a frame
evening.SIDE = 214 -- px the sun takes with the sea and the stars on its right
local FRAMES, SECONDS = 40, 4.8
local CELL = 7.2
local MID = evening.WIDE - 122 -- the middle of the sun
local TURN = 2 * math.pi

local SUN = {
	"M%d %dA62 52 0 0 1 %d %dZ",
	"M%d %dH%dA62 52 0 0 1 %d %dH%dA62 52 0 0 1 %d %dZ",
}
-- In cells from the sun's left edge, with their row.
local STARS = { { 0, -43 }, { 1, -38 }, { 0, -33 }, { 1, -30 }, { 0, -27 }, { 1, -21 }, { 0, -16 }, { 1, -11 }, { 0, -7 }, { 1, -4 }, { 0, 20.5 }, { 1, 23 } }

local function rgb(hex: string): (number, number, number)
	return tonumber(string.sub(hex, 2, 3), 16) :: number, tonumber(string.sub(hex, 4, 5), 16) :: number, tonumber(string.sub(hex, 6, 7), 16) :: number
end
-- In eight steps, so equal neighbours share one path.
local kept: { [string]: string } = {}
local function mixed(a: string, b: string, k: number): string
	local n = math.clamp(math.round(k * 8), 0, 8) / 8
	local key = a .. b .. n
	if kept[key] then
		return kept[key]
	end
	local r, g, c = rgb(a)
	local x, y, w = rgb(b)
	kept[key] = string.format("#%02x%02x%02x", r + (x - r) * n, g + (y - g) * n, c + (w - c) * n)
	return kept[key]
end

local function frame(k: number, sun: { string }, sea: { string }, faint: string, still: boolean, out: { string })
	local t = k / FRAMES
	local top = k * evening.HIGH
	-- Every wave comes round a whole number of times, so the film has no seam.
	local lines: { [string]: { string } } = {}
	local function line(colour: string, wide: number, path: string)
		local key = string.format('stroke="%s" stroke-width="%.1f"', colour, wide)
		lines[key] = lines[key] or {}
		table.insert(lines[key], path)
	end
	for cell = -math.floor((MID - 4) / CELL), math.floor((evening.WIDE - 14 - MID) / CELL) do
		local far = math.abs(cell)
		if far * CELL > 65 then
			local level = 1.05 - far / 34 + 0.62 * (math.sin(far * 0.62 - 2 * TURN * t) + 0.8 * math.sin(cell * 0.31 + TURN * t) + 0.6 * math.sin(cell * 1.37 - TURN * t))
			if level >= 0.22 then
				local hue = math.min(3.99, far / 13)
				local colour = mixed(faint, mixed(sea[math.floor(hue) + 1], sea[math.floor(hue) + 2], hue % 1), math.min(1, 0.24 + level * 0.6))
				local x, y = MID + cell * CELL - 3, top + 48
				if level > 1 then
					line(colour, if level > 1.5 then 1.9 else 1.4, string.format("M%.1f %dq1.7 -3.6 3.2 0t3.2 0", x, y))
				elseif level > 0.55 then
					line(colour, 1.4, string.format("M%.1f %dh4.4", x + 0.8, y))
				else
					line(colour, 1.6, string.format("M%.1f %dh.1", x + 3, y + 2))
				end
			end
		end
	end
	for _, star in STARS do
		local light = 0.5 + 0.5 * math.sin(TURN * t + star[2] * 2.1)
		local x, y = MID - 62 + star[2] * CELL, top + 8 + star[1] * 19
		local colour = mixed(faint, if star[2] % 2 == 1 then "#bb9af7" else "#7dcfff", 0.35 + 0.65 * light)
		if light > 0.85 then
			line(colour, 1.2, string.format("M%.1f %.1fv7M%.1f %.1fl6 3.4M%.1f %.1fl6 -3.4", x, y - 3.5, x - 3, y - 1.7, x - 3, y + 1.7))
		elseif light > 0.45 then
			line(colour, 1.2, string.format("M%.1f %.1fv6M%.1f %.1fh6", x, y - 3, x - 3, y))
		else
			line(colour, 1.6, string.format("M%.1f %.1fh.1", x, y))
		end
	end
	-- One shooting star a round, behind the sun: its head, two dashes and a point.
	local dash = (t * SECONDS - 0.4) / 1.1
	if not still and dash >= 0 and dash < 1 then
		local x, y = evening.WIDE - 16 - dash * 300, top + 8
		line("#7aa2f7", 1.6, string.format("M%.1f %dh.1", x + 25, y))
		line("#9db0f6", 1.3, string.format("M%.1f %dh5", x + 14, y))
		line("#b3c0f8", 1.5, string.format("M%.1f %dh6", x + 6, y))
		line("#e6ebff", 1.5, string.format("M%.1f %.1fv7M%.1f %.1fl6 3.4M%.1f %.1fl6 -3.4", x, y - 3.5, x - 3, y - 1.7, x - 3, y + 1.7))
	end
	for look, paths in lines do
		table.insert(out, string.format('<path fill="none" %s stroke-linecap="round" d="%s"/>', look, table.concat(paths)))
	end
	local shapes = {
		string.format(SUN[1], MID - 46, top + 20, MID + 46, top + 20),
		string.format(SUN[2], MID - 49, top + 23, MID + 49, MID + 58, top + 38, MID - 58, MID - 49, top + 23),
		string.format(SUN[2], MID - 60, top + 41, MID + 60, MID + 62, top + 55, MID - 62, MID - 60, top + 41),
	}
	for row, shape in shapes do
		-- Light runs up the sun and ripples across it.
		local stops = {}
		for n = 0, 6 do
			local heat = if still then 0.12 else 0.5 + 0.5 * math.sin(2 * TURN * t + (row - 1) * 1.5 + 0.55 * math.sin(n * 2.4 + TURN * t))
			stops[n + 1] = string.format('<stop offset="%.2f" stop-color="%s"/>', n / 6, mixed(sun[row], "#ffffff", 0.45 * heat))
		end
		table.insert(out, string.format('<linearGradient id="s%d-%d">%s</linearGradient><path fill="url(#s%d-%d)" d="%s"/>', k, row, table.concat(stops), k, row, shape))
	end
end

--- The film in these colours; `still` has its first frame alone.
function evening.film(sun: { string }, sea: { string }, faint: string, still: boolean): (number, number, { string })
	local out = {}
	for k = 0, if still then 0 else FRAMES - 1 do
		frame(k, sun, sea, faint, still, out)
	end
	return evening.WIDE, evening.HIGH * (if still then 1 else FRAMES), out
end

evening.PLAY = string.format("animation: litclaude-evening %.1fs steps(%d) infinite;", SECONDS, FRAMES)
evening.KEYFRAMES = string.format("@keyframes litclaude-evening { from { background-position: 100%% 0; } to { background-position: 100%% -%dpx; } }", FRAMES * evening.HIGH)

return evening
