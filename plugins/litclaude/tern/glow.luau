--!strict
-- What moves on the card itself while Claude works, as on the terminal's: the LIT mark and the badge of the stage at work
-- breathe, a light sweeps over that badge and over the skill in use, a new badge opens with a flash, a comet runs along the
-- upper edge and back along the lower one, and a light walks along the rail to the stage at work and those of the helpers.
-- A badge is a film as evening.luau's is: its frames stand a card's height apart, so only one of them is ever in the card.

local glow = {}

local BEATS, OPENING = 24, 12 -- frames of a round, and of a badge that opens
local STEPS, SECONDS = 96, 4.8 -- two rounds: the comet needs one for each edge
glow.COMET = 84 -- px, twelve cells

export type Badge = { x: number, y: number, wide: number, fill: { string }, breath: number, sweep: boolean, fresh: boolean }
export type Light = { x: number, y: number, wide: number, cells: number, late: number }

local function stops(colours: { string }): string
	local out = {}
	for k, colour in colours do
		out[k] = string.format('<stop offset="%.2f" stop-color="%s"/>', (k - 1) / math.max(1, #colours - 1), colour)
	end
	return table.concat(out)
end

--- The film of one badge in a card `high` px high. Returns its size and its shapes.
function glow.film(badge: Badge, high: number): (number, number, { string })
	local wide = badge.wide
	local out = { string.format('<defs><linearGradient id="f">%s</linearGradient><linearGradient id="b"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>', stops(badge.fill)) }
	local frames = if badge.fresh then BEATS + OPENING else BEATS
	for k = 0, frames - 1 do
		local y = k * high
		if k < BEATS then
			local lift = badge.breath * (0.5 - 0.5 * math.cos(2 * math.pi * k / BEATS))
			table.insert(out, string.format('<rect y="%d" width="%.1f" height="18" rx="9" fill="url(#f)"/>', y, wide))
			if lift > 0.01 then
				table.insert(out, string.format('<rect y="%d" width="%.1f" height="18" rx="9" fill="#fff" fill-opacity="%.2f"/>', y, wide, lift))
			end
			if badge.sweep then
				local beam = math.max(16, wide * 0.36)
				local x = -beam + (wide + beam) * ((k / BEATS) * 1.3)
				if x < wide then
					table.insert(out, string.format('<clipPath id="c%d"><rect y="%d" width="%.1f" height="18" rx="9"/></clipPath><rect clip-path="url(#c%d)" x="%.1f" y="%d" width="%.1f" height="18" fill="url(#b)"/>', k, y, wide, k, x, y, beam))
				end
			end
		else
			-- It opens past its size, comes back, and cools down from white.
			local t = (k - BEATS + 1) / OPENING
			local size = math.min(1, 1 + 2.7 * (t - 1) ^ 3 + 1.7 * (t - 1) ^ 2)
			local now = math.max(18, wide * size)
			table.insert(out, string.format('<rect y="%d" width="%.1f" height="18" rx="9" fill="url(#f)"/><rect y="%d" width="%.1f" height="18" rx="9" fill="#fff" fill-opacity="%.2f"/>', y, now, y, now, 0.8 * (1 - t)))
		end
	end
	return wide, frames * high, out
end

--- The two comets, one for each edge, as pictures of the sheet: head first, with a tail that cools down.
glow.COMETS = {
	"linear-gradient(90deg, transparent, #ff6337 45%, #ff2d95 82%, #fff 95%)",
	"linear-gradient(270deg, transparent, #ff6337 45%, #ff2d95 82%, #fff 95%)",
}

--- The keyframes that move all of it at once: a style has one position list, so every layer is in every step.
--- `before` and `after` are the places of the layers that stand still.
function glow.keyframes(name: string, before: { string }, badges: { Badge }, lights: { Light }, after: { string }, high: number, edge: { from: number, ends: number, base: number, foot: number }, z: (number) -> string): string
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
			table.insert(list, string.format("calc(%s + (100%% - %s) * %.4f) %s", z(edge.from), z(edge.from + edge.ends), u, z(8.8)))
			table.insert(list, "-200px 0")
		else
			table.insert(list, "-200px 0")
			table.insert(list, string.format("calc(%s + (100%% - %s) * %.4f) %s", z(edge.base), z(edge.base + 14), 2 - u, z(edge.foot + 8.8)))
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
