--!strict
-- What moves on the card itself while Claude works, as on the terminal's: the LIT mark and the badge of the stage at work
-- breathe, a light sweeps over that badge and over the skill in use, a new badge begins with a flash, a comet runs along the
-- upper edge and back along the lower one, and a light walks along the rail that leaves the stage at work and those of the helpers.
-- A badge is a film as evening.luau's is: its frames stand more than a card's height apart, so only one of them is ever in the card.

local grid = require("./grid")

local glow = {}

local BEATS, OPENING = 24, 12 -- frames of a round, and of a badge that opens
local STEPS, SECONDS = 96, 4.8 -- two rounds: the comet needs one for each edge
glow.COMET = 12 * grid.CH

export type Badge = { x: number, y: number, paint: grid.Paint, breath: number, sweep: boolean, fresh: boolean }
export type Light = { x: number, y: number, wide: number, cells: number, late: number }

--- The film of one badge, with a frame every `high` px. Returns its size and its shapes.
function glow.film(badge: Badge, high: number): (number, number, { string })
	local CH, n = grid.CH, #badge.paint.cells
	local out = { "<defs><g id='b'>" }
	grid.pill(out, 0, 0, badge.paint)
	table.insert(out, string.format("</g><path id='w' fill='#fff' d='M7.8 0a7.8 8.25 0 0 0 0 16.5h%.5ga7.8 8.25 0 0 0 0 -16.5z'/>", (n - 2) * CH))
	-- The light covers three cells, the middle one most; on an end of the badge it has its shape.
	table.insert(out, string.format("<clipPath id='c'><use href='#w'/></clipPath></defs>"))
	local frames = if badge.fresh then BEATS + OPENING else BEATS
	for k = 0, frames - 1 do
		local y = k * high
		table.insert(out, string.format("<use href='#b' y='%.6g'/>", y))
		local lift = 0
		if k < BEATS then
			lift = badge.breath * (0.5 - 0.5 * math.cos(2 * math.pi * k / BEATS))
			local at = math.floor((n + 2) * k / BEATS * 1.3) - 1
			if badge.sweep and at <= n then
				local beam = {}
				for near = -1, 1 do
					if at + near >= 0 and at + near < n then
						table.insert(beam, string.format("<path fill='#fff' fill-opacity='%g' d='M%.5g 0h7.8v16.5h-7.8z'/>", if near == 0 then 0.6 else 0.25, (at + near) * CH))
					end
				end
				table.insert(out, string.format("<g transform='translate(0 %.6g)'><g clip-path='url(#c)'>%s</g></g>", y, table.concat(beam)))
			end
		else
			-- A new badge flashes white and cools down, like a spring.
			local t = (k - BEATS) / OPENING
			lift = 0.7 * math.exp(-3.8 * t) * math.max(0, math.cos(4.8 * math.pi * t))
		end
		if lift > 0.01 then
			table.insert(out, string.format("<use href='#w' y='%.6g' fill-opacity='%.2f'/>", y, lift))
		end
	end
	return n * CH, frames * high, out
end

--- The two comets, one for each edge, as pictures of the sheet: head first, with a tail that cools down.
glow.COMETS = {
	"linear-gradient(90deg, transparent, #ff6337 45%, #ff2d95 82%, #fff 95%)",
	"linear-gradient(270deg, transparent, #ff6337 45%, #ff2d95 82%, #fff 95%)",
}

--- The keyframes that move all of it at once: a style has one position list, so every layer is in every step.
--- `before` and `after` are the places of the layers that stand still.
function glow.keyframes(name: string, before: { string }, badges: { Badge }, lights: { Light }, after: { string }, high: number, edge: { from: number, ends: number, foot: number }, z: (number) -> string): string
	local function step(k: number, opening: number?): string
		local list = table.clone(before)
		for _, badge in badges do
			local beat = if opening and badge.fresh then BEATS + opening else (k // 2) % BEATS
			table.insert(list, z(badge.x) .. " " .. z(badge.y - beat * high))
		end
		for _, light in lights do
			local at = math.floor(((k / STEPS * 3.4 + light.late) % 1) * light.cells)
			table.insert(list, z(light.x + at * light.wide) .. " " .. z(light.y))
		end
		-- The comet keeps to the line: from behind the title to before the state, and back from the corner to the facts.
		local u = k / (STEPS / 2)
		if u < 1 then
			table.insert(list, string.format("calc(%s + (100%% - %s) * %.4f) %s", z(edge.from), z(edge.from + edge.ends), u, z(8)))
			table.insert(list, "-200px 0")
		else
			table.insert(list, "-200px 0")
			table.insert(list, string.format("calc(var(--lit-base) + max(0px, 100%% - var(--lit-base) - %s) * %.4f) %s", z(12), 2 - u, z(edge.foot + 8)))
		end
		table.move(after, 1, #after, #list + 1, list)
		return table.concat(list, ", ")
	end
	local out = {}
	for k = 0, STEPS - 1 do
		out[k + 1] = string.format("%.3f%% { background-position: %s; }", k / STEPS * 100, step(k))
	end
	local css = string.format("@keyframes %s { %s 100%% { background-position: %s; } }", name, table.concat(out, " "), step(0))
	local open = {}
	for k = 0, OPENING - 1 do
		open[k + 1] = string.format("%.1f%% { background-position: %s; }", k / OPENING * 100, step(0, k))
	end
	return css .. string.format("\n@keyframes %s-open { %s 100%% { background-position: %s; } }", name, table.concat(open, " "), step(0))
end

-- A new badge opens first, and the round begins when it is open.
function glow.play(name: string, fresh: boolean): string
	if fresh then
		return string.format("animation: %s-open 0.72s step-end 0.1s 1 backwards, %s %.1fs step-end 0.82s infinite;", name, name, SECONDS)
	end
	return string.format("animation: %s %.1fs step-end infinite;", name, SECONDS)
end

return glow
